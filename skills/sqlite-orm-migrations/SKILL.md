---
name: sqlite-orm-migrations
description: Design, optimize, and safely migrate SQLite, Redis, and TypeScript ORM (Prisma/Drizzle) schemas with WAL mode, transactions, and zero-loss migration checks.
---

# SQLite, Redis & ORM Migrations

Use this skill for embedded databases (especially DSH plugins and mobile/desktop apps), caching, and schema evolution.

## SQLite Best Practices
- Enable `PRAGMA journal_mode = WAL;`, `PRAGMA foreign_keys = ON;`, and `PRAGMA busy_timeout = 5000;` on connection init.
- Wrap multi-step writes in explicit transactions (`BEGIN IMMEDIATE`).
- Keep schema migrations idempotent and versioned (`user_version` or migration table); never drop/recreate tables with user data without backup.

## ORM (Prisma / Drizzle) & Redis
- Inspect generated SQL before applying migrations; guard against destructive column drops or non-null additions without defaults.
- For Redis: always set explicit key prefixes, TTLs for cache keys, and avoid `KEYS *` in production (use `SCAN`).
