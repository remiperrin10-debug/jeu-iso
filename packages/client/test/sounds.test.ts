/** Son : chaque nom a son fichier, et chaque événement du jeu trouve un bruit. */
import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Creature, GameState } from '@jeu-iso/shared';
import {
  BOSSES,
  ELITES,
  FIRST_CAPTAINS,
  FIRST_RIDERS,
  NATURAL_WEAPONS,
  NEXT_RIDERS,
  PURSUITS,
  RIDER_TALES,
  WEAPONS,
  createWorld,
} from '@jeu-iso/shared';
import { ALL_FILES } from '../src/audio/catalog.ts';
import {
  bossCue,
  downCue,
  hitCues,
  intentCue,
  missCue,
  moodOf,
  stepCue,
  swingCue,
  weaponNamed,
} from '../src/audio/cues.ts';
import { PLAYLISTS, TRACKS } from '../src/audio/tracks.ts';
import { VOICE_LINES, barkOf, voiceFor } from '../src/audio/voices.ts';

const SOUNDS = new URL('../public/sons/', import.meta.url);
const files = (dir: string): string[] =>
  readdirSync(new URL(dir, SOUNDS))
    .filter((f) => f.endsWith('.mp3'))
    .map((f) => f.slice(0, -4))
    .sort();

const { templates } = createWorld([]);
const t = (id: string) => {
  const x = templates[id];
  if (!x) throw new Error(id);
  return x;
};
const of = (id: string, over: Partial<Creature> = {}): Creature =>
  ({ id, templateId: id, side: 'enemy', ...over }) as Creature;
const plain = { critical: false, far: false };

describe('voix', () => {
  it('chaque phrase a son fichier, et l’inverse', () => {
    const dir = new URL('../public/voix/', import.meta.url);
    const there = readdirSync(dir).map((f) => f.replace('.mp3', ''));
    expect(there.sort()).toEqual(VOICE_LINES.map((l) => l.id).sort());
  });
  it('tous les Capitaines et les Riders ont de quoi crier', () => {
    for (const k of ['debut', 'critique', 'tue', 'mal'] as const)
      for (const id of [...FIRST_CAPTAINS, ...FIRST_RIDERS, ...NEXT_RIDERS, 'grisk'])
        expect(barkOf(id, 'm', k), `${id} ${k}`).toBeTruthy();
  });
  it('ce que disent les chefs est bien dans le jeu', () => {
    const said = [
      ...PURSUITS.flatMap((p) => [p.speech ?? '', p.cry ?? '']),
      ...Object.values(ELITES).map((e) => e.cry),
    ];
    for (const r of Object.values(RIDER_TALES))
      for (const scene of Object.values(r.scenes))
        for (const node of Object.values(scene.nodes))
          said.push(
            ...node.lines.flatMap((l) => (l.who === 'rider' || l.who === 'guest' ? [l.text] : [])),
          );
    // Une recherche par phrase dite, pas une par paire : l'essai prenait près de 5 s.
    const heard = new Set(said.map((x) => voiceFor(x)?.id));
    for (const l of VOICE_LINES.filter((x) => TALES.test(x.id)))
      expect(heard.has(l.id), l.text).toBe(true);
    for (const l of VOICE_LINES.filter((x) => /^(elite-\d|cri-([1-578]|9|1[0-2]))$/.test(x.id)))
      expect(heard.has(l.id), l.text).toBe(true);
  });
});

const TALES =
  /^(ysolde-(veillee|cercueil|nuit)|lucien-(tour|boite|rideau)|delphine|(maelys|orme|valere|zelie)-[a-z]+-[a-z]+$|vaudrac|chene|ines|veuve)/;

describe('fichiers', () => {
  it('chaque bruitage du catalogue a son fichier, et l’inverse', () => {
    expect(files('.')).toEqual([...ALL_FILES].sort());
  });
  it('chaque musique a son fichier et joue dans une ambiance', () => {
    expect(files('musique/')).toEqual(Object.keys(TRACKS).sort());
    expect([...Object.values(PLAYLISTS).flat()].sort()).toEqual(Object.keys(TRACKS).sort());
    expect(existsSync(SOUNDS)).toBe(true);
  });
});

describe('quel bruit pour quoi', () => {
  it('l’arme se retrouve par son nom', () => {
    for (const w of [...Object.values(WEAPONS), ...Object.values(NATURAL_WEAPONS)])
      expect(weaponNamed(w.name)?.name).toBe(w.name);
    expect(weaponNamed('Réflexes contre Boule de feu')).toBeUndefined();
  });
  it('élan, coup, raté', () => {
    expect(swingCue(t('orc-scrapper'), WEAPONS.greataxe, false).sound).toBe('elan-lourd');
    expect(swingCue(t('lyra'), WEAPONS.shortbow, true).sound).toBe('arc');
    expect(swingCue(t('belier'), undefined, false).sound).toBe('belier');
    const wood = hitCues(t('goblin-warrior'), WEAPONS.longsword, { ...plain, critical: true });
    expect(wood.map((c) => c.sound)).toEqual(['lame', 'critique']);
    expect(hitCues(t('goblin-warrior'), WEAPONS.shortbow, { ...plain, far: true })[0]?.sound).toBe(
      'fleche',
    );
    expect(hitCues(t('skeleton-guard'), WEAPONS.mace, plain)[0]?.sound).toBe('os');
    expect(hitCues(t('gargoyle'), WEAPONS.mace, plain)[0]?.sound).toBe('pierre');
    expect(hitCues(t('palissade'), WEAPONS.mace, plain)[0]?.sound).toBe('bois');
    expect(hitCues(t('coeur-fortin'), undefined, plain)[0]?.sound).toBe('coeur-touche');
    // Le bélier a déjà sonné au jet.
    expect(hitCues(t('porte-fortin'), undefined, { ...plain, by: 'belier' })).toEqual([]);
    expect(missCue(of('skeleton-guard'), t('skeleton-guard'))?.sound).toBe('pare');
    expect(missCue(of('giant-rat'), t('giant-rat'))).toBeNull();
  });
  it('chaque créature a son pas et sa chute', () => {
    for (const x of Object.values(templates)) {
      expect(downCue(of(x.id), x).sound).toBeTruthy();
      expect(stepCue(x, undefined).sound).toBeTruthy();
    }
    expect(downCue(of('kael', { side: 'party' }), t('kael')).sound).toBe('heros-tombe');
    expect(
      downCue(of('garde-fortin', { side: 'party', npcAlly: true }), t('garde-fortin')).sound,
    ).toBe('mort-humain');
    expect(downCue(of('wolf'), t('wolf')).sound).toBe('mort-bete');
    expect(stepCue(t('giant-bat'), undefined).sound).toBe('ailes');
    for (const b of BOSSES) expect(bossCue(b.templateId).sound).toMatch(/^boss-/);
  });
  it('actions sans événement', () => {
    expect(intentCue({ type: 'choosePact', index: null })).toBeNull();
    expect(intentCue({ type: 'choosePact', index: 1 })?.sound).toBe('pacte');
    expect(intentCue({ type: 'nextWave' })).toBeNull();
  });
  it('ambiance selon l’état de la partie', () => {
    const s = { creatures: [], combat: null } as unknown as GameState;
    expect(moodOf(s)).toBe('calme');
    expect(moodOf({ ...s, road: { step: 'setup' } } as unknown as GameState)).toBe('menu');
    expect(moodOf({ ...s, survival: { phase: 'setup' } } as unknown as GameState)).toBe('menu');
    expect(moodOf({ ...s, combat: { outcome: null } } as unknown as GameState)).toBe('combat');
    expect(moodOf({ ...s, combat: { outcome: 'victory' } } as unknown as GameState)).toBe('calme');
  });
});
