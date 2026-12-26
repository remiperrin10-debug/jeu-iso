/**
 * Créatures des lots 2 et 2b — Monster Core (licence ORC).
 * Gobelin guerrier : https://2e.aonprd.com/NPCs.aspx?ID=3024 (Monster Core p. 174)
 *
 * Lot 7 : créatures convocables, relevées sur Archives of Nethys (Monster Core, Monster Core 2) :
 * rat géant (ID=3162, p. 288), vipère (ID=379, p. 316), loup (ID=3241, p. 350), araignée
 * chasseresse (ID=3207, p. 320), squelette garde (ID=372, p. 312), zombi titubant (ID=423,
 * p. 356), zombi pestiféré (ID=3250, p. 356), squelette de loup (ID=1899, MC2 p. 289),
 * diablotins d'air, de terre et de feu (ID=2985-2987, p. 146-147).
 * Non codé : maladies (effets sur des jours), sorts innés des diablotins, vol, fouissement, escalade,
 * guérison accélérée liée au feu ou au sous-sol, réaction Glissement de la vipère (sbire : aucune
 * réaction), Ruée du squelette de loup, Ample (forceful) du cimeterre.
 */
import { GIANTS } from './giants.ts';
import type { CreatureTemplate } from './templates.ts';

const UNDEAD_IMMUNITIES = [
  'bleed',
  'death',
  'disease',
  'mental',
  'paralyzed',
  'poison',
  'unconscious',
  'sleep',
];
const SKELETON_RESISTANCES = { cold: 5, electricity: 5, fire: 5, piercing: 5, slashing: 5 };
const ELEMENTAL_IMMUNITIES = ['bleed', 'paralyzed', 'poison', 'sleep'];

/** Lot 7 : créatures que les sorts de convocation peuvent faire venir. */
function summonables(): CreatureTemplate[] {
  const base = {
    side: 'party' as const,
    intimidation: 0,
  };
  return [
    {
      ...base,
      id: 'giant-rat',
      name: 'Rat géant',
      level: -1,
      summary: 'Rat géant, créature −1 (animal)',
      attributes: { str: 1, dex: 3, con: 2, int: -4, wis: 1, cha: -3 },
      hpMax: 8,
      ac: 15,
      speedFeet: 30,
      perception: 5,
      fortitude: 6,
      reflex: 7,
      will: 3,
      intimidation: -3,
      skills: { acrobatics: 5, stealth: 5 },
      athletics: 2,
      attacks: [{ weaponId: 'rat-jaws', bonus: 7, damageBonus: 1 }],
      abilities: {},
      traits: ['animal'],
      summon: { trait: 'animal', source: 'Monster Core p. 288' },
    },
    {
      ...base,
      id: 'viper',
      name: 'Vipère',
      level: -1,
      summary: 'Vipère, créature −1 (animal)',
      attributes: { str: -3, dex: 4, con: 0, int: -4, wis: 1, cha: -2 },
      hpMax: 8,
      ac: 14,
      speedFeet: 20,
      perception: 5,
      fortitude: 2,
      reflex: 7,
      will: 5,
      intimidation: -2,
      skills: { acrobatics: 5, stealth: 5 },
      athletics: 1,
      attacks: [
        { weaponId: 'viper-fangs', bonus: 6, damageBonus: -3, afflictionId: 'viper-venom' },
      ],
      abilities: {},
      traits: ['animal'],
      summon: { trait: 'animal', source: 'Monster Core p. 316' },
    },
    {
      ...base,
      id: 'wolf',
      name: 'Loup',
      level: 1,
      summary: 'Loup, créature 1 (animal)',
      attributes: { str: 2, dex: 4, con: 1, int: -4, wis: 2, cha: -2 },
      hpMax: 24,
      ac: 15,
      speedFeet: 35,
      perception: 7,
      fortitude: 6,
      reflex: 9,
      will: 5,
      intimidation: -2,
      skills: { acrobatics: 7, stealth: 7 },
      athletics: 6,
      attacks: [{ weaponId: 'wolf-jaws', bonus: 9, damageBonus: 2, effects: ['knockdown'] }],
      abilities: { packAttackDie: 4 },
      traits: ['animal'],
      summon: { trait: 'animal', source: 'Monster Core p. 350' },
    },
    {
      ...base,
      id: 'hunting-spider',
      name: 'Araignée chasseresse',
      level: 1,
      summary: 'Araignée chasseresse, créature 1 (animal)',
      attributes: { str: 2, dex: 4, con: 1, int: -5, wis: 2, cha: -4 },
      hpMax: 16,
      ac: 17,
      speedFeet: 25,
      perception: 7,
      fortitude: 6,
      reflex: 9,
      will: 5,
      intimidation: -4,
      skills: { acrobatics: 7, stealth: 7 },
      athletics: 5,
      attacks: [
        { weaponId: 'spider-fangs', bonus: 9, damageBonus: 2, afflictionId: 'spider-venom' },
        { weaponId: 'spider-web', bonus: 7, damageBonus: 0, effects: ['webTrap'], noDamage: true },
      ],
      abilities: {},
      traits: ['animal'],
      summon: { trait: 'animal', source: 'Monster Core p. 320' },
    },
    {
      ...base,
      id: 'skeleton-guard',
      name: 'Squelette garde',
      level: -1,
      summary: 'Squelette garde, créature −1 (mort-vivant sans esprit)',
      attributes: { str: 2, dex: 4, con: 0, int: -5, wis: 0, cha: 0 },
      hpMax: 4,
      ac: 16,
      speedFeet: 25,
      perception: 2,
      fortitude: 2,
      reflex: 8,
      will: 2,
      skills: { acrobatics: 6 },
      athletics: 3,
      attacks: [
        { weaponId: 'skeleton-scimitar', bonus: 6, damageBonus: 2 },
        { weaponId: 'skeleton-claw', bonus: 6, damageBonus: 2 },
        { weaponId: 'skeleton-shortbow', bonus: 6, damageBonus: 0 },
      ],
      abilities: {},
      traits: ['undead', 'skeleton', 'mindless'],
      immunities: UNDEAD_IMMUNITIES,
      resistances: SKELETON_RESISTANCES,
      summon: { trait: 'undead', source: 'Monster Core p. 312' },
    },
    {
      ...base,
      id: 'zombie-shambler',
      name: 'Zombi titubant',
      level: -1,
      summary: 'Zombi titubant, créature −1 (mort-vivant sans esprit, lent)',
      attributes: { str: 3, dex: -2, con: 2, int: -5, wis: 0, cha: -2 },
      hpMax: 20,
      ac: 12,
      speedFeet: 25,
      perception: 0,
      fortitude: 6,
      reflex: 0,
      will: 2,
      intimidation: -2,
      athletics: 7,
      attacks: [
        { weaponId: 'zombie-fist', bonus: 7, damageBonus: 3, effects: ['grab'] },
        { weaponId: 'zombie-bite', bonus: 7, damageBonus: 3, requiresGrabbed: true },
      ],
      abilities: { permanentlySlowed: 1 },
      traits: ['undead', 'zombie', 'mindless'],
      immunities: UNDEAD_IMMUNITIES,
      weaknesses: { slashing: 5, vitality: 5 },
      summon: { trait: 'undead', source: 'Monster Core p. 356' },
    },
    {
      ...base,
      id: 'plague-zombie',
      name: 'Zombi pestiféré',
      level: 1,
      summary: 'Zombi pestiféré, créature 1 (mort-vivant sans esprit, lent)',
      attributes: { str: 4, dex: -2, con: 3, int: -5, wis: 0, cha: -2 },
      hpMax: 50,
      ac: 13,
      speedFeet: 25,
      perception: 3,
      fortitude: 6,
      reflex: 3,
      will: 4,
      intimidation: -2,
      athletics: 9,
      attacks: [
        { weaponId: 'plague-fist', bonus: 9, damageBonus: 4, effects: ['grab'] },
        { weaponId: 'plague-bite', bonus: 9, damageBonus: 4, requiresGrabbed: true },
      ],
      abilities: { permanentlySlowed: 1 },
      traits: ['undead', 'zombie', 'mindless'],
      immunities: UNDEAD_IMMUNITIES,
      weaknesses: { slashing: 10, vitality: 10 },
      summon: { trait: 'undead', source: 'Monster Core p. 356' },
    },
    {
      ...base,
      id: 'wolf-skeleton',
      noHands: true,
      name: 'Squelette de loup',
      level: 0,
      summary: 'Squelette de loup, créature 0 (mort-vivant sans esprit)',
      attributes: { str: 2, dex: 4, con: 1, int: -5, wis: 2, cha: 0 },
      hpMax: 12,
      ac: 16,
      speedFeet: 35,
      perception: 8,
      fortitude: 3,
      reflex: 8,
      will: 6,
      skills: { acrobatics: 6, stealth: 6 },
      athletics: 5,
      attacks: [{ weaponId: 'wolfskel-jaws', bonus: 8, damageBonus: 2, effects: ['knockdown'] }],
      abilities: {},
      traits: ['undead', 'skeleton', 'mindless'],
      immunities: UNDEAD_IMMUNITIES,
      resistances: SKELETON_RESISTANCES,
      summon: { trait: 'undead', source: 'Monster Core 2 p. 289' },
    },
    {
      ...base,
      id: 'air-scamp',
      name: 'Diablotin d’air',
      level: 1,
      summary: 'Diablotin d’air, créature 1 (élémentaire) : vole (40 ft ; 20 ft au sol)',
      attributes: { str: 1, dex: 4, con: 0, int: -2, wis: 0, cha: 0 },
      hpMax: 12,
      ac: 16,
      // Lot 12 : vol simplifié (Monster Core p. 146 : Vitesse 20 ft, vol 40 ft).
      speedFeet: 40,
      fly: true,
      landSpeedFeet: 20,
      perception: 3,
      fortitude: 2,
      reflex: 9,
      will: 7,
      skills: { acrobatics: 7, stealth: 7 },
      attacks: [{ weaponId: 'scamp-jaws', bonus: 9, damageBonus: 1 }],
      abilities: {
        fastHealing: 2,
        breath: {
          name: 'Souffle de sirocco',
          range: 15,
          dc: 17,
          damage: { count: 2, sides: 6, type: 'slashing' },
          pushOnFail: 10,
        },
      },
      traits: ['elemental', 'air'],
      immunities: ELEMENTAL_IMMUNITIES,
      summon: { trait: 'elemental', source: 'Monster Core p. 146' },
    },
    {
      ...base,
      id: 'earth-scamp',
      name: 'Diablotin de terre',
      level: 1,
      summary: 'Diablotin de terre, créature 1 (élémentaire)',
      attributes: { str: 3, dex: -1, con: 2, int: -2, wis: 0, cha: -1 },
      hpMax: 20,
      ac: 15,
      speedFeet: 20,
      perception: 3,
      fortitude: 8,
      reflex: 4,
      will: 3,
      intimidation: -1,
      skills: { stealth: 2 },
      athletics: 6,
      attacks: [{ weaponId: 'scamp-body', bonus: 8, damageBonus: 3 }],
      abilities: {
        breath: {
          name: 'Souffle d’éboulis',
          range: 15,
          dc: 17,
          damage: { count: 2, sides: 6, type: 'bludgeoning' },
        },
      },
      traits: ['elemental', 'earth'],
      immunities: ELEMENTAL_IMMUNITIES,
      summon: { trait: 'elemental', source: 'Monster Core p. 146' },
    },
    {
      ...base,
      id: 'fire-scamp',
      name: 'Diablotin de feu',
      level: 1,
      summary: 'Diablotin de feu, créature 1 (élémentaire)',
      attributes: { str: 0, dex: 4, con: 0, int: -2, wis: 0, cha: 2 },
      hpMax: 16,
      ac: 17,
      speedFeet: 20,
      perception: 3,
      fortitude: 3,
      reflex: 9,
      will: 7,
      intimidation: 2,
      skills: { acrobatics: 7, deception: 7 },
      attacks: [
        {
          weaponId: 'scamp-jaws',
          bonus: 9,
          damageBonus: 0,
          extraDamage: { count: 1, sides: 4, type: 'fire' },
        },
      ],
      abilities: {
        breath: {
          name: 'Souffle de flammes',
          range: 15,
          dc: 17,
          damage: { count: 2, sides: 4, type: 'fire' },
          persistentOnFail: { count: 1, sides: 4, type: 'fire' },
        },
      },
      traits: ['elemental', 'fire'],
      immunities: [...ELEMENTAL_IMMUNITIES, 'fire'],
      weaknesses: { cold: 3 },
      summon: { trait: 'elemental', source: 'Monster Core p. 147' },
    },
    // --- Créatures 2 à 5 pour les rangs 3 à 5 (Monster Core, relevées le 24/12/2026). Non repris : auras
    // et explosions des élémentaires, Bourrasque, Bond du tigre ; l'ours vient de l'ancien Bestiary.
    {
      ...base,
      id: 'zombie-brute',
      name: 'Zombi colossal',
      level: 2,
      summary: 'Zombi colossal, créature 2 (mort-vivant sans esprit, lent)',
      attributes: { str: 5, dex: -3, con: 4, int: -5, wis: 0, cha: -2 },
      hpMax: 70,
      ac: 15,
      speedFeet: 25,
      perception: 4,
      fortitude: 10,
      reflex: 3,
      will: 6,
      athletics: 11,
      attacks: [{ weaponId: 'brute-fist', bonus: 11, damageBonus: 5 }],
      abilities: { permanentlySlowed: 1 },
      senses: { darkvision: true },
      traits: ['undead', 'zombie', 'mindless'],
      immunities: UNDEAD_IMMUNITIES,
      weaknesses: { slashing: 10, vitality: 10 },
      summon: { trait: 'undead', source: 'Monster Core p. 357' },
    },
    {
      ...base,
      id: 'skeletal-giant',
      name: 'Squelette de géant',
      level: 3,
      summary: 'Squelette de géant, créature 3 (mort-vivant sans esprit)',
      attributes: { str: 5, dex: 1, con: 3, int: -5, wis: 0, cha: 2 },
      hpMax: 50,
      ac: 17,
      speedFeet: 30,
      perception: 7,
      fortitude: 8,
      reflex: 8,
      will: 7,
      athletics: 12,
      attacks: [{ weaponId: 'giant-glaive', bonus: 12, damageBonus: 7 }],
      abilities: {},
      senses: { darkvision: true },
      traits: ['undead', 'skeleton', 'mindless'],
      immunities: UNDEAD_IMMUNITIES,
      resistances: SKELETON_RESISTANCES,
      summon: { trait: 'undead', source: 'Monster Core p. 313' },
    },
    {
      ...base,
      id: 'grizzly',
      name: 'Ours grizzly',
      level: 3,
      summary: 'Ours grizzly, créature 3 (animal)',
      attributes: { str: 4, dex: 1, con: 5, int: -4, wis: 1, cha: -2 },
      hpMax: 45,
      ac: 19,
      speedFeet: 35,
      perception: 10,
      fortitude: 12,
      reflex: 6,
      will: 8,
      athletics: 11,
      attacks: [
        { weaponId: 'bear-jaws', bonus: 11, damageBonus: 4, striking: 1 },
        { weaponId: 'bear-claw', bonus: 11, damageBonus: 4, effects: ['grab'] },
      ],
      abilities: {},
      senses: { lowLightVision: true },
      traits: ['animal'],
      noHands: true,
      summon: { trait: 'animal', source: 'Bestiary p. 40' },
    },
    {
      ...base,
      id: 'tiger',
      name: 'Tigre',
      level: 4,
      summary: 'Tigre, créature 4 (animal) : 1d6 de plus contre une cible au dépourvu',
      attributes: { str: 5, dex: 3, con: 3, int: -4, wis: 2, cha: -2 },
      hpMax: 60,
      ac: 21,
      speedFeet: 30,
      perception: 12,
      fortitude: 13,
      reflex: 11,
      will: 8,
      athletics: 13,
      attacks: [
        { weaponId: 'tiger-jaws', bonus: 13, damageBonus: 7, effects: ['grab'] },
        { weaponId: 'tiger-claw', bonus: 13, damageBonus: 7 },
      ],
      abilities: { sneakAttackDice: 1, sneakAttackAnyWeapon: true },
      senses: { lowLightVision: true },
      traits: ['animal'],
      noHands: true,
      skills: { acrobatics: 11, stealth: 13 },
      summon: { trait: 'animal', source: 'Monster Core p. 51' },
    },
    {
      ...base,
      id: 'living-boulder',
      name: 'Rocher vivant',
      level: 2,
      summary: 'Rocher vivant, créature 2 (élémentaire de terre)',
      attributes: { str: 4, dex: -1, con: 4, int: -4, wis: 2, cha: -1 },
      hpMax: 35,
      ac: 17,
      speedFeet: 20,
      perception: 6,
      fortitude: 10,
      reflex: 5,
      will: 8,
      athletics: 8,
      attacks: [{ weaponId: 'boulder-jaws', bonus: 10, damageBonus: 6 }],
      abilities: {},
      senses: { darkvision: true },
      traits: ['elemental', 'earth'],
      immunities: ELEMENTAL_IMMUNITIES,
      noHands: true,
      summon: { trait: 'elemental', source: 'Monster Core p. 146' },
    },
    {
      ...base,
      id: 'cinder-rat',
      name: 'Rat de braise',
      level: 3,
      summary: 'Rat de braise, créature 3 (élémentaire de feu)',
      attributes: { str: 2, dex: 3, con: 2, int: -4, wis: 2, cha: 0 },
      hpMax: 45,
      ac: 18,
      speedFeet: 40,
      perception: 9,
      fortitude: 9,
      reflex: 12,
      will: 6,

      attacks: [
        {
          weaponId: 'cinder-jaws',
          bonus: 10,
          damageBonus: 4,
          persistent: { count: 1, sides: 4, type: 'fire' },
        },
      ],
      abilities: {},
      senses: { darkvision: true },
      traits: ['elemental', 'fire'],
      immunities: [...ELEMENTAL_IMMUNITIES, 'fire'],
      weaknesses: { cold: 5 },
      noHands: true,
      skills: { acrobatics: 10, stealth: 10 },
      summon: { trait: 'elemental', source: 'Monster Core p. 144' },
    },
    {
      ...base,
      id: 'living-wildfire',
      name: 'Brasier vivant',
      level: 5,
      summary: 'Brasier vivant, créature 5 (élémentaire de feu)',
      attributes: { str: 3, dex: 4, con: 2, int: -2, wis: 3, cha: 0 },
      hpMax: 80,
      ac: 22,
      speedFeet: 50,
      perception: 10,
      fortitude: 11,
      reflex: 15,
      will: 10,

      attacks: [
        {
          weaponId: 'wildfire-tendril',
          bonus: 15,
          damageBonus: 6,
          striking: 1,
          persistent: { count: 2, sides: 4, type: 'fire' },
        },
        { weaponId: 'fire-mote', bonus: 15, damageBonus: 3, striking: 1 },
      ],
      abilities: {},
      senses: { darkvision: true },
      traits: ['elemental', 'fire'],
      immunities: [...ELEMENTAL_IMMUNITIES, 'fire'],
      weaknesses: { cold: 5 },
      skills: { acrobatics: 13 },
      summon: { trait: 'elemental', source: 'Monster Core p. 144' },
    },
    {
      ...base,
      id: 'living-whirlwind',
      name: 'Tourbillon vivant',
      level: 5,
      summary: 'Tourbillon vivant, créature 5 (élémentaire d’air) : vole',
      attributes: { str: 3, dex: 5, con: 2, int: -2, wis: 1, cha: 0 },
      hpMax: 50,
      ac: 24,
      speedFeet: 50,
      perception: 10,
      fortitude: 9,
      reflex: 16,
      will: 10,

      attacks: [{ weaponId: 'whirlwind-gust', bonus: 14, damageBonus: 7, striking: 1 }],
      abilities: {},
      senses: { darkvision: true },
      traits: ['elemental', 'air'],
      immunities: ELEMENTAL_IMMUNITIES,
      fly: true,
      landSpeedFeet: 20,
      noHands: true,
      skills: { acrobatics: 16, stealth: 14 },
      summon: { trait: 'elemental', source: 'Monster Core p. 140' },
    },
  ];
}

/**
 * Lot 12 : volants, araignée tisseuse, gobelins spécialisés, mort-vivant lanceur de sorts.
 * Sources (Archives of Nethys, remaster ORC sauf mention) :
 *  - chauve-souris géante : Monster Core p. 40 ; gargouille : p. 155 ; harpie : p. 193 ;
 *  - gobelin pyro, chantre de guerre, commando : Monster Core p. 175 ;
 *  - araignée ogre : Monster Core 2 p. 302 ;
 *  - mage squelette : Book of the Dead p. 148 (pas de version remaster : hypothèse documentée ;
 *    sorts innés convertis : Projectile magique → Barrage de force, Mains brûlantes → Souffle de
 *    feu, Produire une flamme → Allumage, Rayon de givre → Engelure ; Paralysie, Flèche acide,
 *    Agrandissement, Manœuvre télékinétique, Poigne électrique : absents du jeu, non repris).
 * Non codé : maladie de la harpie (stade 1 de 1d4 heures : sans effet en combat), Pieds griffus
 * de la gargouille (il faut voler au-dessus de la cible), Statue, taille des créatures (une case),
 * allonge 10 ft de la hache-cheval (5 ft).
 */
function lot12Enemies(): CreatureTemplate[] {
  return [
    {
      id: 'giant-bat',
      name: 'Chauve-souris géante',
      level: 2,
      side: 'enemy',
      summary: 'Chauve-souris géante, créature 2 (animal) : vole (30 ft ; 15 ft au sol)',
      attributes: { str: 4, dex: 2, con: 3, int: -4, wis: 3, cha: -2 },
      hpMax: 30,
      ac: 18,
      speedFeet: 30,
      fly: true,
      landSpeedFeet: 15,
      perception: 11,
      fortitude: 9,
      reflex: 8,
      will: 7,
      intimidation: -2,
      skills: { acrobatics: 8, stealth: 8 },
      athletics: 8,
      attacks: [
        { weaponId: 'bat-fangs', bonus: 9, damageBonus: 4 },
        { weaponId: 'bat-wing', bonus: 9, damageBonus: 4 },
      ],
      abilities: { wingThrash: { weaponId: 'bat-wing' } },
      traits: ['animal'],
    },
    {
      id: 'gargoyle',
      name: 'Gargouille',
      level: 4,
      side: 'enemy',
      summary: 'Gargouille, créature 4 (bête, terre) : vole (40 ft ; 25 ft au sol)',
      attributes: { str: 3, dex: 2, con: 3, int: -2, wis: 2, cha: -2 },
      hpMax: 40,
      ac: 21,
      speedFeet: 40,
      fly: true,
      landSpeedFeet: 25,
      perception: 10,
      fortitude: 13,
      reflex: 10,
      will: 10,
      intimidation: -2,
      skills: { acrobatics: 10, stealth: 12 },
      athletics: 9,
      attacks: [
        { weaponId: 'gargoyle-jaws', bonus: 13, damageBonus: 3, striking: 1 },
        { weaponId: 'gargoyle-claw', bonus: 13, damageBonus: 3, striking: 1 },
      ],
      abilities: {},
      traits: ['beast', 'earth'],
      immunities: ['bleed'],
      // Résistance physique 5 (sauf adamantium : aucune arme d'adamantium dans le jeu).
      resistances: { bludgeoning: 5, piercing: 5, slashing: 5 },
    },
    {
      id: 'harpy',
      name: 'Harpie',
      level: 5,
      side: 'enemy',
      summary: 'Harpie, créature 5 (air, bête, humanoïde) : vole (60 ft ; 20 ft au sol), puanteur',
      attributes: { str: 1, dex: 4, con: 0, int: -1, wis: 1, cha: 2 },
      hpMax: 75,
      ac: 21,
      speedFeet: 60,
      fly: true,
      landSpeedFeet: 20,
      perception: 12,
      fortitude: 9,
      reflex: 15,
      will: 12,
      intimidation: 2,
      attacks: [
        { weaponId: 'harpy-jaws', bonus: 15, damageBonus: 4, striking: 1 },
        { weaponId: 'harpy-talon', bonus: 15, damageBonus: 4, striking: 1 },
      ],
      abilities: {
        stenchAura: { radius: 30, dc: 21 },
        hungryWinds: { dc: 21, range: 20, weaponId: 'harpy-jaws' },
      },
      traits: ['air', 'beast', 'humanoid'],
    },
    {
      id: 'goblin-pyro',
      name: 'Gobelin pyro',
      level: 1,
      side: 'enemy',
      summary: 'Gobelin pyro, créature 1 (ensorceleur des arcanes)',
      attributes: { str: 0, dex: 4, con: 2, int: 0, wis: -1, cha: 3 },
      hpMax: 15,
      ac: 17,
      speedFeet: 25,
      perception: 4,
      fortitude: 5,
      reflex: 9,
      will: 4,
      intimidation: 3,
      skills: { acrobatics: 6, stealth: 6 },
      attacks: [
        {
          weaponId: 'goblin-torch',
          bonus: 7,
          damageBonus: 0,
          extraDamage: { count: 1, sides: 1, type: 'fire' },
        },
      ],
      abilities: { goblinScuttle: true },
      spellcasting: {
        tradition: 'arcane',
        attack: 6,
        dc: 16,
        cantrips: ['ignition', 'tangleVine'],
        repertoire: ['breatheFire', 'grease'],
        slotsByRank: [3],
        defaultPrepared: [],
        spontaneous: { signature: [] },
      },
      traits: ['goblin', 'humanoid'],
    },
    {
      id: 'goblin-war-chanter',
      name: 'Chantre de guerre gobelin',
      level: 1,
      side: 'enemy',
      summary: 'Chantre de guerre gobelin, créature 1 (barde occulte) : Chant gobelin',
      attributes: { str: 2, dex: 3, con: 2, int: 1, wis: 0, cha: 4 },
      hpMax: 16,
      ac: 17,
      speedFeet: 25,
      perception: 5,
      fortitude: 7,
      reflex: 8,
      will: 5,
      intimidation: 4,
      skills: { acrobatics: 5, stealth: 5, performance: 7 },
      attacks: [
        { weaponId: 'dogslicer', bonus: 8, damageBonus: 2 },
        { weaponId: 'shortbow', bonus: 8, damageBonus: 0 },
      ],
      abilities: { goblinScuttle: true, goblinSong: true },
      spellcasting: {
        tradition: 'occult',
        attack: 7,
        dc: 17,
        cantrips: ['courageousAnthem', 'telekineticProjectile'],
        repertoire: ['bless', 'soothe'],
        slotsByRank: [2],
        defaultPrepared: [],
        spontaneous: { signature: [] },
      },
      traits: ['goblin', 'humanoid'],
    },
    {
      id: 'goblin-commando',
      name: 'Commando gobelin',
      level: 1,
      side: 'enemy',
      summary: 'Commando gobelin, créature 1 : hache-cheval (croc-en-jambe), arc court',
      attributes: { str: 3, dex: 3, con: 2, int: 0, wis: 0, cha: 1 },
      hpMax: 18,
      ac: 17,
      speedFeet: 25,
      perception: 5,
      fortitude: 7,
      reflex: 8,
      will: 5,
      intimidation: 1,
      skills: { acrobatics: 6, stealth: 6 },
      athletics: 6,
      attacks: [
        { weaponId: 'horsechopper', bonus: 8, damageBonus: 3 },
        { weaponId: 'shortbow', bonus: 8, damageBonus: 0 },
      ],
      abilities: { goblinScuttle: true },
      traits: ['goblin', 'humanoid'],
    },
    {
      id: 'ogre-spider',
      name: 'Araignée ogre',
      level: 5,
      side: 'enemy',
      summary: 'Araignée ogre, créature 5 (animal) : venin, toile (DD 22)',
      attributes: { str: 6, dex: 4, con: 4, int: -5, wis: 2, cha: -4 },
      hpMax: 70,
      ac: 22,
      speedFeet: 30,
      perception: 13,
      fortitude: 15,
      reflex: 13,
      will: 9,
      intimidation: -4,
      skills: { acrobatics: 11, stealth: 11 },
      athletics: 14,
      attacks: [
        {
          weaponId: 'ogre-spider-fangs',
          bonus: 15,
          damageBonus: 8,
          striking: 1,
          afflictionId: 'ogre-spider-venom',
        },
        {
          weaponId: 'ogre-spider-web',
          bonus: 13,
          damageBonus: 0,
          effects: ['webTrap'],
          noDamage: true,
          webDc: 22,
        },
      ],
      abilities: {},
      traits: ['animal'],
    },
    {
      id: 'skeletal-mage',
      name: 'Mage squelette',
      level: 5,
      side: 'enemy',
      summary: 'Mage squelette, créature 5 (mort-vivant) : sorts innés des arcanes',
      attributes: { str: 0, dex: 3, con: 0, int: 4, wis: 2, cha: 1 },
      hpMax: 60,
      ac: 21,
      speedFeet: 25,
      perception: 11,
      fortitude: 9,
      reflex: 11,
      will: 13,
      intimidation: 1,
      attacks: [{ weaponId: 'skeletal-claw', bonus: 11, damageBonus: 2, striking: 1 }],
      abilities: {},
      spellcasting: {
        tradition: 'arcane',
        attack: 14,
        dc: 22,
        cantrips: ['ignition', 'frostbite'],
        repertoire: ['breatheFire', 'grease', 'lightningBolt', 'forceBarrage'],
        slotsByRank: [3, 0, 2],
        defaultPrepared: ['breatheFire', 'breatheFire', 'grease', 'lightningBolt', 'forceBarrage'],
      },
      traits: ['undead', 'skeleton'],
      immunities: UNDEAD_IMMUNITIES,
      resistances: { cold: 10, electricity: 10, fire: 10, piercing: 5, slashing: 5 },
    },
  ];
}

/**
 * Lot 8 : sens spéciaux des créatures (Monster Core) : vision dans le noir des gobelins, kobolds,
 * orques, morts-vivants et élémentaires ; vision nocturne et odorat (imprécis, 30 ft) des animaux.
 */
const SENSES: Readonly<Record<string, CreatureTemplate['senses']>> = {
  'giant-rat': { lowLightVision: true, scent: 30 },
  viper: { lowLightVision: true, scent: 30 },
  wolf: { lowLightVision: true, scent: 30 },
  'hunting-spider': { darkvision: true },
  'skeleton-guard': { darkvision: true },
  'zombie-shambler': { darkvision: true },
  'plague-zombie': { darkvision: true },
  'wolf-skeleton': { darkvision: true },
  'air-scamp': { darkvision: true },
  'earth-scamp': { darkvision: true },
  'fire-scamp': { darkvision: true },
  'goblin-warrior': { darkvision: true },
  'kobold-warrior': { darkvision: true },
  'kobold-scout': { darkvision: true },
  'orc-scrapper': { darkvision: true },
  'orc-veteran': { darkvision: true },
  'orc-warchief': { darkvision: true },
  // Lot 12 : écholocalisation (précise, 40 ft) de la chauve-souris : comptée comme vision dans le
  // noir (hypothèse) ; gargouille, harpie, gobelins, araignée ogre, mage squelette : vision dans
  // le noir.
  'giant-bat': { darkvision: true, lowLightVision: true },
  gargoyle: { darkvision: true },
  harpy: { darkvision: true },
  'goblin-pyro': { darkvision: true },
  'goblin-war-chanter': { darkvision: true },
  'goblin-commando': { darkvision: true },
  'ogre-spider': { darkvision: true },
  'skeletal-mage': { darkvision: true },
};

const BASE_BESTIARY: readonly CreatureTemplate[] = [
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
  ...survivalEnemies(),
  ...lot12Enemies(),
  ...GIANTS,
  ...summonables(),
];

/** Lot 8, étape 3 : Vitesses d'escalade (Monster Core). */
const CLIMB_SPEEDS: Readonly<Record<string, number>> = {
  'hunting-spider': 25,
  'ogre-spider': 30,
};

const SENSED: readonly CreatureTemplate[] = BASE_BESTIARY.map((t) => {
  const senses = SENSES[t.id];
  const climb = CLIMB_SPEEDS[t.id];
  return {
    ...t,
    ...(senses ? { senses } : {}),
    ...(climb ? { climbSpeedFeet: climb } : {}),
  };
});

/**
 * Demande de Rémi, 26/12/2026 : dans les vagues, un gobelin a une lame ou un arc, pas les deux (et
 * de même pour les squelettes). Mêmes chiffres que le profil complet, qui sert toujours à la
 * campagne et aux convocations.
 */
export const ARMED: Readonly<Record<string, { blade: string; archer: string }>> = {
  'goblin-warrior': { blade: 'goblin-blade', archer: 'goblin-archer' },
  'skeleton-guard': { blade: 'skeleton-blade', archer: 'skeleton-archer' },
};

const NAMES: Readonly<Record<string, string>> = {
  'goblin-blade': 'Gobelin',
  'goblin-archer': 'Archer gobelin',
  'skeleton-blade': 'Squelette garde',
  'skeleton-archer': 'Archer squelette',
};

const armed: readonly CreatureTemplate[] = SENSED.flatMap((t) => {
  const kinds = ARMED[t.id];
  if (!kinds) return [];
  // Ces profils-là ne se convoquent pas : toujours dans le camp ennemi.
  const { summon: _summon, ...rest } = t;
  void _summon;
  const ranged = (weaponId: string): boolean => /bow$/.test(weaponId);
  return (['blade', 'archer'] as const).map((kind) => ({
    ...rest,
    side: 'enemy' as const,
    id: kinds[kind],
    name: NAMES[kinds[kind]] ?? t.name,
    summary: `${t.summary}, ${kind === 'archer' ? 'avec un arc court' : 'au corps à corps seulement'}`,
    // Un archer se défend mal au contact : ses poings (Player Core p. 277) ou ses griffes.
    attacks:
      kind === 'blade'
        ? t.attacks.filter((a) => !ranged(a.weaponId))
        : [
            ...t.attacks.filter((a) => ranged(a.weaponId)),
            t.attacks.find((a) => /claw$/.test(a.weaponId)) ?? {
              weaponId: 'fist',
              bonus: t.attacks[0]?.bonus ?? 0,
              damageBonus: 0,
            },
          ],
    abilities: kind === 'archer' ? { ...t.abilities, archer: true } : t.abilities,
  }));
});

/**
 * Qui a une lame, qui a un arc : dans l'ordre d'arrivée, deux archers sur cinq, puis un tiers. Une
 * bande de cinq gobelins : trois lames et deux arcs.
 */
const PATTERN: readonly ('blade' | 'archer')[] = [
  'blade',
  'archer',
  'blade',
  'archer',
  'blade',
  'blade',
];

export function armRoster(roster: readonly string[]): string[] {
  const seen: Record<string, number> = {};
  return roster.map((id) => {
    const kinds = ARMED[id.replace(/-elite$/, '')];
    if (!kinds) return id;
    // Une élite mène au contact.
    if (id.endsWith('-elite')) return `${kinds.blade}-elite`;
    const n = seen[id] ?? 0;
    seen[id] = n + 1;
    return kinds[PATTERN[n % PATTERN.length] ?? 'blade'];
  });
}

export const BESTIARY: readonly CreatureTemplate[] = [...SENSED, ...armed];

/**
 * Lot 7, étape 4 : ajustement d'élite (Monster Core p. 6) : niveau +1 ; +2 à la CA, aux jets
 * d'attaque, aux DD, aux jets de sauvegarde, à la Perception et aux compétences ; +2 aux dégâts
 * des Frappes ; PV +10 (niveau de départ 1 ou moins), +15 (2 à 4), +20 (5 et plus).
 */
export function eliteOf(t: CreatureTemplate): CreatureTemplate {
  const hp = t.level <= 1 ? 10 : t.level <= 4 ? 15 : 20;
  const skills = t.skills
    ? Object.fromEntries(Object.entries(t.skills).map(([k, v]) => [k, (v ?? 0) + 2]))
    : undefined;
  const { summon: _summon, ...rest } = t;
  void _summon;
  const breath = t.abilities.breath;
  return {
    ...rest,
    id: `${t.id}-elite`,
    name: `${t.name} d’élite`,
    level: t.level + 1,
    side: 'enemy',
    summary: `${t.name} d’élite, créature ${t.level + 1} (Monster Core p. 6)`,
    hpMax: t.hpMax + hp,
    ac: t.ac + 2,
    perception: t.perception + 2,
    fortitude: t.fortitude + 2,
    reflex: t.reflex + 2,
    will: t.will + 2,
    intimidation: t.intimidation + 2,
    ...(t.athletics !== undefined ? { athletics: t.athletics + 2 } : {}),
    ...(skills ? { skills } : {}),
    attacks: t.attacks.map((a) => ({ ...a, bonus: a.bonus + 2, damageBonus: a.damageBonus + 2 })),
    abilities: { ...t.abilities, ...(breath ? { breath: { ...breath, dc: breath.dc + 2 } } : {}) },
  };
}

/**
 * Lot 12 : ajustement faible (Monster Core p. 6) : niveau −1 ; −2 à la CA, aux jets d'attaque,
 * aux DD, aux jets de sauvegarde, à la Perception et aux compétences ; −2 aux dégâts des Frappes ;
 * PV −10 (niveau de départ 1 et 2), −15 (3 à 5), −20 (6 et plus). Le venin suit (variante « -weak »
 * de l'affliction, DD −2).
 */
export function weakOf(t: CreatureTemplate): CreatureTemplate {
  const hp = t.level <= 2 ? 10 : t.level <= 5 ? 15 : 20;
  const skills = t.skills
    ? Object.fromEntries(Object.entries(t.skills).map(([k, v]) => [k, (v ?? 0) - 2]))
    : undefined;
  const { summon: _summon, ...rest } = t;
  void _summon;
  return {
    ...rest,
    id: `${t.id}-weak`,
    name: `${t.name} (faible)`,
    level: t.level - 1,
    side: 'enemy',
    summary: `${t.name} faible, créature ${t.level - 1} (Monster Core p. 6)`,
    hpMax: Math.max(1, t.hpMax - hp),
    ac: t.ac - 2,
    perception: t.perception - 2,
    fortitude: t.fortitude - 2,
    reflex: t.reflex - 2,
    will: t.will - 2,
    intimidation: t.intimidation - 2,
    ...(t.athletics !== undefined ? { athletics: t.athletics - 2 } : {}),
    ...(skills ? { skills } : {}),
    attacks: t.attacks.map((a) => ({
      ...a,
      bonus: a.bonus - 2,
      damageBonus: a.damageBonus - 2,
      ...(a.webDc !== undefined ? { webDc: a.webDc - 2 } : {}),
      ...(a.afflictionId ? { afflictionId: `${a.afflictionId}-weak` } : {}),
    })),
    abilities: {
      ...t.abilities,
      ...(t.abilities.breath
        ? { breath: { ...t.abilities.breath, dc: t.abilities.breath.dc - 2 } }
        : {}),
    },
  };
}

/** Ennemis faibles : vagues du milieu et du mode sans fin (l'araignée ogre avant que le magicien monte). */
export const SURVIVAL_WEAKS: readonly CreatureTemplate[] = [
  'ogre-spider',
  'troll',
  'wyvern',
  'hill-giant',
  'frost-giant',
  'fire-giant',
].map((id) => {
  const t = BESTIARY.find((x) => x.id === id);
  if (!t) throw new Error(`Profil inconnu : ${id}`);
  return weakOf(t);
});

/** Lot 7, étape 4 : ennemis d'élite des dernières vagues du mode survie. */
export const ELITE_IDS: readonly string[] = [
  'orc-scrapper',
  'orc-veteran',
  'wolf',
  'kobold-scout',
  'plague-zombie',
  // Pacte « Le meneur » : au moins un par genre de vague.
  'goblin-commando',
  'goblin-warrior',
  'goblin-blade',
  'kobold-warrior',
  'skeleton-guard',
  'skeleton-blade',
  'wolf-skeleton',
  'gargoyle',
  'giant-bat',
  'ogre',
  'ogre-boss',
  'troll',
  'wyvern',
  'hill-giant',
  'stone-giant',
  'frost-giant',
  'fire-giant',
];
export const SURVIVAL_ELITES: readonly CreatureTemplate[] = ELITE_IDS.map((id) => {
  const t = BESTIARY.find((x) => x.id === id);
  if (!t) throw new Error(`Profil inconnu : ${id}`);
  return eliteOf(t);
});

/**
 * Lot 7, étape 2 : ennemis des vagues du mode survie (Monster Core, remaster ORC). Les loups,
 * squelettes et zombis des vagues reprennent les profils des créatures convocables (camp ennemi à
 * leur apparition).
 * Non repris : Détaler (kobold guerrier), Construire un piège (kobold éclaireur), et les traits
 * d'armes sans règle dans le jeu (désarmement, poussée, élan, revers, propulsion).
 */
function survivalEnemies(): CreatureTemplate[] {
  return [
    {
      id: 'kobold-warrior',
      name: 'Kobold guerrier',
      level: -1,
      side: 'enemy',
      summary: 'Kobold guerrier, créature −1 (Monster Core p. 210)',
      attributes: { str: 1, dex: 3, con: -1, int: 0, wis: 1, cha: 1 },
      hpMax: 7,
      ac: 16,
      speedFeet: 25,
      perception: 3,
      fortitude: 3,
      reflex: 7,
      will: 3,
      intimidation: 1,
      skills: { acrobatics: 5, stealth: 5 },
      attacks: [
        { weaponId: 'kobold-spear', bonus: 3, damageBonus: 1 },
        { weaponId: 'sling', bonus: 5, damageBonus: 0 },
      ],
      abilities: { sneakAttackDice: 1, sneakAttackDie: 4, sneakAttackAnyWeapon: true },
      traits: ['humanoid', 'kobold'],
    },
    {
      id: 'kobold-scout',
      name: 'Kobold éclaireur',
      level: 1,
      side: 'enemy',
      summary: 'Kobold éclaireur, créature 1 (Monster Core p. 210)',
      attributes: { str: 0, dex: 4, con: 1, int: 0, wis: 3, cha: 1 },
      hpMax: 16,
      ac: 16,
      speedFeet: 25,
      perception: 8,
      fortitude: 5,
      reflex: 9,
      will: 6,
      intimidation: 1,
      skills: { acrobatics: 7, stealth: 7 },
      attacks: [
        { weaponId: 'scout-shortsword', bonus: 9, damageBonus: 0 },
        { weaponId: 'crossbow', bonus: 9, damageBonus: 0 },
      ],
      abilities: {},
      traits: ['humanoid', 'kobold'],
    },
    {
      id: 'orc-scrapper',
      name: 'Orque bagarreur',
      level: 0,
      side: 'enemy',
      summary: 'Orque bagarreur, créature 0 (Monster Core p. 258)',
      attributes: { str: 3, dex: 2, con: 2, int: 0, wis: 1, cha: 0 },
      hpMax: 18,
      ac: 14,
      speedFeet: 25,
      perception: 5,
      fortitude: 5,
      reflex: 4,
      will: 2,
      intimidation: 2,
      athletics: 5,
      attacks: [
        { weaponId: 'knuckle-dagger', bonus: 7, damageBonus: 3 },
        { weaponId: 'javelin', bonus: 4, damageBonus: 3 },
      ],
      abilities: { ferocity: true },
      traits: ['humanoid', 'orc'],
    },
    {
      id: 'orc-veteran',
      name: 'Orque vétéran',
      level: 1,
      side: 'enemy',
      summary: 'Orque vétéran, créature 1 (Monster Core p. 258)',
      attributes: { str: 4, dex: 2, con: 3, int: -1, wis: 1, cha: 0 },
      hpMax: 23,
      ac: 18,
      speedFeet: 25,
      perception: 6,
      fortitude: 8,
      reflex: 7,
      will: 4,
      intimidation: 4,
      athletics: 7,
      attacks: [
        { weaponId: 'necksplitter', bonus: 7, damageBonus: 4 },
        { weaponId: 'javelin', bonus: 5, damageBonus: 4 },
      ],
      abilities: { ferocity: true, reactiveStrike: true },
      traits: ['humanoid', 'orc'],
    },
    {
      // Commandant orque (Monster Core p. 259) avec l'ajustement d'élite (Monster Core p. 6) :
      // +2 à la CA, aux attaques, aux jets de sauvegarde, à la Perception et aux compétences ;
      // +2 aux dégâts des Frappes ; +15 PV (niveau de départ 2–4) ; niveau 2 → 3.
      id: 'orc-warchief',
      name: 'Chef de guerre orque',
      level: 3,
      side: 'enemy',
      summary: 'Commandant orque d’élite, créature 3 (Monster Core p. 6 et p. 259)',
      attributes: { str: 4, dex: 2, con: 1, int: -1, wis: 1, cha: 2 },
      hpMax: 47,
      ac: 21,
      speedFeet: 25,
      perception: 10,
      fortitude: 9,
      reflex: 8,
      will: 9,
      intimidation: 8,
      athletics: 10,
      attacks: [
        { weaponId: 'greatclub', bonus: 12, damageBonus: 6 },
        { weaponId: 'javelin', bonus: 10, damageBonus: 6 },
      ],
      abilities: { ferocity: true, reactiveStrike: true, battleCry: true },
      traits: ['humanoid', 'orc'],
    },
  ];
}

/** Lot 7 : créatures convocables par un sort de ce type au rang donné (niveau max du trait summon). */
export function summonOptions(
  trait: 'animal' | 'undead' | 'elemental',
  maxLevel: number,
): CreatureTemplate[] {
  return BESTIARY.filter((t) => t.summon?.trait === trait && t.level <= maxLevel);
}
