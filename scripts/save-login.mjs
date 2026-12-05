#!/usr/bin/env node
// One-time: save your claude.ai login so the cloud workflow can use it.
//
//   node scripts/save-login.mjs
//
// A browser window opens on claude.ai. Log in. When the Projects page shows,
// the login is saved to claude-login.json (git-ignored). Then store it as an
// encrypted GitHub secret and delete the file:
//
//   gh secret set CLAUDE_LOGIN < claude-login.json && rm claude-login.json
//
// Anyone with this file can use your claude.ai account. Never commit or share it.

import { chromium } from 'playwright';

const OUT = process.argv[2] || 'claude-login.json';
const onLoginPage = (u) => /\/(login|signup|magic-link|auth)/i.test(new URL(u).pathname);

const browser = await chromium.launch({ headless: false });
const context = await browser.newContext();
const page = await context.newPage();
await page.goto('https://claude.ai/projects');
console.log('[skill1] Log in to claude.ai in the window that opened. Waiting up to 5 minutes...');
await page.waitForURL((u) => !onLoginPage(u.toString()) && /claude\.ai/.test(u.host), { timeout: 5 * 60 * 1000 });
await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
await context.storageState({ path: OUT });
await browser.close();
console.log(`[skill1] Saved login to ${OUT}. Now run:\n  gh secret set CLAUDE_LOGIN < ${OUT} && rm ${OUT}`);
