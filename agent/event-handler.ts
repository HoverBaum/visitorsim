import type {
	ThoughtInput,
	FindingInput,
	OutputThoughtItem,
	OutputFindingItem,
} from "./types";

/**
 * EventHandler interface for abstracting how agent events are processed.
 *
 * This abstraction allows different implementations for different contexts:
 * - FileEventHandler: Writes events to a JSON file (CLI usage)
 * - StreamEventHandler: Emits events via SSE and persists to DB (Sandbox usage)
 *
 * All implementations must handle:
 * 1. Generating unique IDs for items
 * 2. Adding timestamps
 * 3. Notifying consumers of events in real-time
 *
 * @example
 * ```ts
 * const handler = new StreamEventHandler(runId, sseCallback)
 * handler.onThought({ content: "Exploring the homepage..." })
 * handler.onFinding({
 *   category: 'ux',
 *   severity: 'medium',
 *   title: 'Missing CTA',
 *   text: 'No clear call-to-action above the fold'
 * })
 * ```
 */
export interface EventHandler {
	/**
	 * Called when the agent emits a thought (observation or reasoning).
	 * Thoughts represent the agent's internal narration of what it's doing.
	 *
	 * @param thought - The thought content and optional URL context
	 * @returns The created thought item with generated ID and timestamp
	 */
	onThought(thought: ThoughtInput): OutputThoughtItem;

	/**
	 * Called when the agent reports a finding (issue or observation).
	 * Findings are the main output of the analysis - concrete issues
	 * or noteworthy observations about the website.
	 *
	 * @param finding - The finding details including severity and category
	 * @returns The created finding item with generated ID and timestamp
	 */
	onFinding(finding: FindingInput): OutputFindingItem;

	/**
	 * Called when the agent completes analysis successfully.
	 * This should trigger any cleanup and final state updates.
	 *
	 * @param summary - Optional summary from the done tool
	 */
	onComplete(summary?: string): void | Promise<void>;

	/**
	 * Called when the agent encounters an unrecoverable error.
	 * Optional - implementations may choose not to handle errors specially.
	 *
	 * @param error - The error that occurred
	 */
	onError?(error: Error): void | Promise<void>;
}
