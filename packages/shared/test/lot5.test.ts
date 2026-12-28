import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compileInk, readInkDir } from '../../../tools/ink.ts';
import { STORY_JSON } from '../src/content/story.gen.ts';
import type { Ctx } from '../src/combat/core.ts';
import { checkOutcome } from '../src/combat/turns.ts';
import type { GameState, Intent } from '../src/index.ts';
import {
  applyIntent,
  attacksOf,
  buildTestMaps,
  createInitialState,
  createRoller,
  createWorld,
  partyCount,
  upgradeState,
} from '../src/index.ts';

const world = createWorld(buildTestMaps());

function start(seed = 5): GameState {
  return createInitialState(world, 'exterieur', 'depart', { seed });
}

function ok(s: GameState, intent: Intent): GameState {
  const r = applyIntent(s, intent, world);
  if (!r.ok) throw new Error(`${intent.type} refusé : ${r.message}`);
  return r.state;
}

function refused(s: GameState, intent: Intent): string {
  const r = applyIntent(s, intent, world);
  if (r.ok) throw new Error(`${intent.type} accepté à tort`);
  return r.message;
}

/** Copie de l'état avec un héros (ou tout le groupe) téléporté. */
function place(s: GameState, ids: string[], mapId: string, x: number, y: number): GameState {
  const copy = JSON.parse(JSON.stringify(s)) as GameState;
  for (const c of copy.creatures) {
    if (!ids.includes(c.id)) continue;
    c.mapId = mapId;
    c.pos = { x, y, layer: 0 };
  }
  copy.mapId = mapId;
  return copy;
}

const PARTY = ['kael', 'lyra', 'bram', 'sora', 'isaure', 'fenn'];

function hero(s: GameState, id: string) {
  const c = s.creatures.find((x) => x.id === id);
  if (!c) throw new Error(id);
  return c;
}

/** Choisit la réplique qui contient ce texte. */
function say(s: GameState, speaker: string, text: string): GameState {
  const choice = s.dialogue?.choices.find((c) => c.text.includes(text));
  if (!choice) {
    throw new Error(
      `Réplique « ${text} » absente : ${s.dialogue?.choices.map((c) => c.text).join(' / ')}`,
    );
  }
  return ok(s, { type: 'dialogueChoose', creatureId: speaker, index: choice.index });
}

/** Gagne le combat contre les gobelins sans le jouer (tous tombés), comme si la mêlée finissait. */
function winAgainstGoblins(s: GameState): GameState {
  let st = ok(s, { type: 'engage', targetId: 'gobelin-1' });
  const ctx: Ctx = {
    s: JSON.parse(JSON.stringify(st)) as GameState,
    world,
    dice: createRoller(st.rng),
    events: [],
  };
  for (const g of ctx.s.creatures) {
    if (g.group !== 'gobelins-boue') continue;
    g.hp = 0;
    g.dead = true;
  }
  expect(checkOutcome(ctx)).toBe(true);
  st = ctx.s;
  expect(st.combat).toBeNull();
  return st;
}

describe('lot 5 — équipement et mains', () => {
  it('état de départ : sacs, armes en main, bourse, personnages non joueurs, coffres', () => {
    const s = start();
    expect(s.money).toBe(1500);
    expect(hero(s, 'kael').held).toEqual(['longsword']);
    expect(hero(s, 'lyra').inventory.map((i) => i.itemId)).toContain('shortsword');
    expect(partyCount(s, 'potion-soins-mineure')).toBe(3);
    expect(s.npcs.map((n) => n.id).sort()).toEqual(['aldric', 'brunehilde', 'mira']);
    expect(s.npcs.find((n) => n.id === 'brunehilde')?.stock.length).toBeGreaterThan(3);
    expect(s.containers.map((c) => c.id).sort()).toEqual(['chariot-brunehilde', 'coffre-aldric']);
    // La case d'un personnage non joueur est infranchissable.
    expect(world.maps['exterieur']?.cellAt(10, 10, 0)?.walkable).toBe(false);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });

  it('on ne frappe qu’avec une arme en main ; prendre une arme range celles qui gênent', () => {
    let s = start();
    expect(attacksOf(world, hero(s, 'lyra')).map((a) => a.weaponId)).toEqual(['compositeShortbow']);
    s = ok(s, { type: 'wield', creatureId: 'lyra', itemId: 'shortsword' });
    // L'arc reste dans l'autre main, mais il faut deux mains libres pour tirer.
    expect(hero(s, 'lyra').held).toEqual(['compositeShortbow', 'shortsword']);
    expect(attacksOf(world, hero(s, 'lyra')).map((a) => a.weaponId)).toEqual(['shortsword']);
    s = ok(s, { type: 'wield', creatureId: 'lyra', itemId: 'compositeShortbow' });
    expect(hero(s, 'lyra').held).toEqual(['compositeShortbow']);
    // Kael ne peut pas tenir une arme à deux mains avec son bouclier sanglé.
    s = ok(s, {
      type: 'giveItem',
      creatureId: 'bram',
      itemId: 'greataxe',
      qty: 1,
      targetId: 'kael',
    });
    expect(hero(s, 'bram').held).toEqual([]);
    expect(refused(s, { type: 'wield', creatureId: 'kael', itemId: 'greataxe' })).toContain(
      'bouclier',
    );
    // Sans arme, Bram frappe du poing.
    expect(attacksOf(world, hero(s, 'bram')).map((a) => a.weaponId)).toEqual(['fist']);
    // Une armure portée ne se donne pas.
    expect(
      refused(s, {
        type: 'giveItem',
        creatureId: 'kael',
        itemId: 'chainMail',
        qty: 1,
        targetId: 'bram',
      }),
    ).toContain('porté');
  });

  it('en combat : prendre une arme coûte 1 action, une potion 2 actions et soigne', () => {
    let s = place(start(), ['lyra'], 'exterieur', 12, 18);
    s = ok(s, { type: 'engage', targetId: 'gobelin-1' });
    // Avance jusqu'au tour de Lyra en passant les autres tours.
    for (let i = 0; i < 40 && s.combat && s.combat.activeId !== 'lyra'; i++) {
      s = ok(s, { type: 'endTurn', creatureId: s.combat.activeId });
    }
    expect(s.combat?.activeId).toBe('lyra');
    const before = s.combat?.actionsLeft ?? 0;
    s = ok(s, { type: 'wield', creatureId: 'lyra', itemId: 'shortsword' });
    expect(s.combat?.actionsLeft).toBe(before - 1);
    // Une potion sur une Lyra blessée : 2 actions, 1d8 PV, un exemplaire en moins.
    const hurt = JSON.parse(JSON.stringify(s)) as GameState;
    hero(hurt, 'lyra').hp = 5;
    const after = ok(hurt, {
      type: 'useItem',
      creatureId: 'lyra',
      itemId: 'potion-soins-mineure',
      targetId: 'lyra',
    });
    expect(after.combat?.actionsLeft).toBe(before - 3);
    expect(hero(after, 'lyra').hp).toBeGreaterThan(5);
    expect(partyCount(after, 'potion-soins-mineure')).toBe(2);
    // Faire boire une potion à un allié éloigné : refusé.
    expect(
      refused(s, {
        type: 'useItem',
        creatureId: 'lyra',
        itemId: 'potion-soins-mineure',
        targetId: 'fenn',
      }),
    ).toContain('contact');
    // Fouiller pendant le combat : refusé.
    expect(
      refused(s, {
        type: 'takeItems',
        creatureId: 'lyra',
        containerId: 'chariot-brunehilde',
        itemIds: null,
        money: true,
      }),
    ).toBeTruthy();
  });
});

describe('lot 5 — butin', () => {
  it('le groupe vaincu laisse un tas de butin ; on le fouille au contact', () => {
    let s = winAgainstGoblins(start());
    expect(s.flags).toContain('vaincu:gobelins-boue');
    const pile = s.containers.find((c) => c.id === 'butin-gobelins-boue');
    expect(pile?.money).toBe(380);
    if (!pile) throw new Error('pas de butin');
    expect(
      refused(s, {
        type: 'takeItems',
        creatureId: 'kael',
        containerId: pile.id,
        itemIds: null,
        money: true,
      }),
    ).toContain('approcher');
    s = place(s, ['kael'], 'exterieur', pile.pos.x, pile.pos.y);
    s = ok(s, {
      type: 'takeItems',
      creatureId: 'kael',
      containerId: pile.id,
      itemIds: ['potion-soins-mineure'],
      money: false,
    });
    expect(partyCount(s, 'potion-soins-mineure')).toBe(5);
    s = ok(s, {
      type: 'takeItems',
      creatureId: 'kael',
      containerId: pile.id,
      itemIds: null,
      money: true,
    });
    expect(s.money).toBe(1500 + 380);
    expect(s.flags).toContain('objet:amulette-mira');
    // Le tas vide disparaît.
    expect(s.containers.some((c) => c.id === pile.id)).toBe(false);
  });
});

describe('lot 5 — dialogues ink et quêtes', () => {
  it('les dialogues compilés sont à jour avec les fichiers .ink', () => {
    const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'ink');
    expect(fs.existsSync(path.join(dir, 'main.ink'))).toBe(true);
    expect(compileInk(readInkDir(dir))).toBe(STORY_JSON);
  });

  it('parler : au contact, une seule conversation ; celui qui parle ne bouge plus', () => {
    let s = start();
    expect(refused(s, { type: 'talk', creatureId: 'kael', npcId: 'brunehilde' })).toContain(
      'approcher',
    );
    s = place(s, ['kael'], 'exterieur', 11, 10);
    s = ok(s, { type: 'talk', creatureId: 'kael', npcId: 'brunehilde' });
    expect(s.dialogue?.lines[0]?.text).toContain('Brunehilde');
    expect(s.dialogue?.choices.length).toBeGreaterThan(1);
    expect(
      refused(s, {
        type: 'move',
        characterId: 'kael',
        path: [
          { x: 11, y: 10, layer: 0 },
          { x: 12, y: 10, layer: 0 },
        ],
      }),
    ).toContain('conversation');
    expect(refused(s, { type: 'dialogueChoose', creatureId: 'lyra', index: 0 })).toContain('Kael');
    expect(refused(s, { type: 'engage', targetId: 'gobelin-1' })).toContain('conversation');
    s = ok(s, { type: 'dialogueEnd', creatureId: 'kael' });
    expect(s.dialogue).toBeNull();
    // Le récit se souvient de la rencontre.
    s = ok(s, { type: 'talk', creatureId: 'kael', npcId: 'brunehilde' });
    expect(s.dialogue?.lines[0]?.text).toContain('Revenu');
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });

  it('boutique : acheter avec la bourse commune, revendre à moitié prix, pas les objets de quête', () => {
    let s = place(start(), ['sora'], 'exterieur', 11, 10);
    s = ok(s, { type: 'talk', creatureId: 'sora', npcId: 'brunehilde' });
    expect(refused(s, { type: 'buy', creatureId: 'sora', itemId: 'dagger', qty: 1 })).toContain(
      'marchand',
    );
    s = say(s, 'sora', 'Montrez-moi');
    expect(s.dialogue?.shop).toBe(true);
    s = ok(s, { type: 'buy', creatureId: 'sora', itemId: 'potion-soins-mineure', qty: 2 });
    expect(s.money).toBe(1500 - 800);
    expect(partyCount(s, 'potion-soins-mineure')).toBe(5);
    expect(s.npcs.find((n) => n.id === 'brunehilde')?.stock[0]).toEqual({
      itemId: 'potion-soins-mineure',
      qty: 4,
    });
    s = ok(s, { type: 'sell', creatureId: 'sora', itemId: 'dagger', qty: 1 });
    expect(s.money).toBe(700 + 10);
    expect(
      refused(s, { type: 'buy', creatureId: 'sora', itemId: 'compositeShortbow', qty: 3 }),
    ).toBeTruthy();
    expect(refused(s, { type: 'sell', creatureId: 'sora', itemId: 'leather', qty: 1 })).toContain(
      'porté',
    );
  });

  it('les trois quêtes de bout en bout', () => {
    let s = start(11);
    // 1. Brunehilde : la caisse volée.
    s = place(s, ['sora'], 'exterieur', 11, 10);
    s = ok(s, { type: 'talk', creatureId: 'sora', npcId: 'brunehilde' });
    s = say(s, 'sora', 'Les affaires');
    s = say(s, 'sora', 'Nous allons la chercher');
    expect(s.quests['caisse']?.stage).toBe('acceptee');
    s = ok(s, { type: 'dialogueEnd', creatureId: 'sora' });
    // 2. Mira : l'amulette.
    s = place(s, ['isaure'], 'exterieur', 20, 9);
    s = ok(s, { type: 'talk', creatureId: 'isaure', npcId: 'mira' });
    s = say(s, 'isaure', 'Qu’est-ce qui ne va pas');
    s = say(s, 'isaure', 'Nous la retrouverons');
    expect(s.quests['amulette']?.stage).toBe('acceptee');
    s = ok(s, { type: 'dialogueEnd', creatureId: 'isaure' });
    // 3. Aldric, dans sa maison : les gobelins, avec un jet de Diplomatie pour négocier.
    s = place(s, PARTY, 'interieur', 8, 6);
    s = ok(s, { type: 'talk', creatureId: 'sora', npcId: 'aldric' });
    s = say(s, 'sora', 'inquiet');
    s = say(s, 'sora', 'Diplomatie');
    const roll = s.dialogue?.lines.find((l) => l.kind === 'info');
    expect(roll?.text).toMatch(/Sora — Diplomatie : \d+ \+ 5 = \d+ contre DD 15/);
    const stage = s.quests['gobelins']?.stage;
    expect(['acceptee', 'acceptee-negociee']).toContain(stage);
    s = ok(s, { type: 'dialogueEnd', creatureId: 'sora' });
    // Le combat gagné fait avancer la quête d'Aldric ; le butin, celle de Mira.
    s = place(s, PARTY, 'exterieur', 14, 9);
    s = winAgainstGoblins(s);
    expect(s.quests['gobelins']?.stage).toBe('gobelins-vaincus');
    const pile = s.containers.find((c) => c.kind === 'butin');
    if (!pile) throw new Error('pas de butin');
    s = place(s, ['kael'], 'exterieur', pile.pos.x, pile.pos.y);
    s = ok(s, {
      type: 'takeItems',
      creatureId: 'kael',
      containerId: pile.id,
      itemIds: null,
      money: true,
    });
    expect(s.quests['amulette']?.stage).toBe('trouvee');
    s = place(s, ['kael'], 'exterieur', 18, 22);
    s = ok(s, {
      type: 'takeItems',
      creatureId: 'kael',
      containerId: 'chariot-brunehilde',
      itemIds: null,
      money: true,
    });
    expect(s.quests['caisse']?.stage).toBe('trouvee');
    const moneyBefore = s.money;
    // Mira récupère son amulette (même si c'est Kael qui la porte) et offre une potion.
    s = place(s, ['isaure'], 'exterieur', 20, 9);
    s = ok(s, { type: 'talk', creatureId: 'isaure', npcId: 'mira' });
    s = say(s, 'isaure', 'tendre l’amulette');
    expect(s.quests['amulette']).toMatchObject({ stage: 'rendue', status: 'reussie' });
    expect(partyCount(s, 'amulette-mira')).toBe(0);
    expect(partyCount(s, 'potion-soins-inferieure')).toBe(1);
    s = ok(s, { type: 'dialogueEnd', creatureId: 'isaure' });
    // Brunehilde récupère sa caisse : 10 po.
    s = place(s, ['sora'], 'exterieur', 11, 10);
    s = ok(s, { type: 'talk', creatureId: 'sora', npcId: 'brunehilde' });
    s = say(s, 'sora', 'rendre sa caisse');
    s = say(s, 'sora', 'Dix pièces');
    expect(s.quests['caisse']).toMatchObject({ stage: 'terminee', status: 'reussie' });
    expect(s.money).toBe(moneyBefore + 1000);
    s = ok(s, { type: 'dialogueEnd', creatureId: 'sora' });
    // Aldric paie la récompense promise.
    s = place(s, PARTY, 'interieur', 8, 6);
    s = ok(s, { type: 'talk', creatureId: 'kael', npcId: 'aldric' });
    s = say(s, 'kael', 'poules');
    const reward = stage === 'acceptee-negociee' ? 1500 : 1000;
    expect(s.money).toBe(moneyBefore + 1000 + reward);
    expect(s.quests['gobelins']).toMatchObject({ stage: 'terminee', status: 'reussie' });
    expect(s.quests['gobelins']?.history).toEqual([stage, 'gobelins-vaincus', 'terminee']);
    // Tout l'état (récit ink compris) reste sérialisable.
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });

  it('vendre l’amulette à Brunehilde fait échouer la quête de Mira', () => {
    let s = place(start(), ['isaure'], 'exterieur', 20, 9);
    s = ok(s, { type: 'talk', creatureId: 'isaure', npcId: 'mira' });
    s = say(s, 'isaure', 'Qu’est-ce qui ne va pas');
    s = say(s, 'isaure', 'Nous la retrouverons');
    s = ok(s, { type: 'dialogueEnd', creatureId: 'isaure' });
    s = winAgainstGoblins(s);
    const pile = s.containers.find((c) => c.kind === 'butin');
    if (!pile) throw new Error('pas de butin');
    s = place(s, ['sora'], 'exterieur', pile.pos.x, pile.pos.y);
    s = ok(s, {
      type: 'takeItems',
      creatureId: 'sora',
      containerId: pile.id,
      itemIds: ['amulette-mira'],
      money: false,
    });
    s = place(s, ['sora'], 'exterieur', 11, 10);
    s = ok(s, { type: 'talk', creatureId: 'sora', npcId: 'brunehilde' });
    s = say(s, 'sora', 'Combien pour cette amulette');
    s = say(s, 'sora', 'Vendre l’amulette');
    expect(s.quests['amulette']).toMatchObject({ stage: 'vendue', status: 'echouee' });
    expect(s.money).toBe(1500 + 800);
    s = ok(s, { type: 'dialogueEnd', creatureId: 'sora' });
    s = place(s, ['isaure'], 'exterieur', 20, 9);
    s = ok(s, { type: 'talk', creatureId: 'isaure', npcId: 'mira' });
    expect(s.dialogue?.lines.at(-1)?.text).toContain('Laissez-moi');
    expect(s.dialogue?.ended).toBe(true);
  });

  it('une partie sauvegardée avant le lot 5 est mise à niveau', () => {
    const fresh = start();
    const old = JSON.parse(JSON.stringify(fresh)) as Record<string, unknown> & {
      creatures: Record<string, unknown>[];
    };
    for (const k of ['money', 'npcs', 'containers', 'quests', 'flags', 'story', 'dialogue'])
      delete old[k];
    for (const c of old.creatures) {
      delete c['inventory'];
      delete c['held'];
    }
    const up = upgradeState(old as unknown as GameState, world);
    expect(up).toEqual(fresh);
    expect(upgradeState(fresh, world)).toBe(fresh);
  });
});
