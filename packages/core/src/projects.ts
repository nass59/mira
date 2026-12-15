import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { Project } from "@mira/contract/api";
import { projectFileSchema } from "@mira/contract/project-file";
import { parse, stringify } from "yaml";
import { openProjectLog, type ProjectLog } from "./project-log.ts";
import { configure, firstRow, type OpenDb } from "./sqlite.ts";

export type { ProjectLog } from "./project-log.ts";

// The only team in the MVP (ADR-0001).
const TEAM = "feature-team-mvp";

// A mistake in what the user asked for, shown to them as is.
export class ProjectError extends Error {}

export type Projects = {
	add(repoPath: string): Project;
	list(): Project[];
	log(projectId: string): ProjectLog | undefined;
};

type Options = {
	// `~/Library/Application Support/Mira` in the app (ADR-0010); a temp folder in tests.
	dataDir: string;
	openDb: OpenDb;
};

export function openProjects({ dataDir, openDb }: Options): Projects {
	mkdirSync(dataDir, { recursive: true });

	const db = openDb(join(dataDir, "mira.sqlite"));
	const logs = new Map<string, ProjectLog>();

	configure(db);
	db.exec(`CREATE TABLE IF NOT EXISTS projects (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		repo_path TEXT NOT NULL UNIQUE,
		added_at TEXT NOT NULL
	)`);

	const select = "SELECT id, name, repo_path AS repoPath FROM projects";
	const byId = (id: string) => firstRow<Project>(db, `${select} WHERE id = ?`, id);

	function log(id: string): ProjectLog | undefined {
		if (byId(id) === undefined) {
			return undefined;
		}

		return logs.get(id) ?? openLog(id);
	}

	function openLog(id: string): ProjectLog {
		const dir = join(dataDir, "projects", id);

		mkdirSync(dir, { recursive: true });

		const projectLog = openProjectLog(openDb(join(dir, "events.sqlite")));

		logs.set(id, projectLog);

		return projectLog;
	}

	function add(path: string): Project {
		const repoPath = realRepoPath(path);
		const known = firstRow<Project>(db, `${select} WHERE repo_path = ?`, repoPath);

		if (known !== undefined) {
			return known;
		}

		const file = readOrWriteProjectFile(repoPath, (slug) => uniqueId(slug));
		const taken = byId(file.id);

		if (taken !== undefined) {
			throw new ProjectError(`Project id "${file.id}" is already used by ${taken.repoPath}`);
		}

		const projectLog = logs.get(file.id) ?? openLog(file.id);

		// Re-adding a repo after a crash finds its log already started.
		if (projectLog.head() === 0) {
			projectLog.append({
				type: "project.added",
				actor: { kind: "user" },
				featureId: null,
				causationId: null,
				payload: { name: file.name, repoPath },
			});
		}

		db.prepare("INSERT INTO projects (id, name, repo_path, added_at) VALUES (?, ?, ?, ?)").run(
			file.id,
			file.name,
			repoPath,
			new Date().toISOString(),
		);

		return { id: file.id, name: file.name, repoPath };
	}

	function uniqueId(slug: string): string {
		let id = slug;

		for (let n = 2; byId(id) !== undefined; n++) {
			id = `${slug}-${n}`;
		}

		return id;
	}

	return {
		add,
		list: () => db.prepare(`${select} ORDER BY name`).all() as Project[],
		log,
	};
}

function realRepoPath(path: string): string {
	let real: string;

	try {
		real = realpathSync(path);
	} catch {
		throw new ProjectError(`No folder at ${path}`);
	}

	if (!existsSync(join(real, ".git"))) {
		throw new ProjectError(`${real} is not a git repository`);
	}

	return real;
}

// An existing project file wins, so a repo keeps its id across machines and re-adds.
function readOrWriteProjectFile(repoPath: string, idFor: (slug: string) => string) {
	const path = join(repoPath, ".mira", "project.yaml");

	if (existsSync(path)) {
		const parsed = projectFileSchema.safeParse(parse(readFileSync(path, "utf8")));

		if (!parsed.success) {
			throw new ProjectError(`${path} is invalid: ${parsed.error.issues[0]?.message}`);
		}

		return parsed.data;
	}

	const name = basename(repoPath);
	const file = { id: idFor(slugify(name)), name, team: TEAM };

	mkdirSync(join(repoPath, ".mira"), { recursive: true });
	writeFileSync(path, stringify(file));

	return file;
}

function slugify(name: string): string {
	const slug = name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");

	return slug || "project";
}
