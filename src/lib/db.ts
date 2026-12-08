import { createClient, type Client, type InValue } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";
import { SCHEMA } from "./schema";

const g = globalThis as unknown as { __nexusDb?: Client; __nexusSchema?: Promise<void> };

function open(): Client {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) {
    if (process.env.NODE_ENV === "production") throw new Error("TURSO_DATABASE_URL é obrigatória em produção.");
    const dir = path.join(process.cwd(), "data");
    fs.mkdirSync(dir, { recursive: true });
    return createClient({ url: "file:" + path.join(dir, "nexus.db") });
  }
  return createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
}

async function ensureSchema(client: Client) {
  await client.execute("PRAGMA foreign_keys = ON");
  for (const sql of SCHEMA) await client.execute(sql);
  const library = await client.execute("PRAGMA table_info(library)");
  const libraryCols = new Set(library.rows.map((row) => String(row.name)));
  if (!libraryCols.has("img")) await client.execute("ALTER TABLE library ADD COLUMN img TEXT");
  if (!libraryCols.has("notes")) await client.execute("ALTER TABLE library ADD COLUMN notes TEXT NOT NULL DEFAULT ''");
  const users = await client.execute("PRAGMA table_info(users)");
  if (!users.rows.some((row) => String(row.name) === "avatar")) await client.execute("ALTER TABLE users ADD COLUMN avatar TEXT");
  const campaigns = await client.execute("PRAGMA table_info(campaigns)");
  if (!campaigns.rows.some((row) => String(row.name) === "rev")) await client.execute("ALTER TABLE campaigns ADD COLUMN rev INTEGER NOT NULL DEFAULT 0");
}

function client(): Client {
  if (!g.__nexusDb) g.__nexusDb = open();
  return g.__nexusDb;
}

async function ensureDevelopmentSchema() {
  if (process.env.NODE_ENV !== "production") {
    if (!g.__nexusSchema) g.__nexusSchema = ensureSchema(client());
    await g.__nexusSchema;
  }
}

export async function all<T>(sql: string, ...args: unknown[]): Promise<T[]> {
  await ensureDevelopmentSchema();
  const result = await client().execute({ sql, args: args as InValue[] });
  return result.rows.map((row) => Object.assign({}, row)) as unknown as T[];
}

export async function get<T>(sql: string, ...args: unknown[]): Promise<T | undefined> {
  await ensureDevelopmentSchema();
  const result = await client().execute({ sql, args: args as InValue[] });
  const row = result.rows[0];
  return row ? Object.assign({}, row) as unknown as T : undefined;
}

export async function run(sql: string, ...args: unknown[]): Promise<{ changes: number; lastId: number }> {
  await ensureDevelopmentSchema();
  const result = await client().execute({ sql, args: args as InValue[] });
  return { changes: Number(result.rowsAffected), lastId: result.lastInsertRowid == null ? 0 : Number(result.lastInsertRowid) };
}

export async function batch(stmts: { sql: string; args?: unknown[] }[]): Promise<void> {
  await ensureDevelopmentSchema();
  await client().batch(stmts.map((s) => ({ sql: s.sql, args: (s.args ?? []) as InValue[] })), "write");
}
