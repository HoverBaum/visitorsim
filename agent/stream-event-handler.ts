import type { EventHandler } from "./event-handler";
import type {
	ThoughtInput,
	FindingInput,
	OutputThoughtItem,
	OutputFindingItem,
} from "./types";
import { createThoughtItem, createFindingItem } from "./types";

/**
 * SSE event types
 */
export type SSEEvent =
	| { type: "thought"; data: OutputThoughtItem }
	| { type: "finding"; data: OutputFindingItem }
	| { type: "done"; data: { summary?: string; itemCount: number } }
	| { type: "error"; data: { message: string } };

/**
 * Callback for sending SSE events
 */
export type SSECallback = (event: SSEEvent) => void;

/**
 * Callback for persisting events to database
 */
export type PersistCallback = (
	event: OutputThoughtItem | OutputFindingItem,
) => Promise<void>;

/**
 * StreamEventHandler emits events via SSE and optionally persists to DB
 */
export class StreamEventHandler implements EventHandler {
	private sseCallback: SSECallback;
	private persistCallback?: PersistCallback;
	private itemCount = 0;

	constructor(
		_runId: string, // Reserved for future use
		sseCallback: SSECallback,
		persistCallback?: PersistCallback,
	) {
		this.sseCallback = sseCallback;
		this.persistCallback = persistCallback;
	}

	onThought(thought: ThoughtInput): OutputThoughtItem {
		const item = createThoughtItem(thought);
		this.itemCount++;

		// Send via SSE
		this.sseCallback({ type: "thought", data: item });

		// Persist to DB if callback provided
		if (this.persistCallback) {
			this.persistCallback(item).catch((err) => {
				console.error("Failed to persist thought:", err);
			});
		}

		return item;
	}

	onFinding(finding: FindingInput): OutputFindingItem {
		const item = createFindingItem(finding);
		this.itemCount++;

		// Send via SSE
		this.sseCallback({ type: "finding", data: item });

		// Persist to DB if callback provided
		if (this.persistCallback) {
			this.persistCallback(item).catch((err) => {
				console.error("Failed to persist finding:", err);
			});
		}

		return item;
	}

	onComplete(summary?: string): void {
		this.sseCallback({
			type: "done",
			data: { summary, itemCount: this.itemCount },
		});
	}

	onError(error: Error): void {
		this.sseCallback({
			type: "error",
			data: { message: error.message },
		});
	}

	getItemCount(): number {
		return this.itemCount;
	}
}
