# Phase 1 architecture

## Applications and ports

| Application              | Port |
| ------------------------ | ---- |
| Storefront (Next.js)     | 3000 |
| ERP (React and Vite)     | 5173 |
| API (NestJS and Express) | 4000 |

## Local services

| Service         | Port | How it runs            |
| --------------- | ---- | ---------------------- |
| PostgreSQL 19   | 5432 | Native Windows service |
| Redis (Memurai) | 6379 | Native Windows service |

Meilisearch is deliberately deferred to Phase 2, where search is actually built. Verification uses separate, disposable PostgreSQL and Redis instances; see the [verification runbook](../runbooks/local-development.md#phase-1-verification).

## Deliberate version pins

| Package                | Pin | Reason                                                                                     |
| ---------------------- | --- | ------------------------------------------------------------------------------------------ |
| prisma, @prisma/client | ^6  | Prisma 7 is ESM-only with required driver adapters, which breaks the NestJS CommonJS build |
| tailwindcss            | ^3  | Tailwind 4 drops the JS config format used by the shared brand preset                      |
| next                   | ^15 | Next 16 removes `next lint`                                                                |
| zod                    | ^3  | Schemas are written against the v3 API                                                     |

TypeScript is pinned in the pnpm workspace catalog because the installed typescript-eslint and ts-jest versions require the JavaScript compiler API. Use the checked-in lockfile for installs instead of resolving `@latest`.

## Authentication

Administrators sign in with email and an Argon2id password, then a TOTP code.
The session is an opaque random identifier stored in Redis under a SHA-256 hash of
itself, referenced by an httpOnly cookie scoped to /v1. Sessions are revocable
immediately on sign out. Customer authentication is a later phase and will use
separate tables, cookies and sessions.

## Rate limiting

There is no global application rate limit. Public endpoints are unrestricted so that
many customers can browse at once. Failed admin logins are counted per email and per
IP address in Redis, so one attacker cannot lock out unrelated users.
