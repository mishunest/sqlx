import { assertEquals } from "@std/assert";
import { sqlx } from "./main.ts";

Deno.test("NULL checks work via isNull, isNotNull, and equal(null)", () => {
  const sql = sqlx
    .table("users")
    .where("deleted_at")
    .isNull()
    .andWhere("verified_at")
    .isNotNull()
    .andWhere("ban_reason")
    .equal(null)
    .toSQL();

  assertEquals(
    sql,
    "SELECT * FROM users WHERE deleted_at IS NULL AND verified_at IS NOT NULL AND ban_reason IS NULL;",
  );
});

Deno.test("AND and OR operators combine conditions properly", () => {
  const sql = sqlx
    .table("tickets")
    .where("status")
    .equal("open")
    .orWhere("priority")
    .equal("urgent")
    .andWhere("archived")
    .equal(false)
    .toSQL();

  assertEquals(
    sql,
    "SELECT * FROM tickets WHERE status = 'open' OR priority = 'urgent' AND archived = 0;",
  );
});

Deno.test("JSON insert and whereJson extract paths cleanly", () => {
  const insertSql = sqlx
    .table("profiles")
    .insert({ user_id: 1, settings: { lang: "en", beta: true } })
    .toSQL();

  assertEquals(
    insertSql,
    `INSERT INTO profiles (user_id, settings) VALUES (1, '{"lang":"en","beta":true}');`,
  );

  const selectSql = sqlx
    .table("profiles")
    .whereJson("settings", "lang")
    .equal("en")
    .toSQL();

  assertEquals(
    selectSql,
    "SELECT * FROM profiles WHERE json_extract(settings, '$.lang') = 'en';",
  );
});
