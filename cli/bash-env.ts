import { Bash, defineCommand } from 'just-bash'
import { execSync } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

/**
 * Create the agent-browser custom command. Must be created inside createBashEnv
 * so it can close over headless and pass the correct env to the child process.
 * (execSync does not receive the Bash virtual env, so we must pass env explicitly.)
 *
 * When headed: use a unique --session so a new daemon is spawned with headed mode.
 * Otherwise the default daemon (often already running headless) is reused and --headed is ignored.
 */
function createAgentBrowserCommand(headless: boolean, headedSession?: string) {
  return defineCommand('agent-browser', async (args) => {
    const cliArgs = headless
      ? args
      : ['--session', headedSession!, '--headed', ...args]
    const command = `agent-browser ${cliArgs.map((a) => (a.includes(' ') ? `"${a}"` : a)).join(' ')}`
    const env = {
      ...process.env,
      ...(headless
        ? { AGENT_BROWSER_HEADLESS: '1' }
        : { AGENT_BROWSER_HEADED: '1' }),
    }

    try {
      const result = execSync(command, {
        encoding: 'utf-8',
        stdio: 'pipe',
        timeout: 60000, // 60 second timeout for browser operations
        maxBuffer: 10 * 1024 * 1024, // 10MB buffer for large snapshots
        env,
      })
      return { stdout: result, stderr: '', exitCode: 0 }
    } catch (error: unknown) {
      const execError = error as {
        stdout?: string
        stderr?: string
        status?: number
      }
      // execSync throws on non-zero exit, but we want to capture output
      return {
        stdout: execError.stdout || '',
        stderr:
          execError.stderr ||
          (error instanceof Error ? error.message : String(error)),
        exitCode: execError.status || 1,
      }
    }
  })
}

/**
 * Close the headed agent-browser session so the browser and daemon quit when the CLI exits.
 * Runs synchronously with a short timeout so we don't block exit for long.
 */
function registerHeadedSessionCleanup(sessionName: string): void {
  let closed = false
  const closeSession = () => {
    if (closed) return
    closed = true
    try {
      execSync(`agent-browser --session ${sessionName} --headed close`, {
        encoding: 'utf-8',
        stdio: 'pipe',
        timeout: 3000,
        env: { ...process.env, AGENT_BROWSER_HEADED: '1' },
      })
    } catch {
      // Ignore errors (e.g. daemon already gone, or agent-browser not in PATH)
    }
  }

  process.once('exit', closeSession)
  process.once('SIGINT', () => {
    closeSession()
    process.exit(130)
  })
  process.once('SIGTERM', () => {
    closeSession()
    process.exit(143)
  })
}

/**
 * Load skill files from disk into virtual filesystem structure
 */
function loadSkillFiles(): Record<string, string> {
  // Navigate from src/cli to agent-browser-skill at project root
  const skillDir = path.resolve(__dirname, '../../agent-browser-skill')
  const files: Record<string, string> = {}

  if (!fs.existsSync(skillDir)) {
    return files
  }

  // Recursively load all .md and .sh files
  function walk(dir: string, virtualPrefix: string): void {
    const entries = fs.readdirSync(dir, { withFileTypes: true })

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name)
      const virtualPath = path.posix.join(virtualPrefix, entry.name)

      if (entry.isDirectory()) {
        walk(fullPath, virtualPath)
      } else if (entry.name.endsWith('.md') || entry.name.endsWith('.sh')) {
        files[virtualPath] = fs.readFileSync(fullPath, 'utf-8')
      }
    }
  }

  walk(skillDir, '/docs/agent-browser')
  return files
}

/**
 * Create a configured just-bash environment with:
 * - Agent-browser skill documentation mounted at /docs/agent-browser/
 * - Custom agent-browser command for real browser automation
 */
export function createBashEnv(options: { headless?: boolean } = {}): Bash {
  const files = loadSkillFiles()

  // Add a quick reference file for the agent
  files['/docs/README.md'] = `# Available Documentation

## Browser Automation
- /docs/agent-browser/SKILL.md - Main reference for agent-browser commands
- /docs/agent-browser/references/ - Deep-dive documentation
- /docs/agent-browser/templates/ - Ready-to-use workflow templates

## Quick Start
\`\`\`bash
cat /docs/agent-browser/SKILL.md | head -100  # Read main docs
agent-browser open <url>                       # Navigate to page
agent-browser snapshot -i                      # Get interactive elements
agent-browser click @e1                        # Click element by ref
\`\`\`
`

  // Virtual Bash env (for variable expansion in scripts)
  const env: Record<string, string> = {}
  if (options.headless) {
    env['AGENT_BROWSER_HEADLESS'] = '1'
  }

  const headless = options.headless ?? false
  const headedSession = headless ? undefined : `visitorsim-headed-${Date.now()}`
  if (headedSession) {
    registerHeadedSessionCleanup(headedSession)
  }
  return new Bash({
    files,
    customCommands: [createAgentBrowserCommand(headless, headedSession)],
    cwd: '/home/user',
    env,
  })
}
