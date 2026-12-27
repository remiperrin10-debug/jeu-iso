/**
 * Étiquettes courtes des pions (« ZP1 » pour Zombi pestiféré 1), les mêmes sous la figurine et dans
 * la barre d'initiative. Deux espèces n'ont jamais la même : les initiales seules se répétaient.
 */
import type { Creature } from '@jeu-iso/shared';

const CODES: Readonly<Record<string, string>> = {
  'giant-bat': 'CS',
  'goblin-war-chanter': 'CH',
  'goblin-commando': 'GC',
  'goblin-blade': 'G',
  'goblin-archer': 'GA',
  'skeleton-blade': 'S',
  'skeleton-archer': 'SA',
  gargoyle: 'GR',
  belier: 'BE',
  catapulte: 'CT',
  eteint: 'É',
  'puits-contremaitre': 'CM',
  'puits-directrice': 'DD',
  'puits-arbaletrier': 'PG',
  'puits-pavois': 'PV',
  'detele-capitaine': 'CP',
  'eteint-gardien': 'ÉG',
  'eteint-porteur': 'PN',
  'eteint-capitaine': 'CA',
};

const GUARD_CODES: Readonly<Record<string, string>> = {
  'garde-bouclier': 'Bo',
  'garde-hallebarde': 'Ha',
  'garde-archer': 'Ar',
  cocher: 'Co',
  rescape: 'Re',
  'bete-sables': 'Bê',
  'bete-mere': 'Bê',
  'cocher-aguerri': 'Co',
  'cocher-rixe': 'Ri',
  'cocher-sillon': 'Vi',
  'cocher-murmure': 'Mu',
  'cocher-anguille': 'An',
};

/**
 * Étiquette d'une créature parmi les autres : deux espèces différentes peuvent donner le même code
 * (« T1 » pour deux trolls) ; la deuxième prend une lettre (« T1b »).
 */
export function labelAmong(c: Creature, all: readonly Creature[]): string {
  const base = shortLabel(c);
  if (c.side !== 'enemy' || c.structure) return base;
  const twins = all.filter(
    (x) => x.side === 'enemy' && !x.structure && x.mapId === c.mapId && shortLabel(x) === base,
  );
  const i = twins.findIndex((x) => x.id === c.id);
  return i > 0 ? `${base}${'bcdefghij'[i - 1] ?? ''}` : base;
}

export function shortLabel(c: Creature): string {
  const num = c.name.match(/(\d+)$/)?.[1] ?? '';
  if (c.npcAlly) return `${GUARD_CODES[c.templateId] ?? 'Ga'}${num}`;
  if (c.side === 'party' && !c.summon) return c.name.charAt(0).toUpperCase();
  const kind = c.templateId.replace(/-(elite|weak)$/, '');
  const elite = c.templateId.endsWith('-elite') ? '+' : '';
  const words = c.name.split(/\s+/).filter((w) => /^\p{L}{3,}/u.test(w) && w !== 'élite');
  const first = words[0]?.charAt(0) ?? '?';
  const last = words.length > 1 ? (words[words.length - 1]?.charAt(0) ?? '') : '';
  return `${CODES[kind] ?? (first + last).toUpperCase()}${num}${elite}`;
}
