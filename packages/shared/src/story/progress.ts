/**
 * Lot 5 : drapeaux et quêtes. Un drapeau est un fait marquant (« vaincu:gobelins-boue »,
 * « objet:amulette-mira ») ; poser un drapeau peut faire avancer une quête (QUESTS[…].auto).
 */
import { gainHeroPoints } from '../combat/heroPoints.ts';
import type { Ctx } from '../combat/core.ts';
import { log } from '../combat/core.ts';
import { QUESTS } from '../content/quests.ts';
import type { QuestState } from '../state/types.ts';

export function hasFlag(ctx: { s: Ctx['s'] }, flag: string): boolean {
  return ctx.s.flags.includes(flag);
}

export function setFlag(ctx: Ctx, flag: string): void {
  if (ctx.s.flags.includes(flag)) return;
  ctx.s.flags.push(flag);
  for (const q of Object.values(QUESTS)) {
    const st = ctx.s.quests[q.id];
    if (!st || st.status !== 'active') continue;
    const rule = q.auto?.find((r) => r.flag === flag && r.from.includes(st.stage));
    if (rule) setQuest(ctx, q.id, rule.to, 'active');
  }
}

/** Met une quête à une étape (et la crée au besoin). */
export function setQuest(
  ctx: Ctx,
  questId: string,
  stage: string,
  status: QuestState['status'],
): void {
  const def = QUESTS[questId];
  if (!def) throw new Error(`Quête inconnue : ${questId}`);
  if (!(stage in def.stages)) throw new Error(`Étape inconnue pour ${questId} : ${stage}`);
  const st = ctx.s.quests[questId] ?? { stage, status, history: [] };
  const changed = st.stage !== stage || st.status !== status || st.history.length === 0;
  // Lot 9 : une étape franchie (ou la quête réussie) rapporte un point d'héroïsme.
  const advanced =
    status !== 'echouee' &&
    st.history.length > 0 &&
    (!st.history.includes(stage) || (status === 'reussie' && st.status !== 'reussie'));
  st.stage = stage;
  st.status = status;
  if (!st.history.includes(stage)) st.history.push(stage);
  ctx.s.quests[questId] = st;
  if (!changed) return;
  ctx.events.push({ type: 'questUpdated', questId, stage, status });
  const what =
    status === 'reussie' ? 'quête réussie' : status === 'echouee' ? 'quête échouée' : 'journal';
  log(ctx, 'info', `${def.title} (${what}) : ${def.stages[stage]}`);
  if (advanced) gainHeroPoints(ctx, `quête « ${def.title} »`);
  // Une étape atteinte peut en déclencher une autre si son drapeau est déjà posé.
  if (status === 'active') {
    const rule = def.auto?.find((r) => r.from.includes(stage) && ctx.s.flags.includes(r.flag));
    if (rule) setQuest(ctx, questId, rule.to, 'active');
  }
}
