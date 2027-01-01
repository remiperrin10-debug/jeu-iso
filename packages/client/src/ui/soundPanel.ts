/**
 * Réglages du son (volumes, musiques à garder, écoute) et page des crédits. Les curseurs se mettent
 * à jour sur place : redessiner la fenêtre pendant qu'on les tire les ferait lâcher.
 */
import { sound } from '../audio/engine.ts';
import type { Mood, Track, TrackId } from '../audio/tracks.ts';
import { MOOD_NAMES, PLAYLISTS, TRACKS } from '../audio/tracks.ts';
import { changeSettings, onSettings, settings } from '../settings.ts';
import { button, h } from './dom.ts';

const AUTHOR_UNKNOWN = 'Auteur non indiqué';
const track = (id: TrackId): Track => TRACKS[id];

function slider(label: string, get: () => number, set: (v: number) => void): HTMLElement {
  const out = h('output', {}, `${Math.round(get() * 100)} %`);
  const input = document.createElement('input');
  input.type = 'range';
  input.min = '0';
  input.max = '100';
  input.step = '5';
  input.value = String(Math.round(get() * 100));
  input.setAttribute('aria-label', label);
  input.addEventListener('input', () => {
    out.textContent = `${input.value} %`;
    set(Number(input.value) / 100);
  });
  return h('label', { class: 'gm-set gm-volume' }, h('span', {}, label), input, out);
}

/** Une musique : l'écouter, la garder ou l'écarter. */
function row(id: TrackId, refresh: () => void): HTMLElement {
  const t = track(id);
  const on = sound.trying === id;
  const keep = document.createElement('input');
  keep.type = 'checkbox';
  keep.checked = !settings().skipped.includes(id);
  keep.addEventListener('change', () => {
    const rest = settings().skipped.filter((x) => x !== id);
    changeSettings({ skipped: keep.checked ? rest : [...rest, id] });
  });
  const listen = button(
    on ? '■' : '▶',
    () => {
      sound.listen(on ? null : id);
      refresh();
    },
    { title: on ? 'Arrêter' : 'Écouter' },
  );
  return h(
    'li',
    { class: on ? 'on' : '' },
    listen,
    h('label', {}, keep, h('b', {}, t.title), h('span', {}, t.author ?? AUTHOR_UNKNOWN)),
  );
}

/** Bloc « Son » des réglages. */
export function soundSettings(): HTMLElement {
  const list = h('div', { class: 'gm-tracks' });
  const refresh = (): void => {
    list.replaceChildren(
      ...(Object.keys(PLAYLISTS) as Mood[]).map((mood) =>
        h(
          'section',
          {},
          h('h4', {}, MOOD_NAMES[mood]),
          h('ul', {}, ...PLAYLISTS[mood].map((id) => row(id, refresh))),
        ),
      ),
    );
  };
  refresh();
  const mute = button('', () => changeSettings({ mute: !settings().mute }), {
    title: 'Touche M',
  });
  const label = (): void => {
    mute.textContent = settings().mute ? 'Remettre le son' : 'Couper le son';
    mute.classList.toggle('on', settings().mute);
  };
  label();
  const effects = slider(
    'Bruitages',
    () => settings().effects,
    (v) => changeSettings({ effects: v }),
  );
  // Au lâcher du curseur : un coup d'épée, pour juger.
  effects.addEventListener('change', () => sound.play('lame'));
  const voices = slider(
    'Voix',
    () => settings().voices,
    (v) => changeSettings({ voices: v }),
  );
  voices.addEventListener('change', () => sound.speak('garance-debut-2', true));
  const el = h(
    'div',
    { class: 'gm-sound' },
    h('div', { class: 'gm-set' }, h('span', {}, 'Son'), mute),
    slider(
      'Musique',
      () => settings().music,
      (v) => changeSettings({ music: v }),
    ),
    effects,
    voices,
    h(
      'details',
      {},
      h('summary', {}, 'Choisir les musiques'),
      h('p', { class: 'gp-hint' }, 'Décochez une musique pour ne plus l’entendre.'),
      list,
    ),
  );
  const off = [onSettings(label), sound.onTrial(refresh)];
  // La fenêtre a été redessinée ou fermée : ce bloc n'a plus à suivre les réglages.
  const watch = window.setInterval(() => {
    if (el.isConnected) return;
    window.clearInterval(watch);
    for (const f of off) f();
  }, 1000);
  return el;
}

/** D'où viennent les sons, les images et les polices. */
export function credits(): HTMLElement[] {
  const byAuthor = new Map<string, string[]>();
  const named: Track[] = [];
  for (const id of Object.keys(TRACKS) as TrackId[]) {
    const t = track(id);
    if (t.site) {
      named.push(t);
      continue;
    }
    const who = t.author ?? AUTHOR_UNKNOWN;
    byAuthor.set(who, [...(byAuthor.get(who) ?? []), t.title]);
  }
  const part = (title: string, ...lines: (string | HTMLElement)[]): HTMLElement =>
    h('section', { class: 'gm-credits' }, h('h4', {}, title), ...lines.map((l) => h('p', {}, l)));
  return [
    h('p', { class: 'cr-maker' }, 'Un jeu de', h('b', {}, 'Rémi PERRIN')),
    part(
      'Conception',
      h('span', {}, h('b', {}, 'Rémi PERRIN'), ' : idée, univers, règles du jeu, choix et essais.'),
      h(
        'span',
        {},
        h('b', {}, 'Claude'),
        ' (Anthropic) : code, textes et mise en scène, sous sa direction.',
      ),
    ),
    part(
      'Musiques',
      ...named.map(
        (t) =>
          `« ${t.title} » de ${t.author} (${t.site}), licence CC BY 4.0 (creativecommons.org/licenses/by/4.0), volume ajusté pour le jeu.`,
      ),
      ...[...byAuthor].map(([who, titles]) =>
        h('span', {}, h('b', {}, who), ` : ${titles.join(', ')}`),
      ),
      'Celles-ci sont prises sur freepd.com, licence CC0 1.0 (domaine public).',
    ),
    part(
      'Bruitages',
      'Montés pour ce jeu à partir de sons sous licence CC0 1.0 : rubberduck (OpenGameArt), Kenney (kenney.nl), Ben Burnes, et l’orchestre échantillonné VSCO 2 Community Edition (Versilian Studios).',
    ),
    part(
      'Voix',
      'Voix de synthèse Piper, fabriquées d’avance. Femme : base SIWIS (J. Yamagishi, P.-E. Honnet, P. Garner, A. Lazaridis, Université d’Édimbourg), licence CC BY 4.0. Homme : French Single Speaker Speech Dataset, CC0. Hauteur, débit et effets changés pour le jeu.',
    ),
    part(
      'Images',
      'Peintes avec Gemini (images générées par IA), puis découpées et animées en code.',
    ),
    part('Polices', 'Cinzel et Alegreya Sans, licence SIL OFL.'),
    part(
      'Règles',
      'Règles de Pathfinder, deuxième édition (Remaster), publiées par Paizo Inc. : Player Core, Player Core 2, GM Core et Monster Core. Consultées sur Archives of Nethys (2e.aonprd.com).',
      'Pathfinder est une marque de Paizo Inc. Ce jeu d’amateur n’est ni publié, ni approuvé, ni soutenu par Paizo. L’univers, les personnages et les histoires de la Route sont originaux.',
    ),
    part(
      'Outils',
      'Phaser (moteur de jeu), Colyseus (parties en ligne), inkjs (dialogues), TypeScript et Vite : logiciels libres, licence MIT ou Apache 2.0. Hébergé par Render.',
    ),
    h('p', { class: 'cr-maker' }, 'Et merci à Grand-Mère.'),
  ];
}
