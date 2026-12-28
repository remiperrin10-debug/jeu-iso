/**
 * Mode Challenger (survie), choisi au lancement. Demande de Rémi, 24/12/2026 ; aucune règle de
 * Pathfinder. L'état ne porte qu'un réglage (`settings.challenger`), lu par `isChallenger` :
 *
 *  - rien ne soigne un défenseur, sauf les potions, les élixirs de vie, l'infirmerie (1 po par PV) et
 *    les PV gagnés avec un niveau (combat/core.ts, survival/shop.ts) ;
 *  - une vague repoussée ne rend aucun PV ; le magicien tombé qui a survécu repart à 1 PV
 *    (combat/turns.ts) ;
 *  - les renforts meurent à 0 PV, comme les gardes ; pas de prêtre ; Lyra et Elio perdent leur soin ;
 *    Aldis troque l'Imposition des mains contre les Boucliers spirituels, Orme la Guérison contre des
 *    sorts d'attaque ;
 *  - le cœur et les ouvrages ne se réparent que contre des pièces de construction (ci-dessous).
 */
import type { Ctx } from '../combat/core.ts';
import { maxHpOf } from '../combat/conditions.ts';
import { fail, log } from '../combat/core.ts';
import { COMPANION_IDS, COMPANION_LEVELS, companionTemplateId } from '../data/pregens.ts';
import type { SpellId } from '../data/spells.ts';
import { isInert } from '../data/templates.ts';
import type { CreatureTemplate, StructureKind } from '../data/templates.ts';
import { survivalMapOf } from '../maps/survivalMaps.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import { forgetVision } from '../vision/view.ts';
import { isChallenger } from './relics.ts';
import { repairedHp } from './threats.ts';
import { WORKS, heartReachable, workCost } from './works.ts';

/** Le renfort que le mode retire : il ne sait que soigner. */
export const CHALLENGER_BANNED: readonly string[] = ['renfort-isaure', 'gants-guerisseur'];

/** Ce qu'Orme prépare à la place d'une Guérison, par rang d'emplacement. */
const NO_HEAL: readonly (readonly SpellId[])[] = [
  ['breatheFire', 'thunderstrike'],
  ['acidGrip', 'floatingFlame'],
  ['slow', 'lightningBolt'],
  ['fireball'],
  ['howlingBlizzard'],
];

function preparedWithoutHeal(prepared: readonly string[], slots: readonly number[]): string[] {
  const out: string[] = [];
  let i = 0;
  slots.forEach((n, rank) => {
    const swaps = NO_HEAL[rank] ?? ['fireball'];
    let k = 0;
    for (let j = 0; j < n && i < prepared.length; j++, i++) {
      const id = prepared[i]!;
      out.push(id === 'heal' ? swaps[k++ % swaps.length]! : id);
    }
  });
  return [...out, ...prepared.slice(i)];
}

/** Le profil sans ses soins : Médecine de guerre, Apaisement, Imposition des mains, Guérison. */
export function withoutHealing(t: CreatureTemplate): CreatureTemplate {
  const { battleMedicine: _medicine, ...abilities } = t.abilities;
  void _medicine;
  const sc = t.spellcasting;
  const keep = (id: string): boolean => id !== 'soothe';
  return {
    ...t,
    abilities,
    ...(t.feats
      ? {
          feats: t.feats
            .filter((f) => !f.name.startsWith('Médecine de guerre'))
            .map((f) => ({
              ...f,
              name: f.name
                .replace(', Apaisement', '')
                .replace(
                  'Imposition des mains (Lay on Hands)',
                  'Boucliers spirituels (Shields of the Spirit)',
                ),
            })),
        }
      : {}),
    ...(sc
      ? {
          spellcasting: {
            ...sc,
            ...(sc.repertoire ? { repertoire: sc.repertoire.filter(keep) } : {}),
            ...(sc.focus?.spells.includes('layOnHands')
              ? { focus: { ...sc.focus, spells: ['spiritShields'] } }
              : {}),
            ...(sc.tradition === 'primal' && sc.defaultPrepared?.includes('heal')
              ? { defaultPrepared: preparedWithoutHeal(sc.defaultPrepared, sc.slotsByRank) }
              : {}),
            ...(sc.spontaneous
              ? {
                  spontaneous: {
                    ...sc.spontaneous,
                    signature: sc.spontaneous.signature.filter(keep),
                  },
                }
              : {}),
          },
        }
      : {}),
  };
}

/** Cœur en Challenger : un quart de PV en plus, depuis que des ennemis chassent les héros. */
export const HEART_TOUGHER = 1.25;

/** Profils de renforts propres au mode Challenger (seulement ceux qui changent). */
export function challengerTemplates(world: World): Record<string, CreatureTemplate> {
  const out: Record<string, CreatureTemplate> = {};
  for (const id of COMPANION_IDS)
    for (const level of COMPANION_LEVELS) {
      const t = world.templates[companionTemplateId(id, level)];
      const sc = t?.spellcasting;
      if (
        t &&
        (t.abilities.battleMedicine ||
          sc?.repertoire?.includes('soothe') ||
          sc?.focus?.spells.includes('layOnHands') ||
          (sc?.tradition === 'primal' && sc.defaultPrepared?.includes('heal')))
      )
        out[t.id] = withoutHealing(t);
    }
  const heart = world.templates['coeur-fortin'];
  if (heart) out[heart.id] = { ...heart, hpMax: Math.round(heart.hpMax * HEART_TOUGHER) };
  return out;
}

// ---------------------------------------------------------------------------------------------
// Réparer entre les vagues
// ---------------------------------------------------------------------------------------------

/**
 * PV rendus par une pièce de construction, entre deux vagues ; pour le cœur, une pièce par PV et un
 * clic à la fois (choix de Rémi, 24/12/2026).
 */
export const MEND_HP = 20;

const MEND_ORDER: readonly StructureKind[] = [
  'heart',
  'gate',
  'door',
  'palisade',
  'barricade',
  'ballista',
  'cauldron',
  'standard',
  'shelf',
  'barrel',
  'brazier',
];

/** Grille tombée derrière une porte détruite : la réparer relève la grille et refait la porte. */
function fallenGate(s: GameState, c: Creature): { templateId: string; name: string } | null {
  const h = s.survival?.works?.herses?.find((x) => x.id === c.id);
  return h && c.templateId !== h.templateId ? h : null;
}

function fullHp(s: GameState, world: World, c: Creature): number {
  return repairedHp(s, c.structure, maxHpOf(world, c));
}

/** Le cœur et les ouvrages abîmés ou détruits, dans l'ordre où on les répare. */
export function damagedWorks(s: GameState, world: World): Creature[] {
  if (!isChallenger(s) || !s.survival?.works) return [];
  return s.creatures
    .filter(
      (c) =>
        !!c.structure &&
        !isInert(c.structure) &&
        (c.dead || !!fallenGate(s, c) || c.hp < fullHp(s, world, c)),
    )
    .sort(
      (a, b) =>
        MEND_ORDER.indexOf(a.structure ?? 'brazier') - MEND_ORDER.indexOf(b.structure ?? 'brazier'),
    );
}

/** L'ouvrage à réparer sur cette case. */
export function damagedAt(
  s: GameState,
  world: World,
  p: { x: number; y: number },
): Creature | undefined {
  return damagedWorks(s, world).find((c) => c.pos.x === p.x && c.pos.y === p.y);
}

/** Pièces pour tout remettre en état ; un ouvrage construit puis détruit se repaie en entier. */
export function mendCost(s: GameState, world: World, c: Creature): number {
  const missing = Math.max(0, fullHp(s, world, c) - (c.dead ? 0 : c.hp));
  if (c.structure === 'heart') return missing;
  const pieces = Math.ceil(missing / MEND_HP);
  if (fallenGate(s, c)) return pieces + 1;
  const built = s.survival?.works?.placed.includes(c.id)
    ? Object.values(WORKS).find((w) => w.template === c.templateId)
    : undefined;
  return c.dead && built ? Math.max(pieces, workCost(s, built.kind)) : pieces;
}

/** Ce que l'on paie maintenant : tout, ou une partie si l'ouvrage tient encore debout. */
function affordable(s: GameState, world: World, c: Creature): number {
  const cost = mendCost(s, world, c);
  const points = s.survival?.works?.points ?? 0;
  if (c.structure === 'heart') return Math.min(points, cost, 1);
  return c.dead || fallenGate(s, c) ? (points >= cost ? cost : 0) : Math.min(points, cost);
}

/** Pourquoi on ne peut pas réparer cet ouvrage maintenant, ou null. */
export function mendProblem(s: GameState, world: World, c: Creature): string | null {
  if (affordable(s, world, c) < 1) return 'Pas assez de pièces de construction.';
  if (!c.dead) return null;
  if (
    s.creatures.some(
      (x) =>
        x.id !== c.id &&
        !x.dead &&
        x.mapId === c.mapId &&
        x.pos.x === c.pos.x &&
        x.pos.y === c.pos.y,
    ) ||
    (s.traps ?? []).some((t) => t.mapId === c.mapId && t.pos.x === c.pos.x && t.pos.y === c.pos.y)
  )
    return 'La case est occupée.';
  const index = world.maps[survivalMapOf(s).id];
  const solid = c.structure && !['gate', 'door', 'barricade'].includes(c.structure);
  if (solid && index && !heartReachable(s, index, [c.pos]))
    return 'Il doit rester un chemin jusqu’au cœur.';
  return null;
}

function mendOne(ctx: Ctx, c: Creature, qty = 1): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run?.works) return;
  const heart = c.structure === 'heart';
  const pieces = heart
    ? Math.max(1, Math.min(qty, run.works.points, fullHp(s, ctx.world, c) - c.hp))
    : affordable(s, ctx.world, c);
  const gate = fallenGate(s, c);
  const rebuilt = c.dead;
  if (gate) Object.assign(c, { templateId: gate.templateId, name: gate.name });
  const max = fullHp(s, ctx.world, c);
  const before = c.dead ? 0 : c.hp;
  const each = c.structure === 'heart' ? 1 : MEND_HP;
  c.hp = c.dead || gate ? max : Math.min(max, c.hp + pieces * each);
  c.dead = false;
  c.unconscious = false;
  run.works = { ...run.works, points: run.works.points - pieces };
  ctx.events.push({ type: 'healed', creatureId: c.id, amount: Math.max(0, c.hp - before) });
  log(
    ctx,
    'info',
    `${c.name} : ${rebuilt ? 'reconstruit' : 'réparé'}, ${c.hp}/${max} PV (${pieces} pièce${pieces > 1 ? 's' : ''}).`,
  );
}

export function mendWork(ctx: Ctx, intent: Extract<Intent, { type: 'mendWork' }>): void {
  const s = ctx.s;
  if (!isChallenger(s) || s.combat || s.survival?.phase !== 'prep')
    fail('not_allowed', 'On répare entre les vagues, en mode Challenger.');
  const works = damagedWorks(s, ctx.world);
  const { pos, kind } = intent;
  if (pos) {
    const c = damagedAt(s, ctx.world, pos);
    if (!c) fail('invalid_target', 'Rien à réparer ici.');
    const problem = mendProblem(s, ctx.world, c);
    if (problem) fail('not_allowed', problem);
    mendOne(ctx, c);
  } else {
    const wanted = kind
      ? works.filter((c) => c.structure === kind)
      : works.filter((c) => c.structure !== 'heart');
    if (wanted.length === 0) fail('not_allowed', 'Rien à réparer.');
    let why: string | null = null;
    let done = 0;
    for (const c of wanted) {
      const problem = mendProblem(s, ctx.world, c);
      if (problem) why ??= problem;
      else {
        mendOne(ctx, c, Number.isInteger(intent.qty) ? intent.qty : 1);
        done += 1;
      }
    }
    if (done === 0) fail('not_allowed', why ?? 'Rien à réparer.');
  }
  forgetVision(s);
}
