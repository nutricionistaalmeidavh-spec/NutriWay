-- Public reference catalog is bundled immutable data, not duplicated across tenants.
CREATE TABLE nutrition_food_meta(
 workspace_id TEXT NOT NULL,food_id TEXT NOT NULL,brand TEXT NOT NULL DEFAULT '',
 measures_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(measures_json)),
 allergens_json TEXT CHECK(allergens_json IS NULL OR json_valid(allergens_json)),
 recipe_json TEXT CHECK(recipe_json IS NULL OR json_valid(recipe_json)),
 PRIMARY KEY(workspace_id,food_id),FOREIGN KEY(workspace_id,food_id) REFERENCES alimentos(workspace_id,id)
);
CREATE TABLE plan_drafts(
 workspace_id TEXT NOT NULL,plan_id TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 draft_json TEXT NOT NULL CHECK(json_valid(draft_json)),
 PRIMARY KEY(workspace_id,plan_id),FOREIGN KEY(workspace_id,plan_id) REFERENCES planos_alimentares(workspace_id,id)
);
CREATE TRIGGER nutrition_snapshot_immutable BEFORE UPDATE ON planos_alimentares
WHEN OLD.estado IN ('publicado','arquivado') AND (
 NEW.snapshot_json IS NOT OLD.snapshot_json OR NEW.titulo IS NOT OLD.titulo OR NEW.meta_kcal IS NOT OLD.meta_kcal
 OR NEW.formula_get IS NOT OLD.formula_get OR NEW.paciente_id IS NOT OLD.paciente_id OR NEW.versao IS NOT OLD.versao
 OR NEW.familia_id IS NOT OLD.familia_id OR NEW.id IS NOT OLD.id OR NEW.workspace_id IS NOT OLD.workspace_id
 OR NEW.criado_em IS NOT OLD.criado_em OR (OLD.estado='arquivado' AND NEW.estado!='arquivado')
 OR (OLD.estado='publicado' AND NEW.estado NOT IN ('publicado','arquivado')))
BEGIN SELECT RAISE(ABORT,'published snapshot immutable'); END;
CREATE TRIGGER nutrition_snapshot_no_delete BEFORE DELETE ON planos_alimentares
WHEN OLD.estado IN ('publicado','arquivado') BEGIN SELECT RAISE(ABORT,'published snapshot immutable'); END;
CREATE TRIGGER nutrition_draft_immutable BEFORE UPDATE ON plan_drafts
WHEN EXISTS(SELECT 1 FROM planos_alimentares p WHERE p.workspace_id=OLD.workspace_id AND p.id=OLD.plan_id AND p.estado!='rascunho')
BEGIN SELECT RAISE(ABORT,'closed plan draft immutable'); END;
CREATE TRIGGER nutrition_food_immutable BEFORE UPDATE ON alimentos
WHEN EXISTS(SELECT 1 FROM nutrition_food_meta m WHERE m.workspace_id=OLD.workspace_id AND m.food_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'create new food revision'); END;
CREATE TRIGGER nutrition_meta_immutable BEFORE UPDATE ON nutrition_food_meta
BEGIN SELECT RAISE(ABORT,'create new food revision'); END;
