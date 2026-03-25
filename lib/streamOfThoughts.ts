/** Reference to a screenshot (file URL or external URL) */
export interface ScreenshotRef {
	url?: string;
	pageUrl?: string;
}

/** Finding category for UX analysis */
export type FindingCategory =
	| "layout"
	| "ux"
	| "copy"
	| "other"
	| "accessibility"
	| "performance"
	| "links"
	| "design"
	| "content"
	| "navigation"
	| "media";

/** Severity level for findings */
export type Severity = "info" | "low" | "medium" | "high" | "critical";

/** Unique ID for a stream item */
export type StreamItemId = string;

/** Timestamp in milliseconds */
export type TimestampMs = number;
