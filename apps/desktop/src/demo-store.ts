import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
export type Draft = string[][];
function validate(value: unknown): Draft {
  if (
    !Array.isArray(value) ||
    value.length !== 6 ||
    !value.every(
      (row) =>
        Array.isArray(row) && row.length === 6 && row.every((v) => typeof v === 'string' && v.length <= 1000),
    )
  )
    throw new Error('Rascunho inválido');
  return value as Draft;
}
export function openDemoStore(dir: string) {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'preview.sqlite'),
    backupPath = join(dir, 'preview-backup.sqlite'),
    staging = join(dir, 'preview-backup.tmp.sqlite');
  const db = new DatabaseSync(path);
  db.exec(
    'PRAGMA journal_mode=DELETE; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS preview_draft(id INTEGER PRIMARY KEY CHECK(id=1),payload TEXT NOT NULL CHECK(json_valid(payload)));',
  );
  function load(): Draft | null {
    const row = db.prepare('SELECT payload FROM preview_draft WHERE id=1').get();
    return row ? validate(JSON.parse(String(row.payload))) : null;
  }
  function save(value: unknown) {
    const payload = JSON.stringify(validate(value));
    db.prepare(
      'INSERT INTO preview_draft(id,payload) VALUES (1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload',
    ).run(payload);
  }
  function backup() {
    rmSync(staging, { force: true });
    try {
      db.prepare('VACUUM INTO ?').run(staging);
      renameSync(staging, backupPath);
    } finally {
      rmSync(staging, { force: true });
    }
  }
  function restore() {
    if (!existsSync(backupPath)) throw new Error('Nenhum backup disponível');
    const snapshot = new DatabaseSync(backupPath, { readOnly: true });
    let draft: Draft | null;
    try {
      if (snapshot.prepare('PRAGMA quick_check').get()?.quick_check !== 'ok')
        throw new Error('Backup inválido');
      const row = snapshot.prepare('SELECT payload FROM preview_draft WHERE id=1').get();
      draft = row ? validate(JSON.parse(String(row.payload))) : null;
    } finally {
      snapshot.close();
    }
    db.exec('BEGIN IMMEDIATE');
    try {
      if (draft) save(draft);
      else db.exec('DELETE FROM preview_draft');
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return { load, save, backup, restore, close: () => db.close() };
}
