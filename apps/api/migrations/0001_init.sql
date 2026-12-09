-- NutriWay: banco novo. Não aplicar sobre instalações existentes sem revisar migrations.
PRAGMA foreign_keys = ON;
CREATE TABLE nutricionistas (
 id TEXT PRIMARY KEY NOT NULL, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
 senha_hash TEXT NOT NULL, crn TEXT, criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE workspaces (
 id TEXT PRIMARY KEY NOT NULL, nome TEXT NOT NULL, criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE membros (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id), nutricionista_id TEXT NOT NULL REFERENCES nutricionistas(id),
 papel TEXT NOT NULL CHECK(papel IN ('owner','professional','viewer')), ativo INTEGER NOT NULL DEFAULT 1 CHECK(ativo IN (0,1)),
 PRIMARY KEY(workspace_id,nutricionista_id)
);
CREATE TABLE sessoes (
 token_hash TEXT PRIMARY KEY NOT NULL, nutricionista_id TEXT NOT NULL REFERENCES nutricionistas(id),
 expira_em TEXT NOT NULL, revogada_em TEXT
);
CREATE TABLE pacientes (
 id TEXT NOT NULL, workspace_id TEXT NOT NULL REFERENCES workspaces(id), nome TEXT NOT NULL CHECK(length(trim(nome))>0),
 data_nascimento TEXT, sexo TEXT CHECK(sexo IN ('F','M','outro','nao_informado')),
 telefone TEXT,email TEXT, arquivado INTEGER NOT NULL DEFAULT 0 CHECK(arquivado IN (0,1)),
 versao INTEGER NOT NULL DEFAULT 1 CHECK(versao>0), criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 atualizado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(workspace_id,id)
);
CREATE INDEX idx_pacientes_nome ON pacientes(workspace_id,nome);
CREATE TABLE consentimentos (
 workspace_id TEXT NOT NULL, id TEXT NOT NULL, paciente_id TEXT NOT NULL, finalidade TEXT NOT NULL,
 termo_versao TEXT NOT NULL, aceito_em TEXT NOT NULL, revogado_em TEXT,
 PRIMARY KEY(workspace_id,id), FOREIGN KEY(workspace_id,paciente_id) REFERENCES pacientes(workspace_id,id)
);
CREATE TABLE consultas (
 id TEXT NOT NULL,workspace_id TEXT NOT NULL,paciente_id TEXT NOT NULL,data TEXT NOT NULL,anotacoes TEXT,
 estado TEXT NOT NULL DEFAULT 'rascunho' CHECK(estado IN ('rascunho','concluida','cancelada')),
 versao INTEGER NOT NULL DEFAULT 1 CHECK(versao>0), PRIMARY KEY(workspace_id,id),
 UNIQUE(workspace_id,paciente_id,id), FOREIGN KEY(workspace_id,paciente_id) REFERENCES pacientes(workspace_id,id)
);
CREATE INDEX idx_consulta_paciente ON consultas(workspace_id,paciente_id,data);
CREATE TABLE anamneses (
 id TEXT NOT NULL,workspace_id TEXT NOT NULL,paciente_id TEXT NOT NULL,consulta_id TEXT,
 modelo TEXT NOT NULL,respostas_json TEXT NOT NULL CHECK(json_valid(respostas_json)),
 criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(workspace_id,id),
 FOREIGN KEY(workspace_id,paciente_id) REFERENCES pacientes(workspace_id,id),
 FOREIGN KEY(workspace_id,paciente_id,consulta_id) REFERENCES consultas(workspace_id,paciente_id,id)
);
CREATE TABLE antropometrias (
 id TEXT NOT NULL,workspace_id TEXT NOT NULL,paciente_id TEXT NOT NULL,consulta_id TEXT,
 peso_kg REAL CHECK(peso_kg>0), altura_cm REAL CHECK(altura_cm>0),dobras_json TEXT CHECK(dobras_json IS NULL OR json_valid(dobras_json)),
 circunferencias_json TEXT CHECK(circunferencias_json IS NULL OR json_valid(circunferencias_json)),
 protocolo_gordura TEXT, percentual_gordura REAL CHECK(percentual_gordura BETWEEN 0 AND 100), medido_em TEXT NOT NULL,
 PRIMARY KEY(workspace_id,id), FOREIGN KEY(workspace_id,paciente_id) REFERENCES pacientes(workspace_id,id),
 FOREIGN KEY(workspace_id,paciente_id,consulta_id) REFERENCES consultas(workspace_id,paciente_id,id)
);
-- Catálogo por workspace; catálogo público versionado e importador ficam no P5.
CREATE TABLE alimentos (
 id TEXT NOT NULL,workspace_id TEXT NOT NULL REFERENCES workspaces(id),fonte TEXT NOT NULL,edicao TEXT NOT NULL,codigo_fonte TEXT NOT NULL,
 nome TEXT NOT NULL,grupo TEXT,kcal_100g REAL CHECK(kcal_100g>=0),proteina_100g REAL CHECK(proteina_100g>=0),
 carboidrato_100g REAL CHECK(carboidrato_100g>=0),lipidio_100g REAL CHECK(lipidio_100g>=0),fibra_100g REAL CHECK(fibra_100g>=0),
 micros_json TEXT CHECK(micros_json IS NULL OR json_valid(micros_json)),
 PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,fonte,edicao,codigo_fonte)
);
CREATE TABLE planos_alimentares (
 id TEXT NOT NULL,workspace_id TEXT NOT NULL,paciente_id TEXT NOT NULL,familia_id TEXT NOT NULL,
 titulo TEXT NOT NULL,meta_kcal REAL CHECK(meta_kcal>0),formula_get TEXT,versao INTEGER NOT NULL CHECK(versao>0),
 estado TEXT NOT NULL DEFAULT 'rascunho' CHECK(estado IN ('rascunho','publicado','arquivado')),
 snapshot_json TEXT CHECK(snapshot_json IS NULL OR json_valid(snapshot_json)),criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,paciente_id,familia_id,versao),
 FOREIGN KEY(workspace_id,paciente_id) REFERENCES pacientes(workspace_id,id),
 CHECK(estado!='publicado' OR snapshot_json IS NOT NULL)
);
CREATE UNIQUE INDEX idx_plano_publicado ON planos_alimentares(workspace_id,paciente_id,familia_id) WHERE estado='publicado';
CREATE TABLE refeicoes (
 id TEXT NOT NULL,workspace_id TEXT NOT NULL,plano_id TEXT NOT NULL,nome TEXT NOT NULL,horario TEXT,ordem INTEGER NOT NULL,
 PRIMARY KEY(workspace_id,id), FOREIGN KEY(workspace_id,plano_id) REFERENCES planos_alimentares(workspace_id,id)
);
CREATE TABLE refeicao_itens (
 id TEXT NOT NULL,workspace_id TEXT NOT NULL,refeicao_id TEXT NOT NULL,alimento_id TEXT NOT NULL,
 quantidade_g REAL NOT NULL CHECK(quantidade_g>0),medida_caseira TEXT,
 PRIMARY KEY(workspace_id,id), FOREIGN KEY(workspace_id,refeicao_id) REFERENCES refeicoes(workspace_id,id),
 FOREIGN KEY(workspace_id,alimento_id) REFERENCES alimentos(workspace_id,id)
);
CREATE TABLE audit_log (
 id TEXT NOT NULL,workspace_id TEXT NOT NULL,nutricionista_id TEXT NOT NULL,
 acao TEXT NOT NULL,entidade TEXT NOT NULL,entidade_id TEXT,criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(workspace_id,id),FOREIGN KEY(workspace_id,nutricionista_id) REFERENCES membros(workspace_id,nutricionista_id)
);
CREATE INDEX idx_audit_workspace ON audit_log(workspace_id,criado_em);
CREATE TABLE sync_outbox (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id),operacao_id TEXT NOT NULL,
 entidade TEXT NOT NULL,entidade_id TEXT NOT NULL,versao_base INTEGER NOT NULL CHECK(versao_base>=0),
 tipo TEXT NOT NULL CHECK(tipo IN ('upsert','delete')), criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 enviado_em TEXT,PRIMARY KEY(workspace_id,operacao_id)
);
