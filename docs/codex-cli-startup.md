# Codex CLI startup: reasoning effort setting

## Problem

Codex fails to start because `model_reasoning_effort` is set to `xhigh`, which is not a valid value.

## Decision

Set `model_reasoning_effort` to `high`, one of the supported options.

## Impact

Codex starts normally, with a high reasoning setting.

## Change log

- Updated `model_reasoning_effort` in `~/.codex/config.toml` from `xhigh` to `high`.
