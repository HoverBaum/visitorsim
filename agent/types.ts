import type {
	FindingCategory,
	ScreenshotRef,
	Severity,
	StreamItemId,
	TimestampMs,
} from "@/lib/streamOfThoughts";

/**
 * Output item without runId (resolved contextually by consumers)
 */
export type OutputThoughtItem = {
	type: "thought";
	id: StreamItemId;
	timestampMs: TimestampMs;
	url?: string;
	content: string;
	screenshots?: readonly ScreenshotRef[];
};

export type OutputFindingItem = {
	type: "finding";
	id: StreamItemId;
	timestampMs: TimestampMs;
	url?: string;
	category: FindingCategory;
	severity: Severity;
	title: string;
	text: string;
	screenshots?: readonly ScreenshotRef[];
	suggestion?: string;
};

export type OutputItem = OutputThoughtItem | OutputFindingItem;

/**
 * Structure of the JSON output file (for CLI)
 */
export interface RunOutput {
	url: string;
	startedAt: TimestampMs;
	completedAt?: TimestampMs;
	items: OutputItem[];
}

export type RunStatus = "running" | "completed" | "error";

export interface RunConfigSnapshot {
	goal?: string;
	maxDurationMs?: number | null;
	headless?: boolean;
}

/**
 * Canonical run record stored under the runs directory.
 * This is shared by the CLI and local web UI.
 */
export interface RunRecord extends RunOutput {
	runId: string;
	status: RunStatus;
	config: RunConfigSnapshot;
	error?: string;
	summary?: string;
}

/**
 * Input for creating a thought (from tool call)
 */
export interface ThoughtInput {
	content: string;
	url?: string;
	screenshots?: readonly ScreenshotRef[];
}

/**
 * Input for creating a finding (from tool call)
 */
export interface FindingInput {
	url?: string;
	category: FindingCategory;
	severity: Severity;
	title: string;
	text: string;
	screenshots?: readonly ScreenshotRef[];
	suggestion?: string;
}

/**
 * Generate a unique ID for stream items.
 * Combines timestamp (base36) with random suffix for uniqueness.
 */
export function generateId(): string {
	return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Sanitize thought content by removing model artifacts.
 * Removes XML-like fragments that may leak from model responses
 * (e.g., thinking blocks, function_calls, invoke blocks).
 */
export function sanitizeThoughtContent(content: string): string {
	return (
		content
			// Remove complete <thinking>...</thinking> blocks
			.replace(/<thinking>[\s\S]*?<\/thinking>/gi, "")
			// Remove orphaned </thinking> closing tags
			.replace(/<\/thinking>/gi, "")
			// Remove orphaned <thinking> opening tags
			.replace(/<thinking>/gi, "")
			// Remove complete <function_calls>...</function_calls> blocks
			.replace(/<function_calls>[\s\S]*?<\/function_calls>/gi, "")
			// Remove incomplete <function_calls> blocks (opening tag to end)
			.replace(/<function_calls>[\s\S]*/gi, "")
			// Remove orphaned </function_calls> tags
			.replace(/<\/function_calls>/gi, "")
			// Remove <invoke>...</invoke> blocks
			.replace(/<invoke[\s\S]*?<\/invoke>/gi, "")
			// Remove incomplete <invoke> blocks
			.replace(/<invoke[\s\S]*/gi, "")
			// Remove <parameter>...</parameter> blocks
			.replace(/<parameter[\s\S]*?<\/parameter>/gi, "")
			// Clean up excessive whitespace from removals
			.replace(/\n{3,}/g, "\n\n")
			.trim()
	);
}

/**
 * Create an OutputThoughtItem from input.
 * Handles ID generation, timestamp, optional URL field, and content sanitization.
 */
export function createThoughtItem(input: ThoughtInput): OutputThoughtItem {
	return {
		type: "thought",
		id: generateId(),
		timestampMs: Date.now(),
		...(input.url !== undefined && { url: input.url }),
		content: sanitizeThoughtContent(input.content),
		...(input.screenshots && { screenshots: input.screenshots }),
	};
}

/**
 * Create an OutputFindingItem from input.
 * Handles ID generation, timestamp, and optional fields.
 */
export function createFindingItem(input: FindingInput): OutputFindingItem {
	return {
		type: "finding",
		id: generateId(),
		timestampMs: Date.now(),
		...(input.url !== undefined && { url: input.url }),
		category: input.category,
		severity: input.severity,
		title: input.title,
		text: input.text,
		...(input.screenshots && { screenshots: input.screenshots }),
		...(input.suggestion !== undefined && { suggestion: input.suggestion }),
	};
}
