/**
 * Rogue Riders : le premier Rider monte, et il ne vient pas les mains vides (demande de Rémi,
 * 02/01/2027, d'après le début d'une partie de Slay the Spire). Trois bonus dans son thème, un seul à
 * garder. Chacun vaut à peu près une carte rare.
 */
import type { FootFx } from './foot.ts';
import type { CompanionId } from './pregens.ts';

export interface StartGift {
  /** Ce que l'on répond. */
  name: string;
  fx: FootFx;
}
export interface RiderStart {
  /** Ce que l'on voit, puis ce qu'il dit. */
  seen: string;
  says: string;
  gifts: readonly [StartGift, StartGift, StartGift];
}

const g = (name: string, text: string, fx: Omit<FootFx, 'text'>): StartGift => ({
  name,
  fx: { text, ...fx },
});

export const RIDER_STARTS: Readonly<Record<CompanionId, RiderStart>> = {
  ysolde: {
    seen: 'Ysolde attend près du dernier wagon, assise sur une malle noire qui a la taille d’un enfant, ou d’un violoncelle.',
    says: 'Mon ancien convoi n’a plus besoin de ses affaires. Prenez quelque chose. Ils ne sont pas du genre à réclamer.',
    gifts: [
      g('Le coffret à cendres', 'La cendre est encore tiède. Elle dit que c’est bon signe.', {
        give: 'brule',
      }),
      g('Une dernière leçon', 'Elle relit une page de son registre, tout bas, puis la déchire.', {
        drill: ['main', 'nerfs'],
      }),
      g('L’argent des enterrements', 'Quarante-cinq pièces, rangées par enterrement.', {
        gold: 45,
      }),
    ],
  },
  lucien: {
    seen: 'Lucien est déjà à bord. Personne ne l’a vu monter. Il fait tourner une pièce entre ses doigts, puis deux, puis la vôtre.',
    says: 'J’ai trois coffres et une seule clé, Capitaine. Enfin, une clé. Choisissez vite : leur propriétaire court bien.',
    gifts: [
      g('Le coffre lourd', 'Il l’ouvre avec un sourire, et sans la clé.', { gold: 55 }),
      g('Le coffre à double fond', 'Le premier fond est vide. Lui s’arrête rarement au premier.', {
        give: 'caisse',
        gold: 20,
      }),
      g(
        'Le coffre qui ne fait pas de bruit',
        'Dedans, emballé dans un bas de soie, un bel objet.',
        {
          thing: true,
          drill: ['garde'],
        },
      ),
    ],
  },
  maelys: {
    seen: 'Maëlys a planté onze flèches dans votre portail. La douzième est dans sa main, et elle regarde votre enseigne.',
    says: 'Je tire, vous roulez. Il me faut juste de quoi bien faire l’un des deux.',
    gifts: [
      g('Un treuil pour la baliste', 'Elle l’a graissé elle-même. Il ne fait plus aucun bruit.', {
        give: 'cliquet',
      }),
      g('Une semaine d’entraînement', 'Au bout de la semaine, le portail a rendu l’âme.', {
        drill: ['main', 'poigne'],
      }),
      g(
        'L’avance de la sentinelle',
        'Elle a vu la poussière avant tout le monde. On part tout de suite.',
        {
          lead: 2,
        },
      ),
    ],
  },
  orme: {
    seen: 'Orme parle à Grand-Mère. Grand-Mère répond. Il hoche la tête, l’air navré pour vous.',
    says: 'Elle dit que vous sentez la pluie, et que c’est un compliment. Tenez, j’ai ramassé ça en venant.',
    gifts: [
      g('Un panier de simples', 'Ça sent la menthe, la terre et un peu l’orage.', {
        cures: ['potion-soins-inferieure', 5],
      }),
      g(
        'Un mot à l’oreille de Grand-Mère',
        'Elle relève la tête. Elle sait où elle va, maintenant.',
        {
          give: 'chemin',
          beast: 20,
        },
      ),
      g(
        'La graine du vieux chêne',
        'Le matin, tous les wagons ont des feuilles. Et des planches plus dures.',
        {
          give: 'planches',
          works: 3,
        },
      ),
    ],
  },
  zelie: {
    seen: 'Zélie n’a plus de sourcils, et un carnet où elle vient de barrer le mot « stable ».',
    says: 'Bonne nouvelle : j’ai fini trois essais. Mauvaise nouvelle : il faut en choisir un avant qu’ils se rencontrent.',
    gifts: [
      g('L’essai qui brûle', 'Il brûle. Elle est très contente.', { give: 'vive', works: 3 }),
      g(
        'L’essai qui soigne',
        'Elle en boit un devant vous, pour prouver. Elle vérifie ses mains ensuite.',
        {
          cures: ['elixir-vie-inferieur', 4],
        },
      ),
      g('L’essai qui colle', 'Plus rien ne se décloue, sur ce convoi. Y compris sa chaise.', {
        give: 'toles',
      }),
    ],
  },
  valere: {
    seen: 'Valère salue, chapeau bas, puis se redresse : il y a un public. Il y a toujours un public.',
    says: 'Une entrée se soigne, Capitaine. J’ai songé à trois manières de la réussir. Modestement.',
    gifts: [
      g('Un duel, pour l’échauffement', 'Il gagne. Il en parlera jusqu’à la frontière.', {
        drill: ['main', 'garde'],
      }),
      g(
        'La recette de la tournée',
        'Une bourse, des fleurs séchées, et une lettre qu’il reprend.',
        {
          gold: 50,
        },
      ),
      g(
        'Le serment de la troupe',
        'Main sur la garde, une phrase un peu longue. Tout le monde la répète.',
        {
          give: 'serment',
        },
      ),
    ],
  },
  aldis: {
    seen: 'Aldis a fait le tour du convoi à pied, deux fois, en tapant chaque planche du poing.',
    says: 'Ça tiendra. Moi aussi. Mais j’aime bien prévoir.',
    gifts: [
      g('Renforcer les parois', 'Elle cloue pendant deux heures sans changer de main.', {
        give: 'toles',
      }),
      g('Ne laisser personne', 'Elle compte les vôtres, et le répète comme une prière.', {
        give: 'personne',
      }),
      g('Son vieux bouclier, et ce qu’il a appris', 'Il y a plus de bosses que de bouclier.', {
        drill: ['garde', 'cuir'],
      }),
    ],
  },
  bram: {
    seen: 'Bram pousse votre wagon de queue. Le wagon avance. Les freins étaient mis.',
    says: 'Bon. Je peux taper, je peux porter, ou je peux vendre mon tonneau. Mais pas le tonneau.',
    gifts: [
      g('Porter', 'Il arrive avec une demi-épave sur l’épaule.', { works: 7 }),
      g('Taper', 'Il s’entraîne contre un arbre. Il n’y a plus d’arbre.', {
        drill: ['poigne', 'cuir'],
      }),
      g(
        'Apprendre aux autres à pousser',
        'Première leçon : on met l’épaule. Deuxième leçon : pareil.',
        {
          give: 'epaule',
          gold: 20,
        },
      ),
    ],
  },
  lyra: {
    seen: 'Lyra est assise sur le toit, dos au soleil. Elle a déjà compté les traces sur la route.',
    says: 'Ils sont passés hier, et ils reviendront. On peut partir devant, ou partir mieux.',
    gifts: [
      g('Partir devant', 'Elle connaît un raccourci. Il n’existe pas sur la carte.', { lead: 2 }),
      g('Partir mieux', 'Elle vise une heure sans tirer. Puis une fois, et c’est tout.', {
        drill: ['main', 'nerfs'],
      }),
      g('Ce que le gibier laisse', 'Des herbes, de la résine et des bandages propres.', {
        cures: ['potion-soins-inferieure', 4],
      }),
    ],
  },
  kael: {
    seen: 'Kael affûte une lame qui n’en a pas besoin. C’est sa manière de dire bonjour.',
    says: 'J’ai gardé des convois. J’en ai perdu un. Je préfère qu’on prépare celui-ci.',
    gifts: [
      g('Former vos gardes', 'Au soir, ils marchent au pas. Ils ont l’air surpris.', {
        give: 'sifflet',
        guard: true,
      }),
      g('S’entraîner lui-même', 'Mille fois le même geste. Le mille et unième est meilleur.', {
        drill: ['main', 'garde'],
      }),
      g('Sa dernière solde', 'Il la pose sur la table. Il n’a personne à qui l’envoyer.', {
        gold: 45,
      }),
    ],
  },
  isaure: {
    seen: 'Isaure a dressé une table à l’ombre : du linge blanc, des fioles, et un tabouret pour les bavards.',
    says: 'Personne ne meurt sur ma table sans prendre rendez-vous. De quoi aurez-vous besoin ?',
    gifts: [
      g('Sa réserve de fioles', 'Chaque fiole a son étiquette, et chaque étiquette un petit mot.', {
        cures: ['potion-soins-inferieure', 5],
      }),
      g(
        'Apprendre à relever les siens',
        'Elle vous fait répéter le geste jusqu’à ce qu’il soit doux.',
        {
          give: 'personne',
        },
      ),
      g('Une bénédiction pour la route', 'Elle la dit vite, comme on ferme une valise.', {
        give: 'coeur',
      }),
    ],
  },
  elio: {
    seen: 'Elio joue debout sur une caisse. Grand-Mère bat la mesure. Le pont aussi, un peu.',
    says: 'Un convoi sans chanson, c’est un déménagement ! Laquelle on garde ?',
    gifts: [
      g('Celle qui donne du courage', 'Même le Cocher fredonne. Il nie.', { give: 'ensemble' }),
      g('Celle qui fait marcher Grand-Mère', 'Elle connaît le refrain depuis toujours.', {
        give: 'mesure',
        lead: 1,
      }),
      g('Celle qui fait payer le public', 'Le chapeau revient lourd, et sans trou.', { gold: 50 }),
    ],
  },
  aubin: {
    seen: 'Aubin se tient sur un pied, au bord du toit. Il y est depuis ce matin.',
    says: 'Le vent pousse, on ne tombe pas. Cela s’apprend. Le reste aussi.',
    gifts: [
      g('Apprendre à ne pas tomber', 'Tout le monde tombe. De moins en moins.', {
        give: 'pied',
      }),
      g('Travailler le souffle', 'Il respire une fois pendant que vous respirez dix fois.', {
        drill: ['nerfs', 'garde'],
      }),
      g('Donner ce qu’il possède', 'Un bol, et dedans tout ce qu’on lui a offert en chemin.', {
        thing: true,
        cures: ['potion-soins-mineure', 3],
      }),
    ],
  },
  torvald: {
    seen: 'Torvald a lancé une hache sur la cible. La cible était votre porte. Il est déjà en train de la réparer.',
    says: 'Désolé pour la porte. J’ai apporté de quoi me faire pardonner, et de quoi recommencer.',
    gifts: [
      g('Savonner le bord des planches', 'Il essaie. Il glisse. C’est validé.', {
        give: 'savon',
        works: 3,
      }),
      g('Lancer encore', 'À la centième, même la porte a compris.', { drill: ['main', 'poigne'] }),
      g('Réparer pour de bon', 'La porte est mieux qu’avant. Le reste du wagon aussi.', {
        works: 7,
      }),
    ],
  },
  sora: {
    seen: 'Sora compte une bourse. Ce n’est pas la sienne. Ce n’est pas la vôtre non plus, cette fois.',
    says: 'Je partage en trois : une part pour moi, une part pour la fuite, une part pour vous. Devinez la grosse.',
    gifts: [
      g('La part du Capitaine', 'Elle la pousse vers vous. Elle avait menti : c’était la grosse.', {
        gold: 55,
      }),
      g('La part de la fuite', 'Elle sait déjà par où l’on part, et qui dort encore.', { lead: 2 }),
      g('Sa part à elle', 'Un objet qu’elle ne comptait pas montrer.', {
        thing: true,
        drill: ['nerfs'],
      }),
    ],
  },
  garance: {
    seen: 'Garance brosse son cheval. Le cheval vous regarde comme un adjudant.',
    says: 'On charge quand vous voulez. Mais un bon départ, cela se prépare la veille.',
    gifts: [
      g('Seller plus court', 'Elle rallonge la lance, et raccourcit tout le reste.', {
        drill: ['main', 'poigne'],
      }),
      g(
        'Le barda du régiment',
        'Des ceinturons, des bandages, et un biscuit de la dernière guerre.',
        {
          give: 'ceinturons',
          cures: ['potion-soins-inferieure', 2],
        },
      ),
      g('Apprendre à Grand-Mère à mordre', 'Le cheval montre. Grand-Mère prend des notes.', {
        give: 'mord',
      }),
    ],
  },
};
