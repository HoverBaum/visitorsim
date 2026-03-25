# VisitorSim

Human like AI expert UX reviews for your website. Get to know what users would think about your page.

## How it works

VisitorSim launches a real browser, navigates your site autonomously, and emits **thoughts** (live narration) and **findings** (concrete issues) as it goes. Each finding includes a category, severity, and optional screenshot. The agent keeps exploring until it's satisfied or hits a time limit, then writes a JSON report.

```
pnpm cli -- https://example.com
```

Try `broken.wallbaum.dev`, our example for bad UX.

## Install

```sh
pnpm install
```

Set up at least one API key in `.env` or `.env.local`:

```sh
OPENROUTER_API_KEY=sk-...   # recommended — 200+ models
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-...
GOOGLE_API_KEY=...
```

## Usage

```
pnpm cli -- <url> [output] [options]
```

| Flag             | Short | Description                                         | Default                          |
| ---------------- | ----- | --------------------------------------------------- | -------------------------------- |
| `--website`      | `-w`  | URL to analyze                                      | *(required)*                     |
| `--output`       | `-o`  | JSON output path                                    | `./reports/report-<domain>.json` |
| `--goal`         | `-g`  | Custom analysis goal                                | Default exploration              |
| `--model`        | `-m`  | Model name (e.g. `openai/gpt-4o`)                   | Provider default                 |
| `--provider`     | `-p`  | `openrouter` \| `openai` \| `anthropic` \| `google` | Auto-detected                    |
| `--headless`     |       | Run browser headlessly                              | `false`                          |
| `--unlimited`    |       | Remove time limit                                   | `false`                          |
| `--max-duration` | `-d`  | Time cap in seconds                                 | `60`                             |

### Examples

```sh
# Basic run — opens a visible browser, 60s limit
pnpm cli -- https://example.com

# Headless, focused on a specific flow
pnpm cli -- https://example.com --headless --goal "Review the checkout flow"

# Use a specific model, longer timeout
pnpm cli -- https://example.com --provider anthropic --model claude-opus-4-5 -d 300

# Save report to a custom path
pnpm cli -- https://example.com -o ./reports/my-site.json
```

## Output

A JSON file containing a timestamped array of interleaved thoughts and findings:

```json
{
  "url": "https://example.com",
  "startedAt": "2026-03-25T10:00:00.000Z",
  "completedAt": "2026-03-25T10:01:02.000Z",
  "items": [
    {
      "type": "thought",
      "text": "Landing on the homepage. Above the fold is crowded...",
      "screenshotId": "s1"
    },
    {
      "type": "finding",
      "category": "ux",
      "severity": "high",
      "title": "CTA button is below the fold on mobile",
      "text": "The primary call-to-action is not visible without scrolling on a 390px viewport.",
      "suggestion": "Move the CTA above the fold or add a sticky button.",
      "screenshotId": "s1"
    }
  ]
}
```

### Finding categories

`layout` · `ux` · `copy` · `accessibility` · `performance` · `links` · `design` · `content` · `navigation` · `media` · `other`

### Severity levels

| Level      | Meaning                                     |
| ---------- | ------------------------------------------- |
| `critical` | Blocks usage entirely                       |
| `high`     | Significantly hurts conversion or usability |
| `medium`   | Noticeable friction                         |
| `low`      | Minor polish issues                         |
| `info`     | Observations worth noting                   |

## Models & providers

Provider is auto-detected from whichever API key is present (OpenRouter takes priority). Pass `--provider` to override, or pass any `vendor/model` string to `--model` and OpenRouter is assumed automatically.

| Provider   | Default model                  |
| ---------- | ------------------------------ |
| OpenRouter | `google/gemini-2.5-flash-lite` |
| OpenAI     | `gpt-4o-mini`                  |
| Anthropic  | `claude-3-5-haiku-20241022`    |
| Google     | `gemini-2.5-flash-lite`        |

## Limits

The agent stops when it calls `done`, hits **100 tool steps**, or exceeds the `--max-duration` wall-clock limit (default 60s, disabled with `--unlimited`).
