# Codex MCP config: Supabase entry

## Problem

Codex fails to load because `mcp_servers.supabase` lacks a required `command` field.

## Decision

Disable the Supabase MCP entry so Codex can start. The current Codex build appears to accept only command-based MCP servers.

## Impact

Supabase MCP tools are not available until the entry is re-added with a supported command or Codex is upgraded.

## Change log

- Commented out `mcp_servers.supabase` in `~/.codex/config.toml`.
