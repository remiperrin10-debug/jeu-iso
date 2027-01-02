/** Rogue Riders : ce qu'un choix rapporte ou coûte, à pied (lot 5) comme en chemin (lot 6). */
import { addCures, teach } from './stalls.ts';
import { DRILLS } from '../data/drills.ts';
import { cureById } from '../data/cures.ts';
import { roadCardById } from '../data/roadCards.ts';
import type { Ctx } from '../combat/core.ts';
import { applyDamage, log, rollDice } from '../combat/core.ts';
import { maxHpOf } from '../combat/conditions.ts';
import { gainHeroPoints } from '../combat/heroPoints.ts';
import type { FootFx, FootOption } from '../data/foot.ts';
import { BEASTS } from '../data/beasts.ts';
import { ROAD_EVENTS } from '../data/roadEvents.ts';
import { findById } from '../data/roadFinds.ts';
import { FACTIONS } from '../data/scenes.ts';
import { WAGONS, MAX_WAGONS } from '../data/wagons.ts';
import type { Creature, EventRoll } from '../state/types.ts';
import { addWagon } from './convoy.ts';
import { throwDegree, throwOk, throwText } from './fate.ts';
import { addGuard, wagonsAround } from './halt.ts';
import { wagonsOf } from './layout.ts';
import { board } from './passengers.ts';
import { drawCard, drawThing, giveCard, giveFind, giveThing, moveGold } from './prizes.ts';
import { remember } from './scene.ts';
import { RIDER_GIFTS } from '../data/riderGifts.ts';
import type { RoadState } from './types.ts';

const many = (n: number, one: string): string => `${n} ${one}${n > 1 ? 's' : ''}`;

/** Ce que donne la fin de certaines histoires, au-delà de l'instant. */
const FLAG_GIFTS: Readonly<Record<string, string>> = {
  'midi-fils': 'Lue devant Midi si vous refusez : trois Mèches n’oseront plus sauter',
  'eteints-facteur': 'La nuit, un Éteint de moins à bord à chaque round',
  'brasse-ami': 'Brasse enverra deux Frondeurs dans un combat difficile, une fois par acte',
  'douane-plans': 'Les barrages de la Compagnie vous laissent passer',
  'libre-ver': `${BEASTS.ver.name}, à appeler une fois par combat. ${BEASTS.ver.effect}`,
  'libre-raie': `${BEASTS.raie.name}, à appeler une fois par combat. ${BEASTS.raie.effect}`,
  'libre-echassiere': `${BEASTS.echassiere.name}, à appeler une fois par combat. ${BEASTS.echassiere.effect}`,
  ...Object.fromEntries(Object.entries(RIDER_GIFTS).map(([flag, g]) => [flag, g.text])),
  masque: 'Votre Capitaine : +1 à la CA jusqu’au bout',
};

/** Les effets, en clair ; vrai : une bonne chose. */
export function fxLines(fx: FootFx): [string, boolean][] {
  const out: [string, boolean][] = [];
  const add = (n: number | undefined, text: (k: number) => string): void => {
    if (n) out.push([`${n > 0 ? '+' : '−'}${text(Math.abs(n))}`, n > 0]);
  };
  if (fx.fight) out.push(['Un combat', false]);
  add(fx.gold, (k) => `${k} po`);
  add(fx.works, (k) => `${k} ferraille`);
  add(fx.lead, (k) => many(k, 'cran') + ' d’avance');
  add(fx.heal, (k) => `${k} PV à chacun`);
  add(fx.beast, (k) => `${k} PV à Grand-Mère`);
  add(fx.wagon, (k) => `${k} PV à chaque wagon`);
  if (fx.harm) out.push([`−${fx.harm.count}d${fx.harm.sides} PV à qui essaie`, false]);
  if (fx.tender) out.push(['Grand-Mère part tendre', true]);
  if (fx.heroPoint) out.push(['Un point d’héroïsme chacun', true]);
  if (fx.rep)
    out.push([
      `${FACTIONS[fx.rep[0]].short} ${fx.rep[1] > 0 ? '+' : '−'}${Math.abs(fx.rep[1])}`,
      fx.rep[1] > 0,
    ]);
  if (fx.also)
    out.push([
      `${FACTIONS[fx.also[0]].short} ${fx.also[1] > 0 ? '+' : '−'}${Math.abs(fx.also[1])}`,
      fx.also[1] > 0,
    ]);
  const find = findById(fx.find);
  if (find) out.push([`${find.name} : ${find.effect}`, true]);
  if (fx.card)
    out.push([['Une carte', 'Une carte rare', 'Une carte épique'][fx.card - 1] ?? '', true]);
  const card = roadCardById(fx.give);
  if (card) out.push([`Carte « ${card.name} » : ${card.effect}`, true]);
  if (fx.cures) {
    const cure = cureById(fx.cures[0]);
    if (cure) out.push([`${fx.cures[1]} × ${cure.name} (${cure.hp} PV chacun)`, true]);
  }
  for (const id of fx.drill ?? []) out.push([`${DRILLS[id].name} : ${DRILLS[id].effect}`, true]);
  if (fx.thing) out.push(['Un objet ou une arme', true]);
  if (fx.ease)
    out.push([
      fx.ease > 0
        ? `La suite sera plus facile (DD −${fx.ease})`
        : `La suite sera plus difficile (DD +${-fx.ease})`,
      fx.ease > 0,
    ]);
  if (fx.mark) out.push(['Vous avez remarqué quelque chose', true]);
  if (fx.passenger) out.push(['Un passager', true]);
  const gift = fx.flag ? FLAG_GIFTS[fx.flag] : undefined;
  if (gift) out.push([gift, true]);
  if (ROAD_EVENTS.some((e) => fx.flag && e.needs?.flag === fx.flag))
    out.push(['L’histoire continue', true]);
  if (fx.guard) out.push(['Un garde', true]);
  if (fx.oldWagon)
    out.push([fx.oldWagon === 'new' ? 'Un wagon en parfait état' : 'Un wagon d’occasion', true]);
  if (fx.trouble) out.push(['Un ennemi de plus au prochain combat', false]);
  if (fx.spoils)
    for (const [t, good] of fxLines(fx.spoils)) if (good) out.push([`${t} si vous gagnez`, true]);
  return out;
}

/** Avant de choisir : de quoi il s'agit, jamais combien (lot C). */
export function hintsOf(fx: FootFx | undefined): [string, boolean][] {
  if (!fx) return [];
  const out: [string, boolean][] = [];
  const both = (n: number | undefined, up: string, down: string): void => {
    if (n) out.push([n > 0 ? up : down, n > 0]);
  };
  if (fx.fight) out.push(['Il faudra se battre', false]);
  both(fx.gold, 'De l’or', 'De l’or perdu');
  both(fx.works, 'De la ferraille', 'De la ferraille perdue');
  both(fx.lead, 'Du temps gagné', 'Du temps perdu');
  both(fx.heal, 'De quoi souffler', 'Tout le monde y laisse des plumes');
  both(fx.beast, 'Du bien à Grand-Mère', 'Du mal à Grand-Mère');
  both(fx.wagon, 'Des wagons réparés', 'Des wagons abîmés');
  if (fx.harm) out.push(['Des blessures', false]);
  if (fx.tender) out.push(['Du bien à Grand-Mère', true]);
  if (fx.heroPoint) out.push(['Du courage', true]);
  for (const r of [fx.rep, fx.also])
    if (r) out.push([`${FACTIONS[r[0]].short} : ${r[1] > 0 ? 'en bien' : 'en mal'}`, r[1] > 0]);
  if (fx.card || fx.thing || fx.find || fx.give || fx.cures || fx.drill)
    out.push(['Quelque chose à garder', true]);
  both(fx.ease, 'Un avantage pour la suite', 'Une suite plus difficile');
  if (fx.mark) out.push(['Une piste', true]);
  if (fx.passenger || fx.guard) out.push(['Quelqu’un à bord', true]);
  if (fx.oldWagon) out.push(['Un wagon', true]);
  if (fx.flag) out.push(['Cela aura des suites', true]);
  if (fx.trouble) out.push(['Des ennuis, plus tard', false]);
  if (fx.spoils) out.push(['Un butin, si l’on gagne', true]);
  return out.filter(([t], i) => out.findIndex(([u]) => u === t) === i);
}

/** L'effet qui sort de ce jet (ou du choix lui-même, s'il n'en demande pas). */
export function outcome(
  option: FootOption,
  who: Creature,
  roll?: EventRoll,
): { fx: FootFx; roll?: string; ok: boolean } {
  if (!roll) return { fx: option.ok, ok: true };
  const degree = throwDegree(roll);
  const ok = throwOk(roll);
  const fx = ok
    ? degree === 'critSuccess'
      ? (option.crit ?? option.ok)
      : option.ok
    : degree === 'critFailure'
      ? (option.fumble ?? option.ko ?? option.ok)
      : (option.ko ?? option.ok);
  return { fx, roll: throwText(who.name, roll), ok };
}

/** Applique un effet (sauf le combat), et rend ses lignes. */
export function applyFx(ctx: Ctx, road: RoadState, fx: FootFx, who: Creature): [string, boolean][] {
  const s = ctx.s;
  const team = s.creatures.filter(
    (c) => (c.id === s.survival?.heroId || !!c.companion) && !c.dead && !c.structure,
  );
  const works = s.survival?.works;
  if (s.survival && works && fx.works)
    s.survival.works = { ...works, points: Math.max(0, works.points + fx.works) };
  if (fx.gold) moveGold(ctx, fx.gold);
  if (fx.lead && road.trip) road.trip.lead = Math.max(1, road.trip.lead + fx.lead);
  if (fx.heal)
    for (const c of team)
      c.hp = Math.max(Math.min(1, c.hp), Math.min(maxHpOf(ctx.world, c), c.hp + fx.heal));
  const beast = s.creatures.find((c) => c.id === s.survival?.heartId);
  if (fx.beast && beast)
    beast.hp = Math.max(1, Math.min(maxHpOf(ctx.world, beast), beast.hp + fx.beast));
  if (fx.wagon)
    for (const w of wagonsOf(s))
      w.hp = Math.max(Math.min(1, w.hp), Math.min(w.hpMax, w.hp + fx.wagon));
  if (fx.tender) road.tender = true;
  if (fx.heroPoint) gainHeroPoints(ctx, 'sur la Route');
  if (fx.rep) remember(ctx, fx.rep[0], fx.rep[1]);
  if (fx.also) remember(ctx, fx.also[0], fx.also[1]);
  if (fx.passenger) board(ctx, fx.passenger);
  if (fx.flag) road.flags = [...(road.flags ?? []), fx.flag];
  if (fx.trouble) road.trouble = true;
  if (fx.guard) addGuard(ctx);
  if (fx.oldWagon) salvage(ctx, fx.oldWagon === 'new');
  if (fx.harm) {
    const dice = rollDice(ctx, fx.harm.count, fx.harm.sides);
    // Hors combat, on ne meurt pas d'une brûlure : il reste toujours 1 PV.
    const amount = Math.min(dice.total, who.hp - 1);
    if (amount > 0) applyDamage(ctx, who, amount, false);
  }
  log(ctx, 'info', fx.text);
  const got: [string, boolean][] = [];
  if (fx.find) giveFind(ctx, fx.find);
  if (fx.card) {
    const card = drawCard(ctx, fx.card);
    if (card) {
      giveCard(ctx, card.id);
      got.push([`Carte « ${card.name} » : ${card.effect}`, true]);
    }
  }
  if (fx.give) giveCard(ctx, fx.give);
  if (fx.cures) addCures(ctx, fx.cures[0], fx.cures[1]);
  for (const id of fx.drill ?? []) teach(ctx, who, id);
  if (fx.thing) got.push([giveThing(ctx, drawThing(ctx)), true]);
  // Ce que l'on a tiré se lit à la place de la promesse.
  const plain: FootFx = { ...fx };
  delete plain.card;
  delete plain.thing;
  return [
    ...got,
    ...fxLines(plain).filter(([t]) => t !== 'Un combat' && !t.endsWith('si vous gagnez')),
  ];
}

/** Un wagon d'occasion : l'un de ceux que l'on n'a pas, à moitié de ses PV ; sinon, des pièces. */
function salvage(ctx: Ctx, whole = false): void {
  const s = ctx.s;
  const have = new Set(wagonsOf(s).map((w) => w.kind));
  const left = wagonsAround(s).filter((k) => !have.has(k));
  const kind = left[ctx.dice.die(Math.max(1, left.length)) - 1];
  if (!kind || wagonsOf(s).length >= MAX_WAGONS) {
    const n = whole ? 8 : 3;
    if (s.survival?.works)
      s.survival.works = { ...s.survival.works, points: s.survival.works.points + n };
    log(ctx, 'info', `Pas la place : on en tire ${n} ferraille.`);
    return;
  }
  addWagon(ctx, kind);
  const w = wagonsOf(s).find((x) => x.kind === kind);
  if (w && !whole) w.hp = Math.ceil(w.hpMax / 2);
  log(ctx, 'info', `${WAGONS[kind].name} rejoint le convoi${whole ? '' : ', en mauvais état'}.`);
}
