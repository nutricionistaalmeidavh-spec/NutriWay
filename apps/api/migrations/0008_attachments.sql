CREATE TABLE patient_attachments (
 workspace_id TEXT NOT NULL, id TEXT NOT NULL, patient_id TEXT NOT NULL,
 name TEXT NOT NULL, mime TEXT NOT NULL CHECK(mime IN ('application/pdf','image/jpeg','image/png')),
 data TEXT NOT NULL CHECK(length(data)<=1398104), size INTEGER NOT NULL CHECK(size BETWEEN 1 AND 1048576),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64), created_at TEXT NOT NULL,
 PRIMARY KEY(workspace_id,id), FOREIGN KEY(workspace_id,patient_id) REFERENCES pacientes(workspace_id,id)
);
CREATE INDEX idx_patient_attachments ON patient_attachments(workspace_id,patient_id,created_at,id);
CREATE TRIGGER replica_attachment_insert AFTER INSERT ON patient_attachments BEGIN INSERT INTO workspace_replica_generation(workspace_id,generation) VALUES (NEW.workspace_id,1) ON CONFLICT(workspace_id) DO UPDATE SET generation=generation+1; END;
CREATE TRIGGER replica_attachment_update AFTER UPDATE ON patient_attachments BEGIN INSERT INTO workspace_replica_generation(workspace_id,generation) VALUES (NEW.workspace_id,1) ON CONFLICT(workspace_id) DO UPDATE SET generation=generation+1; END;
CREATE TRIGGER replica_attachment_delete AFTER DELETE ON patient_attachments BEGIN INSERT INTO workspace_replica_generation(workspace_id,generation) VALUES (OLD.workspace_id,1) ON CONFLICT(workspace_id) DO UPDATE SET generation=generation+1; END;
