/**
 * Le profil (demande de Rémi, 01/01/2027) : tout ce que l'on a ouvert, et ce qui reste à ouvrir en
 * silhouette, avec sa condition. C'est le seul endroit où l'on voit ce qui est encore fermé.
 */
import type { CaptainId } from '@jeu-iso/shared';
import {
  COMMON_WAGONS,
  DEGREES,
  FIRST_CAPTAINS,
  FIRST_RIDERS,
  MAX_DEGREE,
  NEXT_CAPTAINS,
  NEXT_RIDERS,
  UNLOCKS,
  WAGONS,
  companionSpec,
  degreeDef,
  goalCaptain,
  goalDegree,
  kitById,
  openCaptains,
} from '@jeu-iso/shared';
import { figureUrl, kitArt } from '../render/art.ts';
import { h, portraitImg } from './dom.ts';
import { roadProgress, unlockOpen, variantOpen } from './unlocks.ts';

const captainName = (id: CaptainId): string =>
  id === 'custom' ? 'Votre magicien' : (kitById(id)?.name ?? id);
const degreeName = (n: number): string => `au degré ${n}`;

interface Face {
  art: string;
  name: string;
  text: string;
  /** Ce qu'il faut faire ; absent : c'est ouvert. */
  how?: string;
}
/** Sa figurine, toute noire. */
const shadow = (id: string): HTMLElement =>
  h(
    'span',
    { class: 'pf-ombre' },
    h('img', { src: figureUrl(id) ?? '', alt: '', loading: 'lazy' }),
  );
const face = (x: Face): HTMLElement =>
  h(
    'div',
    { class: `pf-card${x.how ? ' ferme' : ''}` },
    x.how ? shadow(x.art) : portraitImg(x.art),
    h('span', {}, h('b', {}, x.how ? '?' : x.name), h('small', {}, x.how ?? x.text)),
  );
const plain = (name: string, text: string, how?: string): HTMLElement =>
  h(
    'div',
    { class: `pf-line${how ? ' ferme' : ''}` },
    h('b', {}, how ? '?' : name),
    h('small', {}, how ?? text),
  );
const part = (
  title: string,
  got: number,
  all: number,
  cls: string,
  list: HTMLElement[],
): HTMLElement =>
  h('section', {}, h('h3', {}, `${title} : ${got} sur ${all}`), h('div', { class: cls }, ...list));

export function profilePage(): HTMLElement {
  const p = roadProgress();
  const who = goalCaptain(p);
  const goal = `Gagnez une Route avec ${who ? captainName(who) : FIRST_CAPTAINS.map(captainName).join(' ou ')}${goalDegree(p) ? `, ${degreeName(goalDegree(p))}` : ''}.`;
  const how = (i: number): string | undefined =>
    i < p.opened ? undefined : i === p.opened ? goal : 'D’abord celui d’avant.';
  const captains: Face[] = [
    ...FIRST_CAPTAINS.map((id) => ({ id })),
    ...NEXT_CAPTAINS.map((id, i) => ({ id, how: how(i) })),
  ].map((x: { id: CaptainId; how?: string | undefined }) => ({
    art: x.id === 'custom' ? 'fenn' : kitArt(x.id),
    name: captainName(x.id),
    text: x.id === 'custom' ? 'ascendance, école et dons au choix' : (kitById(x.id)?.title ?? ''),
    ...(x.how ? { how: x.how } : {}),
  }));
  const riders: Face[] = [
    ...FIRST_RIDERS.map((id) => ({ id: id as string })),
    ...NEXT_RIDERS.map((id, i) => ({
      id: id as string,
      how: i < p.opened ? undefined : 'Un Rider s’ouvre avec chaque Capitaine.',
    })),
  ].map((x: { id: string; how?: string | undefined }) => ({
    art: x.id,
    name: companionSpec(x.id).name,
    text: companionSpec(x.id).summary,
    ...(x.how ? { how: x.how } : {}),
  }));
  const open = (list: readonly Face[]): number => list.filter((x) => !x.how).length;
  const kits = openCaptains(p).flatMap((id) => kitById(id === 'custom' ? undefined : id) ?? []);
  const degrees = Array.from({ length: MAX_DEGREE }, (_, i) => i + 1);
  const common = COMMON_WAGONS.map((k) => plain(WAGONS[k].name, 'Au choix avant de partir.'));
  const extra = UNLOCKS.map((u) => plain(u.name, u.text, unlockOpen(u.id) ? undefined : u.opens));
  return h(
    'div',
    { class: 'pf' },
    p.opened < NEXT_CAPTAINS.length
      ? h('p', { class: 'pf-goal' }, h('b', {}, 'Prochain objectif. '), goal)
      : h('p', { class: 'pf-goal' }, 'Tout le monde est là. Il ne reste que la Route.'),
    part('Capitaines', open(captains), captains.length, 'pf-cards', captains.map(face)),
    part('Riders', open(riders), riders.length, 'pf-cards', riders.map(face)),
    part(
      'Variantes',
      kits.flatMap((k) => k.variants.filter((v) => variantOpen(k.id, v.id))).length,
      kits.length * 2,
      'pf-lines',
      kits.flatMap((k) =>
        k.variants.map((v) =>
          plain(
            v.name,
            v.effect,
            variantOpen(k.id, v.id)
              ? undefined
              : `Gagnez avec ${k.name}, puis répondez à la question qu’on lui posera.`,
          ),
        ),
      ),
    ),
    part(
      'Wagons',
      common.length + UNLOCKS.filter((u) => unlockOpen(u.id)).length,
      common.length + UNLOCKS.length,
      'pf-lines',
      [...common, ...extra],
    ),
    part(
      'Degrés',
      degrees.filter((n) => n <= p.degree + 1).length,
      MAX_DEGREE,
      'pf-lines',
      degrees.map((n) =>
        plain(
          `${n}. ${degreeDef(n)?.name ?? ''}`,
          DEGREES[n as keyof typeof DEGREES]?.rule ?? '',
          n <= p.degree + 1
            ? undefined
            : n === 1
              ? 'Gagnez une Route.'
              : `Gagnez une Route ${degreeName(n - 1)}.`,
        ),
      ),
    ),
  );
}
