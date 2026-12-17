import Phaser from 'phaser';
import type { InitMessage, World } from '@jeu-iso/shared';
import { createInitialState, createWorld, parseTmj } from '@jeu-iso/shared';
import { MAP_FILES, START_MAP, START_SPAWN } from './config.ts';
import { Lobby } from './lobby/lobby.ts';
import { connectPartie } from './net/online.ts';
import { OnlinePanel } from './net/onlinePanel.ts';
import { BootScene } from './scenes/BootScene.ts';
import { CombatHud } from './scenes/CombatHud.ts';
import { UIScene } from './scenes/UIScene.ts';
import { WorldScene } from './scenes/WorldScene.ts';
import type { RemoteLink } from './session.ts';
import { Session } from './session.ts';
import { GamePanels } from './ui/gamePanels.ts';

declare global {
  interface Window {
    /** Accès au jeu depuis la console du navigateur, en mode développement seulement. */
    jeuIso?: Phaser.Game;
  }
}

/** Cartes Tiled lues une fois, avant Phaser : le même monde sert au jeu seul et en ligne. */
async function loadWorld(): Promise<World> {
  const defs = await Promise.all(
    MAP_FILES.map(async (id) => {
      const r = await fetch(`maps/${id}.tmj`);
      if (!r.ok) throw new Error(`Carte ${id} introuvable (${r.status}).`);
      return parseTmj(await r.json());
    }),
  );
  return createWorld(defs);
}

function startGame(session: Session): void {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'jeu',
    backgroundColor: '#1b1f24',
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: window.innerWidth,
      height: window.innerHeight,
    },
    render: { antialias: true, roundPixels: false },
    disableContextMenu: true,
    scene: [BootScene, WorldScene, UIScene, CombatHud],
  });
  game.registry.set('session', session);
  // Lot 5 : panneaux HTML (conversation, sac, fouille, journal).
  game.registry.set('panels', new GamePanels(session, game));
  session.onNotice((message, kind) => game.events.emit('toast', message, kind));
  if (import.meta.env.DEV) window.jeuIso = game;
}

function showFatal(message: string): void {
  const p = document.createElement('pre');
  p.style.cssText = 'color:#ff8080;font:16px Arial,sans-serif;padding:20px;white-space:pre-wrap';
  p.textContent = `Erreur au chargement du jeu :\n${message}`;
  document.body.append(p);
}

const worldPromise = loadWorld();
worldPromise.catch((e: unknown) => showFatal(e instanceof Error ? e.message : String(e)));

function playSolo(world: World): void {
  // Graine des dés : ?graine=1234 dans l'URL pour rejouer exactement une partie.
  const param = Number(new URLSearchParams(window.location.search).get('graine'));
  const seed =
    Number.isFinite(param) && param > 0
      ? Math.floor(param)
      : Math.floor(Math.random() * 1_000_000) + 1;
  startGame(new Session(world, createInitialState(world, START_MAP, START_SPAWN, { seed })));
}

async function playOnline(code: string): Promise<void> {
  const world = await worldPromise;
  const { room, init } = await connectPartie(code);
  // Tout est branché dans la foulée : aucun message du serveur ne peut arriver entre-temps.
  const link: RemoteLink = { me: init.me, send: (type, payload) => room.send(type, payload) };
  const session = Session.online(world, init, link);
  session.setMembers(init.online);
  room.onMessage('etat', (m: InitMessage) => session.receive(m));
  // Après une reconnexion, le serveur renvoie tout : on reconstruit l'affichage.
  room.onMessage('init', (m: InitMessage) => {
    session.receive({ ...m, events: [], reset: true, by: null });
    session.setMembers(m.online);
  });
  room.onMessage('membres', (m: { online: InitMessage['online'] }) => session.setMembers(m.online));
  room.onMessage('refus', (m: { message: string }) => session.notice(m.message, 'error'));
  const url = new URL(window.location.href);
  url.search = `?partie=${init.code}`;
  window.history.replaceState(null, '', url.toString());
  document.title = `Jeu iso — partie ${init.code}`;
  new OnlinePanel(session, room, init.code);
  startGame(session);
}

const params = new URLSearchParams(window.location.search);
if (params.has('solo') || params.has('graine')) {
  void worldPromise.then(playSolo);
} else {
  void new Lobby({
    playSolo: () => void worldPromise.then(playSolo),
    playOnline,
  }).start();
}
