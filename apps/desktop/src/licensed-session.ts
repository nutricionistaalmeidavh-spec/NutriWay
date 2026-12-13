import { createHash, randomBytes } from 'node:crypto';
import { statement as s, type SqlPort } from '../../../packages/shared/src/contracts.ts';
import { createClinicalBridge } from './clinical-bridge.ts';
// Only invoked by the main process after confirming the license for this isolated database.
export async function licensedSession(db: SqlPort, email: string) {
  const accounts = await db.all<{ id: string; email: string }>(
    s('SELECT id,email FROM nutricionistas LIMIT 2'),
  );
  if (!accounts.length) {
    const bridge = createClinicalBridge(db);
    const result = await bridge('/register', 'POST', {
      email,
      name: 'NutriWay',
      password: randomBytes(32).toString('hex'),
    });
    if (result.status !== 201) throw Error('Falha ao iniciar o consultório licenciado');
    return bridge;
  }
  if (accounts.length !== 1 || accounts[0].email !== email)
    throw Error('Banco incompatível com o e-mail licenciado');
  const token = randomBytes(32).toString('hex');
  await db.batch([
    s('DELETE FROM sessoes WHERE nutricionista_id=?', accounts[0].id),
    s(
      'INSERT INTO sessoes(token_hash,nutricionista_id,expira_em) VALUES(?,?,?)',
      createHash('sha256').update(token).digest('hex'),
      accounts[0].id,
      new Date(Date.now() + 28800000).toISOString(),
    ),
  ]);
  return createClinicalBridge(db, 'nw_session=' + token);
}
