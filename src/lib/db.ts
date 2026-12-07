import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

// Banco embutido: um arquivo SQLite em ./data/nexus.db (criado sozinho na primeira execução).
const g = globalThis as unknown as { __nexusDb?: Database.Database };

function open() {
  const dir = path.join(process.cwd(), "data");
  fs.mkdirSync(dir, { recursive: true });
  const db = new Database(process.env.NEXUS_DB || path.join(dir, "nexus.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      pass_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sheets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      data TEXT NOT NULL,
      state TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS members (
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sheet_id INTEGER REFERENCES sheets(id) ON DELETE SET NULL,
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (campaign_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      user_id INTEGER,
      who TEXT NOT NULL,
      scope TEXT NOT NULL,          -- 'all' | 'priv' (jogador <-> mestre) | 'gm' (só o mestre)
      peer INTEGER,                 -- jogador do canal privado
      kind TEXT NOT NULL,           -- 'chat' | 'roll' | 'system'
      text TEXT NOT NULL,
      payload TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_messages_campaign ON messages(campaign_id, id);
    CREATE TABLE IF NOT EXISTS clues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,           -- 'principal' | 'complementar' | 'nota'
      text TEXT NOT NULL,
      by_name TEXT,
      vis TEXT NOT NULL,            -- 'all' | 'gm' (não descoberta) | 'user'
      peer INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS campaign_threats (
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      threat TEXT NOT NULL,
      PRIMARY KEY (campaign_id, threat)
    );
    CREATE TABLE IF NOT EXISTS files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      mime TEXT NOT NULL,
      data BLOB NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS invites (
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pendente',   -- 'pendente' | 'aceitou'
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (campaign_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS library (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      tab TEXT NOT NULL,            -- 'npcs' | 'itens'
      name TEXT NOT NULL,
      meta TEXT NOT NULL DEFAULT '',
      el TEXT,
      vis TEXT NOT NULL DEFAULT 'gm',  -- 'gm' (oculto) | 'all' | 'user'
      peer INTEGER
    );
    CREATE TABLE IF NOT EXISTS vault (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,           -- 'npc' | 'ameaca' | 'item' | 'pista' | 'mapa'
      name TEXT NOT NULL,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_vault_user ON vault(user_id, kind);
  `);
  // colunas que entraram depois da primeira versão
  const cols = (db.prepare("PRAGMA table_info(library)").all() as { name: string }[]).map((c) => c.name);
  if (!cols.includes("img")) db.exec("ALTER TABLE library ADD COLUMN img TEXT");
  if (!cols.includes("notes")) db.exec("ALTER TABLE library ADD COLUMN notes TEXT NOT NULL DEFAULT ''");
  return db;
}

export function db() {
  if (!g.__nexusDb) g.__nexusDb = open();
  return g.__nexusDb;
}
