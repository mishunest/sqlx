# `sqlx` Documentation

`sqlx` is a lightweight, zero-dependency, single-file TypeScript SQL query string generator built for Deno. It provides a fluent, chainable API to construct safe SQL statements without managing database connections or drivers.

---

## Table of Contents

1. [Quick Start](#quick-start)
2. [Flexible Chaining Order](#flexible-chaining-order)
3. [Schema Initialization (`sqlx.init`)](#schema-initialization-sqlxinit)
4. [CRUD Operations](#crud-operations)
5. [Filtering & Logical Operators](#filtering--logical-operators)
6. [Comparison Operators](#comparison-operators)
7. [JSON Helpers](#json-helpers)
8. [Sorting & Pagination](#sorting--pagination)
9. [Safety Guardrails & `.unsafe()`](#safety-guardrails--unsafe)
10. [Using with SQLite (`node:sqlite`)](#using-with-sqlite-nodesqlite)

---

## Quick Start

Import `sqlx` from `main.ts` and chain methods ending with `.toSQL()`:

```typescript
import { sqlx } from "./main.ts";

const query = sqlx
  .table("users")
  .select("id", "name", "email")
  .where("active")
  .equal(true)
  .orderBy("name", "ASC")
  .limit(10)
  .toSQL();

console.log(query);
// SELECT id, name, email FROM users WHERE active = 1 ORDER BY name ASC LIMIT 10;
```

---

## Flexible Chaining Order

If you are new to SQL, you do **not** need to memorize the strict clause order that raw SQL requires (`SELECT` -> `FROM` -> `WHERE` -> `ORDER BY` -> `LIMIT`). `sqlx` collects your options and automatically arranges them into valid SQL when `.toSQL()` is called.

All of the chains below produce the **exact same SQL query**:

```typescript
// Standard SQL order
sqlx
  .table("users")
  .select("id", "name")
  .where("active")
  .equal(true)
  .orderBy("name", "ASC")
  .limit(10)
  .toSQL();

// Reversed / natural thought order
sqlx
  .table("users")
  .limit(10)
  .where("active")
  .equal(true)
  .orderBy("name", "ASC")
  .select("id", "name")
  .toSQL();

// Both output:
// SELECT id, name FROM users WHERE active = 1 ORDER BY name ASC LIMIT 10;
```

> **Only one rule to keep in mind:** Always place a comparison operator (like `.equal()`, `.greaterThan()`, or `.isNull()`) immediately after its `.where("column")` call so `sqlx` knows which column you are filtering.

---

## Schema Initialization (`sqlx.init`)

Generates a `CREATE TABLE IF NOT EXISTS` SQL statement from a column definition map.

```typescript
const createTableSQL = sqlx.init("users", {
  id: "INTEGER PRIMARY KEY AUTOINCREMENT",
  name: "TEXT NOT NULL",
  role: "TEXT DEFAULT 'user'",
  meta: "TEXT",
  deleted_at: "TEXT",
});
```

**Output:**

```sql
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  role TEXT DEFAULT 'user',
  meta TEXT,
  deleted_at TEXT
);
```

_If no column map is passed, `sqlx.init("table_name")` defaults to `{ id: "INTEGER PRIMARY KEY AUTOINCREMENT" }`._

---

## CRUD Operations

Start any query with `sqlx.table("table_name")` and finish with `.toSQL()`.

### 1. `SELECT`

Selects all columns (`*`) by default, or pass specific column names to `.select(...)`:

```typescript
// Select all columns
sqlx.table("users").toSQL();
// SELECT * FROM users;

// Select specific columns
sqlx.table("users").select("id", "name").toSQL();
// SELECT id, name FROM users;
```

### 2. `INSERT`

Inserts a single record from a key-value object. Strings are escaped, booleans convert to `1`/`0`, `null` converts to `NULL`, and objects/arrays are automatically serialized with `JSON.stringify()`.

```typescript
sqlx
  .table("users")
  .insert({ name: "Aarav", active: true, meta: { theme: "dark" } })
  .toSQL();
// INSERT INTO users (name, active, meta) VALUES ('Aarav', 1, '{"theme":"dark"}');
```

### 3. `UPDATE`

Updates matching rows with a key-value object. **Requires a `.where()` condition unless `.unsafe()` is called.**

```typescript
sqlx.table("users").update({ role: "admin" }).where("id").equal(1).toSQL();
// UPDATE users SET role = 'admin' WHERE id = 1;
```

### 4. `DELETE`

Deletes matching rows. **Requires a `.where()` condition unless `.unsafe()` is called.**

```typescript
sqlx.table("users").delete().where("id").equal(1).toSQL();
// DELETE FROM users WHERE id = 1;
```

---

## Filtering & Logical Operators

Chain conditions using `.where()`, `.andWhere()`, and `.orWhere()`:

| Method           | Description                                                                   |
| :--------------- | :---------------------------------------------------------------------------- |
| `.where(col)`    | Starts a `WHERE` clause (joins with `AND` if chained after another condition) |
| `.andWhere(col)` | Explicit alias for `.where(col)` joined with `AND`                            |
| `.orWhere(col)`  | Starts a condition joined with `OR`                                           |

**Example:**

```typescript
sqlx
  .table("tickets")
  .where("status")
  .equal("open")
  .orWhere("priority")
  .equal("urgent")
  .andWhere("archived")
  .equal(false)
  .toSQL();
// SELECT * FROM tickets WHERE status = 'open' OR priority = 'urgent' AND archived = 0;
```

---

## Comparison Operators

Every `.where()`, `.andWhere()`, `.orWhere()`, or `.whereJson()` call must be followed by one of the comparison operators below:

| Method                     | SQL Output                                  | Example                                    |
| :------------------------- | :------------------------------------------ | :----------------------------------------- |
| `.equal(val)`              | `col = val` _(or `IS NULL` if `null`)_      | `.where("id").equal(5)`                    |
| `.notEqual(val)`           | `col != val` _(or `IS NOT NULL` if `null`)_ | `.where("role").notEqual("guest")`         |
| `.isNull()`                | `col IS NULL`                               | `.where("deleted_at").isNull()`            |
| `.isNotNull()`             | `col IS NOT NULL`                           | `.where("verified_at").isNotNull()`        |
| `.greaterThan(val)`        | `col > val`                                 | `.where("age").greaterThan(18)`            |
| `.lessThan(val)`           | `col < val`                                 | `.where("price").lessThan(100)`            |
| `.greaterThanOrEqual(val)` | `col >= val`                                | `.where("score").greaterThanOrEqual(50)`   |
| `.lessThanOrEqual(val)`    | `col <= val`                                | `.where("stock").lessThanOrEqual(10)`      |
| `.like(pattern)`           | `col LIKE 'pattern'`                        | `.where("email").like("%@gmail.com")`      |
| `.in([...values])`         | `col IN (...)`                              | `.where("status").in(["paid", "shipped"])` |

---

## JSON Helpers

### Automatic JSON Serialization

Any plain object or array passed to `.insert()` or `.update()` is automatically stringified and escaped:

```typescript
sqlx
  .table("profiles")
  .insert({ user_id: 7, settings: { notifications: true, lang: "en" } })
  .toSQL();
// INSERT INTO profiles (user_id, settings) VALUES (7, '{"notifications":true,"lang":"en"}');
```

### Querying JSON Paths (`.whereJson`)

Filter rows by nested JSON properties using SQLite's `json_extract(column, '$.path')` function:

```typescript
sqlx.table("profiles").whereJson("settings", "lang").equal("en").toSQL();
// SELECT * FROM profiles WHERE json_extract(settings, '\$.lang') = 'en';
```

You can also pass `"OR"` as the third argument to `.whereJson(column, path, "OR")`.

---

## Sorting & Pagination

| Method               | Description                         | Example                          |
| :------------------- | :---------------------------------- | :------------------------------- |
| `.orderBy(col, dir)` | Sorts by `ASC` (default) or `DESC`  | `.orderBy("created_at", "DESC")` |
| `.limit(count)`      | Caps the number of rows returned    | `.limit(20)`                     |
| `.offset(count)`     | Skips `count` rows (for pagination) | `.offset(40)`                    |
| `.find()`            | Shorthand for `.limit(1)`           | `.where("id").equal(1).find()`   |

**Pagination Example (Page 3, 20 items per page):**

```typescript
sqlx.table("posts").orderBy("created_at", "DESC").limit(20).offset(40).toSQL();
// SELECT * FROM posts ORDER BY created_at DESC LIMIT 20 OFFSET 40;
```

---

## Safety Guardrails & `.unsafe()`

By default, `sqlx` protects against common mistakes by throwing descriptive `Error` exceptions:

- **Unfiltered Mutations:** Calling `.update()` or `.delete()` without a `.where()` condition throws an error to prevent accidental full-table overwrites or deletions.
- **Incomplete Conditions:** Calling `.where("col")` without chaining an operator before `.toSQL()` throws an error.
- **Invalid Numbers:** Passing `NaN` or `Infinity` throws an error.

### Bypassing Guardrails with `.unsafe()`

When you intentionally want to run a table-wide `UPDATE` or `DELETE`, call `.unsafe()` anywhere in the chain:

```typescript
// Delete every row in the sessions table
sqlx.table("sessions").unsafe().delete().toSQL();
// DELETE FROM sessions;

// Reset a column across all rows
sqlx.table("users").unsafe().update({ online: false }).toSQL();
// UPDATE users SET online = 0;
```

---

## Using with SQLite (`node:sqlite`)

Because `sqlx` generates standard SQL strings, it pairs directly with Deno's built-in `node:sqlite` module:

```typescript
import { DatabaseSync } from "node:sqlite";
import { sqlx } from "./main.ts";

const db = new DatabaseSync(":memory:");

db.exec(sqlx.init("tasks", { id: "INTEGER PRIMARY KEY", title: "TEXT", done: "INTEGER" }));
db.exec(sqlx.table("tasks").insert({ title: "Ship sqlx docs", done: 1 }).toSQL());

const selectSQL = sqlx.table("tasks").where("done").equal(1).toSQL();
const completedTasks = db.prepare(selectSQL).all();

console.log(completedTasks);
db.close();
```
