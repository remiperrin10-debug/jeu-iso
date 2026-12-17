-- Jeu iso : comptes joueurs (pseudo + mot de passe), sessions, parties sauvegardées.
-- Repris du projet Epic Table. Tout vit dans le schéma « jeu_iso » : la même base Neon peut
-- servir à plusieurs projets sans mélanger leurs tables.
CREATE SCHEMA IF NOT EXISTS jeu_iso;

CREATE TABLE IF NOT EXISTS jeu_iso.users (
  id         bigserial PRIMARY KEY,
  pseudo     text NOT NULL,
  pass_hash  text NOT NULL,
  is_admin   boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_pseudo_lower ON jeu_iso.users (lower(pseudo));

-- Jeton de session : seule son empreinte SHA-256 est gardée
CREATE TABLE IF NOT EXISTS jeu_iso.sessions (
  token_hash text PRIMARY KEY,
  user_id    bigint NOT NULL REFERENCES jeu_iso.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON jeu_iso.sessions (user_id);

-- Parties : l'état complet (GameState et personnages pris) en JSON, pour survivre à la mise en
-- veille ou au redémarrage du serveur
CREATE TABLE IF NOT EXISTS jeu_iso.parties (
  code       text PRIMARY KEY,
  created_by bigint REFERENCES jeu_iso.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  players    bigint[] NOT NULL DEFAULT '{}',
  data       jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS parties_players ON jeu_iso.parties USING gin (players);
