import { type Tool, zodSchema } from "ai";
import type { Bash } from "just-bash";
import { z } from "zod/v3";
import type { ScreenshotRef } from "@/lib/streamOfThoughts";
import type { EventHandler } from "./event-handler";
import type { FindingInput, ThoughtInput } from "./types";

// Define schemas separately
const thoughtSchema = z.object({
	content: z
		.string()
		.describe("What you are thinking, noticing, or about to do"),
	screenshotId: z
		.string()
		.optional()
		.describe(
			"ID of the screenshot to attach to this thought (e.g. 's1'). Use the ID returned by the screenshot tool. Include this when your thought describes what's on a specific page.",
		),
	url: z
		.string()
		.optional()
		.describe(
			"URL of the page you are currently on (from agent-browser get url or similar)",
		),
});

const findingSchema = z.object({
	screenshotId: z
		.string()
		.describe(
			"ID of the screenshot showing the issue (e.g. 's1'). Required — always include the screenshot that best shows what you're reporting.",
		),
	url: z
		.string()
		.optional()
		.describe(
			"URL of the page where you found this issue (from agent-browser get url or similar)",
		),
	category: z
		.enum([
			"layout",
			"ux",
			"copy",
			"other",
			"accessibility",
			"performance",
			"links",
			"design",
			"content",
			"navigation",
			"media",
		])
		.describe("Category of the finding"),
	severity: z
		.enum(["info", "low", "medium", "high", "critical"])
		.describe(
			"Severity: info for positive observations, low-critical for issues",
		),
	title: z.string().describe("Short, scannable summary of the issue"),
	text: z
		.string()
		.describe(
			"Detailed explanation: what you were doing, what went wrong, where on the page",
		),
	suggestion: z
		.string()
		.optional()
		.describe("Optional: how this could be fixed"),
});

const bashSchema = z.object({
	command: z.string().describe("The bash command to execute"),
});

const doneSchema = z.object({
	summary: z.string().describe("Brief summary of the analysis"),
});

const screenshotSchema = z.object({});

type BashInput = z.infer<typeof bashSchema>;

/**
 * Create the tool definitions for the agent
 *
 * @param bashEnv - Bash environment for command execution
 * @param eventHandler - Handler for emitting events
 * @param screenshotFn - Optional function to capture screenshots (sandbox only)
 */
export function createTools(
	bashEnv: Bash,
	eventHandler: EventHandler,
	screenshotFn?: () => Promise<ScreenshotRef | null>,
) {
	// Map of screenshot IDs to refs, populated by the screenshot tool
	const screenshotRefs = new Map<string, ScreenshotRef>();
	let screenshotCounter = 0;

	const screenshot: Tool = {
		description:
			"See the current page. Returns the accessibility tree with interactive element refs (@e1, @e2, etc.) and a screenshot ID (e.g. 's1') you can reference in thought and finding calls. Call this after opening a page and after every interaction.",
		inputSchema: zodSchema(screenshotSchema),
		execute: async () => {
			// Get accessibility tree for the model
			const snapshotResult = await bashEnv.exec("agent-browser snapshot -i");

			// Capture screenshot and assign an ID
			screenshotCounter++;
			const id = `s${screenshotCounter}`;
			const tmpPath = `/tmp/screenshot-${Date.now()}.png`;

			const imgResult = await bashEnv.exec(
				`agent-browser screenshot ${tmpPath}`,
			);

			if (imgResult.exitCode === 0) {
				if (screenshotFn) {
					const ref = await screenshotFn();
					if (ref) screenshotRefs.set(id, ref);
				} else {
					screenshotRefs.set(id, {
						url: `file://${tmpPath}`,
						pageUrl: "",
					});
				}
			}

			if (snapshotResult.exitCode !== 0) {
				return { error: snapshotResult.stderr || "Snapshot failed" };
			}

			return { screenshotId: id, snapshot: snapshotResult.stdout };
		},
	};

	const thought: Tool = {
		description:
			"Share your train of thought. Call this whenever you observe something, make a decision, or change direction. Think out loud so a developer watching the stream can follow along. Include screenshotId when describing what you see on a page.",
		inputSchema: zodSchema(thoughtSchema),
		execute: async ({
			content,
			url,
			screenshotId,
		}: ThoughtInput & { screenshotId?: string }) => {
			const ref = screenshotId
				? screenshotRefs.get(screenshotId)
				: undefined;
			const screenshots = ref ? [ref] : undefined;
			eventHandler.onThought({ content, url, screenshots });
			return { success: true };
		},
	};

	const finding: Tool = {
		description:
			"Report a specific issue or observation. Call this each time you identify a concrete issue or noteworthy observation. Do not batch findings — emit each one as soon as you identify it. Always include the screenshotId that best shows the issue.",
		inputSchema: zodSchema(findingSchema),
		execute: async ({
			url,
			category,
			severity,
			title,
			text,
			suggestion,
			screenshotId,
		}: FindingInput & { screenshotId?: string }) => {
			let screenshots: ScreenshotRef[] | undefined;

			const ref = screenshotId
				? screenshotRefs.get(screenshotId)
				: undefined;

			if (ref) {
				screenshots = [ref];
			} else if (screenshotFn) {
				// Fallback: auto-capture if no valid ref (sandbox only)
				const freshScreenshot = await screenshotFn();
				if (freshScreenshot) {
					screenshots = [freshScreenshot];
				}
			}

			eventHandler.onFinding({
				url,
				category,
				severity,
				title,
				text,
				suggestion,
				screenshots,
			});
			return { success: true };
		},
	};

	const bash: Tool = {
		description: `Execute browser automation commands. Available commands:
- agent-browser open <url> — Navigate to a URL
- agent-browser click @ref — Click an element by its ref from the snapshot
- agent-browser fill @ref "text" — Fill an input field
- agent-browser scroll down|up <pixels> — Scroll the page
- agent-browser get url — Get the current page URL
- agent-browser get text @ref — Get the text content of an element`,
		inputSchema: zodSchema(bashSchema),
		execute: async ({ command }: BashInput) => {
			const result = await bashEnv.exec(command);
			return {
				stdout: result.stdout,
				stderr: result.stderr,
				exitCode: result.exitCode,
			};
		},
	};

	const done: Tool = {
		description:
			"Signal that you have finished analyzing the website. Call this when you have thoroughly explored the site and reported all findings.",
		inputSchema: zodSchema(doneSchema),
		// No execute function - this stops the agent loop
	};

	return { screenshot, thought, finding, bash, done };
}

export type Tools = ReturnType<typeof createTools>;
