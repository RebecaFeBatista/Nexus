import { createClient } from "@libsql/client";

const url = process.env.TURSO_DATABASE_URL;
if (!url) {
  if (process.env.NODE_ENV === "production") throw new Error("TURSO_DATABASE_URL é obrigatória em produção.");
  process.env.TURSO_DATABASE_URL = "file:./data/nexus.db";
}

const { SCHEMA } = await import("../src/lib/schema.ts");
const client = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});

await client.execute("PRAGMA foreign_keys = ON");
for (const sql of SCHEMA) await client.execute(sql);

const library = await client.execute("PRAGMA table_info(library)");
if (!library.rows.some((row) => String(row.name) === "img")) await client.execute("ALTER TABLE library ADD COLUMN img TEXT");
if (!library.rows.some((row) => String(row.name) === "notes")) await client.execute("ALTER TABLE library ADD COLUMN notes TEXT NOT NULL DEFAULT ''");
const campaigns = await client.execute("PRAGMA table_info(campaigns)");
if (!campaigns.rows.some((row) => String(row.name) === "rev")) await client.execute("ALTER TABLE campaigns ADD COLUMN rev INTEGER NOT NULL DEFAULT 0");
const users = await client.execute("PRAGMA table_info(users)");
if (!users.rows.some((row) => String(row.name) === "avatar")) await client.execute("ALTER TABLE users ADD COLUMN avatar TEXT");
await client.close();

console.log(`schema ok (${SCHEMA.length} comandos)`);
