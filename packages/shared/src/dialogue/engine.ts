/**
 * Lot 5 : conversations. Le récit ink (world.story) est rejoué à partir de son état sérialisé
 * (GameState.story) à chaque intention : talk choisit le nœud du personnage, dialogueChoose une
 * réponse. Les fonctions du jeu appelées par ink (quêtes, objets, or, jets) modifient la copie de
 * travail ctx.s : tout reste déterministe et rejouable par le serveur comme par le navigateur.
 */
import { Story } from 'inkjs';
import type { Ctx } from '../combat/core.ts';
import { face, fail, getCreature, log, templateOf } from '../combat/core.ts';
import { itemById } from '../data/equipment.ts';
import { facingFromStep } from '../grid/directions.ts';
import { npcDef } from '../content/npcs.ts';
import { changeMoney, countIn, giveTo, partyCount, takeFrom } from '../inventory/bag.ts';
import { DEGREE_LABELS, degreeOf } from '../rules/checks.ts';
import { canAct } from '../rules/geometry.ts';
import type { Creature, DialogueState, Intent, NpcState } from '../state/types.ts';
import { hasFlag, setFlag, setQuest } from '../story/progress.ts';

/** Nombre de lignes gardées dans la conversation affichée. */
const MAX_LINES = 80;

const SKILLS: Record<string, { label: string; value: (c: Creature, ctx: Ctx) => number }> = {
  diplomatie: {
    label: 'Diplomatie',
    value: (c, ctx) => {
      const t = templateOf(ctx.world, c);
      return t.skills?.diplomacy ?? t.attributes.cha;
    },
  },
  duperie: {
    label: 'Duperie',
    value: (c, ctx) => {
      const t = templateOf(ctx.world, c);
      return t.skills?.deception ?? t.attributes.cha;
    },
  },
  intimidation: { label: 'Intimidation', value: (c, ctx) => templateOf(ctx.world, c).intimidation },
  perception: { label: 'Perception', value: (c, ctx) => templateOf(ctx.world, c).perception },
  medecine: {
    label: 'Médecine',
    value: (c, ctx) => {
      const t = templateOf(ctx.world, c);
      return t.skills?.medicine ?? t.attributes.wis;
    },
  },
};

const INK_DEGREES = {
  critFailure: 'echec-critique',
  failure: 'echec',
  success: 'reussite',
  critSuccess: 'reussite-critique',
} as const;

/** Distance en cases (sans la hauteur) : il faut être au contact pour parler ou fouiller. */
export function nextTo(a: { mapId: string; pos: { x: number; y: number } }, b: typeof a): boolean {
  return (
    a.mapId === b.mapId && Math.max(Math.abs(a.pos.x - b.pos.x), Math.abs(a.pos.y - b.pos.y)) <= 1
  );
}

function npcState(ctx: Ctx, id: string): NpcState {
  const n = ctx.s.npcs.find((x) => x.id === id);
  if (!n) fail('not_allowed', `Personnage inconnu : ${id}.`);
  return n;
}

function bindGame(story: Story, ctx: Ctx, d: DialogueState): void {
  const speaker = (): Creature => getCreature(ctx.s, d.speakerId);
  const info = (text: string): void => {
    d.lines.push({ kind: 'info', text });
  };
  story.BindExternalFunction('etape', (id: string) => ctx.s.quests[id]?.stage ?? '', true);
  story.BindExternalFunction('drapeau', (name: string) => hasFlag(ctx, name), true);
  story.BindExternalFunction('a_objet', (id: string) => partyCount(ctx.s, id), true);
  story.BindExternalFunction('heros', () => speaker().name, true);
  story.BindExternalFunction(
    'quete',
    (id: string, stage: string) => {
      setQuest(ctx, id, stage, 'active');
    },
    false,
  );
  story.BindExternalFunction(
    'quete_reussie',
    (id: string, stage: string) => {
      setQuest(ctx, id, stage, 'reussie');
    },
    false,
  );
  story.BindExternalFunction(
    'quete_echouee',
    (id: string, stage: string) => {
      setQuest(ctx, id, stage, 'echouee');
    },
    false,
  );
  story.BindExternalFunction(
    'marquer',
    (name: string) => {
      setFlag(ctx, name);
    },
    false,
  );
  story.BindExternalFunction(
    'donner_objet',
    (id: string, n: number) => {
      const who = speaker();
      giveTo(ctx, who, id, n);
      info(`${who.name} reçoit : ${n} × ${itemById(id).name}.`);
    },
    false,
  );
  story.BindExternalFunction(
    'retirer_objet',
    (id: string, n: number) => {
      // D'abord dans le sac de celui qui parle, puis dans ceux des autres héros.
      const who = speaker();
      let left = n;
      const owners = [who, ...ctx.s.creatures.filter((c) => c.side === 'party' && c.id !== who.id)];
      for (const c of owners) {
        if (left <= 0) break;
        if (countIn(c.inventory, id) > 0) left -= takeFrom(ctx, c, id, left);
      }
      info(`${who.name} donne : ${n - left} × ${itemById(id).name}.`);
      return left === 0;
    },
    false,
  );
  story.BindExternalFunction(
    'donner_or',
    (po: number) => {
      changeMoney(ctx, Math.round(po * 100), `de ${npcDef(d.npcId).name}`);
      info(`Le groupe reçoit ${po} po.`);
    },
    false,
  );
  story.BindExternalFunction(
    'jet',
    (skill: string, dc: number) => {
      const who = speaker();
      const sk = SKILLS[skill];
      if (!sk) throw new Error(`Compétence inconnue dans le dialogue : ${skill}`);
      const mod = sk.value(who, ctx);
      const natural = ctx.dice.die(20);
      const total = natural + mod;
      const degree = degreeOf(total, dc, natural);
      const text = `${who.name} — ${sk.label} : ${natural} ${mod >= 0 ? '+' : '−'} ${Math.abs(mod)} = ${total} contre DD ${dc} → ${DEGREE_LABELS[degree]}`;
      info(text);
      log(ctx, 'roll', text);
      return INK_DEGREES[degree];
    },
    false,
  );
  story.BindExternalFunction(
    'boutique',
    () => {
      d.shop = true;
    },
    false,
  );
}

/** Rejoue le récit, applique `step` (aller au nœud, choisir), puis lit jusqu'aux prochains choix. */
function run(ctx: Ctx, d: DialogueState, step: (story: Story) => void): void {
  const story = new Story(ctx.world.story);
  bindGame(story, ctx, d);
  if (ctx.s.story) story.state.LoadJson(ctx.s.story);
  try {
    step(story);
    while (story.canContinue) {
      const text = (story.Continue() ?? '').trim();
      const tags = story.currentTags ?? [];
      if (text) d.lines.push({ kind: tags.includes('narration') ? 'narration' : 'pnj', text });
    }
  } catch (e) {
    fail('not_allowed', `Erreur dans le dialogue : ${e instanceof Error ? e.message : String(e)}`);
  }
  d.choices = story.currentChoices.map((ch: { index: number; text: string }) => ({
    index: ch.index,
    text: ch.text,
  }));
  d.ended = d.choices.length === 0;
  if (d.lines.length > MAX_LINES) d.lines.splice(0, d.lines.length - MAX_LINES);
  ctx.s.story = story.state.toJson();
}

function talk(ctx: Ctx, intent: Extract<Intent, { type: 'talk' }>): void {
  if (ctx.s.combat) fail('not_allowed', 'Pas de conversation pendant un combat.');
  const c = getCreature(ctx.s, intent.creatureId);
  const npc = npcState(ctx, intent.npcId);
  const def = npcDef(npc.id);
  if (ctx.s.dialogue) {
    const other = getCreature(ctx.s, ctx.s.dialogue.speakerId);
    fail('not_allowed', `${other.name} parle déjà avec ${npcDef(ctx.s.dialogue.npcId).name}.`);
  }
  if (c.side !== 'party' || !canAct(c)) fail('not_allowed', `${c.name} ne peut pas parler.`);
  if (!nextTo(c, npc)) fail('out_of_range', `Il faut s’approcher de ${def.name} pour lui parler.`);
  face(c, npc.pos);
  // Le personnage non joueur se tourne vers celui qui lui parle.
  npc.facing =
    facingFromStep(Math.sign(c.pos.x - npc.pos.x), Math.sign(c.pos.y - npc.pos.y)) ?? npc.facing;
  const d: DialogueState = {
    npcId: npc.id,
    speakerId: c.id,
    lines: [],
    choices: [],
    ended: false,
    shop: false,
  };
  ctx.s.dialogue = d;
  run(ctx, d, (story) => story.ChoosePathString(def.knot));
  ctx.events.push({ type: 'dialogueUpdated', npcId: npc.id, speakerId: c.id });
  log(ctx, 'info', `${c.name} parle avec ${def.name}.`);
}

function requireSpeaker(ctx: Ctx, creatureId: string): DialogueState {
  const d = ctx.s.dialogue;
  if (!d) fail('not_allowed', 'Aucune conversation en cours.');
  if (d.speakerId !== creatureId) {
    fail(
      'not_allowed',
      `C’est ${getCreature(ctx.s, d.speakerId).name} qui parle avec ${npcDef(d.npcId).name}.`,
    );
  }
  return d;
}

function choose(ctx: Ctx, intent: Extract<Intent, { type: 'dialogueChoose' }>): void {
  const d = requireSpeaker(ctx, intent.creatureId);
  const choice = d.choices.find((ch) => ch.index === intent.index);
  if (!choice) fail('not_allowed', 'Cette réponse n’est pas proposée.');
  d.lines.push({ kind: 'heros', text: choice.text });
  d.shop = false;
  run(ctx, d, (story) => story.ChooseChoiceIndex(intent.index));
  ctx.events.push({ type: 'dialogueUpdated', npcId: d.npcId, speakerId: d.speakerId });
}

/** Partir : à tout moment ; la prochaine conversation reprend au début du nœud du personnage. */
function leave(ctx: Ctx, intent: Extract<Intent, { type: 'dialogueEnd' }>): void {
  const d = requireSpeaker(ctx, intent.creatureId);
  ctx.s.dialogue = null;
  ctx.events.push({ type: 'dialogueEnded', npcId: d.npcId });
}

/** Une conversation se termine d'elle-même si celui qui parle n'est plus là (changement de carte…). */
export function closeDialogueIfStale(ctx: Ctx): void {
  const d = ctx.s.dialogue;
  if (!d) return;
  const c = ctx.s.creatures.find((x) => x.id === d.speakerId);
  const npc = ctx.s.npcs.find((x) => x.id === d.npcId);
  if (!c || !npc || ctx.s.combat || !canAct(c) || !nextTo(c, npc)) {
    ctx.s.dialogue = null;
    ctx.events.push({ type: 'dialogueEnded', npcId: d.npcId });
  }
}

export function applyDialogueIntent(
  ctx: Ctx,
  intent: Extract<Intent, { type: 'talk' | 'dialogueChoose' | 'dialogueEnd' }>,
): void {
  if (intent.type === 'talk') talk(ctx, intent);
  else if (intent.type === 'dialogueChoose') choose(ctx, intent);
  else leave(ctx, intent);
}
