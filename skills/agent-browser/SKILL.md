---
name: agent-browser
description: Operate real browsers reliably for multi-step web tasks, form submission, auth flows, and DOM verification using Playwright, Scrapling stealth browser, or Chrome DevTools.
---

# Agent Browser Automation

Use this skill when an agent needs to interact with live web pages (click, type, navigate, handle SPA state, capture network/console) rather than static HTTP fetching.

## Tool Selection
1. **Stealth / Anti-bot / Scraping**: Use `mcp__scrapling__browser_open` / `browser_fetch` / `browser_actions` / `browser_evaluate`.
2. **App QA / Local Dev Server**: Use Playwright (`playwright-core` / `@playwright/test`) with explicit headless mode, `page.on('console')`, and `page.on('pageerror')` listeners.
3. **Mobile Device UI**: Use `mcp__phone__*` (`screen` -> `tap` / `type` / `open`).

## Execution Discipline
- Always wait for concrete DOM locators or network idle; never rely on blind fixed sleeps.
- Capture console errors, failed 4xx/5xx network requests, and screenshots on failure.
- Never type real passwords/2FA/payment credentials automatically; use `handoff` or user-provided session state.
- Clean up browser contexts and temporary user-data directories on exit.
