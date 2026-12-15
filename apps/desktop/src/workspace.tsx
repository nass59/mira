import type { Feature, Project } from "@mira/contract/api";
import { open } from "@tauri-apps/plugin-dialog";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Listbox, ListboxItem, ListboxItemIndicator } from "@ui-sdk/react/listbox";
import { Textarea } from "@ui-sdk/react/textarea";
import { type FormEvent, useEffect, useState } from "react";
import type { CoreApi } from "./core-api.ts";

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function Workspace({ api }: { api: CoreApi }) {
	const [projects, setProjects] = useState<Project[]>([]);
	const [projectId, setProjectId] = useState<string | null>(null);
	const [error, setError] = useState<string>();
	const project = projects.find((candidate) => candidate.id === projectId);

	useEffect(() => {
		api.listProjects().then(
			(list) => {
				setProjects(list);
				setProjectId((current) => current ?? list[0]?.id ?? null);
			},
			(failure) => setError(message(failure)),
		);
	}, [api]);

	async function addProject() {
		const repoPath = await open({ directory: true, title: "Choose a git repository" });

		if (repoPath === null) {
			return;
		}

		try {
			const added = await api.addProject(repoPath);

			setProjects(await api.listProjects());
			setProjectId(added.id);
			setError(undefined);
		} catch (failure) {
			setError(message(failure));
		}
	}

	return (
		<div className="workspace">
			<nav className="sidebar" aria-label="Projects">
				<Listbox
					aria-label="Projects"
					value={projectId}
					onValueChange={(value) => {
						if (typeof value === "string") {
							setProjectId(value);
						}
					}}
				>
					{projects.map((candidate) => (
						<ListboxItem key={candidate.id} value={candidate.id}>
							{candidate.name}
							<ListboxItemIndicator />
						</ListboxItem>
					))}
				</Listbox>
				<Button onClick={addProject}>Add project</Button>
				{error === undefined ? null : <p role="alert">{error}</p>}
			</nav>
			{project === undefined ? (
				<p className="empty">Add a git repository to start.</p>
			) : (
				<ProjectView key={project.id} api={api} project={project} />
			)}
		</div>
	);
}

function ProjectView({ api, project }: { api: CoreApi; project: Project }) {
	const [features, setFeatures] = useState<Feature[]>([]);
	const [error, setError] = useState<string>();

	useEffect(() => {
		let latest = 0;

		return api.watchProject(project.id, () => {
			// Refetches can finish out of order; only the newest one may update the list.
			const call = ++latest;

			api.listFeatures(project.id).then(
				(list) => call === latest && setFeatures(list),
				(failure) => setError(message(failure)),
			);
		});
	}, [api, project.id]);

	async function requestFeature(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();

		const form = event.currentTarget;
		const data = new FormData(form);

		try {
			// No local insert: the event stream brings the feature back, like any other change.
			await api.requestFeature(project.id, {
				title: String(data.get("title")),
				description: String(data.get("description")),
			});
			form.reset();
			setError(undefined);
		} catch (failure) {
			setError(message(failure));
		}
	}

	return (
		<section className="project" aria-labelledby="project-name">
			<header>
				<h2 id="project-name">{project.name}</h2>
				<p className="muted">{project.repoPath}</p>
			</header>
			<form className="feature-form" onSubmit={requestFeature}>
				<Field name="title">
					<FieldLabel>Title</FieldLabel>
					<Input required maxLength={200} />
				</Field>
				<Field name="description">
					<FieldLabel>Description</FieldLabel>
					<Textarea autoResize maxLength={10_000} />
				</Field>
				<Button type="submit">Request feature</Button>
				{error === undefined ? null : <p role="alert">{error}</p>}
			</form>
			<h3>Features</h3>
			{features.length === 0 ? (
				<p className="muted">No features yet.</p>
			) : (
				<ul className="features">
					{features.map((feature) => (
						<li key={feature.id}>
							<span className="feature-title">{feature.title}</span>
							<span className="feature-state">{feature.state}</span>
							{feature.description === "" ? null : <p className="muted">{feature.description}</p>}
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
