-- Héros de la survie : réponses données à la question de la victoire (elles ouvrent des variantes).
CREATE TABLE IF NOT EXISTS jeu_iso.hero_answers (
  user_id bigint NOT NULL REFERENCES jeu_iso.users(id) ON DELETE CASCADE,
  hero text NOT NULL,
  variant text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, hero, variant)
);
