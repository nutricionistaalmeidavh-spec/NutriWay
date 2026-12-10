CREATE TABLE email_reset_tokens(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES nutricionistas(id),expires_at TEXT NOT NULL,used_at TEXT);
CREATE INDEX idx_email_reset_user ON email_reset_tokens(user_id,expires_at);
CREATE TABLE agenda_confirmations(workspace_id TEXT NOT NULL,consulta_id TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('pendente','confirmada','cancelada')),PRIMARY KEY(workspace_id,consulta_id),FOREIGN KEY(workspace_id,consulta_id) REFERENCES consultas(workspace_id,id));
