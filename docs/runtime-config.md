# Runtime configuration

## Environment variables

- PORT: numeric port; defaults to 3000. If set to a non-number, the server stops with a clear error.
- HOST: hostname or IP; defaults to localhost.

## Rationale

We validate PORT early so the server fails fast instead of crashing later.
