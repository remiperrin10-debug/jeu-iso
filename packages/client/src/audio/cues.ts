/**
 * Quel son pour quel événement du jeu : coups, blessures, morts, pas, actions du joueur, ambiance.
 * Rien ici ne joue de son (voir engine.ts) : ce sont des choix, vérifiés par les tests.
 */
import type {
  Cell,
  Creature,
  CreatureTemplate,
  GameState,
  Intent,
  WeaponDef,
} from '@jeu-iso/shared';
import { NATURAL_WEAPONS, WEAPONS, landHere, livingBoss } from '@jeu-iso/shared';
import type { PlayOptions } from './engine.ts';
import type { SoundName } from './catalog.ts';
import type { Mood } from './tracks.ts';

export interface Cue extends PlayOptions {
  sound: SoundName;
}

/** Profil d'une créature : seuls ces champs servent ici. */
type Body = Pick<CreatureTemplate, 'id' | 'traits' | 'fly' | 'structure'>;

const ALL_WEAPONS: readonly WeaponDef[] = [
  ...Object.values(WEAPONS),
  ...Object.values(NATURAL_WEAPONS),
];

/** Arme d'un jet d'attaque : l'événement n'en donne que le nom. */
export function weaponNamed(name: string): WeaponDef | undefined {
  // Les mains du moine changent de nom avec sa posture.
  const known = name === 'Griffes du tigre' ? 'Mains bandées' : name;
  return ALL_WEAPONS.find((w) => w.name === known);
}

const has = (t: Body, trait: string): boolean => (t.traits ?? []).includes(trait);
const isStone = (t: Body): boolean => /gargoyle|karnoth|earth-scamp/.test(t.id);
const isBone = (t: Body): boolean => has(t, 'skeleton');
const isEngine = (id: string): boolean => id === 'belier' || id === 'catapulte';

/** Élan de l'attaquant, au moment du jet. `far` : au-delà de l'allonge (tir, jet). */
export function swingCue(attacker: Body, weapon: WeaponDef | undefined, far: boolean): Cue {
  if (attacker.id === 'belier') return { sound: 'belier' };
  if (attacker.id === 'catapulte') return { sound: 'catapulte' };
  if (weapon?.name === 'Toile') return { sound: 'sort-nature', volume: 0.6 };
  if (weapon?.bomb) return { sound: 'elan', rate: 1.2 };
  if (weapon?.kind === 'ranged') return { sound: 'arc' };
  if (far) return { sound: 'elan', rate: 1.1 };
  const heavy = weapon?.hands === 2 || (weapon?.die ?? 0) >= 10;
  return heavy ? { sound: 'elan-lourd' } : { sound: 'elan', volume: 0.9 };
}

/** Attaque ratée : sur du métal ou de la pierre elle ripe, sinon elle passe à côté. */
export function missCue(target: Creature, t: Body): Cue | null {
  if (t.structure) return { sound: 'bois', volume: 0.45 };
  if (target.shieldRaised) return { sound: 'bouclier', volume: 0.7 };
  if (isStone(t) || isBone(t) || /guard|garde|orc|kael|isaure/.test(t.id))
    return { sound: 'pare', volume: 0.7 };
  return null;
}

/** Coup qui porte : l'arme, puis ce qu'elle touche. `weapon` absent : dégâts sans arme. */
export function hitCues(
  t: Body,
  weapon: WeaponDef | undefined,
  o: { critical: boolean; far: boolean; by?: string | undefined; blocked?: boolean },
): Cue[] {
  const cues: Cue[] = [];
  if (t.structure === 'heart') cues.push({ sound: 'coeur-touche' });
  else if (o.by === 'catapulte') cues.push({ sound: 'rocher' });
  else if (weapon?.bomb)
    cues.push({
      sound: (
        {
          fire: 'sort-feu',
          electricity: 'sort-foudre',
          cold: 'sort-glace',
          vial: 'sort-nature',
        } as const
      )[weapon.bomb],
      volume: 0.7,
    });
  else if (t.structure) {
    // Le bélier a déjà fait son bruit au moment du jet.
    if (o.by !== 'belier') cues.push({ sound: 'bois' });
  } else if (isStone(t)) cues.push({ sound: 'pierre' });
  else if (isBone(t)) cues.push({ sound: 'os' });
  else if (isEngine(t.id)) cues.push({ sound: 'bois' });
  else if (o.far && weapon?.damageType === 'piercing') cues.push({ sound: 'fleche' });
  else if (weapon && /Mâchoire|Croc|Morsure|Bec/i.test(weapon.name))
    cues.push({ sound: 'morsure' });
  else if (weapon?.damageType === 'slashing') cues.push({ sound: 'lame' });
  else if (weapon?.damageType === 'piercing') cues.push({ sound: 'perce' });
  else cues.push({ sound: 'masse', volume: weapon ? 1 : 0.7 });
  if (o.blocked) cues.push({ sound: 'bouclier' });
  // Un ouvrage encaisse presque toujours des coups critiques : le gros coup sourd lasserait.
  if (o.critical && !t.structure) cues.push({ sound: 'critique' });
  return cues;
}

/** Créature hors de combat. */
export function downCue(c: Creature, t: Body): Cue {
  if (t.structure === 'heart') return { sound: 'coeur-detruit', duck: true };
  if (t.structure) return { sound: 'ouvrage-detruit' };
  if (isEngine(t.id)) return { sound: 'mort-engin' };
  if (c.side === 'party' && !c.npcAlly && !c.summon) return { sound: 'heros-tombe', duck: true };
  if (isStone(t)) return { sound: 'mort-pierre' };
  if (isBone(t)) return { sound: 'mort-os' };
  if (has(t, 'zombie')) return { sound: 'mort-zombie' };
  if (has(t, 'elemental')) return { sound: 'evanoui' };
  if (/spider/.test(t.id) || t.id === 'boss-matriarche') return { sound: 'mort-insecte' };
  if (/goblin|grotgar/.test(t.id) || has(t, 'kobold')) return { sound: 'mort-gobelin' };
  if (has(t, 'orc')) return { sound: 'mort-orque' };
  if (t.id === 'harpy') return { sound: 'mort-gobelin', rate: 1.15 };
  if (has(t, 'animal')) return { sound: 'mort-bete' };
  if (has(t, 'human') || c.side === 'party') return { sound: 'mort-humain' };
  return { sound: 'mort-monstre' };
}

/** Un pas : le sol et le poids. Un ennemi sur deux cases se tait, pour ne pas couvrir le reste. */
export function stepCue(t: Body, cell: Cell | undefined): Cue {
  if (isEngine(t.id)) return { sound: 'roues' };
  if (t.fly) return { sound: 'ailes', volume: 0.8 };
  if (/^boss-(grotgar|fossoyeur|karnoth)|gargoyle/.test(t.id)) return { sound: 'pas-lourd' };
  const light = /rat|wolf|viper|spider|bat/.test(t.id) ? 0.5 : 1;
  if (cell?.decor === 'water') return { sound: 'pas-eau', volume: light };
  if (cell?.layer === 1 || cell?.decor === 'wood') return { sound: 'pas-bois', volume: light };
  if (cell?.decor === 'stone' || cell?.decor === 'ruin' || cell?.stairs)
    return { sound: 'pas-pierre', volume: light };
  return { sound: 'pas-herbe', volume: light };
}

/** Cri d'un boss : à son entrée, et à la moitié de ses PV. */
export function bossCue(templateId: string): Cue {
  switch (templateId) {
    case 'boss-grotgar':
    case 'boss-fossoyeur':
    case 'boss-vashara':
    case 'boss-karnoth':
    case 'boss-matriarche':
      return { sound: templateId };
    default:
      return { sound: 'boss-grotgar', rate: 0.86 };
  }
}

/** Actions du joueur qui ne passent par aucun événement (Intendance, sac, chantier). */
export function intentCue(i: Intent): Cue | null {
  switch (i.type) {
    case 'survivalBuy':
    case 'sellPieces':
    case 'careFor':
    case 'cureScar':
      return { sound: 'ui-or' };
    case 'chooseReward':
      return { sound: 'ui-or-gros' };
    case 'chooseRelic':
      return { sound: 'relique', duck: true };
    case 'choosePact':
      return i.index === null ? null : { sound: 'pacte', duck: true };
    case 'travel':
    case 'chooseEvent':
    case 'settleEvent':
      return { sound: 'ui-page' };
    case 'levelUp':
      return { sound: 'niveau', duck: true };
    case 'configureHero':
      return { sound: 'ui-livre' };
    case 'buildWork':
      return { sound: 'construire' };
    case 'drillGuard':
      return { sound: 'niveau', volume: 0.7 };
    case 'orderGuard':
      return { sound: 'piege', volume: 0.7 };
    case 'removeWork':
    case 'mendWork':
    case 'plateWork':
    case 'reinforceHeart':
    case 'placeGuard':
      return { sound: 'demonter' };
    case 'repairWork':
    case 'reloadBallista':
      return { sound: 'reparer' };
    case 'fireBallista':
    case 'fireCatapult':
      return { sound: 'baliste' };
    case 'pourOil':
      return { sound: 'huile' };
    case 'pullLever':
      return { sound: 'ouvrage-detruit' };
    case 'raiseShield':
      return { sound: 'bouclier', volume: 0.6 };
    case 'wield':
    case 'grip':
    case 'stow':
    case 'pickUp':
    case 'etchRune':
      return { sound: 'ui-equiper' };
    case 'giveItem':
    case 'takeItems':
      return { sound: 'ui-objet' };
    case 'useItem':
    case 'activateItem':
      return { sound: 'ui-potion' };
    default:
      return null;
  }
}

/** Ambiance musicale : calme entre les vagues et en exploration, épique en combat. */
export function moodOf(s: GameState): Mood {
  // Tant qu'on choisit son Capitaine, ses Riders ou sa carte, la partie n'a pas commencé.
  if (s.survival?.phase === 'setup' || s.road?.step === 'setup' || s.road?.step === 'crew')
    return 'menu';
  // Certaines conversations ont leur musique.
  const road = s.road;
  if (road && !s.combat) {
    if (road.rider) return 'coeur';
    if (road.step === 'offer') return 'palabre';
    if (road.step === 'night') return 'noir';
    if (road.step === 'event' && road.trip && landHere(road.trip)?.land === 'noir') return 'noir';
  }
  // Sur la Route, le combat commence quand on se place, avant le premier round.
  if (!s.road || s.road.step !== 'salvo') if (!s.combat || s.combat.outcome) return 'calme';
  const chief = !!s.road && s.creatures.some((c) => c.chief && c.side === 'enemy' && c.hp > 0);
  return chief || (s.survival && livingBoss(s)) ? 'boss' : 'combat';
}
