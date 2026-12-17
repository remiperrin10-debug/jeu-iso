-- Lot 6 : parties solo (jouées dans le navigateur, sauvegardées ici) et points de sauvegarde.
ALTER TABLE jeu_iso.parties ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'multi';

CREATE TABLE IF NOT EXISTS jeu_iso.points (
  id bigserial PRIMARY KEY,
  partie_code text NOT NULL REFERENCES jeu_iso.parties(code) ON DELETE CASCADE,
  name text NOT NULL,
  created_by bigint REFERENCES jeu_iso.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS points_partie ON jeu_iso.points (partie_code, created_at DESC);
