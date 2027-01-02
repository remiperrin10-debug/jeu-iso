import { GUARD_SPECS, specOf, wornPenalty } from '@jeu-iso/shared';
import type { Creature, TimedEffect } from '@jeu-iso/shared';
import { SPELLSHAPES } from '@jeu-iso/shared';

/** Un état d'une créature : une petite icône sur le pion, son nom au survol et dans la fiche. */
export interface StateMark {
  label: string;
  /** Icône peinte de l'interface (public/images/icones). */
  icon: string;
  /** Valeur écrite dans le coin (Effrayé 2). */
  n?: number;
  /** Gêne-t-il la créature ? (cadre rouge, sinon vert) */
  bad: boolean;
  /** Ni bien ni mal : le rôle d'un ennemi (cadre doré). */
  role?: boolean;
}

/** Icône d'un effet à durée ; null : rien à montrer sur le pion (immunité temporaire). */
const EFFECTS: Readonly<Record<TimedEffect['kind'], readonly [icon: string, bad: boolean] | null>> =
  {
    enfeebled: ['enfeeble', true],
    sickened: ['vomir', true],
    slowed: ['slow', true],
    immobilized: ['tangleVine', true],
    speed: ['marcher', false],
    itemAc: ['mysticArmor', false],
    fortified: ['fortifySummoning', false],
    offGuard: ['feinter', true],
    grip: ['desarmer', true],
    clumsy: ['desarmer', true],
    blinded: ['blindness', true],
    dazzled: ['dizzyingColors', true],
    deafened: ['noiseBlast', true],
    confused: ['confusion', true],
    fascinated: ['command', true],
    quickened: ['haste', false],
    heroism: ['heroism', false],
    guidance: ['guidance', false],
    sanctuary: ['sanctuary', false],
    commanded: ['command', true],
    sureStrike: ['sureStrike', false],
    runicWeapon: ['runicWeapon', false],
    blur: ['blur', false],
    weakness: ['ablation', true],
    resistance: ['resistEnergy', false],
    invisible: ['invisibility', false],
    seeUnseen: ['seeTheUnseen', false],
    darkvision: ['darkvision', false],
    poisonBonus: ['soigner', false],
    grounded: ['earthbind', true],
    paralyzed: ['paralyze', true],
    flying: ['fly', false],
    bespell: ['runicWeapon', false],
    claws: ['shiftedClaws', false],
    anthem: ['courageousAnthem', false],
    charge: ['charger', false],
    scalyHide: ['mountainResilience', false],
    goblinSong: ['noiseBlast', true],
    songImmune: null,
    stenchImmune: null,
    pointBlank: ['arc', false],
    dreadStance: ['heros-regard', false],
    tigerStance: ['flurryOfClaws', false],
    spiritShields: ['spiritShields', false],
    panache: ['sureStrike', false],
    parry: ['shield', false],
  };

/** Signe de l'effet quand il dépend de sa valeur (−10 ft de Vitesse). */
const signed = new Set<TimedEffect['kind']>(['speed']);

/** États visibles d'une créature, du plus grave au plus anodin. */
export function stateMarks(c: Creature): StateMark[] {
  // Un corps couché se comprend tout seul (la fiche, elle, le dit).
  if (c.dead) return [];
  const out: StateMark[] = [];
  const bad = (label: string, icon: string, n?: number): void => {
    out.push({ label, icon, bad: true, ...(n !== undefined ? { n } : {}) });
  };
  const good = (label: string, icon: string): void => {
    out.push({ label, icon, bad: false });
  };
  // Il ne se bat plus : c'est la première chose à voir.
  if (c.broken === 'flee') good('Prend la fuite', 'marcher');
  if (c.broken === 'yield') good('S’est rendu', 'sanctuary');
  if (c.dying > 0) bad(`Mourant ${c.dying}`, 'stabilize', c.dying);
  else if (c.unconscious) bad('Inconscient', 'sleep');
  const falls = wornPenalty(c);
  if (falls > 0)
    bad(
      `Affaibli par ${falls > 1 ? `${falls} chutes` : 'une chute'} : −${falls} à tout`,
      'infirmerie',
      falls,
    );
  if (c.wounded > 0) bad(`Blessé ${c.wounded}`, 'infirmerie', c.wounded);
  if (c.frightened > 0) bad(`Effrayé ${c.frightened}`, 'fear', c.frightened);
  if (c.asleep) bad('Endormi', 'sleep');
  // Lot 9, étape 3 : étourdi ; étape 4 : fatigué, drainé, condamné.
  if ((c.stunned ?? 0) > 0) bad(`Étourdi ${c.stunned}`, 'daze', c.stunned);
  if (c.fatigued) bad('Fatigué', 'retarder');
  if ((c.drained ?? 0) > 0) bad(`Drainé ${c.drained}`, 'vampiricFeast', c.drained);
  if ((c.doomed ?? 0) > 0) bad(`Condamné ${c.doomed}`, 'dirgeOfDoom', c.doomed);
  if (c.prone && !c.unconscious) bad('À terre', 'renverser');
  // Lot 9 : prise (Saisir), entrave critique, toile.
  if (c.restraint) {
    const k = c.restraint.kind;
    bad(
      k === 'restrained' ? 'Entravé' : k === 'webbed' ? 'Englué' : 'Empoigné',
      k === 'webbed' ? 'web' : 'saisir',
    );
  }
  for (const p of c.persistent) {
    if (p.type === 'bleed') bad('Saigne', 'gougingClaw', p.amount);
    else if (p.type === 'fire') bad('Brûle', 'ignition', p.amount);
    else bad('Acide', 'acidGrip', p.amount);
  }
  for (const a of c.afflictions ?? []) bad(`Empoisonné (stade ${a.stage})`, 'spiderSting', a.stage);
  if ((c.unloaded ?? []).length > 0) bad('À recharger', 'recharger');
  if (c.raging) good('Rage', 'rage');
  if (c.shieldRaised) good('Bouclier', 'bouclier');
  if (c.shieldSpell) good('Bouclier (sort)', 'shield');
  if (c.cover === 'taken') good('À l’abri', 'abri');
  if (c.bless) good(`Bénédiction ${c.bless.radius} ft`, 'bless');
  if (c.dread) good(`${c.dread.label} ${c.dread.radius} ft`, 'dirgeOfDoom');
  if (c.healersBlessingEnds > 0) good('Soins +2', 'healersBlessing');
  if (c.carries && c.carries.works > 0)
    out.unshift({ label: 'Emporte votre butin', icon: 'sac', bad: true, role: true });
  // Un gobelin a une lame ou un arc : on doit le savoir d'un coup d'œil.
  if (c.side === 'enemy' && /-archer(-|$)/.test(c.templateId))
    out.unshift({ label: 'Archer : tire de loin', icon: 'arc', bad: false, role: true });
  const craft = specOf(c);
  if (craft)
    out.unshift({
      label: GUARD_SPECS[craft].name,
      icon: craft === 'archer' ? 'arc' : craft,
      bad: false,
      role: true,
    });
  // Challenger : à qui en veut cet ennemi.
  if (c.side === 'enemy' && c.role)
    out.unshift(
      c.role === 'hunter'
        ? { label: 'Chasseur : vise vos héros', icon: 'proie', bad: false, role: true }
        : { label: 'Briseur : va au plus précieux', icon: 'ecraser', bad: false, role: true },
    );
  // Lot 7
  if (c.battleCryBy) good('Cri de guerre', 'demoraliser');
  // Lot 7, étape 3 : états à durée et métamagie.
  for (const e of c.effects ?? []) {
    const look = EFFECTS[e.kind];
    if (!look) continue;
    out.push({ label: e.label, icon: look[0], bad: signed.has(e.kind) ? e.value < 0 : look[1] });
  }
  if (c.spellshape) good(SPELLSHAPES[c.spellshape].name, 'allonge');
  // Lot 8, étape 3 : escalade en cours.
  if (c.climb) good(`Escalade ${c.climb.progressFeet}/${c.climb.neededFeet} ft`, 'escalader');
  // Lot 8, étape 2 : discrétion d'un personnage (pour ses adversaires, il n'y a rien à voir).
  if (c.side === 'party' && c.stealth) {
    const states = Object.values(c.stealth);
    const unseen = states.filter((x) => x !== 'hidden').length;
    good(unseen > 0 ? `Non détecté (${unseen})` : `Caché (${states.length})`, 'furtif');
  }
  return out;
}

/** Les mêmes, en une ligne. */
export const statusText = (c: Creature): string =>
  stateMarks(c)
    .map((m) => m.label)
    .join(' · ');
