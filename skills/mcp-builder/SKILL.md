---
name: mcp-builder
description: Design, build, test, and register Model Context Protocol (MCP) servers (stdio or Streamable HTTP) with strict JSON schemas, error handling, and DSH profile integration.
---

# MCP Server Builder

Use this skill when creating a new MCP server or wrapping an external API/CLI/SaaS (e.g., Feishu, DingTalk, Notion, local DB) for DSH.

## Design Rules
1. **Transport**: Prefer `stdio` for local tools/CLIs; use Streamable HTTP with bearer auth and reconnect handling for remote services.
2. **Tool Granularity**: Expose task-oriented tools with clear verbs (`search_issues`, `create_record`), not raw 1:1 REST dumps.
3. **Schema & Output**:
   - Define strict `inputSchema` with `additionalProperties: false` and concise parameter descriptions.
   - Return structured JSON + concise human summary; bound output size to avoid context bloat.
   - Distinguish retryable upstream errors (429/502/503) from permanent validation errors (400/401/404).
4. **Verification**:
   - Test `initialize` -> `tools/list` -> real `tools/call` over JSON-RPC before registering.
   - Register in DSH via Cordis `@deepseek-ai/dsh-mcp-client` or the Connectors tab (never expose secrets in `cordis.patch.yml`; store tokens in credentials/env).
