import { DatabaseSync, backup } from 'node:sqlite';
import { randomBytes, scryptSync, createCipheriv, createDecipheriv } from 'node:crypto';
import { readFile, writeFile, mkdtemp, rm, rename, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
const magic = Buffer.from('NWBACK01'),
  limit = 128 * 1024 * 1024;
const database = (dir: string) => join(dir, 'clinical-preview.sqlite');
function key(password: string, salt: Buffer) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 512)
    throw Error('Senha entre 12 e 512 caracteres');
  return scryptSync(password, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
}
function check(path: string) {
  const db = new DatabaseSync(path);
  try {
    const version = Number(db.prepare('PRAGMA user_version').get()?.user_version);
    if (
      ![7, 8, 9].includes(version) ||
      db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok' ||
      db.prepare('PRAGMA foreign_key_check').all().length
    )
      throw Error('Banco inválido ou versão incompatível');
    db.prepare('SELECT id FROM workspaces LIMIT 1').get();
    db.prepare('SELECT token_hash FROM sessoes LIMIT 1').get();
    db.prepare('SELECT revision FROM clinical_support LIMIT 1').get();
    if (version >= 8) db.prepare('SELECT id FROM patient_attachments LIMIT 1').get();
  } finally {
    db.close();
  }
}
export async function makeClinicalBackup(dir: string, target: string, password: string) {
  const temp = await mkdtemp(join(dir, '.backup-'));
  const db = new DatabaseSync(database(dir), { readOnly: true });
  try {
    const path = join(temp, 'snapshot.sqlite');
    await backup(db, path);
    check(path);
    if ((await stat(path)).size > limit) throw Error('Backup excede 128 MB');
    const raw = await readFile(path),
      salt = randomBytes(16),
      iv = randomBytes(12),
      secret = key(password, salt);
    try {
      const cipher = createCipheriv('aes-256-gcm', secret, iv);
      cipher.setAAD(magic);
      const encrypted = Buffer.concat([cipher.update(raw), cipher.final()]);
      await writeFile(target, Buffer.concat([magic, salt, iv, cipher.getAuthTag(), encrypted]), {
        flag: 'wx',
        mode: 0o600,
      });
    } finally {
      secret.fill(0);
      raw.fill(0);
    }
  } finally {
    db.close();
    await rm(temp, { recursive: true, force: true });
  }
}
/** Caller must close ALL connections and prevent concurrent operations before restore. */
export async function restoreClinicalBackup(
  dir: string,
  source: string,
  password: string,
  ownerEmail?: string,
) {
  if (resolve(source) === resolve(database(dir))) throw Error('Arquivo inválido');
  if ((await stat(source)).size > limit + 52) throw Error('Backup excede limite');
  const raw = await readFile(source);
  if (raw.length < 53 || !raw.subarray(0, 8).equals(magic)) throw Error('Formato inválido');
  const secret = key(password, raw.subarray(8, 24));
  let decoded: Buffer;
  try {
    const cipher = createDecipheriv('aes-256-gcm', secret, raw.subarray(24, 36));
    cipher.setAAD(magic);
    cipher.setAuthTag(raw.subarray(36, 52));
    decoded = Buffer.concat([cipher.update(raw.subarray(52)), cipher.final()]);
  } finally {
    secret.fill(0);
  }
  const temp = await mkdtemp(join(dir, '.restore-'));
  try {
    const path = join(temp, 'snapshot.sqlite');
    await writeFile(path, decoded, { mode: 0o600 });
    check(path);
    const db = new DatabaseSync(path);
    try {
      if (ownerEmail) {
        const users = db.prepare('SELECT email FROM nutricionistas LIMIT 2').all();
        if (users.length !== 1 || users[0].email !== ownerEmail)
          throw Error('Backup incompatível com o e-mail da licença');
      }
      db.exec('UPDATE sessoes SET revogada_em=CURRENT_TIMESTAMP WHERE revogada_em IS NULL;');
    } finally {
      db.close();
    }
    const target = database(dir),
      previous = join(dir, 'clinical-before-restore-' + randomBytes(8).toString('hex') + '.sqlite');
    for (const suffix of ['-wal', '-shm', '-journal']) {
      try {
        await stat(target + suffix);
        throw Error('Feche o banco e faça checkpoint antes de restaurar');
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
      }
    }
    await rename(target, previous);
    try {
      await rename(path, target);
    } catch (e) {
      await rename(previous, target);
      throw e;
    }
    return { previous };
  } finally {
    decoded.fill(0);
    await rm(temp, { recursive: true, force: true });
  }
}
