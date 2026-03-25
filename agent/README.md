# Agent Module: UX Website Analyzer

This folder contains the core logic for an AI-powered website UX analysis agent.
It is already structured like a backend engine and is a strong base for an Ink-based CLI.

## What It Does Today

The agent:

1. Takes a target URL (and optional goal + max duration).
2. Builds a system prompt that tells the model to behave like a first-time user.
3. Runs a tool loop (`ToolLoopAgent`) where the model must use tools each step.
4. Uses browser automation commands (`agent-browser`) to navigate pages.
5. Captures snapshots/screenshots and emits:
   - **thoughts** (live narration)
   - **findings** (issues/observations with severity + category)
6. Finishes when it calls `done`, or when max steps/time are hit.
7. Closes the browser process at the end.

## Core Files

- `core.ts`
  - Main orchestrator (`runAgent`).
  - Configures stop conditions, prompt, tools, and completion/error handling.
- `prompt.ts`
  - Defines the full behavior contract for the model.
  - Includes guidance for thought/finding emission and browsing workflow.
- `tools.ts`
  - Defines runtime tools exposed to the model:
    - `screenshot`
    - `thought`
    - `finding`
    - `bash`
    - `done`
- `event-handler.ts`
  - Shared interface for handling agent output events.
- `file-event-handler.ts`
  - CLI-friendly implementation that writes JSON output and logs to console.
- `stream-event-handler.ts`
  - Streaming/SSE implementation for live UIs and optional persistence.
- `types.ts`
  - Output types, input types, ID/timestamp creation, and thought sanitization.

## Runtime Flow

1. `runAgent()` receives `AgentConfig`.
2. `createTools()` wires tool behavior to an `EventHandler`.
3. `buildSystemPrompt()` composes the full instruction set.
4. Model loop runs and repeatedly calls tools.
5. Tool calls emit structured events via the handler.
6. Completion signal triggers `onComplete(summary)`.
7. Browser is closed in `finally`.

## Data Model (Output)

The run output is a timeline of `items`:

- `thought` item:
  - `id`, `timestampMs`, `content`, optional `url`, optional `screenshots`
- `finding` item:
  - `id`, `timestampMs`, `category`, `severity`, `title`, `text`, optional extras

`RunOutput`:

- `url`
- `startedAt`
- `completedAt` (when finished)
- `items` (thoughts + findings)

This is a good shape for both CLI logs and persisted run records.

## Notes for Coding Agents

- Treat `agent/` as the domain engine, not presentation.
- Preserve `EventHandler` abstraction; add adapters instead of branching logic.
- Keep tool schemas strict and backward-compatible where possible.
- Prefer additive changes to prompt/tool contracts (avoid breaking existing runs).
- Always ensure browser cleanup still happens on success, timeout, and errors.
