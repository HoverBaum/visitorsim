import type { Severity } from "./streamOfThoughts";

/** Console icons for each severity level (CLI output) */
export const severityConsoleIcons: Record<Severity, string> = {
	info: "ℹ️",
	low: "🟢",
	medium: "🟡",
	high: "🟠",
	critical: "🔴",
};
