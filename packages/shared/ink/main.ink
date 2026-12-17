// Récit du jeu (lot 5) : un nœud par personnage non joueur, du même nom que son id.
// Après une modification : npm run dialogues (recompile dans packages/shared/src/content/story.gen.ts).
// Fonctions du jeu (packages/shared/src/dialogue/engine.ts) :
//   etape(quete) → "" si la quête n'a pas commencé ; quete / quete_reussie / quete_echouee(quete, étape)
//   drapeau(nom) → vrai/faux ; marquer(nom)
//   a_objet(objet) → nombre dans les sacs du groupe ; donner_objet / retirer_objet(objet, nombre)
//   donner_or(po) ; jet(compétence, DD) → "echec-critique", "echec", "reussite", "reussite-critique"
//   heros() → nom du héros qui parle ; boutique() → ouvre le commerce (marchands)
// Une ligne marquée # narration est un récit, pas une réplique.

EXTERNAL quete(id, etape)
EXTERNAL quete_reussie(id, etape)
EXTERNAL quete_echouee(id, etape)
EXTERNAL etape(id)
EXTERNAL drapeau(nom)
EXTERNAL marquer(nom)
EXTERNAL a_objet(objet)
EXTERNAL donner_objet(objet, nombre)
EXTERNAL retirer_objet(objet, nombre)
EXTERNAL donner_or(po)
EXTERNAL jet(competence, dd)
EXTERNAL heros()
EXTERNAL boutique()

INCLUDE aldric.ink
INCLUDE mira.ink
INCLUDE brunehilde.ink

-> END
