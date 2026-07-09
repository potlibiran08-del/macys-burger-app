import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new Database(path.join(DATA_DIR, 'macys.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS employees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT '',
  hourly_rate REAL NOT NULL DEFAULT 0,
  pin TEXT NOT NULL,
  shift_start TEXT,            -- 'HH:MM' Manila local; NULL = no fixed schedule
  shift_end TEXT,              -- 'HH:MM' Manila local
  active INTEGER NOT NULL DEFAULT 1,
  loyverse_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Time entries are append-only for auditability. Edits insert a replacement
-- row (edited_from_id points at the original) and mark the original voided.
CREATE TABLE IF NOT EXISTS time_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL REFERENCES employees(id),
  type TEXT NOT NULL CHECK (type IN ('IN','OUT')),
  timestamp TEXT NOT NULL,     -- ISO 8601 UTC
  source TEXT NOT NULL DEFAULT 'system' CHECK (source IN ('system','manual')),
  note TEXT NOT NULL DEFAULT '',
  voided INTEGER NOT NULL DEFAULT 0,
  void_note TEXT,
  edited_from_id INTEGER REFERENCES time_entries(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_time_entries_emp_ts ON time_entries(employee_id, timestamp);

CREATE TABLE IF NOT EXISTS inventory_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'pc',
  current_qty REAL NOT NULL DEFAULT 0,
  reorder_threshold REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  loyverse_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES inventory_items(id),
  type TEXT NOT NULL CHECK (type IN ('received','waste','adjustment','sale_deduction')),
  qty REAL NOT NULL,           -- as entered (positive; adjustment may be signed)
  qty_change REAL NOT NULL,    -- signed delta actually applied to current_qty
  employee_id INTEGER REFERENCES employees(id),
  note TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_stock_movements_item ON stock_movements(item_id, timestamp);

-- Phase 2 stretch: recipe/BOM mapping for Loyverse sale deductions.
CREATE TABLE IF NOT EXISTS recipes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  menu_item_name TEXT NOT NULL,
  ingredient_item_id INTEGER NOT NULL REFERENCES inventory_items(id),
  qty_per_unit REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL
);
`);
