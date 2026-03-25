#!/usr/bin/env node
import dotenv from 'dotenv'

// Load environment variables from .env and .env.local
dotenv.config({ path: '.env' })
dotenv.config({ path: '.env.local' })

import { runAgent, consoleLogger } from '@/agent/core'
import { FileEventHandler } from '@/agent/file-event-handler'
import { detectProvider, resolveModel } from '@/lib/model-resolver'
import { createBashEnv } from './bash-env'

interface CliOptions {
  website: string
  output: string
  headless: boolean
  /** When true, no time limit. When false, maxDuration (seconds) applies. */
  unlimited: boolean
  maxDuration: number // seconds; used only when unlimited is false
  goal?: string
  /** AI provider override (openrouter | openai | anthropic | google) */
  provider?: string
  /** Model name override (e.g. "openai/gpt-4o", "gpt-4o-mini") */
  model?: string
}

function parseArgs(): CliOptions {
  const args = process.argv.slice(2)
  const options: Partial<CliOptions> = {
    headless: false,
    unlimited: false,
    maxDuration: 60, // 1 min default
  }

  let positionalIndex = 0

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    const nextArg = args[i + 1]

    // Check if it's a flag
    if (arg.startsWith('-')) {
      switch (arg) {
        case '--website':
        case '-w':
          options.website = nextArg
          i++
          break
        case '--output':
        case '-o':
          options.output = nextArg
          i++
          break
        case '--headless':
          options.headless = true
          break
        case '--unlimited':
          options.unlimited = true
          break
        case '--max-duration':
        case '-d':
          options.unlimited = false
          options.maxDuration = parseInt(nextArg, 10)
          i++
          break
        case '--goal':
        case '-g':
          options.goal = nextArg
          i++
          break
        case '--provider':
        case '-p':
          options.provider = nextArg
          i++
          break
        case '--model':
        case '-m':
          options.model = nextArg
          i++
          break
        case '--help':
        case '-h':
          printHelp()
          process.exit(0)
      }
    } else {
      // Positional argument
      if (positionalIndex === 0) {
        options.website = arg
      } else if (positionalIndex === 1) {
        options.output = arg
      }
      positionalIndex++
    }
  }

  // Validate required options
  if (!options.website) {
    console.error('Error: website URL is required')
    printHelp()
    process.exit(0)
  }

  // Default output file if not specified
  if (!options.output) {
    const sanitizedUrl = options.website
      .replace(/^https?:\/\//, '')
      .replace(/[^a-zA-Z0-9]/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 50)
    options.output = `./reports/report-${sanitizedUrl}.json`
  }

  return options as CliOptions
}

function printHelp(): void {
  console.log(`
visitorsim - AI-powered website UX reviewer

Usage:
  visitorsim <url> [output] [options]
  visitorsim --website <url> [options]

Arguments:
  <url>                     URL of the website to analyze (required)
  [output]                  Path to JSON output file (default: ./report-<domain>.json)

Options:
  --website, -w <url>       URL of the website to analyze
  --output, -o <file>       Path to JSON output file
  --goal, -g <text>         Custom analysis goal (overrides default exploration)
  --model, -m <model>       AI model to use (default: auto-detected from env)
  --provider, -p <name>     AI provider: openrouter | openai | anthropic | google
  --headless                Run browser in headless mode (default: visible)
  --unlimited               No time limit (default: 1 minute)
  --max-duration, -d <sec>  Cap duration in seconds (disables --unlimited)
  --help, -h                Show this help message

Providers & API keys:
  openrouter    OPENROUTER_API_KEY    200+ models, recommended for flexibility
  openai        OPENAI_API_KEY        Direct OpenAI access
  anthropic     ANTHROPIC_API_KEY     Direct Anthropic access
  google        GOOGLE_API_KEY        Direct Google Gemini access

  Provider is auto-detected from whichever key is set (priority order above).
  If --model contains a "/" (e.g. "openai/gpt-4o"), OpenRouter is assumed.

Examples:
  visitorsim https://example.com
  visitorsim https://example.com ./my-report.json
  visitorsim https://example.com --headless
  visitorsim https://example.com --goal "Focus on the checkout flow"
  visitorsim https://example.com --model openai/gpt-4o
  visitorsim https://example.com --provider openai --model gpt-4o
  visitorsim https://example.com --provider anthropic --model claude-opus-4-5
  visitorsim -w https://example.com -o ./report.json --headless -d 600
`)
}

async function main(): Promise<void> {
  const options = parseArgs()

  // Resolve AI model before starting — exit cleanly on configuration errors
  const modelConfig = await (async () => {
    try {
      const { provider, model: modelName } = detectProvider(
        options.provider,
        options.model,
      )
      const resolvedModel = await resolveModel(provider, modelName)
      return { provider, modelName, resolvedModel }
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error))
      process.exit(0)
    }
  })()
  const { provider, modelName, resolvedModel } = modelConfig

  console.log(`Starting analysis of ${options.website}`)
  console.log(`Output will be written to ${options.output}`)
  console.log(
    `Max duration: ${options.unlimited ? 'unlimited' : `${options.maxDuration} seconds`}`,
  )
  console.log(`Headless: ${options.headless}`)
  console.log(`Model: ${provider}/${modelName}`)
  if (options.goal) {
    console.log(`Custom goal: ${options.goal}`)
  }
  console.log('')

  // Create the bash environment with agent-browser skills
  const bashEnv = createBashEnv({ headless: options.headless })

  // Create file event handler and initialize output file
  const eventHandler = new FileEventHandler(options.output)
  eventHandler.init(options.website)

  try {
    // Run the agent
    await runAgent(
      {
        url: options.website,
        maxDurationMs: options.unlimited ? null : options.maxDuration * 1000,
        goal: options.goal,
        eventHandler,
        bashEnv,
        model: resolvedModel,
      },
      consoleLogger,
    )

    console.log('')
    console.log('Analysis complete!')
    console.log(`Results written to ${options.output}`)
  } catch (error) {
    console.error('Analysis failed:', error)
    // Finalize output even on error
    eventHandler.onComplete()
    process.exit(1)
  }
}

main()
