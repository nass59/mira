import { z } from "zod";

// The core prints one handshake line on stdout once it listens; the shell reads it (ADR-0012).
const PREFIX = "MIRA_CORE_READY ";

const handshakeSchema = z.object({
	port: z.number().int().min(1).max(65_535),
	token: z.string().min(32),
});

export type Handshake = z.infer<typeof handshakeSchema>;

export function formatHandshake(handshake: Handshake): string {
	return PREFIX + JSON.stringify(handshake);
}

// Returns undefined for any other stdout line, and throws if a handshake line is malformed.
export function parseHandshake(line: string): Handshake | undefined {
	if (!line.startsWith(PREFIX)) {
		return undefined;
	}

	return handshakeSchema.parse(JSON.parse(line.slice(PREFIX.length)));
}
