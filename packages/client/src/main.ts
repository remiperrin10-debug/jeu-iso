import { installTips } from './ui/tips.ts';
import { dailyDate } from '@jeu-iso/shared';
import Phaser from 'phaser';
import type { GameState, GhostConvoy, InitMessage, World } from '@jeu-iso/shared';
import {
  createInitialState,
  LAST_STAGE,
  createRoadState,
  ghostFrom,
  legOf,
  createSurvivalState,
  createWorld,
  parseTmj,
} from '@jeu-iso/shared';
import { MAP_FILES, START_MAP, START_SPAWN, colorCrew, setCustomColor } from './config.ts';
import { Lobby } from './lobby/lobby.ts';
import { api } from './net/api.ts';
import { connectPartie } from './net/online.ts';
import { OnlinePanel } from './net/onlinePanel.ts';
import { SoloSaver } from './net/soloSaver.ts';
import { BootScene } from './scenes/BootScene.ts';
import { CombatHud } from './scenes/CombatHud.ts';
import { UIScene } from './scenes/UIScene.ts';
import { WorldScene } from './scenes/WorldScene.ts';
import { intentCue, moodOf } from './audio/cues.ts';
import { sound } from './audio/engine.ts';
import type { RemoteLink } from './session.ts';
import { changeSettings, onSettings, settings } from './settings.ts';
import { Session } from './session.ts';
import { GameMenu } from './ui/gameMenu.ts';
import { GamePanels } from './ui/gamePanels.ts';
import { ReactionPrompt } from './ui/reactionPrompt.ts';
import { SavesPanel } from './ui/savesPanel.ts';
import { SpeedBar } from './ui/speedBar.ts';
import { HeroStrip } from './ui/heroStrip.ts';
import { ViewBar } from './ui/viewBar.ts';
import { SurvivalPanel } from './ui/survivalPanel.ts';
import { RoadPanel } from './ui/roadPanel.ts';
import { speakRoad } from './ui/words.ts';
// Après les autres feuilles de style : habillage des panneaux.
import './ui/skin.css';
import './ui/hud.css';
import { holdDice, rollsDie } from './ui/diceGate.ts';
import './ui/pages.css';
import './ui/talk.css';
import { TurnBanner } from './ui/turnBanner.ts';

installTips();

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

/**
 * Un champ de texte garde son clavier : Phaser écoute toute la fenêtre et retient les touches du jeu
 * (A, C, G, J, Z, Q, S, D, chiffres, espace…), même pendant qu'on écrit un nom. On arrête la touche
 * avant lui ; Échap passe, pour fermer les panneaux.
 */
function keepTypingInFields(): void {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || !(e.target instanceof HTMLElement)) return;
    if (e.target.closest('input, select, textarea')) e.stopPropagation();
  });
}

/** Bruits de l'interface : actions sans événement (achat, chantier…) ; son coupé ou remis. */
function wireSounds(session: Session, game: Phaser.Game): void {
  // Des préparatifs à la partie ; les combats, eux, changent la musique au bon moment de la scène.
  const quiet = (s: GameState): void => {
    const mood = moodOf(s);
    if (mood === 'menu' || (mood === 'calme' && sound.current === 'menu')) sound.setMood(mood);
  };
  sound.setMood(moodOf(session.state));
  session.subscribe(quiet);
  session.onAct = (intent) => {
    // Les tours de l'ordinateur ont leurs propres bruits (WorldScene).
    if ('creatureId' in intent && !session.canControl(intent.creatureId)) return;
    const cue = intentCue(intent);
    if (cue) sound.play(cue.sound, cue);
  };
  let was = settings().mute;
  onSettings(({ mute }) => {
    if (mute !== was)
      game.events.emit('toast', mute ? 'Son coupé (M : remettre)' : 'Son remis', 'info');
    was = mute;
  });
}

window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.key.toLowerCase() !== 'm') return;
  if (e.target instanceof HTMLElement && e.target.closest('input, select, textarea')) return;
  changeSettings({ mute: !settings().mute });
});

/** Un petit bruit sec sous chaque bouton HTML. */
document.addEventListener(
  'click',
  (e) => {
    const b = e.target instanceof Element ? e.target.closest('button, summary, .bag-item') : null;
    if (b && !(b instanceof HTMLButtonElement && b.disabled)) sound.play('ui-clic');
  },
  { capture: true },
);

/** Lot 6 : partie gardée sur le serveur (solo avec son sauvegardeur, ou en ligne). */
interface SavedPartie {
  code: string;
  saver: SoloSaver | null;
}

function startGame(session: Session, saved: SavedPartie | null = null): void {
  if (session.state.road) {
    speakRoad();
    const paint = (s: GameState): void => {
      const hero = s.creatures.find((c) => c.id === s.survival?.heroId);
      setCustomColor(hero?.id ?? '', hero?.color);
      colorCrew(
        hero?.id,
        s.creatures.filter((c) => c.companion).map((c) => c.id),
      );
    };
    paint(session.state);
    session.subscribe(paint);
    // Avant tous les panneaux : un dé va rouler, ils attendront qu'il se pose.
    session.subscribe((s, events) => {
      if (events.some((e) => rollsDie(s, e))) holdDice(true);
    });
  }
  keepTypingInFields();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'jeu',
    backgroundColor: '#1b1f24',
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: window.innerWidth,
      height: window.innerHeight,
    },
    render: { antialias: true, roundPixels: false, mipmapFilter: 'LINEAR_MIPMAP_LINEAR' },
    disableContextMenu: true,
    // Un clic sur un panneau HTML ne traverse pas jusqu'à la carte ou à la barre d'initiative.
    input: { windowEvents: false },
    scene: [BootScene, WorldScene, UIScene, CombatHud],
  });
  game.registry.set('session', session);
  // Lot 8 : mémoire du brouillard de guerre, par partie (rien pour les essais sans sauvegarde).
  game.registry.set('fogKey', saved ? `jeuIso.brouillard.${saved.code}` : null);
  // Lot 5 : panneaux HTML (conversation, sac, fouille, journal).
  const panels = new GamePanels(session, game);
  game.registry.set('panels', panels);
  new GameMenu(session, {
    home: () => window.location.assign(window.location.pathname),
    saved: !!saved,
    ...(session.state.road
      ? { kept: 'La partie est gardée dans ce navigateur : vous la retrouverez en revenant.' }
      : {}),
  });
  new SpeedBar(session, game);
  new TurnBanner(game);
  new ViewBar(session, game);
  if (session.state.survival) new HeroStrip(session, game);
  // Lot 6 : réactions en direct et points de sauvegarde.
  new ReactionPrompt(session, game);
  // Lot 7 : mode survie : bandeau de la run, sans points de sauvegarde (pas de retour en arrière).
  if (session.state.road)
    new RoadPanel(session, game, {
      restart: () => {
        forgetRoad();
        window.location.reload();
      },
      home: () => window.location.assign(window.location.pathname),
    });
  else if (session.state.survival)
    new SurvivalPanel(session, game, {
      ...(saved?.saver
        ? {
            newRun: (same?: boolean) => void newSurvivalRun(!!session.state.survival?.daily, same),
          }
        : {}),
      // Étape 4 : place de la run au tableau des scores (après le dernier enregistrement).
      ...(saved?.saver
        ? {
            rank: async () => {
              const saver = saved.saver;
              if (saver) await saver.flush(false);
              const r = await api<{ score: { rank: number; total: number } | null }>(
                `/api/parties/${saved.code}/score`,
              );
              return r.ok ? r.score : null;
            },
          }
        : {}),
      home: () => window.location.assign(window.location.pathname),
    });
  else if (saved) panels.addTool(new SavesPanel(session, game, saved.code, saved.saver).button);
  session.onNotice((message, kind) => game.events.emit('toast', message, kind));
  wireSounds(session, game);
  if (import.meta.env.DEV) window.jeuIso = game;
}

function showFatal(message: string): void {
  const p = document.createElement('pre');
  p.style.cssText = 'color:#ff8080;font:16px Arial,sans-serif;padding:20px;white-space:pre-wrap';
  p.textContent = `Erreur au chargement du jeu :\n${message}`;
  document.body.append(p);
}

sound.setMood('menu');
const worldPromise = loadWorld();
worldPromise.catch((e: unknown) => showFatal(e instanceof Error ? e.message : String(e)));

function playSolo(world: World): void {
  // Graine des dés : ?graine=1234 dans l'URL pour rejouer exactement une partie.
  const param = Number(new URLSearchParams(window.location.search).get('graine'));
  const seed =
    Number.isFinite(param) && param > 0
      ? Math.floor(param)
      : Math.floor(Math.random() * 1_000_000) + 1;
  startGame(
    new Session(
      world,
      createInitialState(world, START_MAP, START_SPAWN, { seed, askReactions: true }),
    ),
  );
}

/**
 * Lot 7 (étape 1) : essai des convocations : Fenn seul, au niveau 3, contre 4 gobelins de la
 * carte Extérieur. Hors ligne, sans sauvegarde.
 */
const ESSAI_GOBLINS = ['gobelin-1', 'gobelin-2', 'gobelin-3', 'gobelin-4'];
function playEssai(world: World): void {
  const seed = Math.floor(Math.random() * 1_000_000) + 1;
  const url = new URL(window.location.href);
  url.search = '?essai=magicien';
  window.history.replaceState(null, '', url.toString());
  document.title = 'Rogue Riders — essai du magicien niveau 3';
  startGame(
    new Session(
      world,
      createInitialState(world, START_MAP, START_SPAWN, {
        seed,
        askReactions: true,
        party: ['fenn-3'],
        enemies: (id) => !id.startsWith('gobelin-') || ESSAI_GOBLINS.includes(id),
      }),
    ),
  );
}

/** Lot 7 : nouvelle run de survie sur le compte, puis rechargement de la page sur elle. */
async function newSurvivalRun(daily: boolean, same = false): Promise<void> {
  const r = await api<{ code: string }>('/api/parties', {
    method: 'POST',
    body: { mode: 'survie', daily },
  });
  if (!r.ok) {
    window.alert(r.error);
    return;
  }
  window.location.assign(`${window.location.pathname}?partie=${r.code}${same ? '&meme=1' : ''}`);
}

/** Lot 7 : run de survie hors ligne, sans sauvegarde (?survie=essai) : pour les essais. */
function playSurvivalTrial(world: World): void {
  const seed = Math.floor(Math.random() * 1_000_000) + 1;
  const defi = new URLSearchParams(window.location.search).get('defi') !== null;
  document.title = 'Rogue Riders — survie (essai sans sauvegarde)';
  startGame(
    new Session(
      world,
      createSurvivalState(world, {
        seed,
        askReactions: true,
        setup: true,
        ...(defi ? { daily: dailyDate() } : {}),
      }),
    ),
  );
}

/** Rogue Riders : la poursuite en cours, gardée dans ce navigateur (pas de compte, pas de score). */
const ROAD_KEY = 'jeuIso.route';
/** Sourdine s'appelle Tropiqueur depuis janvier 2027 : une route commencée avec lui continue. */
const savedRoad = (): string | null =>
  localStorage.getItem(ROAD_KEY)?.replaceAll('"sourdine"', '"tropiqueur"') ?? null;
function forgetRoad(): void {
  try {
    localStorage.removeItem(ROAD_KEY);
  } catch {
    /* stockage indisponible */
  }
}

/** Rogue Riders : le convoi de la dernière défaite, boss du troisième acte. */
const GHOST_KEY = 'jeuIso.convoiPerdu';
function lostConvoy(): GhostConvoy | undefined {
  try {
    const g = JSON.parse(localStorage.getItem(GHOST_KEY) ?? 'null') as GhostConvoy | null;
    return g && Array.isArray(g.wagons) && Array.isArray(g.recruits) ? g : undefined;
  } catch {
    return undefined;
  }
}

/** « Ost, acte I, étape 3 » : la route qui attend, ou null. */
function roadInProgress(): string | null {
  try {
    const s = JSON.parse(savedRoad() ?? 'null') as GameState | null;
    const { road, survival } = s ?? {};
    if (!road || road.step === 'over' || !survival?.hero) return null;
    const { trip } = road;
    if (!trip) return survival.hero.name;
    return `${survival.hero.name}, acte ${'I'.repeat(trip.act ?? 1)}, étape ${legOf(trip)}`;
  } catch {
    return null;
  }
}

function playRoad(world: World): void {
  const url = new URL(window.location.href);
  // Essais : `&etape=2` joue les poursuites d'affilée, sans carte, à partir de la deuxième.
  const from = url.searchParams.get('etape');
  const stage = from === null ? undefined : Math.max(0, Math.min(LAST_STAGE, Number(from) - 1));
  url.search = '?route=midi';
  window.history.replaceState(null, '', url.toString());
  document.title = 'Rogue Riders';
  let state: GameState | null = null;
  try {
    const raw = stage !== undefined ? null : savedRoad();
    const saved = raw ? (JSON.parse(raw) as GameState) : null;
    if (saved?.road && saved.road.step !== 'over') state = saved;
  } catch {
    /* sauvegarde illisible : on recommence */
  }
  const ghost = lostConvoy();
  const seed = Math.floor(Math.random() * 1_000_000) + 1;
  const session = new Session(
    world,
    state ??
      createRoadState(world, {
        seed,
        askReactions: true,
        ...(stage === undefined ? {} : { stage }),
        ...(ghost ? { ghost } : {}),
      }),
  );
  session.subscribe((s) => {
    try {
      localStorage.setItem(ROAD_KEY, JSON.stringify(s));
      const lost = ghostFrom(s);
      if (lost) localStorage.setItem(GHOST_KEY, JSON.stringify(lost));
    } catch {
      /* stockage plein : la partie continue sans sauvegarde */
    }
  });
  startGame(session);
}

/** Lot 6 : partie solo gardée sur le compte, jouée dans ce navigateur. */
async function playSaved(code: string): Promise<void> {
  const world = await worldPromise;
  const r = await api<{ code: string; state: GameState; beforeCombat: GameState | null }>(
    `/api/parties/${code}/solo`,
    { timeoutMs: 60000 },
  );
  if (!r.ok) throw new Error(r.error);
  const session = new Session(world, { ...r.state, askReactions: true });
  session.loadSaved({ ...r.state, askReactions: true }, r.beforeCombat);
  const saver = new SoloSaver(session, r.code);
  const url = new URL(window.location.href);
  // « Même départ » : la demande reste jusqu'à la fiche, qui la consomme (SurvivalPanel).
  const same = url.searchParams.has('meme') ? '&meme=1' : '';
  url.search = `?partie=${r.code}${same}`;
  window.history.replaceState(null, '', url.toString());
  document.title = r.state.survival
    ? `Rogue Riders — survie ${r.code}`
    : `Rogue Riders — partie solo ${r.code}`;
  startGame(session, { code: r.code, saver });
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
  room.onMessage('info', (m: { message: string }) => session.notice(m.message, 'info'));
  const url = new URL(window.location.href);
  url.search = `?partie=${init.code}`;
  window.history.replaceState(null, '', url.toString());
  document.title = `Rogue Riders — partie ${init.code}`;
  new OnlinePanel(session, room, init.code);
  startGame(session, { code: init.code, saver: null });
}

const params = new URLSearchParams(window.location.search);
if (params.get('essai') === 'magicien') {
  void worldPromise.then(playEssai);
} else if (params.get('survie') === 'essai') {
  void worldPromise.then(playSurvivalTrial);
} else if (params.has('route')) {
  void worldPromise.then(playRoad);
} else if (params.has('solo') || params.has('graine')) {
  void worldPromise.then(playSolo);
} else {
  void new Lobby({
    playSolo: () => void worldPromise.then(playSolo),
    playEssai: () => void worldPromise.then(playEssai),
    playTrial: () => void worldPromise.then(playSurvivalTrial),
    playRoad: (fresh) => {
      if (fresh) forgetRoad();
      void worldPromise.then(playRoad);
    },
    road: roadInProgress,
    playOnline,
    playSaved,
  }).start();
}
