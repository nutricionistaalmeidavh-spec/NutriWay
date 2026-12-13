CREATE INDEX IF NOT EXISTS idx_patient_directory ON pacientes(workspace_id,arquivado,nome,id);
CREATE INDEX IF NOT EXISTS idx_daily_schedule ON consultas(workspace_id,data DESC,id);
CREATE INDEX IF NOT EXISTS idx_plan_history ON planos_alimentares(workspace_id,criado_em DESC,versao DESC,id);
CREATE INDEX IF NOT EXISTS idx_attachment_history ON patient_attachments(workspace_id,patient_id,created_at DESC,id);
-- One coalesced pending generation per linked destination. No credentials or clinical payload.
CREATE TABLE desktop_sync_queue(
workspace_id TEXT NOT NULL, remote_origin TEXT NOT NULL, remote_workspace TEXT NOT NULL,
generation INTEGER NOT NULL, PRIMARY KEY(workspace_id,remote_origin,remote_workspace),
FOREIGN KEY(workspace_id,remote_origin,remote_workspace) REFERENCES desktop_replica_baseline(workspace_id,remote_origin,remote_workspace) ON DELETE CASCADE);
CREATE TABLE desktop_sync_history(
id INTEGER PRIMARY KEY,workspace_id TEXT NOT NULL REFERENCES workspaces(id),remote_origin TEXT NOT NULL,remote_workspace TEXT NOT NULL,
local_generation INTEGER NOT NULL,remote_generation INTEGER NOT NULL,completed_at TEXT NOT NULL);
CREATE INDEX idx_sync_recent ON desktop_sync_history(workspace_id,remote_origin,remote_workspace,id DESC);
CREATE TRIGGER queue_generation_INSERT AFTER INSERT ON workspace_replica_generation BEGIN
INSERT INTO desktop_sync_queue SELECT workspace_id,remote_origin,remote_workspace,NEW.generation FROM desktop_replica_baseline WHERE workspace_id=NEW.workspace_id
ON CONFLICT(workspace_id,remote_origin,remote_workspace) DO UPDATE SET generation=excluded.generation;
END;
CREATE TRIGGER queue_generation_UPDATE AFTER UPDATE ON workspace_replica_generation BEGIN
INSERT INTO desktop_sync_queue SELECT workspace_id,remote_origin,remote_workspace,NEW.generation FROM desktop_replica_baseline WHERE workspace_id=NEW.workspace_id
ON CONFLICT(workspace_id,remote_origin,remote_workspace) DO UPDATE SET generation=excluded.generation;
END;
INSERT INTO desktop_sync_queue SELECT b.workspace_id,b.remote_origin,b.remote_workspace,g.generation FROM desktop_replica_baseline b JOIN workspace_replica_generation g ON g.workspace_id=b.workspace_id;
