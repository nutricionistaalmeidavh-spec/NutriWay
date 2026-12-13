import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { openSqlite } from './sqlite.ts';
const migrationNames = [
  '0001_init.sql',
  '0002_clinical.sql',
  '0003_finalization.sql',
  '0004_nutrition.sql',
  '0005_planning.sql',
  '0006_support.sql',
  '0007_replica.sql',
  '0008_attachments.sql',
  '0009_lists.sql',
];
export function openClinicalStore(directory: string) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  if (process.platform !== 'win32') chmodSync(directory, 0o700);
  const path = join(directory, 'clinical-preview.sqlite');
  const db = new DatabaseSync(path);
  try {
    if (process.platform !== 'win32') chmodSync(path, 0o600);
    db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
    const version = Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0);
    if (!Number.isInteger(version) || version < 0 || version > migrationNames.length)
      throw new Error('Versão local incompatível');
    for (let i = version; i < migrationNames.length; i++) {
      const sql = readFileSync(new URL('../../api/migrations/' + migrationNames[i], import.meta.url), 'utf8');
      db.exec('BEGIN IMMEDIATE');
      try {
        db.exec(sql);
        db.exec('PRAGMA user_version=' + String(i + 1));
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    }
  } finally {
    db.close();
  }
  return openSqlite(path);
}
