/**
 * Survie, étape B : les événements entre les vagues (après les vagues impaires). Un court texte, deux
 * ou trois choix ; certains demandent un jet au magicien, contre le DD de son niveau (GM Core, DD par
 * niveau : 18 au niveau 3, 19 au niveau 4, 20 au niveau 5). Arcanes : compétence maîtrisée d'un
 * magicien d'Intelligence +4. Le reste est inventé pour le jeu.
 */
import { levelDc } from '../combat/spells11.ts';
import type { GameState } from '../state/types.ts';
import type { SurvivalMapId } from '../maps/survivalMaps.ts';
import { survivalMapOf } from '../maps/survivalMaps.ts';
import type { BoonId } from './relics.ts';

export const EVENT_WAVES: readonly number[] = [1, 3, 5, 7, 9];

/** Un événement après chaque vague impaire, mode sans fin compris. */
export function isEventWave(wave: number): boolean {
  return wave % 2 === 1;
}

export type EventCheck = 'arcana' | 'perception' | 'will' | 'fortitude' | 'reflex';

export const CHECK_NAMES: Readonly<Record<EventCheck, string>> = {
  arcana: 'Arcanes',
  perception: 'Perception',
  will: 'Volonté',
  fortitude: 'Vigueur',
  reflex: 'Réflexes',
};

export interface EventEffects {
  /** Pièces d'or gagnées. */
  gold?: number;
  pieces?: number;
  caltrops?: number;
  relic?: boolean;
  /** Un objet permanent au hasard. */
  permanent?: boolean;
  item?: { id: string; qty: number };
  /** Gardes gagnés (positif) ou perdus (négatif). */
  guards?: number;
  heroPoint?: boolean;
  boons?: readonly BoonId[];
}

export interface EventOutcome extends EventEffects {
  text: string;
}

export interface EventChoice {
  label: string;
  /** Ce qu'on sait avant de choisir. */
  hint: string;
  cost?: { gold?: number; pieces?: number };
  check?: EventCheck;
  success: EventOutcome;
  failure?: EventOutcome;
}

export interface EventDef {
  id: string;
  title: string;
  text: string;
  /** Il faut au moins un garde en vie. */
  needsGuard?: boolean;
  /** À ciel ouvert seulement (pas dans la crypte). */
  outdoor?: boolean;
  /** Propre à une carte. */
  mapId?: SurvivalMapId;
  choices: readonly EventChoice[];
}

export const EVENTS: readonly EventDef[] = [
  {
    id: 'refugies',
    title: 'Des réfugiés dans la nuit',
    text: 'Une dizaine de fermiers se présentent, épuisés. L’un d’eux porte encore sa fourche. Un autre évite votre regard.',
    choices: [
      {
        label: 'Les nourrir et les armer',
        hint: '15 po : un garde de plus',
        cost: { gold: 15 },
        success: { text: 'L’homme à la fourche prend son poste sans un mot.', guards: 1 },
      },
      {
        label: 'Les interroger d’abord',
        hint: 'Réussi : deux gardes de plus, sans rien payer. Raté : un espion passe, un quart d’ennemis en plus',
        check: 'perception',
        success: {
          text: 'Vous démasquez l’espion. Les autres, soulagés, se joignent à vous.',
          guards: 2,
        },
        failure: {
          text: 'Au matin, l’un d’eux a disparu. L’ennemi sait maintenant combien vous êtes.',
          boons: ['renforces'],
        },
      },
      {
        label: 'Leur refuser l’entrée',
        hint: 'Rien ne se passe',
        success: { text: 'Ils repartent dans le noir.' },
      },
    ],
  },
  {
    id: 'marchand',
    outdoor: true,
    title: 'Le marchand de minuit',
    text: 'Une roulotte sans cheval s’est arrêtée devant vos défenses. Son propriétaire sourit trop. « Une bonne affaire, avant qu’il ne soit trop tard ? »',
    choices: [
      {
        label: 'Acheter l’objet sous le drap',
        hint: '60 po : une relique',
        cost: { gold: 60 },
        success: { text: 'Le drap tombe. L’objet est plus froid qu’il ne devrait.', relic: true },
      },
      {
        label: 'Acheter ses fioles',
        hint: '15 po : deux potions de soins inférieures',
        cost: { gold: 15 },
        success: {
          text: 'Les fioles sont poussiéreuses, mais le contenu est bon.',
          item: { id: 'potion-soins-inferieure', qty: 2 },
        },
      },
      {
        label: 'Le saluer et fermer',
        hint: 'Rien ne se passe',
        success: { text: 'Quand vous vous retournez, la roulotte a disparu.' },
      },
    ],
  },
  {
    id: 'deserteur',
    title: 'Le déserteur',
    text: 'Vos hommes ramènent un orque blessé, sans arme. Il dit avoir fui sa bande et réclame à boire.',
    choices: [
      {
        label: 'Le faire parler',
        hint: 'Réussi : un cinquième d’ennemis en moins, et effrayés. Raté : il ment, un quart en plus',
        check: 'will',
        success: {
          text: 'Vous soutenez son regard. Il finit par décrire leur route, et vos pièges les y attendent.',
          boons: ['affaiblis', 'effrayes'],
        },
        failure: {
          text: 'Son récit était trop beau. La bande arrive plus nombreuse, et prévenue.',
          boons: ['renforces'],
        },
      },
      {
        label: 'Acheter son bras',
        hint: '15 po : un garde de plus',
        cost: { gold: 15 },
        success: { text: 'Il mord la pièce, hoche la tête et demande où se tenir.', guards: 1 },
      },
      {
        label: 'Le renvoyer',
        hint: 'Rien ne se passe',
        success: { text: 'Il s’éloigne en boitant.' },
      },
    ],
  },
  {
    id: 'autel',
    title: 'L’autel sous les gravats',
    text: 'Un éboulement a découvert une pierre noire creusée d’une rigole. Quelque chose y est encore scellé.',
    choices: [
      {
        label: 'Verser son sang',
        hint: 'Une relique, mais le magicien est fatigué à la prochaine vague',
        success: {
          text: 'La rigole boit. La pierre s’ouvre comme une main.',
          relic: true,
          boons: ['fatigue'],
        },
      },
      {
        label: 'Prier devant la pierre',
        hint: 'Réussi : 8 PV temporaires pour vos défenseurs. Raté : le magicien est fatigué',
        check: 'will',
        success: { text: 'Une chaleur se répand dans les rangs.', boons: ['benis'] },
        failure: { text: 'Quelque chose a répondu, et vous n’avez pas dormi.', boons: ['fatigue'] },
      },
      {
        label: 'La recouvrir',
        hint: 'Rien ne se passe',
        success: { text: 'Trois hommes remettent la terre en place.' },
      },
    ],
  },
  {
    id: 'orage',
    outdoor: true,
    title: 'L’orage approche',
    text: 'Le ciel est vert. Les cheveux de vos gardes se dressent, et la pierre du cœur bourdonne.',
    choices: [
      {
        label: 'Attirer la foudre sur leur camp',
        hint: 'Réussi : un cinquième d’ennemis en moins, et effrayés. Raté : le cœur perd 20 PV',
        check: 'arcana',
        success: {
          text: 'L’éclair tombe où vous l’aviez dit. On entend crier au loin.',
          boons: ['affaiblis', 'effrayes'],
        },
        failure: { text: 'L’éclair vous a mal entendu. Le cœur se fend.', boons: ['fendu'] },
      },
      {
        label: 'Laisser tomber la pluie',
        hint: 'Ennemis plus lents de 10 ft, mais brume pour tous',
        success: {
          text: 'La plaine devient un bourbier noyé de vapeur.',
          boons: ['lents', 'brume'],
        },
      },
      {
        label: 'Tout consolider',
        hint: '2 pièces de construction : aucune conséquence, et 1 point d’héroïsme',
        cost: { pieces: 2 },
        success: {
          text: 'La toiture a tenu. Les hommes vous regardent autrement.',
          heroPoint: true,
        },
      },
      {
        label: 'Attendre que ça passe',
        hint: 'Rien ne se passe',
        success: { text: 'L’orage tourne et s’en va.' },
      },
    ],
  },
  {
    id: 'cache',
    title: 'La cache d’armes',
    text: 'Derrière une cloison, vos gardes trouvent du bois, des clous et des caisses marquées d’un sceau que personne ne connaît.',
    choices: [
      {
        label: 'Fouiller à fond',
        hint: 'Réussi : 16 pièces de construction. Raté : 4',
        check: 'perception',
        success: { text: 'Un double fond : tout y est.', pieces: 16 },
        failure: { text: 'Du bois pourri, pour l’essentiel.', pieces: 4 },
      },
      {
        label: 'Vendre le lot',
        hint: '25 po',
        success: { text: 'Un colporteur emporte tout sans poser de question.', gold: 25 },
      },
    ],
  },
  {
    id: 'coffre',
    title: 'Le coffre scellé',
    text: 'Le dernier ennemi tombé portait un coffre de fer sur le dos. Des runes courent autour de la serrure.',
    choices: [
      {
        label: 'Lire les runes',
        hint: 'Réussi : un objet permanent. Raté : explosion, le magicien est fatigué',
        check: 'arcana',
        success: { text: 'Le dernier mot prononcé, la serrure soupire.', permanent: true },
        failure: { text: 'C’était le mauvais mot.', boons: ['fatigue'] },
      },
      {
        label: 'Le forcer',
        hint: 'Réussi : 70 po. Raté : 10 po, et le contenu est brisé',
        check: 'fortitude',
        success: { text: 'La charnière cède avant votre épaule.', gold: 70 },
        failure: { text: 'Le coffre s’ouvre, son contenu aussi.', gold: 10 },
      },
      {
        label: 'Le vendre fermé',
        hint: '25 po',
        success: { text: 'Le risque est désormais celui d’un autre.', gold: 25 },
      },
    ],
  },
  {
    id: 'champion',
    outdoor: true,
    title: 'Le défi du champion',
    text: 'Un guerrier s’avance seul entre les lignes et plante sa lance. Il vous montre du doigt, puis se passe le pouce sur la gorge.',
    choices: [
      {
        label: 'Relever le défi',
        hint: 'Réussi : ennemis effrayés et 1 point d’héroïsme. Raté : le magicien est fatigué',
        check: 'reflex',
        success: {
          text: 'Sa lance fend l’air. Votre réponse, non.',
          boons: ['effrayes'],
          heroPoint: true,
        },
        failure: { text: 'Vous revenez vivant, porté par deux gardes.', boons: ['fatigue'] },
      },
      {
        label: 'Le faire abattre',
        hint: '20 po de prime, mais la bande enrage : un quart d’ennemis en plus',
        success: {
          text: 'Le carreau part. Un grondement monte de la plaine.',
          gold: 20,
          boons: ['renforces'],
        },
      },
      {
        label: 'L’ignorer',
        hint: 'Rien ne se passe',
        success: { text: 'Il crache, reprend sa lance et s’en va.' },
      },
    ],
  },
  {
    id: 'fievre',
    title: 'La fièvre des gardes',
    text: 'Deux de vos hommes tremblent sous leur couverture. Les autres commencent à s’écarter d’eux.',
    needsGuard: true,
    choices: [
      {
        label: 'Payer un guérisseur',
        hint: '15 po : 8 PV temporaires pour vos défenseurs',
        cost: { gold: 15 },
        success: { text: 'La fièvre tombe, et le moral remonte.', boons: ['benis'] },
      },
      {
        label: 'Les veiller toute la nuit',
        hint: 'Le magicien est fatigué, mais gagne 1 point d’héroïsme',
        success: {
          text: 'À l’aube, ils tiennent debout. Vous, un peu moins.',
          boons: ['fatigue'],
          heroPoint: true,
        },
      },
      {
        label: 'Les isoler dehors',
        hint: 'Vous perdez un garde',
        success: { text: 'Un seul revient le lendemain.', guards: -1 },
      },
    ],
  },
  {
    id: 'spectre',
    title: 'La dame en gris',
    text: 'Elle traverse le mur, s’arrête devant le cœur et remue les lèvres sans bruit. Vos gardes ne la voient pas.',
    choices: [
      {
        label: 'Écouter',
        hint: 'Réussi : une relique. Raté : le cœur perd 20 PV à la prochaine vague',
        check: 'will',
        success: {
          text: 'Elle vous confie où elle est tombée, et ce qu’elle portait.',
          relic: true,
        },
        failure: { text: 'Son cri n’est entendu que de la pierre, qui se fend.', boons: ['fendu'] },
      },
      {
        label: 'La libérer',
        hint: 'Réussi : 8 PV temporaires pour vos défenseurs. Raté : rien',
        check: 'arcana',
        success: { text: 'Elle sourit, et l’air devient plus léger.', boons: ['benis'] },
        failure: { text: 'Le rituel échoue. Elle s’efface quand même.' },
      },
      {
        label: 'Détourner les yeux',
        hint: 'Rien ne se passe',
        success: { text: 'Au troisième battement de cils, elle n’est plus là.' },
      },
    ],
  },
  {
    id: 'forgeron',
    title: 'La forge ambulante',
    text: 'Une naine installe son enclume sans demander la permission. « Je repars à l’aube. Qu’est-ce qui presse ? »',
    choices: [
      {
        label: 'Les défenses',
        hint: '20 po : 9 pièces de construction',
        cost: { gold: 20 },
        success: { text: 'Le marteau ne s’arrête pas de la nuit.', pieces: 9 },
      },
      {
        label: 'Mon équipement',
        hint: '50 po : un objet permanent au hasard',
        cost: { gold: 50 },
        success: { text: '« Prends-en soin. Je ne les refais pas. »', permanent: true },
      },
      {
        label: 'Rien, merci',
        hint: 'Rien ne se passe',
        success: { text: 'Elle hausse les épaules et replie l’enclume.' },
      },
    ],
  },
  {
    id: 'eclaireurs',
    outdoor: true,
    title: 'Des éclaireurs ennemis',
    text: 'Trois silhouettes comptent vos défenseurs depuis la lisière. Elles n’ont pas vu que vous les aviez vues.',
    choices: [
      {
        label: 'Les prendre à revers',
        hint: 'Réussi : un cinquième d’ennemis en moins. Raté : le magicien est fatigué',
        check: 'reflex',
        success: { text: 'Aucun des trois n’a fait son rapport.', boons: ['affaiblis'] },
        failure: { text: 'Une branche craque. La poursuite dure des heures.', boons: ['fatigue'] },
      },
      {
        label: 'Piéger leur retour',
        hint: '2 pièces de construction : 6 chausse-trappes à poser',
        cost: { pieces: 2 },
        success: { text: 'Vos hommes martèlent des pointes jusqu’au soir.', caltrops: 6 },
      },
      {
        label: 'Les laisser compter',
        hint: 'Rien ne se passe',
        success: { text: 'Ils finissent par repartir.' },
      },
    ],
  },
  {
    id: 'des',
    title: 'La partie de dés',
    text: 'Les gardes jouent sur un tonneau retourné. L’un d’eux gagne beaucoup. « Une place pour le chef ? »',
    needsGuard: true,
    choices: [
      {
        label: 'Jouer, l’œil ouvert',
        hint: '15 po de mise. Réussi : vous en récupérez 45. Raté : tout est perdu',
        cost: { gold: 15 },
        check: 'perception',
        success: { text: 'Vous retournez le dé pipé devant tout le monde.', gold: 45 },
        failure: { text: 'Il gagne encore. Il sourit encore.' },
      },
      {
        label: 'Offrir une tournée',
        hint: '10 po : 8 PV temporaires pour vos défenseurs',
        cost: { gold: 10 },
        success: { text: 'On chante faux jusqu’à la relève.', boons: ['benis'] },
      },
      {
        label: 'Confisquer les dés',
        hint: 'Rien ne se passe',
        success: { text: 'La soirée se termine en silence.' },
      },
    ],
  },
  {
    id: 'etoile',
    outdoor: true,
    title: 'L’étoile tombée',
    text: 'Une lueur s’écrase à cent pas de vos murs. Le cratère fume, et d’autres que vous l’ont vue tomber.',
    choices: [
      {
        label: 'Courir la chercher',
        hint: 'Réussi : une relique. Raté : l’ennemi l’a trouvée, un quart d’ennemis en plus',
        check: 'reflex',
        success: { text: 'Elle tient dans votre paume, encore tiède.', relic: true },
        failure: { text: 'Le cratère est vide, et bordé de traces.', boons: ['renforces'] },
      },
      {
        label: 'L’étudier de loin',
        hint: 'Réussi : 1 point d’héroïsme et 15 po. Raté : rien',
        check: 'arcana',
        success: {
          text: 'Vos notes se vendront cher, un jour. L’éclat ramassé, dès demain.',
          heroPoint: true,
          gold: 15,
        },
        failure: { text: 'La lueur s’éteint avant la fin de vos calculs.' },
      },
      {
        label: 'Rester à l’abri',
        hint: 'Rien ne se passe',
        success: { text: 'La lueur décroît, puis plus rien.' },
      },
    ],
  },
  // La crypte a les siens.
  {
    id: 'sarcophage',
    mapId: 'crypte',
    title: 'Le sarcophage sans nom',
    text: 'Le dernier combat a fait tomber un pan de mur. Derrière, un sarcophage scellé au plomb. Le nom a été martelé, avec soin, il y a longtemps.',
    choices: [
      {
        label: 'Briser les scellés',
        hint: 'Réussi : une relique. Raté : le magicien est fatigué, et un quart d’ennemis en plus',
        check: 'fortitude',
        success: {
          text: 'Il n’y a pas de corps. Seulement ce qu’on ne voulait pas voir rejoindre le monde.',
          relic: true,
        },
        failure: {
          text: 'Le couvercle retombe. Le bruit court dans toutes les galeries, et quelque chose y répond.',
          boons: ['fatigue', 'renforces'],
        },
      },
      {
        label: 'Prendre les offrandes au pied',
        hint: '30 po',
        success: {
          text: 'Des bagues, une coupe, des dents en or. Vous ne comptez pas tout de suite.',
          gold: 30,
        },
      },
      {
        label: 'Relever le mur',
        hint: 'Rien ne se passe',
        success: { text: 'La dernière pierre posée, plus personne n’en parle.' },
      },
    ],
  },
  {
    id: 'souffle',
    mapId: 'crypte',
    title: 'Le souffle sous la dalle',
    text: 'Les flammes des lanternes penchent toutes du même côté. Il y a de l’air qui passe sous une dalle, donc un passage que vous ne gardiez pas.',
    choices: [
      {
        label: 'Le suivre jusqu’au bout',
        hint: 'Réussi : un cinquième d’ennemis en moins, et 6 chausse-trappes. Raté : le magicien est fatigué',
        check: 'perception',
        success: {
          text: 'Le boyau débouche dans leur dos. Vous repartez avec leurs propres pointes.',
          boons: ['affaiblis'],
          caltrops: 6,
        },
        failure: {
          text: 'Trois heures à ramper dans le noir pour revenir au même carrefour.',
          boons: ['fatigue'],
        },
      },
      {
        label: 'Le murer',
        hint: '3 pièces de construction : les ennemis perdent 10 ft de Vitesse, privés de leur raccourci',
        cost: { pieces: 3 },
        success: {
          text: 'Les flammes se redressent. Il faudra qu’ils fassent le tour.',
          boons: ['lents'],
        },
      },
      {
        label: 'Poser une caisse dessus',
        hint: 'Rien ne se passe',
        success: { text: 'Les flammes penchent toujours. Un peu moins.' },
      },
    ],
  },
  {
    id: 'ossuaire',
    mapId: 'crypte',
    title: 'L’ossuaire murmure',
    text: 'Mille crânes rangés sur des étagères. Quand vous passez, le murmure s’arrête. Quand vous vous éloignez, il reprend, et il dit votre nom.',
    choices: [
      {
        label: 'Leur répondre',
        hint: 'Réussi : ennemis effrayés et 1 point d’héroïsme. Raté : le cœur perd 20 PV à la prochaine vague',
        check: 'will',
        success: {
          text: 'Ils veulent la paix, eux aussi. Cette nuit, ils parleront à d’autres que vous.',
          boons: ['effrayes'],
          heroPoint: true,
        },
        failure: {
          text: 'Mille voix à la fois. La pierre du cœur se fêle sous le cri.',
          boons: ['fendu'],
        },
      },
      {
        label: 'Leur laisser une offrande',
        hint: '15 po : 8 PV temporaires pour vos défenseurs',
        cost: { gold: 15 },
        success: { text: 'Le murmure devient presque une berceuse.', boons: ['benis'] },
      },
      {
        label: 'Boucher ses oreilles',
        hint: 'Rien ne se passe',
        success: { text: 'La cire tient jusqu’au matin.' },
      },
    ],
  },
];

/** Cet événement peut-il arriver ici ? (carte, ciel ouvert, garde en vie) */
export function eventFits(s: GameState, e: EventDef, guards: number): boolean {
  const map = survivalMapOf(s);
  return (
    (!e.needsGuard || guards > 0) && (!e.outdoor || map.outdoor) && (!e.mapId || e.mapId === map.id)
  );
}

export function eventById(id: string): EventDef | undefined {
  return EVENTS.find((e) => e.id === id);
}

/** DD du niveau (GM Core, « DCs by Level »). */
export function eventDc(level: number): number {
  return levelDc(level);
}

/** Pourquoi ce choix est impossible maintenant, ou null. */
export function eventChoiceProblem(s: GameState, c: EventChoice): string | null {
  if (c.cost?.gold && s.money < c.cost.gold * 100) return 'Pas assez d’or.';
  if (c.cost?.pieces && (s.survival?.works?.points ?? 0) < c.cost.pieces)
    return 'Pas assez de pièces de construction.';
  return null;
}
