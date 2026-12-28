/**
 * Rogue Riders, lot 6 : ce qui arrive en chemin. Sept histoires en trois temps, qui se suivent d'une
 * étape à l'autre, et une vingtaine de rencontres qui se suffisent. Chaque choix dit ses chances et
 * ses effets avant qu'on le prenne.
 */
import type { FootFx, FootOption } from './foot.ts';
import { CAPTIVE_EVENTS } from './beasts.ts';
import { PRIZE_EVENTS } from './elites.ts';
import { ACT_EVENTS, HERO_ROAD_EVENTS } from './roadHeroes.ts';
import type { PassengerId } from './passengers.ts';
import type { KitId } from '../survival/heroes.ts';
import type { FactionId } from './scenes.ts';
import type { WagonKind } from '../road/types.ts';
import { ADVENTURES } from './adventures/index.ts';
import type { LandId } from './lands.ts';

/** Ce qu'il faut pour qu'un événement, ou un choix, se présente. */
export interface EventNeeds {
  /** Étape d'une histoire déjà atteinte. */
  flag?: string;
  /** … et pas celle-ci. */
  not?: string;
  passenger?: PassengerId;
  wagon?: WagonKind;
  /** Réputation au moins à ce niveau, ou au plus. */
  liked?: readonly [FactionId, number];
  hated?: readonly [FactionId, number];
  /** Le héros, et l'acte à partir duquel cela arrive. */
  kit?: KitId;
  act?: 1 | 2 | 3;
  /** Degré atteint. */
  degree?: number;
  /** Dans cette aventure : ce que l'on a remarqué. */
  mark?: string;
}

export interface EventOption extends FootOption {
  needs?: EventNeeds;
  /** Au bout de la Route : le nom de cette fin. */
  end?: string;
}

export interface RoadEvent {
  id: string;
  /** Histoire à laquelle il appartient, et sa place. */
  tale?: string;
  name: string;
  text: string;
  needs?: EventNeeds;
  /** Jamais tiré en chemin : trophée, ou fin. */
  fixed?: boolean;
  options: readonly EventOption[];
  /** Lot C : comment on y vient, pas à pas (data/adventures). */
  walk?: Adventure;
}

/** Un moment d'une aventure : une phrase, des choix. */
export interface Moment {
  text: string;
  options: readonly EventOption[];
}

export interface Adventure {
  /** Paysages où cela arrive. */
  at: readonly LandId[];
  /** Silhouette dessinée au milieu de l'image. */
  prop: PropId;
  /** La phrase de la carte. */
  omen: string;
  /** L'arrivée, une ligne par clic. */
  beats: readonly string[];
  /** Comment on s'y prend ; puis le cœur (`text` et `options` de l'événement). */
  before: Moment;
  /** Choix de plus au cœur, pour qui a remarqué quelque chose. */
  more?: readonly EventOption[];
  /**
   * Après : seulement en venant de ces choix. « bas+ » : réussi ; « bas- » : raté ; « * » : tous.
   */
  after?: Moment & { from: readonly string[] };
}

export type PropId =
  | 'convoi'
  | 'homme'
  | 'foule'
  | 'table'
  | 'caisse'
  | 'puits'
  | 'borne'
  | 'tentes'
  | 'feu'
  | 'machine'
  | 'tombe'
  | 'armures'
  | 'os'
  | 'eclat'
  | 'char'
  | 'wagon'
  | 'bottes'
  | 'chaise'
  | 'cloche'
  | 'bete';

/** Les histoires, telles qu'on les retrouve au registre. */
export const TALES: Readonly<Record<string, string>> = {
  jumeau: 'Le convoi d’à côté',
  lettres: 'Les lettres de Midi',
  courrier: 'Le courrier des Éteints',
  dossier: 'Le dossier 1 107',
  huit: 'Huit',
  brasse: 'Le convoi de Brasse',
  dieu: 'Celui qui poussait',
  origine: 'D’où vous venez',
};

type Extra = Omit<EventOption, 'id' | 'name' | 'ok'>;
const o = (id: string, name: string, ok: FootFx, extra: Extra = {}): EventOption => ({
  id,
  name,
  ok,
  ...extra,
});

const TOLD: readonly RoadEvent[] = [
  // ------------------------------------------------------------------------------------------
  // Le convoi d'à côté
  {
    id: 'jumeau-1',
    tale: 'jumeau',
    name: 'Les mêmes lanternes',
    text: 'Au sud, un convoi roule à votre hauteur. Même nombre de wagons, mêmes lanternes, même écart entre elles. Quand vous ralentissez, il ralentit. Personne à bord ne répond aux signes, mais quelqu’un les refait, un peu en retard.',
    options: [
      o(
        'signal',
        'Envoyer un signal qu’on n’a jamais utilisé',
        {
          text: 'Il répond juste. Puis il répond au suivant, celui que vous n’avez pas encore envoyé.',
          flag: 'jumeau-1',
          heroPoint: true,
        },
        {
          check: { skill: 'perception', dc: 18 },
          ko: {
            text: 'Il éteint ses lanternes, une par une, dans l’ordre où vous alliez éteindre les vôtres.',
            flag: 'jumeau-1',
            lead: -1,
          },
        },
      ),
      o('ignorer', 'Regarder devant', {
        text: 'C’est ce qu’il fait aussi. Au soir, le registre compte une mesure de braise de plus.',
        flag: 'jumeau-1',
        fuel: 1,
      }),
    ],
  },
  {
    id: 'jumeau-2',
    tale: 'jumeau',
    name: 'Une caisse à votre nom',
    needs: { flag: 'jumeau-1' },
    text: 'Au milieu des ornières, une caisse. Votre marque est peinte dessus, de votre main. Le bois est vieux de trente ans. Dedans, il y a exactement ce qui vous manque, et une note : « Prends. Je n’en ai plus eu besoin. »',
    options: [
      o('prendre', 'Prendre', {
        text: 'Tout est à la bonne taille.',
        flag: 'jumeau-2',
        thing: true,
        fuel: 1,
      }),
      o(
        'repondre',
        'Laisser quelque chose en échange',
        {
          text: 'Vous hésitez, puis vous mettez une chose que vous n’auriez jamais laissée. La caisse a l’air satisfaite.',
          flag: 'jumeau-2b',
          heroPoint: true,
          lead: 1,
        },
        { cost: { works: 2 } },
      ),
      o('bruler', 'Y mettre le feu', {
        text: 'Ça brûle bleu. Très loin au sud, quelqu’un tousse.',
        flag: 'jumeau-2',
        rep: ['eteints', -1],
        fuel: 2,
      }),
    ],
  },
  {
    id: 'jumeau-3',
    tale: 'jumeau',
    name: 'Celui qui marche entre les deux',
    needs: { flag: 'jumeau-2' },
    text: 'Le convoi est tout près, maintenant. Entre lui et vous, un homme marche sans courir, à la vitesse des roues. Il porte votre manteau. Il a plus de cicatrices que vous, mais aux mêmes endroits.',
    options: [
      o(
        'parler',
        'Lui demander où ça s’est arrêté',
        {
          text: '« Au bout. Je n’ai pas su choisir. » Il vous montre le raccourci qu’il aurait dû prendre.',
          lead: 2,
          flag: 'jumeau-3',
        },
        {
          check: { skill: 'will', dc: 20 },
          ko: {
            text: 'Il répond. Vous ne supportez pas la réponse, et vous l’oubliez aussitôt.',
            flag: 'jumeau-3',
            harm: { count: 2, sides: 8 },
          },
        },
      ),
      o('manteau', 'Lui rendre son manteau', {
        text: 'Il a froid depuis longtemps. Le lendemain, le vôtre est de nouveau au crochet, reprisé.',
        flag: 'jumeau-3',
        rep: ['eteints', 1],
        heal: 10,
      }),
      o('tirer', 'Lui tirer dessus', {
        text: 'Vous le touchez à l’épaule. C’est la vôtre qui saigne.',
        flag: 'jumeau-3',
        works: 5,
        harm: { count: 2, sides: 8 },
      }),
    ],
  },
  {
    id: 'jumeau-3b',
    tale: 'jumeau',
    name: 'Merci pour l’échange',
    needs: { flag: 'jumeau-2b' },
    text: 'La même caisse, repeinte. Ce que vous aviez laissé est dedans, usé, réparé, usé encore. Il y a une liste d’épicerie au dos de la note. La vôtre, pour demain.',
    options: [
      o('liste', 'Suivre la liste', {
        text: 'Rien ne manque, le lendemain. C’est assez rare pour qu’on le remarque.',
        flag: 'jumeau-3',
        works: 6,
        fuel: 2,
        heal: 10,
      }),
      o('note', 'Écrire une question au dos', {
        text: 'La réponse est déjà en dessous, à l’encre plus ancienne.',
        flag: 'jumeau-3',
        lead: 2,
        heroPoint: true,
      }),
    ],
  },

  // ------------------------------------------------------------------------------------------
  // Les lettres de Midi
  {
    id: 'lettres-1',
    tale: 'lettres',
    name: 'Un pli blanc',
    text: 'Un Cavalier seul, sans arme, vous tend une enveloppe et repart. « Mes enfants, on me dit que vous roulez de nuit. Je m’inquiète. J’ai fait dégager la piste devant vous, et je ne demande rien. Midi. »',
    options: [
      o('merci', 'Répondre poliment', {
        text: 'Votre lettre sera lue à voix haute devant deux mille personnes. Elles ont trouvé cela bien tourné.',
        flag: 'lettres-1',
        rep: ['cavaliers', 1],
      }),
      o('piste', 'Prendre la piste sans répondre', {
        text: 'Elle est vraiment dégagée. C’est cela qui agace.',
        flag: 'lettres-1',
        lead: 1,
      }),
      o('bruler', 'Renvoyer les cendres', {
        text: 'Il les fera encadrer.',
        flag: 'lettres-1',
        rep: ['cavaliers', -1],
        heroPoint: true,
      }),
    ],
  },
  {
    id: 'lettres-2',
    tale: 'lettres',
    name: 'Une invitation à déjeuner',
    needs: { flag: 'lettres-1' },
    text: 'Une table, une nappe, douze couverts, en plein soleil, et personne. La carte dit : « Je n’ai pas pu attendre, la lumière tournait. Servez-vous. Laissez une chaise à ceux qui ne viendront plus. »',
    options: [
      o('manger', 'S’asseoir et manger', {
        text: 'C’est bon, et c’est frais. Quelqu’un a coupé la viande des enfants d’avance.',
        flag: 'lettres-2',
        heal: 15,
        rep: ['cavaliers', 1],
        also: ['eteints', -1],
      }),
      o('chaises', 'Emporter l’argenterie', {
        text: 'Douze couverts d’argent. Dix-huit, en comptant les petites cuillères.',
        flag: 'lettres-2',
        gold: 30,
        rep: ['cavaliers', -1],
      }),
      o(
        'noms',
        'Retourner les marque-places',
        {
          text: 'Ce sont les noms des Mèches de la semaine. La vôtre était prévue jeudi. On prévient la fille ; elle ne reviendra pas à son char.',
          flag: 'lettres-2b',
          heroPoint: true,
        },
        {
          check: { skill: 'society', dc: 18 },
          ko: {
            text: 'Des noms, simplement. On remet les cartes, sans être sûr de l’ordre.',
            flag: 'lettres-2',
            gold: 8,
          },
        },
      ),
    ],
  },
  {
    id: 'lettres-3',
    tale: 'lettres',
    name: 'Une lettre sans adresse',
    needs: { flag: 'lettres-2' },
    text: 'Celle-ci n’était pas pour vous. Le Cavalier s’est trompé de convoi. « Mon fils, je dis ton nom tous les jours à midi. Tu avais huit ans et tu voulais voir de plus près. Il a bien fallu que cela veuille dire quelque chose. »',
    options: [
      o('rendre', 'La recacheter et la rendre', {
        text: 'Le Cavalier voit que vous avez lu. Il ne dira rien. Le prochain char visera à côté.',
        flag: 'lettres-3',
        rep: ['cavaliers', 2],
      }),
      o('garder', 'La garder pour s’en servir', {
        text: 'Elle pèse plus lourd que du papier. Un jour, il faudra la lire tout haut.',
        flag: 'midi-fils',
        heroPoint: true,
      }),
      o('vendre', 'La vendre à la Compagnie', {
        text: 'Ils la classent. Quelqu’un la recopie en trois exemplaires, sans la lire.',
        flag: 'lettres-3',
        gold: 30,
        rep: ['compagnie', 1],
        also: ['cavaliers', -2],
      }),
    ],
  },
  {
    id: 'lettres-3b',
    tale: 'lettres',
    name: 'La fille du jeudi',
    needs: { flag: 'lettres-2b' },
    text: 'Elle vous attend au bord, sa braise encore cousue sur le ventre. « Il paraît que c’est vous qui avez retourné ma carte. Je ne sais pas quoi faire de vendredi. »',
    options: [
      o(
        'decoudre',
        'Découdre la braise',
        {
          text: 'Deux mesures, et une cicatrice propre. Elle demande ce qu’on fait, d’habitude, le vendredi.',
          flag: 'lettres-3',
          fuel: 2,
          rep: ['deteles', 1],
        },
        {
          check: { skill: 'medicine', dc: 18 },
          ko: {
            text: 'Ça part de travers, sans exploser. On rit beaucoup trop fort, après.',
            flag: 'lettres-3',
            fuel: 1,
            harm: { count: 2, sides: 6 },
          },
        },
      ),
      o('garde', 'Lui confier un bouclier', {
        text: 'Elle le tient à l’envers, mais elle le tient.',
        flag: 'lettres-3',
        guard: true,
        rep: ['cavaliers', -1],
      }),
    ],
  },

  // ------------------------------------------------------------------------------------------
  // Le courrier des Éteints
  {
    id: 'courrier-1',
    tale: 'courrier',
    name: 'Le facteur',
    text: 'Un Éteint se tient au bord de la Route avec une sacoche. Il ne monte pas. Il montre l’ouest, puis la sacoche, puis son propre visage, où il manque de quoi parler.',
    options: [
      o('prendre', 'Prendre la sacoche', {
        text: 'Quarante lettres, toutes timbrées. Il vous regarde partir longtemps. Il fait un peu moins froid derrière vous.',
        flag: 'courrier-1',
        rep: ['eteints', 1],
      }),
      o('lire', 'La prendre, et ouvrir les lettres', {
        text: 'On y trouve de l’argent pour des loyers d’il y a trente ans, et une recette.',
        flag: 'courrier-1b',
        gold: 20,
        rep: ['eteints', -1],
      }),
      o('non', 'Refuser, en s’excusant', {
        text: 'Il hoche la tête. Il a l’habitude. C’est vous qui ne l’aviez pas.',
        beast: 5,
      }),
    ],
  },
  {
    id: 'courrier-2',
    tale: 'courrier',
    name: 'Destinataire inconnu',
    needs: { flag: 'courrier-1' },
    text: 'Un campement de Dételés. Une vieille reconnaît l’écriture sur une enveloppe et s’assoit par terre. Les autres veulent savoir si l’on peut répondre.',
    options: [
      o('distribuer', 'Distribuer tout le paquet', {
        text: 'Cela prend la soirée. On vous nourrit, on vous raconte qui était qui.',
        flag: 'courrier-2',
        lead: -1,
        heal: 15,
        rep: ['deteles', 1],
        also: ['eteints', 1],
      }),
      o('payer', 'Faire payer le port', {
        text: 'Ils paient. La vieille aussi. C’est la première fois que vous comptez des pièces aussi lentement.',
        flag: 'courrier-2',
        gold: 25,
        rep: ['deteles', -1],
      }),
      o(
        'reponses',
        'Écrire les réponses avec eux',
        {
          text: 'Trente-neuf réponses. La quarantième est pour vous : « Est-ce qu’on dort, là-bas ? »',
          flag: 'courrier-2',
          rep: ['eteints', 2],
        },
        {
          check: { skill: 'diplomacy', dc: 18 },
          ko: {
            text: 'Certains préfèrent ne pas savoir. On garde leurs enveloppes fermées.',
            flag: 'courrier-2',
            rep: ['eteints', 1],
          },
        },
      ),
    ],
  },
  {
    id: 'courrier-2b',
    tale: 'courrier',
    name: 'Des timbres neufs',
    needs: { flag: 'courrier-1b' },
    text: 'Au matin, les enveloppes ouvertes sont refermées, toutes, et rangées sur votre oreiller. La cire est encore molle. Il y en a une de plus qu’hier.',
    options: [
      o('ouvrir', 'Ouvrir celle de trop', {
        text: 'Votre écriture. La date est la bonne. Le montant aussi : c’est une facture.',
        gold: -15,
        flag: 'courrier-3',
        heroPoint: true,
      }),
      o('livrer', 'Tout livrer, finalement', {
        text: 'On apprend à demander pardon en frappant aux portes. On s’améliore vers la trentième.',
        flag: 'courrier-3',
        lead: -1,
        rep: ['eteints', 2],
      }),
      o('jeter', 'Les jeter du convoi', {
        text: 'Elles retombent à l’intérieur.',
        harm: { count: 2, sides: 6 },
        fuel: 2,
        flag: 'courrier-3',
      }),
    ],
  },
  {
    id: 'courrier-3',
    tale: 'courrier',
    name: 'Accusé de réception',
    needs: { flag: 'courrier-2' },
    text: 'Le facteur est là, au même geste, à cent lieues du premier endroit. Derrière lui, quarante silhouettes. Elles ont gardé une distance polie. Il vous tend un registre et un crayon.',
    options: [
      o('signer', 'Signer', {
        text: 'Il coche. Les quarante se poussent, et la Route est libre, droite, jusqu’à l’horizon.',
        flag: 'courrier-3',
        lead: 2,
      }),
      o('embaucher', 'Lui proposer de porter les vôtres', {
        text: 'Il réfléchit. Puis il ouvre la sacoche, et il attend. Tout le monde écrit, ce soir-là.',
        flag: 'eteints-facteur',
        heroPoint: true,
        rep: ['eteints', 1],
      }),
    ],
  },

  // ------------------------------------------------------------------------------------------
  // Le dossier 1 107
  {
    id: 'dossier-1',
    tale: 'dossier',
    name: 'Contrôle volant',
    text: 'Une table pliante au milieu de la Route, une chaise, une employée de la Compagnie. « Convoi 1 107. Vous êtes en retard sur votre dossier. Votre nom, votre charge, et la date de votre décès, si elle est connue. »',
    options: [
      o('remplir', 'Remplir le formulaire', {
        text: 'Six pages. À la fin, elle vous rend de la monnaie, sans dire sur quoi.',
        flag: 'dossier-1',
        gold: 8,
        rep: ['compagnie', 1],
      }),
      o(
        'mentir',
        'Donner un faux nom',
        {
          text: 'Elle le note, et ouvre un second dossier. Il a de meilleurs droits que le premier.',
          flag: 'dossier-1b',
          gold: 15,
        },
        {
          check: { skill: 'deception', dc: 18 },
          ko: {
            text: 'Elle le note, et ajoute « menteur » dans la marge, avec une date.',
            flag: 'dossier-1',
            gold: -8,
          },
        },
      ),
      o('table', 'Prendre la table', {
        text: 'Une bonne table. Elle continue d’écrire sur ses genoux.',
        flag: 'dossier-1',
        works: 3,
        rep: ['compagnie', -1],
      }),
    ],
  },
  {
    id: 'dossier-2',
    tale: 'dossier',
    name: 'Rectificatif',
    needs: { flag: 'dossier-1' },
    text: 'L’employée, sa table, sa chaise. « Il y a une erreur. D’après nos registres, votre convoi a été perdu corps et biens l’an dernier. Je peux corriger. Ou vous pouvez toucher la prime. »',
    options: [
      o('prime', 'Toucher la prime de décès', {
        text: 'Vous signez pour vos ayants droit. L’argent est vrai. La nuit vous regarde un peu mieux, désormais.',
        flag: 'dossier-2',
        gold: 35,
        lead: -1,
      }),
      o('corriger', 'Faire corriger', {
        text: 'Elle gomme. On sent la chose passer, comme un courant d’air qu’on ferme.',
        flag: 'dossier-2',
        beast: 15,
        heal: 10,
        rep: ['compagnie', 1],
      }),
      o(
        'quitus',
        'Laisser faire Anselme Quitus',
        {
          text: 'Ils se parlent en numéros pendant une heure. Elle rougit. Vous repartez avec les deux.',
          flag: 'dossier-2',
          gold: 35,
          rep: ['compagnie', 1],
        },
        { needs: { passenger: 'percepteur' } },
      ),
    ],
  },
  {
    id: 'dossier-2b',
    tale: 'dossier',
    name: 'Le faux convoi',
    needs: { flag: 'dossier-1b' },
    text: 'Le convoi que vous avez inventé existe. Il a payé ses taxes, il a bonne réputation, et la Compagnie lui a confié une cargaison. Elle est là, au bord, à son nom. À votre nom.',
    options: [
      o('livrer', 'Livrer la cargaison', {
        text: 'On vous félicite. On félicite l’autre, plutôt.',
        flag: 'dossier-2',
        lead: -1,
        gold: 20,
        rep: ['compagnie', 2],
      }),
      o('garder', 'La garder', {
        text: 'Le faux convoi sera pendu par contumace. Il laisse une veuve, apparemment.',
        flag: 'dossier-2',
        gold: 30,
        fuel: 2,
        rep: ['compagnie', -2],
      }),
    ],
  },
  {
    id: 'dossier-3',
    tale: 'dossier',
    name: 'Archives',
    needs: { flag: 'dossier-2' },
    text: 'Plus de table. L’employée est assise sur votre dossier, qui fait maintenant la hauteur d’un tabouret. « Ils me demandent de vous fermer. Je n’ai jamais fermé quelqu’un qui répondait. »',
    options: [
      o('emporter', 'Emporter le dossier', {
        text: 'Il y a tout dedans : les péages, les horaires, et par où passe celle qui dirige la Douane.',
        flag: 'douane-plans',
        heroPoint: true,
        rep: ['compagnie', -1],
      }),
      o('the', 'Lui faire du thé', {
        text: 'Elle le boit très lentement, puis elle tamponne « En cours ». C’est ce qu’elle peut faire de mieux.',
        flag: 'dossier-3',
        rep: ['compagnie', 2],
        heal: 5,
      }),
      o('fermer', 'Lui demander de fermer', {
        text: 'Plus de dossier, plus de dettes, plus de nom. On respire. On cherche ses clés.',
        flag: 'dossier-3',
        gold: 25,
        rep: ['deteles', 1],
      }),
    ],
  },

  // ------------------------------------------------------------------------------------------
  // Huit
  {
    id: 'huit-1',
    tale: 'huit',
    name: 'Une machine au bord',
    text: 'Un petit moteur à braise, sur quatre roues dépareillées, vous suit depuis ce matin. Un 8 est peint sur son capot. Quand vous vous arrêtez, il fait semblant de regarder ailleurs.',
    options: [
      o('monter', 'Lui ouvrir la rampe', {
        text: 'Il monte à reculons, comme quelqu’un qui a vu faire. Il s’installe à côté de Grand-Mère. Elle le tolère.',
        flag: 'huit-1',
        beast: 10,
      }),
      o('piece', 'Le démonter', {
        text: 'Il se laisse faire. C’est presque pire. À la fin, il reste un petit klaxon que personne n’ose jeter.',
        works: 6,
        rep: ['ferrailleurs', 1],
      }),
      o('chasser', 'Lui faire peur', {
        text: 'Il recule, attend, et reprend la poursuite un peu plus loin.',
        flag: 'huit-1',
        lead: 1,
      }),
    ],
  },
  {
    id: 'huit-2',
    tale: 'huit',
    name: 'Il veut partir',
    needs: { flag: 'huit-1' },
    text: 'Des Ferrailleurs réclament Huit. « Il est à nous, on l’a construit. Il est parti tout seul, ça arrive, avec les bonnes braises. » Huit s’est garé derrière vous et a coupé son moteur. Il tremble quand même.',
    options: [
      o(
        'acheter',
        'Le racheter',
        {
          text: 'Ils comptent, haussent les épaules, et lui tapent sur le capot. Il garde les phares baissés jusqu’au soir.',
          flag: 'huit-2',
          rep: ['ferrailleurs', 1],
        },
        { cost: { gold: 15 } },
      ),
      o(
        'course',
        'Le jouer à la course',
        {
          text: 'Il gagne. Personne ne lui avait demandé d’aller aussi vite. Lui non plus ne savait pas.',
          flag: 'huit-2',
          gold: 12,
          rep: ['ferrailleurs', 1],
          heroPoint: true,
        },
        {
          check: { skill: 'nature', dc: 18 },
          ko: {
            text: 'Il perd d’un phare. Ils le ramènent quand même : « Il ne s’arrête plus de couiner. »',
            flag: 'huit-2',
            gold: -12,
          },
        },
      ),
      o('rendre', 'Le rendre', {
        text: 'Il part sans klaxonner. Les Ferrailleurs vous laissent un wagon d’occasion, pour la peine.',
        oldWagon: true,
        rep: ['ferrailleurs', 1],
      }),
    ],
  },
  {
    id: 'huit-3',
    tale: 'huit',
    name: 'Le premier ordre',
    needs: { flag: 'huit-2' },
    text: 'Grand-Mère boite. Huit est descendu, s’est attelé tout seul devant elle avec une corde, et il tire. Il ne sert à rien. Elle marche mieux.',
    options: [
      o('laisser', 'Le laisser faire', {
        text: 'On arrive en avance. Il fait semblant de n’y être pour rien.',
        flag: 'huit-3',
        lead: 2,
        tender: true,
      }),
      o(
        'blinder',
        'Lui forger une plaque',
        {
          text: 'Il fait le tour du convoi pour la montrer. Deux fois.',
          flag: 'huit-3',
          wagon: 15,
          beast: 15,
        },
        { needs: { wagon: 'forge' } },
      ),
      o('peindre', 'Repeindre son numéro', {
        text: 'Il voulait un 9. On ne saura jamais pourquoi, mais tout le monde l’a trouvé juste.',
        flag: 'huit-3',
        heroPoint: true,
        heal: 10,
      }),
    ],
  },

  // ------------------------------------------------------------------------------------------
  // Le convoi de Brasse
  {
    id: 'brasse-1',
    tale: 'brasse',
    name: 'Un équipage sans convoi',
    text: 'Onze personnes marchent en file sur la Route, à la place exacte où seraient les wagons. La première tient des rênes, avec rien au bout. « Capitaine Brasse. Ne nous dépassez pas trop vite, les roues sont fragiles. »',
    options: [
      o('saluer', 'Saluer comme on salue un convoi', {
        text: 'Elle rend le salut. Derrière, quelqu’un actionne une cloche qu’il n’a pas.',
        flag: 'brasse-1',
        rep: ['deteles', 1],
      }),
      o(
        'vivres',
        'Leur laisser des vivres',
        {
          text: 'Ils les rangent dans le wagon qui n’existe pas. Ils tombent. Ils les ramassent, très dignes.',
          flag: 'brasse-1',
          rep: ['deteles', 2],
        },
        { cost: { gold: 12 } },
      ),
      o('verite', 'Leur dire que le convoi n’est plus là', {
        text: '« On sait. » Un temps. « C’est pour les enfants. » Il n’y a pas d’enfants.',
        flag: 'brasse-1',
        heroPoint: true,
        rep: ['deteles', -1],
      }),
    ],
  },
  {
    id: 'brasse-2',
    tale: 'brasse',
    name: 'Neuf',
    needs: { flag: 'brasse-1' },
    text: 'Ils ne sont plus que neuf. Brasse a trouvé son convoi. Il est dans la nuit, à une heure derrière vous, et il roule encore. Elle ne demande pas d’aide. Elle demande l’heure.',
    options: [
      o(
        'corde',
        'Leur prêter des cordes et des torches',
        {
          text: 'Vous attendez au bord du noir. On entend une cloche. Une vraie, cette fois.',
          flag: 'brasse-2',
          lead: -1,
          rep: ['deteles', 2],
        },
        { cost: { fuel: 1 } },
      ),
      o(
        'plan',
        'Lui expliquer comment sauter à bord',
        {
          text: 'Elle vous écoute comme une élève. Elle avait pensé à tout, sauf au retour.',
          flag: 'brasse-2',
          rep: ['deteles', 1],
          heroPoint: true,
        },
        {
          check: { skill: 'athletics', dc: 18 },
          ko: {
            text: 'Elle vous écoute poliment. Ils partent à neuf. On ne saura pas à combien ils sont arrivés.',
            flag: 'brasse-2',
            rep: ['deteles', 1],
          },
        },
      ),
      o('non', 'Garder ses distances avec la nuit', {
        text: 'Elle remonte son col. « Vous avez raison. Merci pour l’heure. »',
        flag: 'brasse-2x',
        lead: 1,
        rep: ['deteles', -1],
      }),
    ],
  },
  {
    id: 'brasse-3',
    tale: 'brasse',
    name: 'La cloche',
    needs: { flag: 'brasse-2' },
    text: 'Un convoi vous double par la droite, noir de suie, un essieu en moins, et la cloche à toute volée. Brasse est debout sur le toit. Ils sont quatorze. « On en a trouvé d’autres dedans ! »',
    options: [
      o('escorte', 'Rouler ensemble un moment', {
        text: 'Deux convois côte à côte. La nuit y réfléchit à deux fois.',
        flag: 'brasse-ami',
        lead: 2,
        heal: 10,
      }),
      o('wagon', 'Accepter le wagon qu’elle vous donne', {
        text: '« Il est de trop. On a grandi avec moins. » Il sent la fumée et la soupe.',
        flag: 'brasse-ami',
        oldWagon: true,
      }),
      o('equipier', 'Prendre celui qui veut voir le bout', {
        text: 'Il monte avec sa lance et son écuelle. Il ne parle que de la cloche.',
        flag: 'brasse-ami',
        guard: true,
        works: 3,
      }),
    ],
  },

  // ------------------------------------------------------------------------------------------
  // Celui qui poussait
  {
    id: 'dieu-1',
    tale: 'dieu',
    name: 'Tout le monde a fait le même rêve',
    text: 'Au réveil, personne n’ose commencer. Puis le pilote dit : « Une main. Contre quelque chose de chaud. » Et chacun, à son tour, regarde sa paume.',
    options: [
      o(
        'raconter',
        'Se le raconter jusqu’au bout',
        {
          text: 'Mis bout à bout, cela fait un geste : pousser. Pas tomber. Quelqu’un a poussé, puis a lâché.',
          flag: 'dieu-1',
          heroPoint: true,
        },
        {
          check: { skill: 'occultism', dc: 16 },
          ko: {
            text: 'Les morceaux ne collent pas. On se dispute pour une main gauche.',
            flag: 'dieu-1',
            beast: 5,
          },
        },
      ),
      o('travailler', 'Donner du travail à tout le monde', {
        text: 'On graisse, on cloue, on ne parle pas. Les wagons n’ont jamais été aussi propres.',
        flag: 'dieu-1',
        wagon: 15,
      }),
    ],
  },
  {
    id: 'dieu-2',
    tale: 'dieu',
    name: 'L’empreinte',
    needs: { flag: 'dieu-1' },
    text: 'Une vallée en forme de main. Les doigts pointent vers l’ouest. Au creux de la paume, la pierre a fondu, puis repris, il y a longtemps. Quelqu’un a construit une chapelle dans la ligne de vie, et l’a abandonnée.',
    options: [
      o('paume', 'Descendre au creux de la paume', {
        text: 'La braise y affleure. Et une phrase gravée, à hauteur d’enfant : « Il a dit qu’il avait mal au bras. »',
        flag: 'dieu-2',
        fuel: 3,
        lead: -1,
      }),
      o(
        'chapelle',
        'Fouiller la chapelle',
        {
          text: 'Un livre de prières. Ce ne sont pas des prières : ce sont des excuses.',
          flag: 'dieu-2',
          works: 5,
          heroPoint: true,
        },
        {
          check: { skill: 'religion', dc: 18 },
          ko: {
            text: 'Des bancs, de la cire, et une chaise tournée vers le mur.',
            flag: 'dieu-2',
            works: 3,
          },
        },
      ),
      o(
        'os',
        'Écouter ce que l’os a à dire',
        {
          text: 'Le bras n’est pas tombé tout seul. On l’a laissé tomber. Ils étaient plusieurs, et l’un d’eux avait un miroir.',
          flag: 'dieu-verite',
          heroPoint: true,
          harm: { count: 2, sides: 6 },
        },
        { needs: { wagon: 'chapelle' } },
      ),
    ],
  },
  {
    id: 'dieu-3',
    tale: 'dieu',
    name: 'Le battement',
    needs: { flag: 'dieu-2' },
    text: 'Vers midi, tout s’arrête une seconde : les roues, la poussière, les cœurs. Puis un coup, très loin, à l’ouest. Puis tout repart. Grand-Mère a les larmes aux yeux.',
    options: [
      o(
        'compter',
        'Compter jusqu’au suivant',
        {
          text: 'Onze jours, trois heures, et une fraction. On saura désormais quand s’accrocher.',
          flag: 'dieu-3',
          lead: 2,
        },
        {
          check: { skill: 'perception', dc: 18 },
          ko: {
            text: 'On perd le compte au deuxième jour. Quelqu’un a ri.',
            flag: 'dieu-3',
            lead: 1,
          },
        },
      ),
      o('bete', 'Rester avec Grand-Mère', {
        text: 'Elle pose sa tête sur votre épaule. C’est très lourd. On ne bouge pas.',
        flag: 'dieu-3',
        beast: 25,
        tender: true,
      }),
    ],
  },

  // ------------------------------------------------------------------------------------------
  // Ce qui n'arrive qu'une fois
  {
    id: 'puits-sec',
    name: 'Un puits à sec',
    text: 'Le seau remonte avec du sable et un mot : « Essayez plus bas. » Le suivant : « Encore. » La corde est neuve.',
    options: [
      o('corde', 'Prendre la corde et le seau', {
        text: 'En bas, quelqu’un tire un petit coup, pour voir.',
        works: 4,
      }),
      o(
        'bas',
        'Essayer plus bas',
        { text: 'De l’eau, froide, et un dernier mot : « Merci d’avoir insisté. »', heal: 15 },
        {
          check: { skill: 'athletics', dc: 18 },
          ko: {
            text: 'Encore. Encore. Encore. On a perdu une heure et l’envie de boire.',
            lead: -1,
          },
        },
      ),
      o(
        'citerne',
        'Remplir le puits',
        {
          text: 'Cent litres de la Citerne. La corde se détend, comme une main qui lâche. Les Dételés en parleront.',
          rep: ['deteles', 2],
        },
        { needs: { wagon: 'citerne' } },
      ),
    ],
  },
  {
    id: 'pendu',
    name: 'Le pendu poli',
    text: 'Un homme pend à un signal, tête en bas, par un pied. « Ne vous dérangez pas. J’ai demandé qu’on me laisse réfléchir. Si vous avez du sel, par contre. »',
    options: [
      o(
        'decrocher',
        'Le décrocher quand même',
        { text: 'Il est contrarié, puis reconnaissant. Il vous paie pour les deux.', gold: 20 },
        {
          check: { skill: 'acrobatics', dc: 16 },
          ko: {
            text: 'Le signal cède. Il réfléchissait à cela, justement.',
            works: 2,
            harm: { count: 1, sides: 10 },
          },
        },
      ),
      o(
        'sel',
        'Lui donner du sel',
        {
          text: '« Vous êtes les premiers à écouter la question. » Il vous indique une piste, à l’envers.',
          lead: 1,
        },
        { cost: { gold: 4 } },
      ),
    ],
  },
  {
    id: 'marche-ombres',
    name: 'Le marché aux ombres',
    text: 'Des tréteaux, des draps, et des ombres pliées en quatre. « Peu portées. Celle-ci vient d’un notaire. » On rachète aussi.',
    options: [
      o('vendre', 'Vendre la sienne, à moitié prix', {
        text: 'On se sent léger. Les Cavaliers approuvent toujours les gens sans ombre. Les autres se retournent.',
        gold: 30,
        rep: ['cavaliers', 1],
        also: ['eteints', -1],
      }),
      o(
        'acheter',
        'En acheter une pour Grand-Mère',
        {
          text: 'Celle d’un éléphant. Elle marche dedans avec précaution, puis avec orgueil.',
          beast: 20,
          tender: true,
        },
        { cost: { gold: 12 } },
      ),
      o(
        'voler',
        'En glisser une dans sa manche',
        { text: 'Elle est froide, et elle apprend vite.', heroPoint: true, gold: 8 },
        {
          check: { skill: 'stealth', dc: 18 },
          ko: {
            text: 'Le marchand garde la vôtre en caution. On la récupère le soir, froissée.',
            gold: -12,
          },
        },
      ),
    ],
  },
  {
    id: 'noces',
    name: 'Une noce',
    text: 'Deux convois sont arrêtés nez à nez au milieu de la Route, et on danse entre les deux. La mariée est de la Compagnie, le marié est un Ferrailleur. Les deux familles cherchent un témoin neutre.',
    options: [
      o(
        'temoin',
        'Être le témoin',
        {
          text: 'Personne ne se bat. C’est un très beau mariage.',
          lead: -1,
          rep: ['compagnie', 1],
          also: ['ferrailleurs', 1],
          heal: 10,
        },
        {
          check: { skill: 'diplomacy', dc: 16 },
          ko: {
            text: 'On se bat un peu. C’est un très beau mariage.',
            lead: -1,
            rep: ['ferrailleurs', 1],
            harm: { count: 2, sides: 6 },
          },
        },
      ),
      o('buffet', 'Passer par le buffet', {
        text: 'Vous avez les bras pleins, et aucune invitation.',
        heal: 10,
        works: 2,
      }),
      o('contourner', 'Contourner sans klaxonner', {
        text: 'On vous fait signe quand même.',
        beast: 5,
      }),
    ],
  },
  {
    id: 'mue',
    name: 'Grand-Mère mue',
    text: 'Une plaque de son flanc se détache, puis une autre. Dessous, la peau est neuve, rose, et couverte de rivets qui n’étaient pas là avant.',
    options: [
      o('plaques', 'Ramasser les plaques', {
        text: 'Du bon métal, et tiède. Elle vous regarde les ranger avec un drôle d’air.',
        works: 6,
      }),
      o(
        'huiler',
        'Huiler la peau neuve',
        {
          text: 'Elle ronronne. Les wagons vibrent. Tout ce qui était mal vissé tombe.',
          beast: 25,
        },
        {
          check: { skill: 'nature', dc: 16 },
          ko: {
            text: 'Elle est chatouilleuse. On l’ignorait.',
            beast: 10,
            harm: { count: 2, sides: 6 },
          },
        },
      ),
    ],
  },
  {
    id: 'echo',
    name: 'L’écho en avance',
    text: 'Ici, l’écho répond avant qu’on parle. Il vient de dire « Attention à la roue », avec la voix du pilote. Le pilote n’a encore rien dit.',
    options: [
      o('roue', 'Vérifier la roue', {
        text: 'Fendue jusqu’au moyeu. On la change. L’écho dit merci.',
        wagon: 10,
      }),
      o(
        'question',
        'Attendre une réponse, puis trouver la question',
        { text: '« Quarante pas à gauche. » Il fallait demander où était l’argent.', gold: 30 },
        {
          check: { skill: 'occultism', dc: 18 },
          ko: {
            text: '« Non. » On a essayé beaucoup de questions. Aucune n’allait mieux qu’une autre.',
            lead: -1,
          },
        },
      ),
    ],
  },
  {
    id: 'percepteur-vide',
    name: 'Le péage sans gardien',
    text: 'Un poste de la Compagnie, ouvert, vide. La caisse aussi est ouverte, et elle est pleine. Une pancarte : « Je reviens. »',
    options: [
      o(
        'payer',
        'Payer, et prendre un reçu',
        { text: 'Le tampon est encore humide.', rep: ['compagnie', 2] },
        { cost: { gold: 8 } },
      ),
      o('caisse', 'Prendre la caisse', {
        text: 'La pancarte, au dos : « Je suis revenu. »',
        gold: 30,
        rep: ['compagnie', -2],
      }),
      o('attendre', 'L’attendre pour lui dire deux mots', {
        text: 'Il revient. Il pleurait dans le désert, sur ses horaires. On l’écoute. Il lève la barrière lui-même.',
        rep: ['compagnie', 1],
        lead: -1,
        heroPoint: true,
      }),
    ],
  },
  {
    id: 'harpon',
    name: 'Un harpon dans la porte',
    text: 'Il est là depuis la dernière poursuite. Au bout du câble, à trois cents pas, un Ferrailleur se laisse traîner sur une tôle. Il lit.',
    options: [
      o('remonter', 'Le remonter à bord', {
        text: '« Déjà ? » Il laisse la tôle, le harpon et la moitié du livre.',
        card: 1,
        rep: ['ferrailleurs', 1],
      }),
      o('couper', 'Couper le câble', {
        text: 'Il glisse encore un bon moment, sans lever les yeux.',
        works: 5,
      }),
      o(
        'livre',
        'Lui demander comment ça finit',
        {
          text: '« Mal, mais c’est bien écrit. » Il vous prête sa clé de douze en gage.',
          wagon: 10,
          rep: ['ferrailleurs', 1],
        },
        {
          check: { skill: 'society', dc: 18 },
          ko: { text: '« Vous n’avez pas lu le premier, ça se voit. »', works: 1 },
        },
      ),
    ],
  },
  {
    id: 'tempete',
    name: 'Une tempête de verre',
    text: 'Le sable a fondu en plein jour, et le vent l’apporte en morceaux. On l’entend avant de le voir : comme un lustre qui marche.',
    options: [
      o('abri', 'Bâcher et attendre', {
        text: 'Rien de cassé. On ramasse des couteaux partout pendant trois jours.',
        lead: -1,
        works: 3,
      }),
      o(
        'foncer',
        'Foncer au travers',
        { text: 'On sort de l’autre côté en avance, et très brillants.', lead: 1 },
        {
          check: { skill: 'reflex', dc: 18 },
          ko: {
            text: 'On sort de l’autre côté.',
            lead: 1,
            wagon: -15,
            harm: { count: 2, sides: 6 },
          },
        },
      ),
      o(
        'serre',
        'Ouvrir la Serre',
        {
          text: 'Le verre se pose de lui-même sur les châssis, pièce par pièce. Personne n’a rien demandé.',
          wagon: 20,
        },
        { needs: { wagon: 'serre' } },
      ),
    ],
  },
  {
    id: 'statue',
    name: 'La statue du conducteur inconnu',
    text: 'Un socle au bord de la Route, et des bottes de bronze dessus. Seulement les bottes. Le reste est parti à pied, d’après les traces.',
    options: [
      o('suivre', 'Suivre les traces', {
        text: 'Elles mènent à une cache, puis à un banc. Il est assis dessus. Il a l’air bien.',
        thing: true,
        lead: -1,
      }),
      o('bottes', 'Cirer les bottes', {
        text: 'Une vieille coutume. Vous venez de l’inventer. Grand-Mère a trouvé cela très correct.',
        tender: true,
      }),
      o('fondre', 'Fondre les bottes', {
        text: 'Du bronze honnête. Cette nuit-là, on entend marcher pieds nus autour du convoi.',
        works: 5,
        trouble: true,
      }),
    ],
  },
  {
    id: 'enfants',
    name: 'Trois enfants et une taxe',
    text: 'Trois gamins ont tendu une ficelle en travers de la Route. « C’est un barrage. On prend une histoire ou une pièce. » La petite tient un caillou, au cas où.',
    options: [
      o(
        'histoire',
        'Payer en histoire',
        {
          text: 'Ils baissent la ficelle au meilleur moment, et exigent la suite à crédit.',
          heroPoint: true,
          rep: ['deteles', 1],
        },
        {
          check: { skill: 'diplomacy', dc: 16 },
          ko: { text: '« C’est tout ? » On ajoute une pièce, puis une autre.', gold: -8 },
        },
      ),
      o(
        'piece',
        'Payer en pièces',
        {
          text: 'Ils vous font un reçu. C’est un dessin de Grand-Mère, avec trop de pattes. Elle le garde.',
          rep: ['deteles', 1],
          beast: 10,
        },
        { cost: { gold: 4 } },
      ),
      o('ficelle', 'Passer au travers', {
        text: 'La ficelle casse. Le caillou vise juste.',
        harm: { count: 1, sides: 4 },
        lead: 1,
      }),
    ],
  },
  {
    id: 'meteore',
    name: 'Une dent est tombée',
    text: 'Un éclat du dieu, tombé cette nuit. Il fume encore. Quatre équipages tournent déjà autour en se surveillant : Cavaliers, Ferrailleurs, Compagnie, et deux Éteints qui, eux, ne tournent pas.',
    options: [
      o(
        'partager',
        'Proposer de partager',
        {
          text: 'Cinq parts, au burin. Tout le monde se croit volé : c’est donc juste.',
          fuel: 2,
          rep: ['ferrailleurs', 1],
          also: ['compagnie', 1],
        },
        {
          check: { skill: 'diplomacy', dc: 20 },
          ko: {
            text: 'La réunion tourne court. On repart avec des miettes et un œil noir.',
            fuel: 1,
            harm: { count: 2, sides: 6 },
          },
        },
      ),
      o('rafler', 'Le rafler en roulant', {
        text: 'Grand-Mère se baisse sans ralentir. Derrière, quatre équipages découvrent qu’ils ont un ennemi commun.',
        fuel: 5,
        trouble: true,
        rep: ['cavaliers', -1],
        also: ['ferrailleurs', -1],
      }),
      o('rendre', 'Le laisser aux deux Éteints', {
        text: 'L’un le prend, l’autre le porte. Ils le ramènent, dirait-on. On ne sait pas où.',
        rep: ['eteints', 2],
        also: ['cavaliers', -1],
      }),
    ],
  },
  {
    id: 'jeu',
    name: 'Une partie de cartes',
    text: 'Quatre joueurs, autour d’un feu. Il manque quelqu’un. « On joue des souvenirs. Les petits, d’abord. Vous n’êtes pas obligé de savoir ce que vous misez. »',
    options: [
      o(
        'petit',
        'Miser un petit souvenir',
        {
          text: 'Vous gagnez une enfance à la mer. Elle n’est pas à vous, mais elle est très bien.',
          heroPoint: true,
          heal: 10,
        },
        {
          check: { skill: 'deception', dc: 18 },
          ko: {
            text: 'Vous perdez quelque chose. On ne vous dira pas quoi. Vous souriez moins à la soupe.',
            harm: { count: 2, sides: 6 },
          },
        },
      ),
      o(
        'pieces',
        'Ne jouer que des pièces',
        { text: 'Ils s’ennuient, et jouent mal.', gold: 15 },
        {
          check: { skill: 'perception', dc: 16 },
          ko: { text: 'Ils s’ennuient, et jouent bien.', gold: -12 },
        },
      ),
      o('partir', 'Saluer et reprendre la route', {
        text: 'Le plus vieux relève son jeu. Il avait votre nom en main.',
        beast: 5,
      }),
    ],
  },
  {
    id: 'epidemie',
    name: 'Le wagon en quarantaine',
    text: 'Un wagon seul, une croix sur la porte, un médecin assis devant. « Ils rient. C’est tout. Ils n’arrivent plus à s’arrêter. Deux en sont morts, très contents. »',
    options: [
      o(
        'soigner',
        'Entrer les aider',
        {
          text: 'Une histoire triste, bien racontée, et du bouillon. Ils pleurent enfin.',
          rep: ['deteles', 2],
        },
        {
          check: { skill: 'medicine', dc: 18 },
          ko: {
            text: 'On en ressort en riant. Cela passe au bout de deux jours, avec les côtes.',
            rep: ['deteles', 1],
            heal: -8,
          },
        },
      ),
      o(
        'fagot',
        'Laisser entrer le docteur Fagot',
        {
          text: 'Il entre, il dit trois mots. Un silence épouvantable. « Guéris. Ne me demandez pas ce que j’ai dit. »',
          rep: ['deteles', 2],
          gold: 15,
        },
        { needs: { passenger: 'medecin' } },
      ),
      o('passer', 'Passer, fenêtres fermées', {
        text: 'On les entend longtemps. Quelqu’un, à bord, sourit et se reprend.',
        lead: 1,
        rep: ['deteles', -1],
      }),
    ],
  },
  {
    id: 'duel',
    name: 'Le char qui vous attendait',
    text: 'Un char du Zénith, seul, rangé en travers. Un vieux Lancier en descend. « J’ai raté ma mort trois fois. On m’a dit que vous étiez doués. Une passe, loyale, devant eux. » Ils sont douze, sur la dune, à regarder.',
    options: [
      o(
        'passe',
        'Lui accorder une passe',
        {
          text: 'Il tombe bien. Les douze disent son nom, puis ils demandent le vôtre, avec respect.',
          card: 2,
          rep: ['cavaliers', 2],
        },
        {
          check: { skill: 'athletics', dc: 20 },
          ko: {
            text: 'Il gagne. Il en est désolé, et cela se voit. Il vous aide à remonter.',
            rep: ['cavaliers', 1],
            harm: { count: 3, sides: 6 },
          },
        },
      ),
      o(
        'refuser',
        'Lui proposer de vivre',
        { text: 'Il y pense vraiment. Il monte. Il ronfle.', guard: true, rep: ['cavaliers', -1] },
        {
          check: { skill: 'religion', dc: 20 },
          ko: {
            text: 'Il y pense vraiment, puis il remonte sur son char. Les douze ont sifflé.',
            rep: ['cavaliers', -1],
          },
        },
      ),
    ],
  },
  {
    id: 'cloche',
    name: 'La cloche du noir',
    text: 'Derrière, dans la nuit, une cloche sonne l’heure du repas. Tout le monde à bord a faim en même temps. Même Grand-Mère s’est tournée.',
    options: [
      o(
        'repondre',
        'Répondre à la cloche',
        {
          text: 'On pose dix assiettes au bord de la Route. Au matin, elles sont lavées, et empilées.',
          rep: ['eteints', 2],
        },
        { cost: { gold: 8 } },
      ),
      o(
        'oreilles',
        'Se boucher les oreilles et rouler',
        { text: 'On mange froid, très loin.', lead: 1 },
        {
          check: { skill: 'will', dc: 18 },
          ko: {
            text: 'Quelqu’un descend. On le retrouve à table, seul, la serviette nouée. Il a fallu insister.',
            lead: -1,
          },
        },
      ),
    ],
  },
  {
    id: 'convoi-riche',
    name: 'Le convoi aux rideaux',
    text: 'Douze wagons vernis, des rideaux, un orchestre. Ils sont en panne depuis une heure, et ils n’ont jamais été en panne. Une dame demande combien coûte « la chose qui répare ».',
    options: [
      o(
        'juste',
        'Réparer au juste prix',
        {
          text: 'Une goupille. Elle vous fait applaudir par l’orchestre.',
          gold: 20,
          rep: ['compagnie', 1],
        },
        {
          check: { skill: 'crafting', dc: 16 },
          ko: { text: 'Deux goupilles, dont une à vous.', gold: 8 },
        },
      ),
      o(
        'cher',
        'Expliquer que la chose coûte très cher',
        {
          text: 'Elle paie sans regarder. Un domestique, lui, a regardé.',
          gold: 35,
          rep: ['compagnie', -1],
        },
        {
          check: { skill: 'deception', dc: 18 },
          ko: {
            text: 'Elle appelle le chef d’orchestre. C’est aussi le chef des gardes.',
            works: 0,
            trouble: true,
          },
        },
      ),
      o('deteles', 'Prévenir les Dételés du coin', {
        text: 'Le convoi aux rideaux change de mains sans un cri. L’orchestre est resté.',
        works: 4,
        rep: ['deteles', 2],
        also: ['compagnie', -2],
      }),
    ],
  },
  {
    id: 'nine-compte',
    name: 'Nine s’est arrêtée de compter',
    needs: { passenger: 'nine' },
    text: 'Elle est assise, les mains à plat. « Avant, il manquait toujours un rivet. Ce matin, le compte est bon. Je n’aime pas quand le compte est bon. »',
    options: [
      o(
        'chercher',
        'Chercher avec elle ce qui est en trop',
        {
          text: 'Un rivet neuf, creux, et un mouchard de la Compagnie dedans. Elle recompte, soulagée.',
          works: 3,
          lead: 1,
        },
        {
          check: { skill: 'perception', dc: 18 },
          ko: { text: 'On ne trouve pas. Elle, si, le lendemain : elle ne dit pas quoi.', lead: 1 },
        },
      ),
      o('enlever', 'En arracher un, pour elle', {
        text: 'Quarante. Elle le garde dans sa poche. Elle vous en doit un.',
        heroPoint: true,
        wagon: -5,
      }),
    ],
  },
  {
    id: 'veuve-siffle',
    name: 'Marthe siffle juste',
    needs: { passenger: 'veuve' },
    text: 'Elle siffle un air, et Grand-Mère répond d’une note, très basse. Tout le convoi vibre. « C’est ce qu’il lui chantait. Il ne savait pas qu’elle écoutait. »',
    options: [
      o('chanter', 'Reprendre l’air avec elles', {
        text: 'Tout le monde chante faux. Grand-Mère accélère, par pudeur.',
        beast: 25,
        tender: true,
        lead: 1,
      }),
      o(
        'paroles',
        'Lui demander les paroles',
        { text: '« C’est un horaire de convois. » Il est exact. Il l’est encore.', lead: 2 },
        {
          check: { skill: 'diplomacy', dc: 16 },
          ko: { text: '« Non, cela, c’est à moi. » Elle siffle autre chose.', beast: 10 },
        },
      ),
    ],
  },
  {
    id: 'prison',
    name: 'Les prisonniers sans gardien',
    text: 'Huit hommes enchaînés l’un à l’autre avancent au pas. Le gardien est mort hier. « On finit le trajet, monsieur. On a signé. »',
    options: [
      o(
        'briser',
        'Briser la chaîne',
        {
          text: 'Ils restent en ligne encore un moment. Puis l’un d’eux tourne à gauche, pour voir.',
          rep: ['deteles', 2],
          also: ['compagnie', -1],
        },
        {
          check: { skill: 'athletics', dc: 16 },
          ko: {
            text: 'La chaîne tient. On les conduit chez un forgeron. Cela prend l’après-midi.',
            rep: ['deteles', 1],
            lead: -1,
          },
        },
      ),
      o('livrer', 'Les livrer au bout du trajet', {
        text: 'La Compagnie paie au poids. On signe à la place du mort.',
        gold: 30,
        rep: ['compagnie', 1],
        also: ['deteles', -2],
      }),
      o('embaucher', 'En prendre un, et la chaîne', {
        text: 'La chaîne servira. Lui aussi : il se réveille avant tout le monde.',
        guard: true,
        works: 1,
      }),
    ],
  },
  {
    id: 'haine-midi',
    name: 'Votre portrait',
    needs: { hated: ['cavaliers', -2] },
    text: 'Sur chaque borne, désormais, il y a votre visage. Il est ressemblant, et même flatteur. Dessous : « Qui les verra tomber sera vu. Midi. »',
    options: [
      o('moustache', 'Dessiner des moustaches', {
        text: 'À la dixième borne, tout le monde s’y met. On n’a pas ri comme cela depuis les Salines.',
        heroPoint: true,
      }),
      o(
        'chapeau',
        'Changer les noms',
        {
          text: 'Vous avez mis celui d’un Crieur connu. Cela occupera ces messieurs une bonne semaine.',
          rep: ['cavaliers', 1],
          lead: 1,
        },
        {
          check: { skill: 'deception', dc: 18 },
          ko: {
            text: 'La peinture n’était pas sèche. On vous a vu faire, et on vous a trouvé moins bien qu’en portrait.',
            trouble: true,
          },
        },
      ),
    ],
  },
  {
    id: 'ami-eteints',
    name: 'Une place gardée',
    needs: { liked: ['eteints', 2] },
    text: 'Au bord du noir, un Éteint a mis une chaise. Il montre la chaise, puis vous, puis il fait non de la tête, et sourit autant qu’il peut. Pas maintenant. Mais elle est là.',
    options: [
      o('asseoir', 'S’y asseoir une minute', {
        text: 'Il fait bon. On vous dit à l’oreille par où passe la suite.',
        lead: 2,
      }),
      o('coussin', 'Y poser un coussin', {
        text: 'Il le tâte, l’essaie, le remet. Ils sont plusieurs à vouloir essayer.',
        rep: ['eteints', 1],
        heroPoint: true,
      }),
    ],
  },
];

export const ROAD_EVENTS: readonly RoadEvent[] = [
  ...TOLD,
  ...HERO_ROAD_EVENTS,
  ...ACT_EVENTS,
  ...CAPTIVE_EVENTS,
  ...PRIZE_EVENTS,
].map((e) => {
  const walk = ADVENTURES[e.id];
  return walk ? { ...e, walk } : e;
});

export const roadEventById = (id: string | undefined): RoadEvent | undefined =>
  ROAD_EVENTS.find((e) => e.id === id);
