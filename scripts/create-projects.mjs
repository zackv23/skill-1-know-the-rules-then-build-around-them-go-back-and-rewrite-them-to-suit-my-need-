#!/usr/bin/env node
// Create one or more claude.ai Projects by clicking through the site in a real
// browser window on your own computer, the same way you would by hand.
//
//   node scripts/create-projects.mjs "project b" "project c"
//
// First run: a browser window opens on claude.ai. Log in there. The login is
// kept in a local browser profile (~/.skill1-claude-profile), so later runs
// skip this step. Nothing about your login leaves your computer.
//
// Options (env vars):
//   SKILL1_PROFILE   folder for the saved browser profile
//   SKILL1_BASE_URL  site to drive (default https://claude.ai), used for testing
//   SKILL1_HEADLESS  "1" to hide the window (only after you've logged in once)
//   SKILL1_ALLOW_DUPLICATES  "1" to create a project even if the name exists
//   SKILL1_STORAGE_STATE     path to a saved login (from scripts/save-login.mjs).
//                            Cloud mode: no window, no waiting for a login. Used
//                            by the GitHub Actions workflow.

import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = (process.env.SKILL1_BASE_URL || 'https://claude.ai').replace(/\/$/, '');
const PROFILE = process.env.SKILL1_PROFILE || path.join(os.homedir(), '.skill1-claude-profile');
const STORAGE_STATE = process.env.SKILL1_STORAGE_STATE || '';
const HEADLESS = process.env.SKILL1_HEADLESS === '1' || Boolean(STORAGE_STATE);
const ALLOW_DUPES = process.env.SKILL1_ALLOW_DUPLICATES === '1';
const LOGIN_WAIT_MS = 5 * 60 * 1000;
const RUNS_DIR = path.resolve('runs');

const names = [...new Set(process.argv.slice(2).map((s) => s.trim()).filter(Boolean))];
if (names.length === 0) {
  console.error('Usage: node scripts/create-projects.mjs "project b" ["project c" ...]');
  process.exit(2);
}

const log = (msg) => console.log(`[skill1] ${msg}`);

async function launch() {
  if (STORAGE_STATE) {
    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ storageState: STORAGE_STATE });
    context.on('close', () => browser.close().catch(() => {}));
    return context;
  }
  const opts = { headless: HEADLESS, viewport: null };
  // Prefer the real Chrome if it's installed; fall back to Playwright's Chromium.
  try {
    return await chromium.launchPersistentContext(PROFILE, { ...opts, channel: 'chrome' });
  } catch {
    return await chromium.launchPersistentContext(PROFILE, opts);
  }
}

const onLoginPage = (url) => /\/(login|signup|magic-link|auth)/i.test(new URL(url).pathname);

async function ensureLoggedIn(page) {
  await page.goto(`${BASE}/projects`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  if (!onLoginPage(page.url())) return;
  if (STORAGE_STATE) {
    throw new Error('LOGIN_EXPIRED: the stored claude.ai login no longer works. Run scripts/save-login.mjs again and update the CLAUDE_LOGIN secret.');
  }
  log('Please log in to claude.ai in the browser window that just opened. Waiting up to 5 minutes...');
  await page.waitForURL((u) => !onLoginPage(u.toString()), { timeout: LOGIN_WAIT_MS });
  await page.goto(`${BASE}/projects`, { waitUntil: 'domcontentloaded' });
  log('Logged in.');
}

async function projectExists(page, name) {
  await page.goto(`${BASE}/projects`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  return (await page.getByText(name, { exact: true }).count()) > 0;
}

async function openCreateForm(page) {
  // Try the direct URL first, then fall back to clicking the button on /projects.
  await page.goto(`${BASE}/projects/create`, { waitUntil: 'domcontentloaded' });
  const nameBox = nameField(page);
  if (await nameBox.isVisible({ timeout: 8000 }).catch(() => false)) return nameBox;

  await page.goto(`${BASE}/projects`, { waitUntil: 'domcontentloaded' });
  const newBtn = page
    .getByRole('button', { name: /new project|create project/i })
    .or(page.getByRole('link', { name: /new project|create project/i }))
    .first();
  await newBtn.click({ timeout: 20000 });
  await nameBox.waitFor({ state: 'visible', timeout: 20000 });
  return nameBox;
}

function nameField(page) {
  return page
    .getByPlaceholder(/name/i)
    .or(page.getByLabel(/name/i))
    .first();
}

async function createProject(page, name) {
  const nameBox = await openCreateForm(page);
  await nameBox.fill(name);
  const submit = page.getByRole('button', { name: /^\s*create( project)?\s*$/i }).first();
  await submit.click({ timeout: 15000 });
  // A new project opens at /project/<id>.
  await page.waitForURL(/\/project\/[^/]+/, { timeout: 30000 });
  return page.url();
}

async function snapshot(page, label) {
  try {
    fs.mkdirSync(RUNS_DIR, { recursive: true });
    const file = path.join(RUNS_DIR, `${new Date().toISOString().replace(/[:.]/g, '-')}-${label}.png`);
    await page.screenshot({ path: file, fullPage: true });
    return file;
  } catch {
    return null;
  }
}

const results = [];
const context = await launch();
const page = context.pages()[0] ?? (await context.newPage());

try {
  try {
    await ensureLoggedIn(page);
  } catch (err) {
    log(`FAILED   ${err.message.split('\n')[0]}`);
    console.log(`SKILL1_RESULT ${JSON.stringify(names.map((name) => ({ name, status: 'failed', error: 'not logged in' })))}`);
    await context.close();
    process.exit(1);
  }
  for (const name of names) {
    try {
      if (!ALLOW_DUPES && (await projectExists(page, name))) {
        log(`SKIPPED  "${name}" (a project with this name already exists)`);
        results.push({ name, status: 'skipped', reason: 'already exists' });
        continue;
      }
      const url = await createProject(page, name);
      const verified = await projectExists(page, name);
      log(`${verified ? 'CREATED ' : 'UNSURE  '} "${name}" -> ${url}`);
      results.push({ name, status: verified ? 'created' : 'created-unverified', url });
    } catch (err) {
      const shot = await snapshot(page, name.replace(/[^\w-]+/g, '_'));
      log(`FAILED   "${name}": ${err.message.split('\n')[0]}${shot ? ` (screenshot: ${shot})` : ''}`);
      results.push({ name, status: 'failed', error: err.message.split('\n')[0], screenshot: shot });
    }
  }
} finally {
  await context.close();
}

console.log(`SKILL1_RESULT ${JSON.stringify(results)}`);
process.exit(results.some((r) => r.status === 'failed') ? 1 : 0);
