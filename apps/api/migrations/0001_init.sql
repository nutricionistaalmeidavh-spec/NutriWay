-- NutriWay — schema inicial (D1 / SQLite)
-- Regra: todo dado clínico carrega nutricionista_id e é filtrado no backend.

PRAGMA foreign_keys = ON;

CREATE TABLE nutricionistas (
  id            TEXT PRIMARY KEY,
  nome          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  senha_hash    TEXT NOT NULL,
  crn           TEXT,
  logo_r2_key   TEXT,
  criado_em     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE pacientes (
  id                 TEXT PRIMARY KEY,
  nutricionista_id   TEXT NOT NULL REFERENCES nutricionistas(id),
  nome               TEXT NOT NULL,
  data_nascimento    TEXT,
  sexo               TEXT CHECK (sexo IN ('F','M')),
  telefone           TEXT,
  email              TEXT,
  consentimento_em   TEXT,            -- aceite do termo LGPD
  arquivado          INTEGER NOT NULL DEFAULT 0,
  criado_em          TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_pacientes_nutri ON pacientes(nutricionista_id, nome);

CREATE TABLE consultas (
  id                 TEXT PRIMARY KEY,
  nutricionista_id   TEXT NOT NULL REFERENCES nutricionistas(id),
  paciente_id        TEXT NOT NULL REFERENCES pacientes(id),
  data               TEXT NOT NULL,
  anotacoes          TEXT,
  criado_em          TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_consultas_paciente ON consultas(nutricionista_id, paciente_id, data);

CREATE TABLE anamneses (
  id                 TEXT PRIMARY KEY,
  nutricionista_id   TEXT NOT NULL REFERENCES nutricionistas(id),
  paciente_id        TEXT NOT NULL REFERENCES pacientes(id),
  modelo             TEXT NOT NULL,   -- clinica | esportiva | gestante | personalizado
  respostas_json     TEXT NOT NULL,
  criado_em          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE antropometrias (
  id                 TEXT PRIMARY KEY,
  nutricionista_id   TEXT NOT NULL REFERENCES nutricionistas(id),
  paciente_id        TEXT NOT NULL REFERENCES pacientes(id),
  consulta_id        TEXT REFERENCES consultas(id),
  peso_kg            REAL,
  altura_cm          REAL,
  dobras_json        TEXT,            -- {triceps, subescapular, ...} em mm
  circunferencias_json TEXT,          -- {cintura, quadril, ...} em cm
  protocolo_gordura  TEXT,            -- pollock3 | pollock7 | durnin
  percentual_gordura REAL,
  medido_em          TEXT NOT NULL
);
CREATE INDEX idx_antropo_paciente ON antropometrias(nutricionista_id, paciente_id, medido_em);

CREATE TABLE alimentos (
  id            TEXT PRIMARY KEY,
  fonte         TEXT NOT NULL,        -- TACO | IBGE | marca | proprio
  nutricionista_id TEXT REFERENCES nutricionistas(id), -- NULL = base pública
  nome          TEXT NOT NULL,
  grupo         TEXT,
  kcal_100g     REAL, proteina_100g REAL, carboidrato_100g REAL, lipidio_100g REAL,
  fibra_100g    REAL,
  micros_json   TEXT
);
CREATE INDEX idx_alimentos_nome ON alimentos(nome);

CREATE TABLE planos_alimentares (
  id                 TEXT PRIMARY KEY,
  nutricionista_id   TEXT NOT NULL REFERENCES nutricionistas(id),
  paciente_id        TEXT NOT NULL REFERENCES pacientes(id),
  titulo             TEXT NOT NULL,
  meta_kcal          REAL,
  formula_get        TEXT,            -- harris | mifflin | fao
  ativo              INTEGER NOT NULL DEFAULT 1,
  criado_em          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE refeicoes (
  id            TEXT PRIMARY KEY,
  plano_id      TEXT NOT NULL REFERENCES planos_alimentares(id) ON DELETE CASCADE,
  nome          TEXT NOT NULL,        -- Café da manhã, Almoço...
  horario       TEXT,
  ordem         INTEGER NOT NULL
);

CREATE TABLE refeicao_itens (
  id            TEXT PRIMARY KEY,
  refeicao_id   TEXT NOT NULL REFERENCES refeicoes(id) ON DELETE CASCADE,
  alimento_id   TEXT NOT NULL REFERENCES alimentos(id),
  quantidade_g  REAL NOT NULL,
  medida_caseira TEXT
);

CREATE TABLE audit_log (
  id                 TEXT PRIMARY KEY,
  nutricionista_id   TEXT NOT NULL,
  acao               TEXT NOT NULL,   -- read | create | update | delete | export
  entidade           TEXT NOT NULL,
  entidade_id        TEXT,
  ip                 TEXT,
  criado_em          TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_audit_nutri ON audit_log(nutricionista_id, criado_em);
