-- Lot 7, étape 4 : tableau des meilleurs scores du mode survie (une ligne par run terminée).
-- La run peut être supprimée ensuite : son score reste (pas de clé étrangère sur la partie).
CREATE TABLE IF NOT EXISTS jeu_iso.scores (
  id bigserial PRIMARY KEY,
  partie_code text NOT NULL UNIQUE,
  user_id bigint REFERENCES jeu_iso.users(id) ON DELETE SET NULL,
  pseudo text NOT NULL,
  wave integer NOT NULL,
  won boolean NOT NULL,
  reason text,
  kills integer NOT NULL,
  xp integer NOT NULL,
  hero jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS scores_rang ON jeu_iso.scores (won DESC, wave DESC, xp DESC, created_at ASC)
