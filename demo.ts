import { DatabaseSync } from "node:sqlite";
import { sqlx } from "./main.ts";

// Creates a real SQLite file on disk (or use ":memory:" for RAM-only)
const db = new DatabaseSync("test.db");

// 1. Create table using sqlx
db.exec(
  sqlx.init("notes", {
    id: "INTEGER PRIMARY KEY AUTOINCREMENT",
    title: "TEXT NOT NULL",
    content: "TEXT",
  }),
);

// 2. Insert a row using sqlx
db.exec(
  sqlx
    .table("notes")
    .insert({ title: "First Vibe Coded Query", content: "My First Note Content" })
    .toSQL(),
);

// 3. Read rows back using sqlx
const query = sqlx.table("notes").select("id", "title", "content").toSQL();
const rows = db.prepare(query).all();

console.log("Rows from SQLite:", rows);

db.close();
