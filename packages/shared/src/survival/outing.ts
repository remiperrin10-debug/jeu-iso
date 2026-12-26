/**
 * Survie : une sortie sur la carte de route. Partir pour un lieu fixe la prochaine vague, fait
 * vivre un événement en chemin (au premier lieu), puis ouvre ce qui attend là-bas.
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log } from '../combat/core.ts';
import type { GameState, Intent, SurvivalState } from '../state/types.ts';
import { bossById } from '../data/bosses.ts';
import { withRunDice } from './daily.ts';
import {
  LANDS,
  LAND_BOSSES,
  LAND_THEMES,
  LEGENDS,
  PLACES,
  PROVISIONS_MAX,
  drawRegion,
  isOpen,
  landBoss,
  look,
  placeOf,
  spreadFire,
  travelCosts,
} from './region.ts';
import type { LegendId, PlaceKind, Region, RegionPlace } from './region.ts';
import { UNKNOWN_IDS, placeEventId } from './places.ts';
import { hasPact, isChallenger, maxRelics } from './relics.ts';
import {
  bossesAt,
  guardRoom,
  pick,
  prepareEvent,
  rollEvent,
  rollPacts,
  rollThreat,
} from './shop.ts';
import { DANGER_NAMES, themeById } from './threats.ts';

/** Une région neuve : à la première vague repoussée, puis toutes les dix vagues. */
function openRegion(ctx: Ctx, run: SurvivalState): Region {
  const { wave } = run;
  const start = Math.floor(wave / 10) * 10;
  const die = (n: number): number => ctx.dice.die(n);
  const left = (Object.keys(LEGENDS) as LegendId[]).filter((id) => !run.legends?.includes(id));
  const bosses = [start + 5, start + 10].map((w) => {
    const list = bossesAt(w).map((b) => b.id);
    const ids = [0, 1, 2].map(
      (land) => list.find((id) => LAND_BOSSES[land]?.includes(id)) ?? list[die(list.length) - 1],
    );
    return { wave: w, ids: ids as [string, string, string] };
  });
  const old = run.region;
  const region = drawRegion(die, left.length ? left : ['cor'], bosses);
  if (old) Object.assign(region, { provisions: old.provisions, keys: old.keys });
  return region;
}

/** Fin de vague : le feu avance, les vivres arrivent, une nouvelle sortie est possible. */
export function planOuting(ctx: Ctx): void {
  const run = ctx.s.survival;
  if (!run?.works) return;
  const { wave } = run;
  run.threats = null;
  run.nextThreat = null;
  run.nextBoss = null;
  if (!run.region || wave % 10 === 0) {
    withRunDice(ctx, `région ${wave}`, () => {
      run.region = openRegion(ctx, run);
      spreadFire(run.region, (n) => ctx.dice.die(n), wave);
    });
  } else {
    const r = run.region;
    withRunDice(ctx, `feu ${wave}`, () => {
      const burnt = spreadFire(r, (n) => ctx.dice.die(n), wave);
      if (burnt.length)
        log(
          ctx,
          'info',
          `L’ennemi brûle ${burnt.map((p) => PLACES[p.kind].name.toLowerCase()).join(' et ')}.`,
        );
    });
    r.provisions = Math.min(PROVISIONS_MAX, r.provisions + 1);
  }
  const r = run.region;
  if (!r) return;
  r.legs = 0;
  delete r.arriving;
  for (const p of r.places) delete p.threat;
  scout(ctx, r);
}

/** La menace de chaque lieu en vue, pour la prochaine vague (aucune avant un boss). */
function scout(ctx: Ctx, r: Region): void {
  const wave = (ctx.s.survival?.wave ?? 0) + 1;
  if (bossesAt(wave).length > 0) return;
  for (const p of r.places)
    if (p.seen === 2 && isOpen(p) && !p.threat)
      withRunDice(ctx, `menace ${wave} ${p.id}`, () => {
        const danger = isChallenger(ctx.s) && p.danger === 1 ? 2 : p.danger;
        const taken = r.places.flatMap((x) => (isOpen(x) && x.threat ? [x.threat.themeId] : []));
        const threat = rollThreat(ctx, wave, danger, LAND_THEMES[p.land] ?? [], taken);
        if (threat) p.threat = threat;
      });
}

/** Partir pour un lieu : le premier fixe la vague ; un second, le même jour, la change. */
export function travel(ctx: Ctx, intent: Extract<Intent, { type: 'travel' }>): void {
  const s = ctx.s;
  const run = s.survival;
  const r = run?.region;
  if (!run || !r || s.combat || run.phase !== 'prep')
    fail('not_allowed', 'On ne sort qu’entre deux vagues.');
  if (run.eventId || run.pactOffer?.length || r.arriving)
    fail('not_allowed', 'Finissez d’abord ce qui vous attend ici.');
  const p = placeOf(r, intent.place);
  const cost = travelCosts(r).get(intent.place);
  if (!p || cost === undefined) fail('not_allowed', 'Aucun chemin n’y mène.');
  if (cost > r.provisions) fail('not_allowed', 'Pas assez de provisions.');
  // Un lieu de la brume, atteint par des ruines : sa menace se découvre en arrivant.
  p.seen = 2;
  scout(ctx, r);
  r.provisions -= cost;
  const wave = run.wave + 1;
  const first = r.legs === 0;
  r.legs += 1;
  r.at = p.id;
  p.state = 'visited';
  delete p.doomed;
  run.eventNote = null;
  run.nextBoss = landBoss(r, p.land, wave);
  run.threats = !run.nextBoss && p.threat ? [p.threat] : null;
  run.nextThreat = run.threats ? 0 : null;
  const boss = bossById(run.nextBoss);
  const theme = p.threat && !boss ? themeById(p.threat.themeId) : undefined;
  log(
    ctx,
    'info',
    `Sortie : ${PLACES[p.kind].name}, ${LANDS[p.land].name}${cost ? ` (${cost} provision${cost > 1 ? 's' : ''})` : ''}. ${boss ? `Un boss vous a suivis : ${boss.name}.` : `Prochaine vague : ${theme?.name ?? '?'} (${DANGER_NAMES[p.threat?.danger ?? 2].toLowerCase()}).`}`,
  );
  look(r);
  scout(ctx, r);
  find(ctx, run, r, p);
  r.arriving = true;
  if (first && !hasPact(s, 'route'))
    withRunDice(ctx, `événement ${run.wave}`, () => {
      rollEvent(ctx);
    });
  arrive(ctx);
}

/** Ce qui traînait sur place : une clé, des vivres, un fragment. */
function find(ctx: Ctx, run: SurvivalState, r: Region, p: RegionPlace): void {
  if (p.extra === 'cle') {
    r.keys += 1;
    log(ctx, 'info', 'Vous trouvez une clé de caveau.');
  } else if (p.extra === 'vivres') {
    r.provisions = Math.min(PROVISIONS_MAX, r.provisions + 2);
    log(ctx, 'info', 'Vous trouvez des vivres : +2 provisions.');
  } else if (p.extra === 'fragment') {
    r.fragments += 1;
    const legend = LEGENDS[r.treasure];
    if (r.fragments < 3) log(ctx, 'info', `Un fragment : ${legend.name}, ${r.fragments} sur 3.`);
    else {
      run.legends = [...(run.legends ?? []), r.treasure];
      log(ctx, 'turn', `Trésor légendaire « ${legend.name} » : ${legend.effect}`);
    }
  }
}

/** L'événement du chemin est clos : ce qui attendait dans le lieu s'ouvre. */
export function arrive(ctx: Ctx): void {
  const run = ctx.s.survival;
  const r = run?.region;
  if (!run || !r?.arriving || run.eventId) return;
  delete r.arriving;
  const p = placeOf(r, r.at);
  if (!p) return;
  withRunDice(ctx, `lieu ${run.wave} ${p.id}`, () => {
    if (p.kind === 'autel') {
      run.pactOffer = rollPacts(ctx);
      return;
    }
    const id = p.kind === 'inconnu' ? pick(ctx, UNKNOWN_IDS) : placeEventId(p.kind);
    if (id) prepareEvent(ctx, id);
  });
}

/** Ce que l'on aura vraiment dans ce lieu, aujourd'hui, dans cette run. */
export function placeGain(s: GameState, kind: PlaceKind): string {
  const full = (s.survival?.relics ?? []).length >= maxRelics(s);
  const swap = 'à échanger contre l’une des vôtres (ou 80 po)';
  switch (kind) {
    case 'campement':
      return isChallenger(s)
        ? 'Soigner les séquelles, ou veiller autour du feu. Pas de repos en Challenger.'
        : PLACES.campement.gain;
    case 'repaire':
      return full
        ? `Une relique ${swap}. Ses maîtres se joignent à la vague.`
        : PLACES.repaire.gain;
    case 'caveau':
      return full
        ? `60 po, et une relique ${swap}. Il faut une clé (ou beaucoup de force).`
        : PLACES.caveau.gain;
    case 'hameau': {
      const { join } = guardRoom(s, 2);
      return join === 0
        ? 'Garnison pleine : 10 po par recrue. Un renfort à moitié prix, ou des vivres.'
        : join === 1
          ? 'Une seule recrue a sa place. Un renfort à moitié prix, ou des vivres.'
          : PLACES.hameau.gain;
    }
    case 'autel':
      return 'Un pacte au choix parmi trois, parfois un pacte de pouvoir ; on peut refuser.';
    default:
      return PLACES[kind].gain;
  }
}

/** Une sortie est-elle encore due avant la prochaine vague ? */
export function outingDue(s: GameState): boolean {
  const r = s.survival?.region;
  return !!r && r.legs === 0 && travelCosts(r).size > 0;
}
