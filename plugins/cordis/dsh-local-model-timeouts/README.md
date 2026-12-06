# DSH Local Model Stream Timeout

Independent Cordis Client bundle for DSH Web 0.2.2-rc.1. It adds a per-route `streamIdleTimeoutMs` editor to each `llm-pi-ai` provider card on the Models page. The editor uses the public `settings.models.provider-card` slot and the `llm-pi-ai` config form.

## Install

Version 0.1.5 is registered in the current Web Profile through its `.tgz` package. The DSH Web app preset declares the Models provider-card slot, and this bundle injects the Models and settings client packages. The production Web process has not reloaded yet, so active UI rendering remains unverified. After reload, open Models and edit the relevant provider card. The bundle writes only its owned route timeout field through the revision-fenced settings form.

## Behavior

- Writes only `providers/<route>/streamIdleTimeoutMs`, fenced by the settings namespace revision.
- “Restore inherited value” removes only that route override.
- Accepts positive finite values up to DSH's Node timer maximum of 2,147,483,647 ms.
- Displays the effective and inherited value, plus read-only and unconfigured states.
- Provides English and Chinese labels.

`streamIdleTimeoutMs` bounds idle time between chunks. `timeoutMs` is a whole-request deadline. Neither setting can keep Ollama, LM Studio, a provider, proxy, or gateway from closing its own connection sooner. Raising the value can increase how long a stalled request waits.

## Development

Run `pnpm install`, `pnpm run build`, then `pnpm run verify`. The client watcher rebuilds the checked-in Web module. Profile HMR can reload package changes only when the DSH Web development watcher is running in the same checkout. A production Host needs its normal rebuild/reload path.

The package has focused tests for route scoping, revision fencing, inherited-value restoration, and timeout validation. These tests plus bundle reproducibility do not substitute for visual testing in the active browser.
