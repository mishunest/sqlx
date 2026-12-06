# sqlx

> **Note:** This library was built iteratively with AI using **vibe coding**—designed, refined, and tested step-by-step through natural language prompts as a hands-on learning project.

A lightweight, zero-dependency, single-file TypeScript SQL query string generator built for Deno.

---

## Built With (Learning Stack)
* **AI & Vibe Coding** — Architected and iterated through conversational prompting, incremental feature additions, and live feedback loops.
* **[Deno](https://deno.com)** — Modern JavaScript/TypeScript runtime with built-in test runner, formatter, and type checker.
* **[TypeScript](https://typescriptlang.org)** — Strict static typing for fluent method chaining and safe data shapes.
* **[Fluent Builder Pattern](https://refactoring.guru)** — Object-oriented design pattern used to chain SQL clauses (`.where()`, `.orderBy()`, `.limit()`) step by step.
* **`node:sqlite`** — Built-in SQLite driver used in `main_test.ts` to verify generated SQL queries against a real in-memory database.
* **Zero External Runtime Dependencies** — `main.ts` relies purely on standard TypeScript/JavaScript APIs.

---

## Features
* **Single-File Architecture:** Everything lives in `main.ts` (~8.6 KB raw / ~2.5 KB gzipped)—easy to read, copy, or import anywhere.
* **Fluent CRUD Builder:** Clean, readable syntax for `CREATE TABLE`, `SELECT`, `INSERT`, `UPDATE`, and `DELETE`.
* **Rich Filtering:** Supports `=`, `!=`, `>`, `<`, `>=`, `<=`, `LIKE`, `IN (...)`, `IS NULL`, `IS NOT NULL`, and `AND` / `OR` logic.
* **JSON Support:** Auto-serializes objects/arrays on `INSERT` and `UPDATE`, and queries nested paths via `json_extract()`.
* **Built-In Safety Guardrails:** Blocks accidental table-wide `UPDATE` or `DELETE` queries unless `.unsafe()` is explicitly called.

---

## Quick Example

```typescript
import { sqlx } from "./main.ts";

// 1. Initialize table schema
const initSQL = sqlx.init("users", {
  id: "INTEGER PRIMARY KEY AUTOINCREMENT",
  name: "TEXT NOT NULL",
  role: "TEXT DEFAULT 'user'",
  meta: "TEXT",
  deleted_at: "TEXT",
});

// 2. Insert a record (JSON objects serialize automatically)
const insertSQL = sqlx
  .table("users")
  .insert({ name: "Aarav", role: "admin", meta: { theme: "dark" } })
  .toSQL();
// INSERT INTO users (name, role, meta) VALUES ('Aarav', 'admin', '{"theme":"dark"}');

// 3. Query with NULL checks, JSON extraction, and pagination
const selectSQL = sqlx
  .table("users")
  .select("id", "name", "role")
  .where("deleted_at")
  .isNull()
  .whereJson("meta", "theme")
  .equal("dark")
  .orderBy("id", "DESC")
  .limit(10)
  .offset(0)
  .toSQL();
// SELECT id, name, role FROM users WHERE deleted_at IS NULL AND json_extract(meta, '$.theme') = 'dark' ORDER BY id DESC LIMIT 10 OFFSET 0;
```

---

## Project Structure

```text
sqlx/
├── main.ts        # Core single-file query builder library
├── main_test.ts   # Unit & end-to-end SQLite integration tests
├── doc.md         # Full API reference and examples
├── deno.json      # Package exports, tasks, and publish config
└── README.md      # Project overview
```

---

## Development Commands

Run these built-in Deno tasks from your terminal:

```bash
# Run the example script in watch mode
deno task dev

# Run all unit and in-memory SQLite tests
deno task test

# Type-check source and test files
deno task check

# Format and lint code
deno task fmt
deno task lint
```

---

## Documentation
See **[`doc.md`](./doc.md)** for the complete API guide, comparison operators, JSON helpers, and safety guardrail examples.