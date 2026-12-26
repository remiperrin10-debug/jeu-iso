/** Événements de la Couturière, de Décompte et d'Ismérie (26/12/2026). Textes inventés pour le jeu. */
import type { EventDef } from './events.ts';

export const HERO_EVENTS_2: readonly EventDef[] = [
  // --- La Couturière ---
  {
    id: 'couturiere-commande',
    kit: 'couturiere',
    image: 'refugies',
    title: 'Une commande pour demain matin',
    text: 'Une femme apporte un drap et les mesures de son mari. Il est debout derrière elle. Il a l’air au courant.',
    choices: [
      {
        label: 'Reprendre les mesures, longtemps',
        check: 'medicine',
        success: {
          text: 'Trois points au bon endroit. Il repart avec son drap sur l’épaule, déçu et vivant.',
          trait: true,
        },
        failure: {
          text: 'Les mesures étaient justes. Vous n’avez pas fait payer.',
          scars: ['cauchemars'],
        },
      },
      {
        label: 'Coudre le drap',
        success: { text: 'Il a demandé des poches. On ne sait jamais.', gold: 25 },
      },
      {
        label: 'Rendre le tissu',
        success: { text: '« Alors il attendra. » Il s’assied, d’ailleurs.' },
      },
    ],
  },
  {
    id: 'couturiere-visiteur',
    kit: 'couturiere',
    image: 'spectre',
    title: 'Le quarante et unième',
    text: 'Il est revenu. Vos points ont tenu. Il voudrait savoir s’il peut les enlever, ou si c’est ce qui fait la différence.',
    choices: [
      {
        label: 'Tirer sur le fil, pour voir',
        check: 'occultism',
        success: {
          text: 'Il se défait proprement, avec un soupir de laine. Vous gardez le fil : il servira encore.',
          relic: true,
        },
        failure: {
          text: 'Il se défait, mais pas tout seul. Le bout du fil était à vous.',
          scars: ['cote'],
        },
      },
      {
        label: 'Lui trouver un poste',
        success: { text: 'Il ne dort pas, ne mange pas, et fait peur aux autres.', guards: 1 },
      },
      {
        label: 'Lui dire de ne jamais éternuer',
        success: { text: 'Il s’en va très droit, à petits pas.', gold: 10 },
      },
    ],
  },
  {
    id: 'couturiere-ombre',
    kit: 'couturiere',
    image: 'marchand',
    title: 'L’apprentie',
    text: 'Elle a neuf ans, des mains sûres et une question : « Quand on coud deux gens ensemble, lequel des deux a mal en premier ? »',
    choices: [
      {
        label: 'Lui apprendre le bon point',
        check: 'crafting',
        success: {
          text: 'Le soir, elle a cousu deux poules. Elles marchent au pas. C’est horrible, et c’est du beau travail.',
          trait: true,
          pieces: 3,
        },
        failure: {
          text: 'Elle vous a cousu la manche à la table. Vous n’avez rien senti, ce qui vous inquiète.',
          scars: ['main'],
        },
      },
      {
        label: 'Lui répondre la vérité',
        success: {
          text: '« Celui qui aime l’autre. » Elle a hoché la tête, et rangé son dé.',
          heroPoint: true,
        },
      },
      {
        label: 'La renvoyer à ses parents',
        success: {
          text: 'Elle vous montre deux linceuls, au fond de la cour. Les vôtres.',
          scars: ['epuise'],
        },
      },
    ],
  },
  // --- Décompte ---
  {
    id: 'decompte-inspecteur',
    kit: 'decompte',
    image: 'eclaireurs',
    title: 'Contrôle des comptes',
    text: 'Un petit homme gris ouvre un registre pareil au vôtre. « Il vous manque un mort. Page 212. Nous pouvons attendre. »',
    choices: [
      {
        label: 'Refaire l’addition devant lui',
        check: 'society',
        success: {
          text: 'C’était une tache d’encre. Il s’excuse, et vous laisse sa gomme.',
          trait: true,
        },
        failure: {
          text: 'Il manquait bien un mort. Il regarde les défenseurs, un par un, en mouillant son crayon.',
          scars: ['marque'],
        },
      },
      {
        label: 'Proposer un pot-de-vin',
        cost: { gold: 30 },
        success: {
          text: 'Il l’inscrit à la bonne colonne, et vous rend la monnaie en matériel.',
          relic: true,
        },
      },
      {
        label: 'Le compter, lui',
        check: 'intimidation',
        success: { text: 'Il s’en va très vite, sans finir sa phrase.', gold: 20 },
        failure: { text: '« Un », dit-il. Et il sourit.', scars: ['cauchemars'] },
      },
    ],
  },
  {
    id: 'decompte-de-truque',
    kit: 'decompte',
    image: 'des',
    title: 'Le dé qui tombe toujours sur six',
    text: 'Le soldat est désespéré. « Je gagne tout. Plus personne ne veut jouer avec moi. » Il pousse le dé vers vous comme une bête malade.',
    choices: [
      {
        label: 'L’examiner',
        check: 'crafting',
        success: {
          text: 'Il n’est pas truqué. Il est fidèle. Vous lui faites une place parmi les autres.',
          trait: true,
        },
        failure: {
          text: 'Vous l’avez ouvert. Il n’y avait rien dedans, sauf un petit cri.',
          scars: ['cauchemars'],
        },
      },
      {
        label: 'Le lui racheter',
        cost: { gold: 10 },
        success: {
          text: 'Le soir même, il a perdu ses bottes. Il rayonne.',
          heroPoint: true,
          scars: ['ferveur'],
        },
      },
      {
        label: 'Lui conseiller de changer d’amis',
        success: { text: 'Il a noté l’idée. Vous aussi.', gold: 5 },
      },
    ],
  },
  {
    id: 'decompte-horloger',
    kit: 'decompte',
    image: 'forgeron',
    title: 'Celui qui vous a remonté',
    text: 'Votre constructeur est vieux, et il a compté aussi. « Il me reste onze jours. Voulez-vous vérifier ? »',
    choices: [
      {
        label: 'Vérifier',
        check: 'medicine',
        hard: 2,
        success: {
          text: 'Douze. Il pleure un peu, puis se met au travail : un jour entier, c’est immense.',
          permanent: true,
          trait: true,
        },
        failure: {
          text: 'Onze. Vous arrondissez à voix haute. Il vous remercie d’avoir menti.',
          trait: true,
        },
      },
      {
        label: 'Lui demander à quoi vous servez',
        success: {
          text: '« À arriver au bout. » Il vous donne ses outils : il n’en aura plus l’usage.',
          pieces: 8,
        },
      },
      {
        label: 'Dire que vous n’avez pas le temps',
        success: { text: 'Il a ri si fort qu’il a perdu une heure.' },
      },
    ],
  },
  // --- Ismérie ---
  {
    id: 'ismerie-client',
    kit: 'ismerie',
    image: 'marchand',
    title: 'Un client mécontent',
    text: '« Vous m’aviez promis un mari pour l’automne. » Elle en a trois. Ils attendent dehors, et ils ne s’entendent pas.',
    choices: [
      {
        label: 'Prédire qu’il n’en restera qu’un',
        check: 'deception',
        success: {
          text: 'Ils sont partis se battre. Le ciel, lui, a ricané et pris la plume.',
          law: true,
        },
        failure: {
          text: 'Ils ont trouvé cela très juste, et c’est à vous qu’ils en veulent.',
          scars: ['cote'],
        },
      },
      {
        label: 'La rembourser, mari par mari',
        cost: { gold: 20 },
        success: { text: 'Elle en garde un, finalement. Vous rayez une ligne.', pardon: true },
      },
      {
        label: 'Les engager tous les trois',
        check: 'diplomacy',
        success: { text: 'Un seul sait tenir une lance. C’est déjà un mariage réussi.', guards: 1 },
        failure: { text: 'Ils veulent des gages. Et un mari.', gold: -10 },
      },
    ],
  },
  {
    id: 'ismerie-ciel',
    kit: 'ismerie',
    image: 'etoile',
    title: 'Le ciel demande une signature',
    text: 'Une plume descend, tenue par personne, avec un contrat dont la dernière page est blanche. En haut, on se racle la gorge.',
    choices: [
      {
        label: 'Écrire la dernière page vous-même',
        check: 'religion',
        success: {
          text: 'Vous avez mis une clause. Il ne l’a pas lue. Personne ne les lit.',
          law: true,
          trait: true,
        },
        failure: { text: 'Il l’a lue.', scars: ['marque'] },
      },
      {
        label: 'Demander une correction',
        success: {
          text: 'La plume hésite, et raye quelque chose au milieu de vos fautes.',
          pardon: true,
        },
      },
      {
        label: 'Garder la plume',
        success: {
          text: 'Elle se vend très bien. Il y a eu un coup de tonnerre, mais petit.',
          gold: 25,
        },
      },
    ],
  },
  {
    id: 'ismerie-enfant',
    kit: 'ismerie',
    image: 'refugies',
    title: 'L’enfant qui répète tout',
    text: 'Il vous suit depuis trois jours et redit vos phrases à tout le monde. Ce matin il a dit : « Tout ira bien. » Vous ne l’aviez pas dit.',
    choices: [
      {
        label: 'Le dire avec lui',
        check: 'diplomacy',
        success: {
          text: 'La cour entière l’a repris. À ce compte-là, ce n’est plus un mensonge.',
          scars: ['ferveur'],
          law: true,
        },
        failure: {
          text: 'Vous avez toussé au mauvais moment. Tout le monde l’a entendu.',
          scars: ['moral'],
        },
      },
      {
        label: 'Lui apprendre à mentir mieux',
        check: 'deception',
        success: { text: 'Il a vendu votre tente, puis vous l’a rachetée moins cher.', gold: 30 },
        failure: { text: 'Il vous a crue. C’est pire.', scars: ['cauchemars'] },
      },
      {
        label: 'Lui donner une pièce pour se taire',
        cost: { gold: 5 },
        success: { text: 'Il se tait. On entend mieux ce que vous n’avez pas dit.', trait: true },
      },
    ],
  },
];
