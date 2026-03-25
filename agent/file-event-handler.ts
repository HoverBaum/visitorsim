import * as fs from "fs";
import * as path from "path";
import type { EventHandler } from "./event-handler";
import type {
	ThoughtInput,
	FindingInput,
	OutputThoughtItem,
	OutputFindingItem,
	RunOutput,
} from "./types";
import { createThoughtItem, createFindingItem } from "./types";
import { severityConsoleIcons } from "@/lib/severity";

/**
 * FileEventHandler writes events to a JSON file (for CLI usage)
 */
export class FileEventHandler implements EventHandler {
	private outputPath: string;

	constructor(outputPath: string) {
		this.outputPath = outputPath;
	}

	/**
	 * Initialize the output file with metadata
	 */
	init(url: string): void {
		fs.mkdirSync(path.dirname(this.outputPath), { recursive: true });
		const output: RunOutput = {
			url,
			startedAt: Date.now(),
			items: [],
		};
		this.writeOutput(output);
	}

	onThought(thought: ThoughtInput): OutputThoughtItem {
		const output = this.readOutput();
		const item = createThoughtItem(thought);

		output.items.push(item);
		this.writeOutput(output);

		// Log to console for visibility (using sanitized content)
		console.log(`💭 ${item.content}`);

		return item;
	}

	onFinding(finding: FindingInput): OutputFindingItem {
		const output = this.readOutput();
		const item = createFindingItem(finding);

		output.items.push(item);
		this.writeOutput(output);

		// Log to console with severity indicator
		const icon = severityConsoleIcons[finding.severity];
		console.log(`${icon} [${finding.category}] ${finding.title}`);

		return item;
	}

	onComplete(): void {
		const output = this.readOutput();
		output.completedAt = Date.now();
		this.writeOutput(output);
	}

	onError(error: Error): void {
		console.error("Agent error:", error.message);
	}

	private readOutput(): RunOutput {
		const content = fs.readFileSync(this.outputPath, "utf-8");
		return JSON.parse(content) as RunOutput;
	}

	private writeOutput(output: RunOutput): void {
		fs.writeFileSync(this.outputPath, JSON.stringify(output, null, 2), "utf-8");
	}
}
