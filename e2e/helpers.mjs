import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

export const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const frontendDir = path.join(rootDir, 'frontend')
export const backendDir = path.join(rootDir, 'backend')

export function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

export function startNode(args, { cwd, env = {}, label = 'process' }) {
  const child = spawn(process.execPath, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })
  let output = ''
  let exited = false
  child.stdout.on('data', (chunk) => {
    output += chunk.toString()
  })
  child.stderr.on('data', (chunk) => {
    output += chunk.toString()
  })
  child.on('exit', () => {
    exited = true
  })

  return {
    label,
    child,
    get exitCode() {
      return child.exitCode
    },
    output: () => output,
    async stop() {
      if (exited) return
      child.kill()
      await Promise.race([once(child, 'exit'), delay(3000)])
      if (!exited) child.kill('SIGKILL')
    },
  }
}

export async function waitForHttp(url, proc, timeoutMs = 25000) {
  const started = Date.now()
  let lastError = null
  while (Date.now() - started < timeoutMs) {
    if (proc?.exitCode !== undefined && proc.exitCode !== null) {
      throw new Error(`${proc.label} exited early.\n${proc.output()}`)
    }
    try {
      const response = await fetch(url)
      if (response.ok) return
      lastError = new Error(`HTTP ${response.status}`)
    } catch (error) {
      lastError = error
    }
    await delay(200)
  }
  throw new Error(`Timed out waiting for ${url}: ${lastError?.message || 'no response'}\n${proc?.output?.() || ''}`)
}

export function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean)
  const found = candidates.find((candidate) => existsSync(candidate))
  if (!found) throw new Error('Chrome was not found. Set CHROME_PATH to run the browser tests.')
  return found
}

export async function launchBrowser() {
  return chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  })
}

export async function openPage(browser, options = {}) {
  const { viewport = { width: 1280, height: 900 }, ...contextOptions } = options
  const context = await browser.newContext({ viewport, ...contextOptions })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() !== 'error') return
    const text = message.text()
    if (/tile\.openstreetmap\.org|net::ERR_|Failed to load resource/.test(text)) return
    errors.push(`console: ${text}`)
  })
  return { context, page, errors }
}

export async function signInDemo(page, role = 'passenger', driverId) {
  await page.getByLabel('Role', { exact: true }).selectOption(role)
  if (role === 'driver' && driverId) {
    await page.getByLabel('Driver account', { exact: true }).selectOption(driverId)
  }
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('button', { name: 'Sign out', exact: true }).waitFor({ timeout: 12000 })
}

export async function detailValue(page, label) {
  return page.locator('dt', { hasText: label }).first().locator('xpath=following-sibling::dd').first().textContent()
}

export async function waitUntil(predicate, { timeoutMs = 12000, intervalMs = 250, message = 'condition not met' } = {}) {
  const started = Date.now()
  let lastError = null
  while (Date.now() - started < timeoutMs) {
    try {
      if (await predicate()) return
    } catch (error) {
      lastError = error
    }
    await delay(intervalMs)
  }
  throw new Error(`${message}${lastError ? `: ${lastError.message}` : ''}`)
}
