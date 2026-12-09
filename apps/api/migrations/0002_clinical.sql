CREATE TABLE recovery_keys(user_id TEXT PRIMARY KEY REFERENCES nutricionistas(id), token_hash TEXT NOT NULL UNIQUE);
CREATE TABLE auth_limits(key TEXT PRIMARY KEY, window INTEGER NOT NULL, attempts INTEGER NOT NULL);
CREATE TABLE workspace_invites(token_hash TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES workspaces(id), role TEXT NOT NULL CHECK(role IN ('professional','viewer')), expires_at TEXT NOT NULL, used_by TEXT REFERENCES nutricionistas(id));
CREATE TABLE consulta_avaliacoes(id TEXT NOT NULL,workspace_id TEXT NOT NULL,paciente_id TEXT NOT NULL,consulta_id TEXT NOT NULL,created_at TEXT NOT NULL,input_json TEXT NOT NULL CHECK(json_valid(input_json)),result_json TEXT NOT NULL CHECK(json_valid(result_json)),PRIMARY KEY(workspace_id,id),FOREIGN KEY(workspace_id,paciente_id,consulta_id) REFERENCES consultas(workspace_id,paciente_id,id));
CREATE INDEX idx_avaliacoes_paciente ON consulta_avaliacoes(workspace_id,paciente_id,created_at);
