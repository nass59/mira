import { z } from "zod";

// `<repo>/.mira/project.yaml` (docs/standards/agent-team-format.md). The id names the project's log.
export const projectFileSchema = z.object({
	id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be kebab-case"),
	name: z.string().min(1),
	team: z.string().min(1),
});

export type ProjectFile = z.infer<typeof projectFileSchema>;
