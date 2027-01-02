/** Habillage : tout ce que le jeu affiche a son image peinte dans public/images. */
import { GROUND_ART } from '../src/render/roadGround.ts';
import { RIDER_BACKS } from '../src/ui/riderBacks.ts';
import { BORROWED } from '../src/render/borrowed.ts';
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CONTRACTS,
  createWorld,
  CURSES,
  EVENTS,
  ITEMS,
  MASTERWORKS,
  MINORS,
  PACTS,
  RELICS,
  KITS,
  OATHS,
  SPELLS,
  THREAT_THEMES,
  FINDS,
  LAWS,
  ROAD_CARDS,
  ROAD_LANDS,
  type LandId,
  UPGRADES,
  WORKS,
  type WorkKind,
} from '@jeu-iso/shared';
import { itemIconUrl, itemSpellUrl } from '../src/render/itemArt.ts';
import { PERK_ICONS, THREAT_FACES, WORK_ICONS } from '../src/ui/campIcons.ts';
import { CONCEPT_ICONS } from '../src/ui/conceptIcons.ts';
import { WHEEL_ORDER } from '../src/ui/wheelOrder.ts';
import { LAND_ICONS, landImage, PROP_IDS, propImage, STOP_ICONS } from '../src/ui/landIcons.ts';
import route from '../src/render/route.json' with { type: 'json' };
import figurines from '../src/render/figurines.json' with { type: 'json' };
import icones from '../src/render/icones.json' with { type: 'json' };
import portraits from '../src/render/portraits.json' with { type: 'json' };

const missing = (paths: readonly (string | null)[]): string[] =>
  paths
    .filter((p) => p !== null)
    .filter((p) => !existsSync(new URL(`../public/${p}`, import.meta.url)));

describe('dialogue, dé et roue', () => {
  it('une icône par notion, le fond, la face du dé et la roue', () => {
    expect(
      missing([
        ...CONCEPT_ICONS.map((id) => `images/icones/${id}.webp`),
        ...['fond', 'face', 'roue'].map((n) => `images/ui/talk/${n}.webp`),
      ]),
    ).toEqual([]);
  });
  it('la roue porte les vingt numéros, jamais deux voisins qui se suivent', () => {
    expect([...WHEEL_ORDER].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
    WHEEL_ORDER.forEach((n, i) =>
      expect(Math.abs(n - (WHEEL_ORDER[(i + 1) % 20] ?? 0))).toBeGreaterThan(1),
    );
  });
});

describe('images peintes', () => {
  it('héros : une figurine et un portrait à lui, une icône par carte et serment', () => {
    for (const k of KITS) {
      expect(portraits).toContain(k.id);
      expect(Object.keys(figurines)).toContain(k.id);
    }
    const perks = [
      ...KITS.flatMap((k) => k.traits.map((t) => `heros-${t.id}`)),
      ...OATHS.map((o) => `serment-${o.id}`),
    ];
    expect(perks.filter((id) => !(icones as string[]).includes(PERK_ICONS[id] ?? ''))).toEqual([]);
  });

  it('objets, parchemins et baguettes', () => {
    const ids = Object.keys(ITEMS);
    expect(missing(ids.map(itemIconUrl))).toEqual([]);
    expect(missing(ids.map(itemSpellUrl))).toEqual([]);
  });
  it('sorts, reliques, pactes et ouvrages', () => {
    const names = [
      ...Object.keys(SPELLS),
      ...RELICS.map((r) => `relique-${r.id}`),
      ...PACTS.map((p) => `pacte-${p.id}`),
      ...(Object.keys(WORKS) as WorkKind[]).map((k) => WORK_ICONS[k]),
      ...icones,
      ...Object.values(PERK_ICONS),
      ...ROAD_CARDS.map((x) => `route-${x.id}`),
      ...FINDS.map((x) => `trouvaille-${x.id}`),
      ...Object.values(LAND_ICONS),
      ...Object.values(STOP_ICONS),
    ];
    const perks = [
      ...[...UPGRADES, ...MASTERWORKS].map((x) => `ouvrage-${x.id}`),
      ...MINORS.map((x) => `mineure-${x.id}`),
      ...CONTRACTS.map((x) => `contrat-${x.id}`),
      ...CURSES.map((x) => `malediction-${x.id}`),
      ...LAWS.map((x) => `loi-${x.id}`),
    ];
    expect(perks.filter((id) => !PERK_ICONS[id])).toEqual([]);
    expect(missing(names.map((n) => `images/icones/${n}.webp`))).toEqual([]);
    // Sans quoi la barre d'actions montre un coffre à la place du sort.
    expect(Object.keys(SPELLS).filter((id) => !icones.includes(id))).toEqual([]);
  });
  it('événements', () => {
    expect(
      missing(
        // Ceux d'une carte ont sa vue, en attendant leur scène.
        EVENTS.map((e) =>
          e.mapId ? `images/cartes/${e.mapId}.webp` : `images/evenements/${e.image ?? e.id}.webp`,
        ),
      ),
    ).toEqual([]);
  });
  it('paysages et sujets des aventures, images de la Route', () => {
    expect(
      missing([
        ...(Object.keys(ROAD_LANDS) as LandId[]).map(landImage),
        ...PROP_IDS.map(propImage),
        ...[...Object.keys(route), ...GROUND_ART].map((id) => `images/route/${id}.webp`),
      ]),
    ).toEqual([]);
  });

  it('tableaux derrière les histoires de Riders', () => {
    expect(missing(RIDER_BACKS.map((url) => url.slice(1)))).toEqual([]);
  });

  it('créatures : figurine et portrait', () => {
    const { templates } = createWorld([]);
    const ids = Object.values(templates)
      .filter((t) => !t.structure)
      .map((t) => t.id.replace(/^renfort-/, '').replace(/-(\d+|elite|weak)$/, ''))
      .map((id) => (id in figurines ? id : (BORROWED[id] ?? id)));
    expect(ids.filter((id) => !(id in figurines))).toEqual([]);
    expect(ids.filter((id) => !portraits.includes(id))).toEqual([]);
    expect(THREAT_THEMES.filter((t) => !portraits.includes(THREAT_FACES[t.id] ?? ''))).toEqual([]);
    expect(missing(Object.keys(figurines).map((n) => `images/figurines/${n}.webp`))).toEqual([]);
    expect(missing(portraits.map((n) => `images/portraits/${n}.webp`))).toEqual([]);
  });
});
