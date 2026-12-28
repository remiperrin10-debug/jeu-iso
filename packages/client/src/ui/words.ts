/**
 * Les héros, les sorts et les objets viennent de la survie, avec ses mots. Sur la Route il n'y a ni
 * vagues ni fortin : des combats, des haltes, et Grand-Mère à protéger.
 */
import Phaser from 'phaser';

const TABLE: readonly (readonly [RegExp, string])[] = [
  [/Battez le boss de la vague 5/g, 'Battez la Douane roulante'],
];
const FIGHTS: readonly (readonly [RegExp, string])[] = [
  [/entre deux vagues/gi, 'aux haltes'],
  [/de la vague suivante/g, 'du combat suivant'],
  [/(l)a vague suivante/gi, '$1e combat suivant'],
  [/(vague\s(?:est\s)?(?:: )?)finie/g, '$1fini'],
  [/(vague\s)repoussée/g, '$1gagné'],
  // Ce qu'Ismérie prédit au cœur du fortin, elle le prédit ici à Grand-Mère.
  [
    /(?:l)e cœur (ne sentira|ne perd aucun|va saigner|perd au moins|perd 4 PV|commence chaque vague avec 12)/gi,
    'Grand-Mère $1',
  ],
  [/(p)rochaine vague/gi, '$1rochain combat'],
  [/à la prochain combat/g, 'au prochain combat'],
  [/à la vague/g, 'au combat'],
  [/de la (vague|prochain combat)/g, 'du combat'],
  [/(l)a vague/gi, '$1e combat'],
  [/(l)a prochain combat/gi, '$1e prochain combat'],
  [/(c)ette vague/gi, '$1e combat'],
  [/(u)ne vague/gi, '$1n combat'],
  [/dernière vague/g, 'dernier combat'],
  [/Vague/g, 'Combat'],
  [/vague/g, 'combat'],
  [/(va|court|fonce|file) (?:au|sur le|vers le) cœur/g, '$1 vers Grand-Mère'],
  // Il n'y a pas de cœur à défendre ici : celui de Cendre est un éclat du dieu.
  [/Le cœur (est en elle|commence|que)/g, 'L’éclat $1'],
  [/le cœur(, lui|\.$)/g, 'l’éclat$1'],
  [/PV du cœur/g, 'PV de l’éclat'],
  [/(PV temporaires|PV|rien) au cœur/g, '$1 à l’éclat'],
  [/\b(l)a run\b/gi, '$1a partie'],
  [/\bde run\b/g, 'de partie'],
];

let road = false;

/** Un texte tel qu'on le dit sur la Route ; ailleurs, inchangé. */
export function words(text: string): string {
  if (!road || !/vague|cœur|\brun\b/i.test(text)) return text;
  if (TABLE.some(([a]) => a.test(text))) return TABLE.reduce((t, [a, b]) => t.replace(a, b), text);
  return FIGHTS.reduce((t, [a, b]) => t.replace(a, b), text);
}

/** La partie est une Route : les panneaux et les textes du jeu parlent sa langue. */
export function speakRoad(): void {
  if (road) return;
  road = true;
  // Tous les textes de la carte passent par là, infobulles et bandeaux compris.
  const proto = Phaser.GameObjects.Text.prototype;

  const plain = proto.setText;
  proto.setText = function (this: Phaser.GameObjects.Text, value: string | string[]) {
    return plain.call(this, Array.isArray(value) ? value.map(words) : words(String(value)));
  };
}
