// main.ts

export type Primitive = string | number | boolean | null;
export type JsonValue = Primitive | JsonValue[] | { [key: string]: JsonValue };
export type RowData = Record<string, JsonValue>;
type QueryMode = "SELECT" | "INSERT" | "UPDATE" | "DELETE";

/**
 * Formats JS values (including JSON objects/arrays) safely into SQL literals
 */
function formatValue(val: JsonValue): string {
  if (val === null) return "NULL";
  switch (typeof val) {
    case "number":
      if (!Number.isFinite(val)) {
        throw new Error("Invalid numeric value: NaN and Infinity are not supported in SQL");
      }
      return `${val}`;
    case "boolean":
      return val ? "1" : "0";
    case "object":
      return `'${JSON.stringify(val).replaceAll("'", "''")}'`;
    default:
      return `'${String(val).replaceAll("'", "''")}'`;
  }
}

export class QueryBuilder {
  private readonly tableName: string;
  private mode: QueryMode = "SELECT";
  private conditions: string[] = [];
  private activeColumn: string | null = null;
  private connector: "AND" | "OR" = "AND";
  private columns: string[] = ["*"];
  private payload: RowData | null = null;
  private orderClause: string | null = null;
  private limitCount: number | null = null;
  private offsetCount: number | null = null;
  private isUnsafe = false;

  constructor(tableName: string) {
    if (!tableName.trim()) {
      throw new Error("Table name cannot be empty");
    }
    this.tableName = tableName;
  }

  /** Bypasses safety guardrails (such as requiring .where() on UPDATE/DELETE) */
  unsafe(): this {
    this.isUnsafe = true;
    return this;
  }

  /** Specify columns to select (defaults to *) */
  select(...columns: string[]): this {
    this.mode = "SELECT";
    if (columns.length > 0) this.columns = columns;
    return this;
  }

  /** Switch query to INSERT INTO (auto-serializes JSON objects/arrays) */
  insert(data: RowData): this {
    this.mode = "INSERT";
    this.payload = data;
    return this;
  }

  /** Switch query to UPDATE SET (auto-serializes JSON objects/arrays) */
  update(data: RowData): this {
    this.mode = "UPDATE";
    this.payload = data;
    return this;
  }

  /** Switch query to DELETE FROM */
  delete(): this {
    this.mode = "DELETE";
    return this;
  }

  private setTarget(column: string, connector: "AND" | "OR"): this {
    if (this.activeColumn && !this.isUnsafe) {
      throw new Error(
        `Incomplete .where("${this.activeColumn}") condition before chaining "${column}"`,
      );
    }
    this.activeColumn = column;
    this.connector = connector;
    return this;
  }

  /** Starts a WHERE condition (joined with AND if previous conditions exist) */
  where(column: string): this {
    return this.setTarget(column, "AND");
  }

  /** Explicit alias for .where(column) joined with AND */
  andWhere(column: string): this {
    return this.setTarget(column, "AND");
  }

  /** Starts a WHERE condition joined with OR */
  orWhere(column: string): this {
    return this.setTarget(column, "OR");
  }

  /** Targets a nested JSON field via SQL json_extract(column, '$.path') */
  whereJson(column: string, path: string, connector: "AND" | "OR" = "AND"): this {
    const cleanPath = path.startsWith("$.") ? path : `$.${path}`;
    return this.setTarget(`json_extract(${column}, '${cleanPath}')`, connector);
  }

  private assertColumn(opName: string): string {
    if (!this.activeColumn) {
      throw new Error(`Call .where(column) before calling ${opName}`);
    }
    return this.activeColumn;
  }

  private commitCondition(expression: string): this {
    this.conditions.push(
      this.conditions.length === 0 ? expression : `${this.connector} ${expression}`,
    );
    this.activeColumn = null;
    this.connector = "AND";
    return this;
  }

  private compare(operator: string, value: Primitive): this {
    const col = this.assertColumn(operator);
    return this.commitCondition(`${col} ${operator} ${formatValue(value)}`);
  }

  equal(value: Primitive): this {
    return value === null ? this.isNull() : this.compare("=", value);
  }

  notEqual(value: Primitive): this {
    return value === null ? this.isNotNull() : this.compare("!=", value);
  }

  isNull(): this {
    return this.commitCondition(`${this.assertColumn(".isNull()")} IS NULL`);
  }

  isNotNull(): this {
    return this.commitCondition(`${this.assertColumn(".isNotNull()")} IS NOT NULL`);
  }

  greaterThan(value: number | string): this {
    return this.compare(">", value);
  }

  lessThan(value: number | string): this {
    return this.compare("<", value);
  }

  greaterThanOrEqual(value: number | string): this {
    return this.compare(">=", value);
  }

  lessThanOrEqual(value: number | string): this {
    return this.compare("<=", value);
  }

  like(pattern: string): this {
    return this.compare("LIKE", pattern);
  }

  in(values: Primitive[]): this {
    const col = this.assertColumn(".in()");
    if (values.length === 0) {
      throw new Error(".in(values) requires at least one value");
    }
    return this.commitCondition(`${col} IN (${values.map(formatValue).join(", ")})`);
  }

  orderBy(column: string, direction: "ASC" | "DESC" = "ASC"): this {
    this.orderClause = `ORDER BY ${column} ${direction}`;
    return this;
  }

  limit(count: number): this {
    if (!Number.isInteger(count) || count < 0) {
      throw new Error(".limit(count) requires a non-negative integer");
    }
    this.limitCount = count;
    return this;
  }

  offset(count: number): this {
    if (!Number.isInteger(count) || count < 0) {
      throw new Error(".offset(count) requires a non-negative integer");
    }
    this.offsetCount = count;
    return this;
  }

  find(): this {
    this.limitCount = 1;
    return this;
  }

  private assertPayload(method: string): [string, JsonValue][] {
    const entries = this.payload ? Object.entries(this.payload) : [];
    if (entries.length === 0) {
      throw new Error(`${method} requires at least one column-value pair`);
    }
    return entries;
  }

  /** Compiles and returns the final SQL string */
  toSQL(): string {
    if (this.activeColumn && !this.isUnsafe) {
      throw new Error(
        `Incomplete .where("${this.activeColumn}") condition: chain a comparison operator before calling .toSQL()`,
      );
    }

    const whereSQL = this.conditions.length > 0 ? ` WHERE ${this.conditions.join(" ")}` : "";

    if (this.mode === "INSERT") {
      const entries = this.assertPayload(".insert(data)");
      const cols: string[] = [];
      const vals: string[] = [];
      for (const [col, val] of entries) {
        cols.push(col);
        vals.push(formatValue(val));
      }
      return `INSERT INTO ${this.tableName} (${cols.join(", ")}) VALUES (${vals.join(", ")});`;
    }

    if (this.mode === "UPDATE") {
      const entries = this.assertPayload(".update(data)");
      if (!whereSQL && !this.isUnsafe) {
        throw new Error(
          `Safety Guardrail: .update() on "${this.tableName}" requires a .where() condition (or call .unsafe() to bypass)`,
        );
      }
      const assignments = entries.map(([col, val]) => `${col} = ${formatValue(val)}`).join(", ");
      return `UPDATE ${this.tableName} SET ${assignments}${whereSQL};`;
    }

    if (this.mode === "DELETE") {
      if (!whereSQL && !this.isUnsafe) {
        throw new Error(
          `Safety Guardrail: .delete() on "${this.tableName}" requires a .where() condition (or call .unsafe() to bypass)`,
        );
      }
      return `DELETE FROM ${this.tableName}${whereSQL};`;
    }

    // SELECT
    const parts = [`SELECT ${this.columns.join(", ")} FROM ${this.tableName}${whereSQL}`];
    if (this.orderClause) parts.push(this.orderClause);
    if (this.limitCount !== null) parts.push(`LIMIT ${this.limitCount}`);
    if (this.offsetCount !== null) parts.push(`OFFSET ${this.offsetCount}`);

    return `${parts.join(" ")};`;
  }
}

export const sqlx = {
  /** Generates a CREATE TABLE IF NOT EXISTS statement */
  init(
    tableName: string,
    columns: Record<string, string> = { id: "INTEGER PRIMARY KEY AUTOINCREMENT" },
  ): string {
    if (!tableName.trim()) {
      throw new Error("Table name cannot be empty");
    }
    const defs = Object.entries(columns)
      .map(([col, type]) => `  ${col} ${type}`)
      .join(",\n");
    return `CREATE TABLE IF NOT EXISTS ${tableName} (\n${defs}\n);`;
  },

  /** Returns a fluent QueryBuilder scoped to the given table */
  table(tableName: string): QueryBuilder {
    return new QueryBuilder(tableName);
  },
};

// You can find documentation for sqlx in ./docs.md
