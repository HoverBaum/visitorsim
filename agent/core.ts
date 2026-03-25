import { type StopCondition, stepCountIs, ToolLoopAgent, type LanguageModel } from "ai";
import type { Bash } from "just-bash";
import {
	DEFAULT_AGENT_MAX_DURATION_MS,
	MAX_AGENT_STEPS,
} from "@/lib/constants";
import type { ScreenshotRef } from "@/lib/streamOfThoughts";
import type { EventHandler } from "./event-handler";
import { buildSystemPrompt } from "./prompt";
import { createTools } from "./tools";

/**
 * Configuration for running the UX analysis agent.
 */
export interface AgentConfig {
	/** URL to analyze */
	url: string;
	/** Maximum duration in milliseconds. Omit or undefined = default; null = unlimited */
	maxDurationMs?: number | null;
	/** Custom exploration goal (optional) */
	goal?: string;
	/** Event handler for emitting thoughts, findings, and completion */
	eventHandler: EventHandler;
	/** Bash environment for browser automation */
	bashEnv: Bash;
	/** Optional function to capture screenshots (sandbox only) */
	screenshotFn?: () => Promise<ScreenshotRef | null>;
	/** Resolved AI model to use. If omitted, falls back to the default Google model. */
	model?: LanguageModel;
}

/**
 * Logger interface for optional console output
 */
export interface AgentLogger {
	log(message: string): void;
	error(message: string): void;
}

/**
 * Default console logger
 */
export const consoleLogger: AgentLogger = {
	log: (message: string) => console.log(message),
	error: (message: string) => console.error(message),
};

/**
 * Silent logger (no output)
 */
export const silentLogger: AgentLogger = {
	log: () => { },
	error: () => { },
};

/**
 * Run the UX analysis agent
 */
export async function runAgent(
	config: AgentConfig,
	logger: AgentLogger = consoleLogger,
): Promise<void> {
	const { url, goal, eventHandler, bashEnv, screenshotFn, model } = config;
	const startTime = Date.now();
	const effectiveMaxMs =
		config.maxDurationMs === null
			? null
			: (config.maxDurationMs ?? DEFAULT_AGENT_MAX_DURATION_MS);

	// Create tool definitions
	const tools = createTools(bashEnv, eventHandler, screenshotFn);

	// Build the system prompt
	const systemPrompt = buildSystemPrompt(goal);

	logger.log("Starting agent loop...\n");

	const stopWhenPredicates: Array<StopCondition<any>> = [
		stepCountIs(MAX_AGENT_STEPS),
	];
	if (effectiveMaxMs !== null) {
		stopWhenPredicates.push((_options) => {
			const elapsed = Date.now() - startTime;
			if (elapsed > effectiveMaxMs) {
				logger.log(`\nMax duration exceeded (${Math.round(elapsed / 1000)}s)`);
				return true;
			}
			return false;
		});
	}

	// Create the agent with ToolLoopAgent
	const agent = new ToolLoopAgent({
		model: model ?? "google/gemini-2.5-flash-lite",
		instructions: systemPrompt,
		tools,
		toolChoice: "required", // Force tool use at every step
		stopWhen: stopWhenPredicates,
		onStepFinish: ({ toolCalls }) => {
			// Log step progress for debugging
			if (toolCalls) {
				for (const call of toolCalls) {
					if (call.toolName === "bash" && "input" in call) {
						const input = call.input as { command: string };
						logger.log(`\n$ ${input.command}`);
					}
				}
			}
		},
	});

	try {
		// Run the agent
		const result = await agent.generate({
			prompt: `Check out this website: ${url}

Open the URL with agent-browser, then call \`screenshot\` to get the page snapshot. Only describe what's actually in the snapshot — never guess.`,
		});

		// Check if the agent finished with the done tool
		const lastStep = result.steps[result.steps.length - 1];
		if (lastStep?.toolCalls) {
			const doneCall = lastStep.toolCalls.find(
				(c): c is typeof c & { input: { summary: string } } =>
					c.toolName === "done" && "input" in c,
			);
			if (doneCall) {
				logger.log(`\n✅ Analysis complete: ${doneCall.input.summary}`);
				await eventHandler.onComplete(doneCall.input.summary);
			}
		}

		logger.log(`\nTotal steps: ${result.steps.length}`);
		logger.log(`Duration: ${Math.round((Date.now() - startTime) / 1000)}s`);
	} catch (error) {
		logger.error(`Agent error: ${error}`);
		if (eventHandler.onError) {
			await eventHandler.onError(
				error instanceof Error ? error : new Error(String(error)),
			);
		}
		throw error;
	} finally {
		// Clean up: close the browser
		try {
			await bashEnv.exec("agent-browser close");
		} catch {
			// Ignore close errors
		}
	}
}
