import { DatabaseSync } from "node:sqlite";
import { mkdirSync, dirname as pathDirname } from "node:fs";
import { dirname } from "node:path";

export type DB = DatabaseSync;

/**
 * Open (or create) the SQLite database at dbPath.
 * Creates tables on first run — no migration files needed.
 */
export function createDb(dbPath: string): DatabaseSync {
  // Ensure the parent directory exists (e.g. userData folder on first launch)
  mkdirSync(dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);

  // Performance and reliability settings
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA synchronous = NORMAL");

  // Bootstrap schema — idempotent, safe to run on every launch
  db.exec(`
    CREATE TABLE IF NOT EXISTS templates (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      name             TEXT    NOT NULL,
      background_image TEXT,
      fields           TEXT    NOT NULL DEFAULT '[]',
      total_generated  INTEGER NOT NULL DEFAULT 0,
      created_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
      updated_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      template_id      INTEGER NOT NULL,
      template_name    TEXT    NOT NULL,
      status           TEXT    NOT NULL DEFAULT 'completed',
      recipient_count  INTEGER NOT NULL DEFAULT 0,
      failed_count     INTEGER NOT NULL DEFAULT 0,
      error_log        TEXT,
      created_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
    );
  `);

  return db;
}
