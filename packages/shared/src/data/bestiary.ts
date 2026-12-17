/**
 * Créatures des lots 2 et 2b — Monster Core (licence ORC).
 * Gobelin guerrier : https://2e.aonprd.com/NPCs.aspx?ID=3024 (Monster Core p. 174)
 */
import type { CreatureTemplate } from './templates.ts';

export const BESTIARY: readonly CreatureTemplate[] = [
  {
    id: 'goblin-warrior',
    name: 'Gobelin',
    level: -1,
    side: 'enemy',
    summary: 'Gobelin guerrier, créature −1',
    attributes: { str: 0, dex: 3, con: 1, int: 0, wis: -1, cha: 1 },
    hpMax: 6,
    ac: 16,
    speedFeet: 25,
    perception: 2,
    fortitude: 5,
    reflex: 7,
    will: 3,
    intimidation: 1,
    skills: { acrobatics: 5, stealth: 5 },
    attacks: [
      { weaponId: 'dogslicer', bonus: 7, damageBonus: 0 },
      { weaponId: 'shortbow', bonus: 7, damageBonus: 0 },
    ],
    armorId: 'leather',
    abilities: { goblinScuttle: true },
  },
];
