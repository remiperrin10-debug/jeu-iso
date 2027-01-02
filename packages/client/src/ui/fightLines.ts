/**
 * Ce que dit la petite fenêtre du bas pendant un combat de la Route : les coups, un par ligne, avec les
 * mots de la table. Une créature que l'on ne voit pas n'y est pas nommée.
 */
import type { Creature, GameEvent } from '@jeu-iso/shared';
import type { TalkLine } from './talk.ts';

const VERDICTS: Readonly<Record<string, string>> = {
  critSuccess: 'réussite critique',
  success: 'réussite',
  failure: 'échec',
  critFailure: 'échec critique',
};
export const verdictOf = (degree: string): string => VERDICTS[degree] ?? degree;
export const toneOf = (degree: string): string =>
  degree === 'critSuccess'
    ? 'best'
    : degree === 'success'
      ? 'ok'
      : degree === 'failure'
        ? 'ko'
        : 'worst';

export function fightLine(
  find: (id: string) => Creature | undefined,
  e: GameEvent,
  seen: (c: Creature) => boolean,
): TalkLine | null {
  const name = (id: string | undefined): string => {
    const c = id ? find(id) : undefined;
    return !c ? '' : seen(c) ? c.name : 'Quelque chose';
  };
  const ours = (id: string): boolean => find(id)?.side === 'party';
  switch (e.type) {
    case 'roll': {
      const d = e.detail;
      if (d.label === 'Initiative') return null;
      const on = e.targetId && e.targetId !== e.creatureId ? ` sur ${name(e.targetId)}` : '';
      return {
        who: name(e.creatureId),
        text: `${d.label}${on}, ${d.natural} ${d.modifier < 0 ? '−' : '+'} ${Math.abs(d.modifier)} = ${d.total}, ${verdictOf(d.degree)}`,
        tone: 'note',
      };
    }
    case 'damage':
      return e.amount > 0
        ? {
            text: `${name(e.creatureId)} perd ${e.amount} PV${e.critical ? ', coup critique' : ''}.`,
            tone: ours(e.creatureId) ? 'chose' : 'note',
          }
        : null;
    case 'healed':
      return { text: `${name(e.creatureId)} récupère ${e.amount} PV.`, tone: 'note' };
    case 'creatureDown':
      return { text: `${name(e.creatureId)} tombe.`, tone: 'title' };
    case 'flatCheck':
      return e.ok
        ? null
        : {
            who: name(e.creatureId),
            text: `${name(e.targetId)} est ${e.awareness === 'concealed' ? 'masqué' : 'caché'} : ${e.natural} contre ${e.dc}, l’action est perdue.`,
            tone: ours(e.creatureId) ? 'chose' : 'note',
          };
    case 'reaction':
      return { who: name(e.creatureId), text: `${e.name} !`, tone: 'note' };
    default:
      return null;
  }
}
