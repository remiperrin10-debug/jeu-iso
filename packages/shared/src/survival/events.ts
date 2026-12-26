/**
 * Survie, étape B : les événements entre les vagues (un par sortie, sur la carte de route). Un court texte et
 * deux à quatre choix. Beaucoup demandent un jet : le magicien ou un renfort tente sa chance, contre
 * le DD de son niveau (GM Core, « DCs by Level »), ajusté de −2 (facile), +2 (difficile) ou +5 (très
 * difficile). Le degré de réussite compte : certains choix ont un dénouement à part pour le critique
 * ou l'échec critique. Un dénouement peut laisser une trace de plusieurs vagues (scars.ts) ou
 * préparer une suite, qui arrive à la prochaine sortie. Les textes et les effets sont
 * inventés pour le jeu ; le principe (choix, chances affichées, conséquences) vient de Renowned
 * Explorers.
 *
 * Le dernier choix est toujours gratuit et sans jet, mais il peut coûter quelque chose.
 */
import { degreeOf } from '../rules/checks.ts';
import type { Degree } from '../rules/checks.ts';
import { levelDc } from '../combat/spells11.ts';
import type { GameState, GuardSpec } from '../state/types.ts';
import { GUARD_SPECS } from './drill.ts';
import type { SurvivalMapId } from '../maps/survivalMaps.ts';
import { survivalMapOf } from '../maps/survivalMaps.ts';
import { itemById } from '../data/equipment.ts';
import { BOONS } from './relics.ts';
import type { BoonId } from './relics.ts';
import { scarDef, wavesLabel } from './scars.ts';
import type { ScarId } from './scars.ts';
import { MORE_EVENTS } from './events2.ts';
import { HERO_EVENTS } from './heroEvents.ts';
import { hasKit } from './heroes.ts';
import type { KitId } from './heroes.ts';
import { PLACE_EVENTS } from './places.ts';
import { heartUpgrades } from './works.ts';
import { HEART_UPGRADE } from './works.ts';

/** Ce qu'un événement peut demander. */
export const CHECK_NAMES = {
  arcana: 'Arcanes',
  occultism: 'Occultisme',
  religion: 'Religion',
  nature: 'Nature',
  society: 'Société',
  crafting: 'Artisanat',
  medicine: 'Médecine',
  athletics: 'Athlétisme',
  acrobatics: 'Acrobaties',
  stealth: 'Discrétion',
  diplomacy: 'Diplomatie',
  deception: 'Tromperie',
  intimidation: 'Intimidation',
  perception: 'Perception',
  will: 'Volonté',
  fortitude: 'Vigueur',
  reflex: 'Réflexes',
} as const;

export type EventCheck = keyof typeof CHECK_NAMES;

export interface EventEffects {
  /** Pièces d'or gagnées (ou perdues, dans la limite de la bourse). */
  gold?: number;
  /** Pièces de construction gagnées ou perdues. */
  pieces?: number;
  caltrops?: number;
  relic?: boolean;
  /** Un objet permanent au hasard. */
  permanent?: boolean;
  item?: { id: string; qty: number };
  /** Gardes gagnés (positif) ou perdus (négatif). */
  guards?: number;
  /** Un garde déjà formé (« hasard » : l'un des trois métiers). */
  expert?: GuardSpec | 'hasard';
  heroPoint?: boolean;
  boons?: readonly BoonId[];
  /** Traces de plusieurs vagues, bonnes ou mauvaises. */
  scars?: readonly ScarId[];
  /** Événement qui viendra à la prochaine sortie. */
  next?: string;
  // --- Lieux de la carte de route ---
  /** Clés de caveau. */
  key?: number;
  provisions?: number;
  /** Dévoile la carte à ce nombre de pas. */
  reveal?: number;
  /** Toute la défense retrouve ses PV. */
  rest?: boolean;
  /** Toutes les séquelles des héros disparaissent. */
  cure?: boolean;
  /** Le prochain renfort acheté est à moitié prix. */
  voucher?: boolean;
  /** Le cœur gagne 20 PV au maximum. */
  heartUp?: boolean;
  /** Héros : une de ses cartes au hasard ; un serment (Ost) ; tant de sorts retrouvés (Vesper). */
  trait?: boolean;
  oath?: boolean;
  recall?: number;
  /** Ismérie : une loi juste au hasard ; son dernier revers effacé. */
  law?: boolean;
  pardon?: boolean;
  /** Un cadeau tiré d'avance : une rune, un lot de parchemins, ou l'article n° … du marchand. */
  gift?: 'rune' | 'scrolls' | 0 | 1 | 2;
}

export interface EventOutcome extends EventEffects {
  text: string;
}

export interface EventChoice {
  label: string;
  /** `ware` : le prix de cet article du marchand. */
  cost?: { gold?: number; pieces?: number; keys?: number; provisions?: number; ware?: 0 | 1 | 2 };
  /** L'événement reste ouvert après ce choix (acheter, puis acheter encore). */
  stay?: boolean;
  /** Un vrai repos : impossible en Challenger. */
  calm?: boolean;
  check?: EventCheck;
  /** Ajustement du DD (GM Core) : −2 facile, +2 difficile, +5 très difficile. */
  hard?: -2 | 2 | 5;
  success: EventOutcome;
  failure?: EventOutcome;
  /** Dénouements à part ; sinon ceux de la réussite et de l'échec. */
  crit?: EventOutcome;
  fumble?: EventOutcome;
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
  /** Propre à un héros. */
  kit?: KitId;
  /** Suite d'un autre événement : jamais tirée au hasard. */
  chained?: boolean;
  /** Scène d'un autre événement, en attendant la sienne. */
  image?: string;
  choices: readonly EventChoice[];
}

export type EventDegree = Degree;

export const EVENT_DEGREE_NAMES: Readonly<Record<EventDegree, string>> = {
  critSuccess: 'Réussite critique',
  success: 'Réussi',
  failure: 'Raté',
  critFailure: 'Échec critique',
};

/** Le dénouement de ce degré. */
export function outcomeOf(c: EventChoice, degree: EventDegree): EventOutcome {
  const failure = c.failure ?? { text: '' };
  if (degree === 'critSuccess') return c.crit ?? c.success;
  if (degree === 'success') return c.success;
  return degree === 'critFailure' ? (c.fumble ?? failure) : failure;
}

/**
 * Degré de chacune des 20 faces du dé, dans l'ordre. Un critique sans dénouement à part compte comme
 * une réussite ou un échec ordinaire.
 */
export function eventFaces(c: EventChoice, bonus: number, dc: number): EventDegree[] {
  return Array.from({ length: 20 }, (_, i) => {
    const degree = degreeOf(i + 1 + bonus, dc, i + 1);
    if (degree === 'critSuccess' && !c.crit) return 'success';
    return degree === 'critFailure' && !c.fumble ? 'failure' : degree;
  });
}

/** Chances de réussir (critique compris), en %. */
export function eventChance(c: EventChoice, bonus: number, dc: number): number {
  const good = eventFaces(c, bonus, dc).filter((d) => d === 'success' || d === 'critSuccess');
  return good.length * 5;
}

/** Les faces du dé regroupées par dénouement différent, du meilleur au pire. */
export function eventEnds(
  c: EventChoice,
  bonus: number,
  dc: number,
): { degree: EventDegree; chance: number; outcome: EventOutcome }[] {
  const faces = eventFaces(c, bonus, dc);
  const own: EventDegree[] = [
    ...(c.crit ? (['critSuccess'] as const) : []),
    'success',
    'failure',
    ...(c.fumble ? (['critFailure'] as const) : []),
  ];
  return own.map((degree) => ({
    degree,
    outcome: outcomeOf(c, degree),
    chance: faces.filter((f) => f === degree).length * 5,
  }));
}

export interface EffectLine {
  text: string;
  /** Bonne nouvelle, mauvaise, ou ni l'un ni l'autre. */
  good: boolean | null;
}

const BAD_BOONS: readonly BoonId[] = ['renforces', 'fatigue', 'fendu', 'brume'];

export function boonLine(b: BoonId): EffectLine {
  return { text: BOONS[b], good: !BAD_BOONS.includes(b) };
}

/** « Séquelle — Cheville foulée : −10 ft de Vitesse, 3 vagues ». */
export function scarLine(id: ScarId): EffectLine {
  const d = scarDef(id);
  return {
    text: `${d.good ? 'Élan' : 'Séquelle'} — ${d.name} : ${d.effect}, ${wavesLabel(d.waves)}`,
    good: d.good,
  };
}

const signed = (n: number): string => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

/** Tout ce qu'un dénouement change, en clair : montré avant de choisir. */
export function effectLines(o: EventEffects): EffectLine[] {
  const out: EffectLine[] = [];
  const add = (text: string, good: boolean | null): void => {
    out.push({ text, good });
  };
  if (o.relic) add('Une relique', true);
  if (o.trait) add('Une carte de héros, au hasard', true);
  if (o.oath) add('Un serment au choix', true);
  if (o.law) add('Une loi juste, au hasard', true);
  if (o.pardon) add('Son dernier revers effacé', true);
  if (o.recall)
    add(o.recall > 1 ? `${o.recall} sorts oubliés retrouvés` : 'Un sort oublié retrouvé', true);
  if (o.permanent) add('Un objet permanent', true);
  if (o.gold) add(`${signed(o.gold)} po`, o.gold > 0);
  if (o.pieces)
    add(
      `${signed(o.pieces)} pièce${Math.abs(o.pieces) > 1 ? 's' : ''} de construction`,
      o.pieces > 0,
    );
  if (o.item) add(`${o.item.qty} × ${itemById(o.item.id).name}`, true);
  if (o.caltrops) add(`+${o.caltrops} chausse-trappes à poser`, true);
  if (o.guards) add(`${signed(o.guards)} garde${Math.abs(o.guards) > 1 ? 's' : ''}`, o.guards > 0);
  if (o.expert)
    add(
      o.expert === 'hasard'
        ? 'Un garde spécialisé, au hasard'
        : `Un garde formé : ${GUARD_SPECS[o.expert].name.toLowerCase()}`,
      true,
    );
  if (o.heroPoint) add('+1 point d’héroïsme', true);
  out.push(...(o.boons ?? []).map(boonLine), ...(o.scars ?? []).map(scarLine));
  if (o.rest) add('Toute la défense retrouve ses PV', true);
  if (o.cure) add('Efface toutes les séquelles des héros', true);
  if (o.gift === 'rune') add('Une rune', true);
  if (o.gift === 'scrolls') add('Des parchemins', true);
  if (o.heartUp) add('+20 PV au maximum du cœur', true);
  if (o.voucher) add('Le prochain renfort acheté est à moitié prix', true);
  if (o.key) add('Une clé de caveau', true);
  if (o.provisions)
    add(
      `${signed(o.provisions)} provision${Math.abs(o.provisions) > 1 ? 's' : ''}`,
      o.provisions > 0,
    );
  if (o.reveal) add(`Dévoile la carte à ${o.reveal} pas`, true);
  if (o.next) add('Aura une suite, à la prochaine sortie', null);
  return out;
}

const FIRST_EVENTS: readonly EventDef[] = [
  {
    id: 'refugies',
    title: 'Des réfugiés dans la nuit',
    text: 'Une dizaine de fermiers se présentent, épuisés. L’un d’eux porte encore sa fourche. Un autre évite votre regard.',
    choices: [
      {
        label: 'Les nourrir et les armer',
        cost: { gold: 15 },
        success: { text: 'L’homme à la fourche prend son poste sans un mot.', guards: 1 },
      },
      {
        label: 'Les interroger d’abord',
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
        cost: { gold: 60 },
        success: { text: 'Le drap tombe. L’objet est plus froid qu’il ne devrait.', relic: true },
      },
      {
        label: 'Acheter ses fioles',
        cost: { gold: 15 },
        success: {
          text: 'Les fioles sont poussiéreuses, mais le contenu est bon.',
          item: { id: 'potion-soins-inferieure', qty: 2 },
        },
      },
      {
        label: 'Le saluer et fermer',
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
        cost: { gold: 15 },
        success: { text: 'Il mord la pièce, hoche la tête et demande où se tenir.', guards: 1 },
      },
      {
        label: 'Le renvoyer',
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
        success: {
          text: 'La rigole boit. La pierre s’ouvre comme une main.',
          relic: true,
          scars: ['epuise'],
        },
      },
      {
        label: 'Prier devant la pierre',
        check: 'will',
        success: { text: 'Une chaleur se répand dans les rangs.', boons: ['benis'] },
        failure: { text: 'Quelque chose a répondu, et vous n’avez pas dormi.', scars: ['epuise'] },
      },
      {
        label: 'La recouvrir',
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
        check: 'arcana',
        success: {
          text: 'L’éclair tombe où vous l’aviez dit. On entend crier au loin.',
          boons: ['affaiblis', 'effrayes'],
        },
        failure: { text: 'L’éclair vous a mal entendu. Le cœur se fend.', boons: ['fendu'] },
      },
      {
        label: 'Laisser tomber la pluie',
        success: {
          text: 'La plaine devient un bourbier noyé de vapeur.',
          boons: ['lents', 'brume'],
        },
      },
      {
        label: 'Tout consolider',
        cost: { pieces: 2 },
        success: {
          text: 'La toiture a tenu. Les hommes vous regardent autrement.',
          heroPoint: true,
        },
      },
      {
        label: 'Attendre que ça passe',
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
        check: 'perception',
        success: { text: 'Un double fond : tout y est.', pieces: 16 },
        failure: { text: 'Du bois pourri, pour l’essentiel.', pieces: 4 },
      },
      {
        label: 'Vendre le lot',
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
        check: 'arcana',
        success: { text: 'Le dernier mot prononcé, la serrure soupire.', permanent: true },
        failure: { text: 'C’était le mauvais mot.', scars: ['epuise'] },
      },
      {
        label: 'Le forcer',
        check: 'fortitude',
        success: { text: 'La charnière cède avant votre épaule.', gold: 70 },
        failure: { text: 'Le coffre s’ouvre, son contenu aussi.', gold: 10 },
      },
      {
        label: 'Le vendre fermé',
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
        check: 'reflex',
        success: {
          text: 'Sa lance fend l’air. Votre réponse, non.',
          boons: ['effrayes'],
          heroPoint: true,
        },
        failure: { text: 'Vous revenez vivant, porté par deux gardes.', scars: ['epuise'] },
      },
      {
        label: 'Le faire abattre',
        success: {
          text: 'Le carreau part. Un grondement monte de la plaine.',
          gold: 20,
          boons: ['renforces'],
        },
      },
      {
        label: 'L’ignorer',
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
        cost: { gold: 15 },
        success: { text: 'La fièvre tombe, et le moral remonte.', boons: ['benis'] },
      },
      {
        label: 'Les veiller toute la nuit',
        success: {
          text: 'À l’aube, ils tiennent debout. Vous, un peu moins.',
          scars: ['epuise'],
          heroPoint: true,
        },
      },
      {
        label: 'Les isoler dehors',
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
        check: 'will',
        success: {
          text: 'Elle vous confie où elle est tombée, et ce qu’elle portait.',
          relic: true,
        },
        failure: { text: 'Son cri n’est entendu que de la pierre, qui se fend.', boons: ['fendu'] },
      },
      {
        label: 'La libérer',
        check: 'arcana',
        success: { text: 'Elle sourit, et l’air devient plus léger.', boons: ['benis'] },
        failure: { text: 'Le rituel échoue. Elle s’efface quand même.' },
      },
      {
        label: 'Détourner les yeux',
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
        cost: { gold: 20 },
        success: { text: 'Le marteau ne s’arrête pas de la nuit.', pieces: 9 },
      },
      {
        label: 'Mon équipement',
        cost: { gold: 50 },
        success: { text: '« Prends-en soin. Je ne les refais pas. »', permanent: true },
      },
      {
        label: 'Rien, merci',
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
        check: 'reflex',
        success: { text: 'Aucun des trois n’a fait son rapport.', boons: ['affaiblis'] },
        failure: { text: 'Une branche craque. La poursuite dure des heures.', scars: ['epuise'] },
      },
      {
        label: 'Piéger leur retour',
        cost: { pieces: 2 },
        success: { text: 'Vos hommes martèlent des pointes jusqu’au soir.', caltrops: 6 },
      },
      {
        label: 'Les laisser compter',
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
        cost: { gold: 15 },
        check: 'perception',
        success: { text: 'Vous retournez le dé pipé devant tout le monde.', gold: 45 },
        failure: { text: 'Il gagne encore. Il sourit encore.' },
      },
      {
        label: 'Offrir une tournée',
        cost: { gold: 10 },
        success: { text: 'On chante faux jusqu’à la relève.', boons: ['benis'] },
      },
      {
        label: 'Confisquer les dés',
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
        check: 'reflex',
        success: { text: 'Elle tient dans votre paume, encore tiède.', relic: true },
        failure: { text: 'Le cratère est vide, et bordé de traces.', boons: ['renforces'] },
      },
      {
        label: 'L’étudier de loin',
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
        check: 'fortitude',
        success: {
          text: 'Il n’y a pas de corps. Seulement ce qu’on ne voulait pas voir rejoindre le monde.',
          relic: true,
        },
        failure: {
          text: 'Le couvercle retombe. Le bruit court dans toutes les galeries, et quelque chose y répond.',
          boons: ['renforces'],
          scars: ['epuise'],
        },
      },
      {
        label: 'Prendre les offrandes au pied',
        success: {
          text: 'Des bagues, une coupe, des dents en or. Vous ne comptez pas tout de suite.',
          gold: 30,
        },
      },
      {
        label: 'Relever le mur',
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
        check: 'perception',
        success: {
          text: 'Le boyau débouche dans leur dos. Vous repartez avec leurs propres pointes.',
          boons: ['affaiblis'],
          caltrops: 6,
        },
        failure: {
          text: 'Trois heures à ramper dans le noir pour revenir au même carrefour.',
          scars: ['epuise'],
        },
      },
      {
        label: 'Le murer',
        cost: { pieces: 3 },
        success: {
          text: 'Les flammes se redressent. Il faudra qu’ils fassent le tour.',
          boons: ['lents'],
        },
      },
      {
        label: 'Poser une caisse dessus',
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
        cost: { gold: 15 },
        success: { text: 'Le murmure devient presque une berceuse.', boons: ['benis'] },
      },
      {
        label: 'Boucher ses oreilles',
        success: { text: 'La cire tient jusqu’au matin.' },
      },
    ],
  },
];

export const EVENTS: readonly EventDef[] = [...FIRST_EVENTS, ...MORE_EVENTS, ...HERO_EVENTS];

/** Cet événement peut-il arriver ici ? (carte, ciel ouvert, garde en vie) */
export function eventFits(s: GameState, e: EventDef, guards: number): boolean {
  const map = survivalMapOf(s);
  return (
    (!e.kit || hasKit(s, e.kit)) &&
    (!e.needsGuard || guards > 0) &&
    (!e.outdoor || map.outdoor) &&
    (!e.mapId || e.mapId === map.id)
  );
}

export function eventById(id: string): EventDef | undefined {
  return EVENTS.find((e) => e.id === id) ?? PLACE_EVENTS.find((e) => e.id === id);
}

/** DD du niveau (GM Core, « DCs by Level »), ajusté par le choix. */
export function eventDc(level: number, c?: EventChoice): number {
  return levelDc(level) + (c?.hard ?? 0);
}

/** Pourquoi ce choix est impossible maintenant, ou null. */
export function eventChoiceProblem(s: GameState, c: EventChoice): string | null {
  if (c.cost?.gold && s.money < c.cost.gold * 100) return 'Pas assez d’or.';
  if (c.cost?.pieces && (s.survival?.works?.points ?? 0) < c.cost.pieces)
    return 'Pas assez de pièces de construction.';
  const run = s.survival;
  if (c.cost?.keys && (run?.region?.keys ?? 0) < c.cost.keys) return 'Il vous faut une clé.';
  if (c.cost?.provisions && (run?.region?.provisions ?? 0) < c.cost.provisions)
    return 'Pas assez de provisions.';
  if (c.cost?.ware !== undefined) {
    const ware = run?.eventGifts?.wares?.[c.cost.ware];
    if (!ware || ware.sold) return 'Déjà vendu.';
    if (s.money < ware.price) return 'Pas assez d’or.';
  }
  if (c.calm && run?.settings?.challenger) return 'En Challenger, on ne se repose pas.';
  if (!c.check && c.success.heartUp && heartUpgrades(s) >= HEART_UPGRADE.most)
    return 'Le cœur est déjà renforcé au maximum.';
  return null;
}
