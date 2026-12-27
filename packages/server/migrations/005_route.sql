-- Rogue Road : une ligne par partie finie d'un joueur (la graine l'identifie).
CREATE TABLE IF NOT EXISTS jeu_iso.road_scores (
  user_id bigint NOT NULL REFERENCES jeu_iso.users(id) ON DELETE CASCADE,
  seed bigint NOT NULL,
  pseudo text NOT NULL,
  won boolean NOT NULL,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, seed)
);
