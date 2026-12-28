/**
 * Rogue Riders : une lettre fixe par action de la Route. Elles ne prennent plus de chiffre, et ne
 * changent donc pas de touche quand la Guêpe rentre ou qu'un chaudron est à portée.
 */
import type Phaser from 'phaser';

const LETTERS: readonly (readonly [RegExp, string])[] = [
  [/^(Parler à Grand-Mère|Les rênes)/, 'G'],
  [/^(Lancer|Conduire) la Guêpe/, 'B'],
  [/^Siffler/, 'X'],
  [/^Verser l’huile/, 'H'],
];
export const ROAD_LETTERS = ['G', 'B', 'X', 'H'] as const;

export const letterOf = (label: string): string | undefined =>
  LETTERS.find(([re]) => re.test(label))?.[1];

/** Cette lettre sert-elle à une action, en ce moment ? (H et G ont un autre emploi ailleurs.) */
export const letterTaken = (game: Phaser.Game, letter: string): boolean =>
  ((game.registry.get('actionLetters') as string | undefined) ?? '').includes(letter);
