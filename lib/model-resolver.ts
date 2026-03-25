import type { LanguageModel } from "ai";

export type Provider = "openrouter" | "openai" | "anthropic" | "google";

const DEFAULT_MODELS: Record<Provider, string> = {
	openrouter: "google/gemini-2.5-flash-lite",
	openai: "gpt-4o-mini",
	anthropic: "claude-3-5-haiku-20241022",
	google: "gemini-2.5-flash-lite",
};

/**
 * Detect which provider to use based on available environment variables.
 * Priority: OPENROUTER_API_KEY > OPENAI_API_KEY > ANTHROPIC_API_KEY > GOOGLE_API_KEY
 */
export function detectProvider(
	explicitProvider?: string,
	explicitModel?: string,
): { provider: Provider; model: string } {
	if (explicitProvider) {
		const provider = explicitProvider as Provider;
		const model = explicitModel ?? DEFAULT_MODELS[provider];
		if (!model) throw new Error(`Unknown provider: "${explicitProvider}"`);
		return { provider, model };
	}

	if (explicitModel && !explicitProvider) {
		// If the model looks like "provider/model", assume OpenRouter
		if (explicitModel.includes("/")) {
			return { provider: "openrouter", model: explicitModel };
		}
	}

	// Auto-detect from environment
	if (process.env.OPENROUTER_API_KEY) {
		return {
			provider: "openrouter",
			model: explicitModel ?? DEFAULT_MODELS.openrouter,
		};
	}
	if (process.env.OPENAI_API_KEY) {
		return { provider: "openai", model: explicitModel ?? DEFAULT_MODELS.openai };
	}
	if (process.env.ANTHROPIC_API_KEY) {
		return {
			provider: "anthropic",
			model: explicitModel ?? DEFAULT_MODELS.anthropic,
		};
	}
	if (process.env.GOOGLE_API_KEY) {
		return {
			provider: "google",
			model: explicitModel ?? DEFAULT_MODELS.google,
		};
	}

	throw new Error(
		[
			"No AI provider API key found. Set one of:",
			"  OPENROUTER_API_KEY  — OpenRouter (200+ models, recommended)",
			"  OPENAI_API_KEY      — OpenAI direct",
			"  ANTHROPIC_API_KEY   — Anthropic direct",
			"  GOOGLE_API_KEY      — Google Gemini direct",
			"",
			"Or specify --provider and --model flags explicitly.",
		].join("\n"),
	);
}

/**
 * Resolve a provider + model string into a Vercel AI SDK LanguageModelV1 instance.
 */
export async function resolveModel(
	provider: Provider,
	model: string,
): Promise<LanguageModel> {
	switch (provider) {
		case "openrouter": {
			const { createOpenRouter } = await import("@openrouter/ai-sdk-provider");
			const openrouter = createOpenRouter({
				apiKey: process.env.OPENROUTER_API_KEY,
			});
			return openrouter(model);
		}
		case "openai": {
			const { createOpenAI } = await import("@ai-sdk/openai");
			const openai = createOpenAI({ apiKey: process.env.OPENAI_API_KEY });
			return openai(model);
		}
		case "anthropic": {
			const { createAnthropic } = await import("@ai-sdk/anthropic");
			const anthropic = createAnthropic({
				apiKey: process.env.ANTHROPIC_API_KEY,
			});
			return anthropic(model);
		}
		case "google": {
			const { createGoogleGenerativeAI } = await import("@ai-sdk/google");
			const google = createGoogleGenerativeAI({
				apiKey: process.env.GOOGLE_API_KEY,
			});
			return google(model);
		}
		default: {
			const _exhaustive: never = provider;
			throw new Error(`Unknown provider: "${_exhaustive}"`);
		}
	}
}
