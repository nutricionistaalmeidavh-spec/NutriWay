import { statement, type Actor, type Patient, type Role, type SqlPort } from './contracts.ts';
export class AccessDenied extends Error {}
async function authorize(db: SqlPort, actor: Actor, write = false) {
  const row = await db.first<{ papel: Role }>(
    statement(
      'SELECT papel FROM membros WHERE workspace_id=? AND nutricionista_id=? AND ativo=1',
      actor.workspaceId,
      actor.userId,
    ),
  );
  if (!row || (write && row.papel === 'viewer')) throw new AccessDenied('Acesso negado');
}
export async function listPatients(db: SqlPort, actor: Actor): Promise<Patient[]> {
  await authorize(db, actor);
  return db.all<Patient>(
    statement(
      'SELECT id,nome,versao FROM pacientes WHERE workspace_id=? AND arquivado=0 AND EXISTS (SELECT 1 FROM membros WHERE workspace_id=? AND nutricionista_id=? AND ativo=1) ORDER BY nome,id',
      actor.workspaceId,
      actor.workspaceId,
      actor.userId,
    ),
  );
}
/** Minimal P0 write; atomic patient, audit and local outbox. No HTTP endpoint. */
export async function createPatient(
  db: SqlPort,
  actor: Actor,
  input: { id: string; name: string; operationId: string },
): Promise<void> {
  await authorize(db, actor, true);
  const name = input.name.trim();
  if (!name || name.length > 160 || !input.id || !input.operationId) throw new Error('Dados inválidos');
  // Repeat the membership predicate in the transaction; audit FK and unique operation prevent partial writes.
  const predicate =
    "EXISTS (SELECT 1 FROM membros WHERE workspace_id=? AND nutricionista_id=? AND ativo=1 AND papel IN ('owner','professional'))";
  const a = [actor.workspaceId, actor.userId];
  await db.batch([
    statement(
      'INSERT INTO pacientes(id,workspace_id,nome) SELECT ?,CASE WHEN ' +
        predicate +
        ' THEN ? ELSE NULL END,?',
      input.id,
      ...a,
      actor.workspaceId,
      name,
    ),
    statement(
      "INSERT INTO audit_log(id,workspace_id,nutricionista_id,acao,entidade,entidade_id) SELECT ?,?,?,'create','paciente',? WHERE " +
        predicate,
      input.operationId,
      actor.workspaceId,
      actor.userId,
      input.id,
      ...a,
    ),
    statement(
      "INSERT INTO sync_outbox(workspace_id,operacao_id,entidade,entidade_id,versao_base,tipo) SELECT ?,?,'paciente',?,0,'upsert' WHERE " +
        predicate,
      actor.workspaceId,
      input.operationId,
      input.id,
      ...a,
    ),
  ]);
}
