/**
 * Écrans d'accueil, repris d'Epic Table : connexion / création de compte, accueil avec
 * « Nouvelle partie », « Rejoindre » par code, « Mes parties », mot de passe, administration.
 * Le jeu hors ligne reste accessible sans compte ni serveur.
 */
import { paintedHead, paintPanel } from '../ui/menuFrame.ts';
import type { Emblem } from '../ui/menuFrame.ts';
import type { RoadScore } from '@jeu-iso/shared';
import { SURVIVAL_MAPS, dailyChallenge, dailyDate, pactById, waveLabel } from '@jeu-iso/shared';
import './lobby.css';
import type { PublicUser } from '../net/api.ts';
import { api, copyText, getToken, inviteLink, setToken } from '../net/api.ts';
import { SoloPartieError } from '../net/online.ts';
import { changeSettings, onSettings, settings } from '../settings.ts';
import { credits, soundSettings } from '../ui/soundPanel.ts';
import { speedRow, viewRows } from '../ui/settingRows.ts';
import { profilePage } from '../ui/profilePage.ts';
import { rulesPage } from '../ui/rulesPage.ts';
import { fetchRecord } from '../ui/unlocks.ts';
import { FULL_MENU } from '../vitrine.ts';
import { Title } from './title.ts';

export interface LobbyHooks {
  /** Lance le jeu seul, hors ligne. */
  playSolo(): void;
  /** Rejoint une partie en ligne ; lève une erreur lisible si c'est impossible. */
  playOnline(code: string): Promise<void>;
  /** Lot 6 : reprend une partie solo gardée sur le compte. */
  playSaved(code: string): Promise<void>;
  /** Run de survie sans compte ni sauvegarde. */
  playTrial(): void;
  /** Rogue Riders : avec ou sans compte, gardé dans ce navigateur. `fresh` : on repart de zéro. */
  playRoad(fresh: boolean): void;
  /** La route en cours, en quelques mots ; null s'il n'y en a pas. */
  road(): string | null;
  /** Lot 7 : essai du magicien de niveau 3 et des convocations (hors ligne). */
  playEssai(): void;
}

/** Une ligne du classement de Rogue Riders. */
type RoadLine = RoadScore & { rank: number; pseudo: string; mine: boolean };

/** Lot 7, étape 4 : une ligne du tableau des meilleurs scores. */
interface ScoreLine {
  /** Palier Challenger (0 hors du mode). */
  tier?: number;
  rank: number;
  pseudo: string;
  wave: number;
  won: boolean;
  /** La vague 20 repoussée. */
  triumph?: boolean;
  reason: string | null;
  kills: number;
  xp: number;
  /** Carte de survie de la run. */
  map?: string;
  mine: boolean;
}

interface PartieSummary {
  code: string;
  mode: 'multi' | 'solo' | 'survie';
  /** Lot 7 : où en est la run du mode survie. */
  survival?: {
    wave: number;
    phase: 'setup' | 'prep' | 'fight' | 'won' | 'lost';
    kills: number;
    xp: number;
    hero?: { name: string; level: number } | null;
    challenger?: boolean;
  } | null;
  at: string;
  mine: boolean;
  players: string[];
  online: string[];
  map: string;
  combat: { round: number; outcome: 'defeat' | null } | null;
  myCharacters: string[];
  free: number;
}

interface AdminUser {
  id: number;
  pseudo: string;
  admin: boolean;
  created: string;
  seen: string;
}

type Attrs = Record<string, string | boolean | ((e: Event) => void) | undefined>;
type Child = Node | string | null | undefined | false;

/** Petit constructeur d'éléments : le texte des joueurs passe toujours par textContent. */
function h(tag: string, attrs: Attrs = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, ''), v);
    else if (v === true) el.setAttribute(k, '');
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v);
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

const MAP_NAMES: Record<string, string> = {
  exterieur: 'Extérieur',
  interieur: 'Maison',
  fortin: 'Fortin',
  village: 'Village',
  ponts: 'Ponts',
  crypte: 'Crypte',
  escalier: 'Escalier',
};

/** « Victoire : 10 vagues », « Victoire, puis vague 14 », « Vague 6 — … ». */
function resultOf(s: ScoreLine): HTMLElement {
  if (s.won)
    return h(
      'b',
      { class: 'won' },
      s.triumph
        ? `Triomphe : 20 vagues${s.wave > 20 ? `, puis vague ${s.wave}` : ''}`
        : s.wave > 10
          ? `Victoire, puis vague ${s.wave}`
          : 'Victoire : 10 vagues',
    );
  return h('span', {}, h('b', {}, `Vague ${s.wave}`), s.reason ? ` — ${s.reason}` : '');
}

function cleanCode(s: string): string {
  return s
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 4);
}

function when(iso: string): string {
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86400e3);
  const hm = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (days <= 0 && new Date().getDate() === d.getDate()) return `aujourd’hui à ${hm}`;
  if (days <= 1) return `hier à ${hm}`;
  return `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
}

/** Les écrans de l'accueil. Classement, survie et compte attendent le serveur. */
type Page =
  'title' | 'fresh' | 'survival' | 'ranking' | 'account' | 'settings' | 'credits' | 'rules';

const EMBLEMS: Readonly<Record<Page, Emblem>> = {
  title: 'compte',
  fresh: 'carte',
  survival: 'riders',
  ranking: 'classement',
  account: 'compte',
  settings: 'reglages',
  credits: 'classement',
  rules: 'carte',
};

export class Lobby {
  private readonly hooks: LobbyHooks;
  private readonly root: HTMLElement;
  private readonly card: HTMLElement;
  /** Bandeau peint des pages, au-dessus de la fiche. */
  private readonly banner = h('div', { class: 'acc-banner' });
  private user: PublicUser | null = null;
  private base: 'postgres' | 'memoire' = 'postgres';
  private mode: 'login' | 'register' = 'login';
  private refreshTimer = 0;
  private urlCode: string;
  private page: Page = 'title';
  private net: 'waiting' | 'offline' | 'ready' = 'waiting';
  private netError = '';
  private readonly title = new Title();
  private readonly mute: HTMLElement;
  /** Sous les six plaques, à côté du son. */
  private readonly rules = h(
    'button',
    { class: 'acc-sound', type: 'button', onclick: () => this.open('rules') },
    'Règles de Pathfinder',
  );

  constructor(hooks: LobbyHooks) {
    this.hooks = hooks;
    this.urlCode = cleanCode(new URLSearchParams(window.location.search).get('partie') ?? '');
    this.card = h('div', { class: 'acc-card narrow' });
    const mute = h('button', {
      type: 'button',
      class: 'acc-sound',
      title: 'Touche M ; volumes dans les réglages de la partie',
      onclick: () => changeSettings({ mute: !settings().mute }),
    });
    const label = (): void => {
      mute.textContent = settings().mute ? '♪ Remettre le son' : '♪ Couper le son';
    };
    label();
    onSettings(label);
    this.mute = mute;
    this.root = h(
      'div',
      { class: 'acc', id: 'accueil' },
      this.title.el,
      this.banner,
      this.card,
      mute,
    );
    document.body.append(this.root);
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || this.root.classList.contains('hidden') || this.page === 'title')
        return;
      this.open('title');
    });
    // Un choix de réglage redessine la page ; les volumes se règlent sur place.
    let seen = settings();
    onSettings((s) => {
      const same =
        s.speed === seen.speed &&
        s.tactical === seen.tactical &&
        s.edge === seen.edge &&
        s.dice === seen.dice &&
        s.help === seen.help;
      seen = s;
      if (!same && this.page === 'settings' && !this.root.classList.contains('hidden'))
        this.showSettings();
    });
  }

  // ------------------------------------------------------------------ page d'accueil

  /** Change d'écran ; ceux qui demandent le serveur ou un compte le disent d'abord. */
  private open(page: Page): void {
    this.page = page;
    if (page === 'title') return this.showTitle();
    if (page === 'settings') return this.showSettings();
    if (page === 'credits') return this.showText('Crédits', h('div', {}, ...credits()));
    if (page === 'rules') return this.showText('Règles', rulesPage());
    if (page === 'account' && this.accountTab === 'profil') return this.showProfile();
    if (this.net === 'waiting') return this.showWaiting();
    if (this.net === 'offline') return this.showOffline(this.netError);
    if (!this.user)
      return this.showAuth(
        page === 'ranking' ? 'Connecte-toi pour voir le classement et y entrer.' : '',
      );
    if (page === 'survival') this.renderHome();
    else if (page === 'ranking') this.showRanking();
    else this.showAccount();
  }

  private showTitle(): void {
    window.clearInterval(this.refreshTimer);
    this.root.classList.add('at-title');
    paintPanel(this.root, null);
    this.title.foot.append(this.rules, this.mute);
    const road = this.hooks.road();
    const start = (fresh: boolean) => () => {
      this.hide();
      this.hooks.playRoad(fresh);
    };
    this.title.show(
      [
        { label: 'Nouvelle route', pick: road ? () => this.askFresh(road) : start(true) },
        {
          label: 'Continuer',
          ...(road ? { sub: road } : { off: 'Aucune route en cours dans ce navigateur' }),
          pick: start(false),
        },
        { label: 'Classement', pick: () => this.open('ranking') },
        { label: 'Compte', pick: () => this.open('account') },
        { label: 'Réglages', pick: () => this.open('settings') },
        { label: 'Crédits', pick: () => this.open('credits') },
      ],
      this.net === 'waiting'
        ? 'Connexion au serveur…'
        : this.net === 'offline'
          ? 'Hors ligne : la Route se joue quand même'
          : this.user
            ? `Connecté : ${this.user.pseudo}`
            : 'Sans compte : la Route reste dans ce navigateur',
    );
  }

  /** Une route est en cours : la nouvelle l'effacerait. */
  private askFresh(road: string): void {
    this.page = 'fresh';
    this.render(
      true,
      ...this.head('Nouvelle route'),
      h('p', {}, 'Une route est déjà en cours : ', h('b', {}, road), '.'),
      h('p', { class: 'warn' }, 'En commencer une autre l’efface, sans la mettre au classement.'),
      h(
        'div',
        { class: 'acc-foot' },
        h(
          'button',
          {
            class: 'btn primary',
            type: 'button',
            onclick: () => {
              this.hide();
              this.hooks.playRoad(false);
            },
          },
          'Continuer celle-ci',
        ),
        h(
          'button',
          {
            class: 'btn danger',
            type: 'button',
            onclick: () => {
              this.hide();
              this.hooks.playRoad(true);
            },
          },
          'L’effacer et repartir',
        ),
        this.backButton(),
      ),
    );
  }

  private backButton(): HTMLElement {
    return h(
      'button',
      { class: 'btn', type: 'button', onclick: () => this.open('title') },
      'Retour à l’accueil',
    );
  }

  private showSettings(): void {
    this.page = 'settings';
    this.render(
      false,
      ...this.head('Réglages'),
      soundSettings(),
      speedRow(),
      ...viewRows(),
      h('div', { class: 'acc-foot' }, this.backButton()),
    );
  }

  /** Une page à lire : règles ou crédits. */
  private showText(title: string, body: HTMLElement): void {
    this.render(
      false,
      ...this.head(title),
      body,
      h('div', { class: 'acc-foot' }, this.backButton()),
    );
  }

  /** Compte : la connexion, le profil, et l'administration pour qui y a droit. */
  private accountTab: 'connexion' | 'profil' | 'admin' = 'connexion';
  private accountTabs(): HTMLElement | null {
    if (this.page !== 'account') return null;
    const one = (id: typeof this.accountTab, label: string): HTMLElement =>
      h(
        'button',
        {
          type: 'button',
          class: this.accountTab === id ? 'on' : '',
          onclick: () => {
            this.accountTab = id;
            if (id === 'admin') void this.showAdmin();
            else this.open('account');
          },
        },
        label,
      );
    return h(
      'div',
      { class: 'acc-tabs acc-pages' },
      one('connexion', this.user ? 'Mon compte' : 'Connexion'),
      one('profil', 'Profil'),
      this.user?.admin ? one('admin', 'Administration') : null,
    );
  }
  private showProfile(): void {
    const draw = (): void =>
      this.render(
        false,
        ...this.head('Compte'),
        this.accountTabs(),
        profilePage(),
        h('div', { class: 'acc-foot' }, this.backButton()),
      );
    draw();
    // Ce que ce compte a ouvert sur un autre appareil.
    if (this.user)
      void fetchRecord().then(() => {
        if (this.page === 'account' && this.accountTab === 'profil') draw();
      });
  }

  private showRanking(): void {
    this.roadScores = h('div', { class: 'acc-daily-scores' });
    this.scoresBox = h('div', { class: 'acc-scores' });
    this.render(
      false,
      ...this.head('Classement'),
      h('div', { class: 'acc-box' }, h('h2', {}, 'La Route'), this.roadScores),
      FULL_MENU ? this.scoresBox : null,
      h('div', { class: 'acc-foot' }, this.backButton()),
    );
    void this.refreshRoad();
    if (FULL_MENU) void this.refreshScores();
  }

  private showAccount(): void {
    const user = this.user;
    if (!user) return this.showAuth();
    this.homeMsg = h('p', { class: 'msg' });
    const act = (label: string, pick: () => void): HTMLElement =>
      h('button', { class: 'btn', type: 'button', onclick: pick }, label);
    this.render(
      true,
      ...this.head('Compte'),
      this.accountTabs(),
      h(
        'p',
        {},
        'Connecté : ',
        h('b', {}, user.pseudo),
        ' ',
        user.admin ? h('span', { class: 'tag' }, 'admin') : null,
      ),
      this.homeMsg,
      h(
        'div',
        { class: 'acc-foot' },
        act('Changer de mot de passe', () => this.showPassword()),
        act('Se déconnecter', () => void this.logout()),
        this.backButton(),
      ),
    );
  }

  /** Le serveur gratuit dort quand personne ne joue. */
  private showWaiting(): void {
    this.render(
      true,
      ...this.head(),
      h('p', {}, h('span', { class: 'acc-spinner' }), 'Connexion au serveur…'),
      h(
        'p',
        { class: 'hint' },
        'Le serveur gratuit se met en veille quand personne ne joue : il peut mettre jusqu’à une minute à se réveiller.',
      ),
      h('div', { class: 'acc-foot' }, this.backButton()),
    );
  }

  hide(): void {
    window.clearInterval(this.refreshTimer);
    this.root.classList.add('hidden');
  }

  /** Pose le bandeau de la page : son nom, ou celui du jeu. */
  private head(page = ''): HTMLElement[] {
    this.banner.replaceChildren(
      page
        ? paintedHead(EMBLEMS[this.page], page)
        : paintedHead(
            EMBLEMS[this.page],
            'Rogue Riders',
            'Tactique au tour par tour · règles Pathfinder 2e',
          ),
    );
    return [];
  }

  private render(narrow: boolean, ...nodes: Child[]): void {
    window.clearInterval(this.refreshTimer);
    this.root.classList.remove('at-title');
    paintPanel(this.root, 'cabine');
    this.root.append(this.mute);
    this.card.scrollTop = 0;
    this.card.className = narrow ? 'acc-card narrow' : 'acc-card';
    this.card.replaceChildren(...nodes.filter((n): n is Node | string => !!n));
  }

  private soloButton(cls = 'btn', label = 'Jouer seul hors ligne'): HTMLElement {
    return h(
      'button',
      {
        class: cls,
        type: 'button',
        title: FULL_MENU
          ? 'Sans compte ni serveur ; la partie n’est pas sauvegardée'
          : 'Une run de survie sans compte ni serveur ; elle n’est pas sauvegardée',
        onclick: () => this.startSolo(),
      },
      FULL_MENU ? label : 'Jouer sans compte',
    );
  }

  private startSolo(): void {
    this.hide();
    if (FULL_MENU) this.hooks.playSolo();
    else this.hooks.playTrial();
  }

  // ------------------------------------------------------------------ démarrage

  async start(): Promise<void> {
    this.net = 'waiting';
    // Lien d'invitation : on attend le serveur, puis on rejoint. Sinon, l'accueil tout de suite.
    if (this.urlCode) this.showWaiting();
    else this.open(this.page);
    const info = await api<{ base: 'postgres' | 'memoire' }>('/api/info', { timeoutMs: 75000 });
    if (!info.ok) return this.settle('offline', info.error);
    this.base = info.base;
    if (getToken()) {
      const me = await api<{ user: PublicUser }>('/api/auth/moi');
      if (me.ok) this.user = me.user;
      else if (me.offline) return this.settle('offline', me.error);
      else if (me.needAuth) setToken(null);
    }
    this.settle('ready');
  }

  /** Le serveur a répondu (ou pas) : l'écran ouvert entre-temps se complète. */
  private settle(net: 'offline' | 'ready', error = ''): void {
    this.net = net;
    this.netError = error;
    if (this.root.classList.contains('hidden')) return;
    if (this.urlCode) {
      if (net === 'offline') return this.showOffline(error);
      if (this.user) return void this.enter(this.user, true);
      return this.showAuth();
    }
    // Ces deux écrans ne dépendent pas du serveur : on n'y touche pas.
    if (this.page !== 'settings' && this.page !== 'fresh') this.open(this.page);
  }

  private showOffline(error: string): void {
    this.render(
      true,
      ...this.head(),
      h('h2', {}, 'Jeu en ligne indisponible'),
      h('p', {}, error),
      h(
        'p',
        { class: 'hint' },
        'Le serveur est injoignable (pas de connexion, ou jeu ouvert depuis une adresse sans serveur). Tu peux réessayer ou jouer seul hors ligne.',
      ),
      h(
        'div',
        { class: 'acc-foot' },
        h(
          'button',
          { class: 'btn', type: 'button', onclick: () => void this.start() },
          'Réessayer',
        ),
        this.soloButton('btn primary'),
        this.backButton(),
      ),
    );
  }

  // ------------------------------------------------------------------ connexion

  private showAuth(message = ''): void {
    const pseudo = h('input', {
      name: 'username',
      maxlength: '20',
      autocomplete: 'username',
      autocapitalize: 'off',
      spellcheck: 'false',
    }) as HTMLInputElement;
    const pass = h('input', {
      type: 'password',
      name: 'password',
      maxlength: '128',
      autocomplete: 'current-password',
    }) as HTMLInputElement;
    const pass2 = h('input', {
      type: 'password',
      maxlength: '128',
      autocomplete: 'new-password',
    }) as HTMLInputElement;
    const pass2Row = h(
      'label',
      { class: 'field hidden' },
      h('span', {}, 'Confirme le mot de passe'),
      pass2,
    );
    const show = h('input', { type: 'checkbox' }) as HTMLInputElement;
    const go = h(
      'button',
      { class: 'btn primary big', type: 'submit' },
      'Se connecter',
    ) as HTMLButtonElement;
    const msg = h('p', { class: 'msg' });
    const tabLogin = h('button', { type: 'button', class: 'on' }, 'J’ai un compte');
    const tabReg = h('button', { type: 'button' }, 'Créer un compte');
    const setMode = (m: 'login' | 'register'): void => {
      this.mode = m;
      tabLogin.classList.toggle('on', m === 'login');
      tabReg.classList.toggle('on', m === 'register');
      pass2Row.classList.toggle('hidden', m === 'login');
      go.textContent = m === 'login' ? 'Se connecter' : 'Créer mon compte';
      pass.setAttribute('autocomplete', m === 'login' ? 'current-password' : 'new-password');
      msg.textContent = '';
    };
    tabLogin.addEventListener('click', () => setMode('login'));
    tabReg.addEventListener('click', () => setMode('register'));
    show.addEventListener('change', () => {
      pass.type = show.checked ? 'text' : 'password';
      pass2.type = show.checked ? 'text' : 'password';
    });
    const form = h(
      'form',
      { autocomplete: 'on' },
      h('label', { class: 'field' }, h('span', {}, 'Pseudo'), pseudo),
      h('label', { class: 'field' }, h('span', {}, 'Mot de passe'), pass),
      pass2Row,
      h('label', { class: 'check' }, show, 'Afficher le mot de passe'),
      go,
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void (async () => {
        const p = pseudo.value.trim();
        if (!p || !pass.value) {
          msg.textContent = 'Remplis le pseudo et le mot de passe.';
          return;
        }
        if (this.mode === 'register') {
          if (p.length < 2 || p.length > 20) {
            msg.textContent = 'Le pseudo fait de 2 à 20 caractères.';
            return;
          }
          if (pass.value.length < 6) {
            msg.textContent = 'Le mot de passe fait au moins 6 caractères.';
            return;
          }
          if (pass.value !== pass2.value) {
            msg.textContent = 'Les deux mots de passe ne sont pas identiques.';
            return;
          }
        }
        go.disabled = true;
        msg.textContent = '…';
        const r = await api<{ user: PublicUser; token: string }>(
          this.mode === 'login' ? '/api/auth/connexion' : '/api/auth/inscription',
          { method: 'POST', body: { pseudo: p, password: pass.value } },
        );
        go.disabled = false;
        if (!r.ok) {
          msg.textContent = r.error;
          return;
        }
        setToken(r.token);
        void this.enter(r.user, true);
      })();
    });
    this.render(
      true,
      ...this.head('Compte'),
      this.accountTabs(),
      message ? h('p', { class: 'warn' }, message) : null,
      this.urlCode
        ? h('p', { class: 'warn' }, `Connecte-toi pour rejoindre la partie ${this.urlCode}.`)
        : null,
      h('div', { class: 'acc-tabs' }, tabLogin, tabReg),
      form,
      msg,
      h(
        'p',
        { class: 'hint' },
        'Mot de passe oublié ? Demande à l’administrateur (le tout premier compte créé) de le réinitialiser.',
      ),
      h(
        'div',
        { class: 'acc-foot' },
        this.page === 'survival' ? this.soloButton() : null,
        this.backButton(),
      ),
    );
    window.setTimeout(() => pseudo.focus(), 30);
  }

  private async logout(): Promise<void> {
    if (!window.confirm('Se déconnecter de ce compte sur cet appareil ?')) return;
    await api('/api/auth/deconnexion', { method: 'POST' });
    setToken(null);
    this.user = null;
    this.page = 'account';
    this.showAuth('Tu es déconnecté.');
  }

  // ------------------------------------------------------------------ accueil

  private async enter(user: PublicUser, autoJoin: boolean): Promise<void> {
    this.user = user;
    if (autoJoin && this.urlCode) {
      const code = this.urlCode;
      this.urlCode = '';
      this.renderHome();
      // Lot 6 : lien vers une de ses parties solo : on la reprend directement.
      const mine = await api<{ parties: PartieSummary[] }>('/api/parties');
      if (mine.ok && mine.parties.some((p) => p.code === code && p.mode === 'solo'))
        return this.resume(code);
      await this.join(code);
      return;
    }
    // Connecté depuis « Compte » : retour à l'accueil ; sinon, à l'écran demandé.
    this.open(this.page === 'account' ? 'title' : this.page);
  }

  private homeMsg: HTMLElement | null = null;
  private gamesBox: HTMLElement | null = null;
  /** Tableau des scores affiché. */
  private scoresOf: 'normal' | 'challenger' = FULL_MENU ? 'normal' : 'challenger';
  /** Anciennes parties (campagne, à plusieurs) : montrées sur demande. */
  private oldGames = FULL_MENU;
  private scoresBox: HTMLElement | null = null;
  private dailyScores: HTMLElement | null = null;

  private say(text: string, ok = false): void {
    if (!this.homeMsg) return;
    this.homeMsg.textContent = text;
    this.homeMsg.classList.toggle('ok', ok);
  }

  private renderHome(): void {
    const user = this.user;
    if (!user) return this.showAuth();
    this.page = 'survival';
    const code = h('input', {
      class: 'code-input',
      maxlength: '4',
      placeholder: 'ABCD',
      autocomplete: 'off',
      autocapitalize: 'characters',
      spellcheck: 'false',
    }) as HTMLInputElement;
    code.addEventListener('input', () => {
      code.value = cleanCode(code.value);
    });
    code.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void this.join(code.value);
    });
    const create = h(
      'button',
      { class: 'btn primary big', type: 'button', onclick: () => void this.create('multi') },
      'Partie en ligne',
    );
    const createSolo = h(
      'button',
      {
        class: 'btn big',
        type: 'button',
        title: 'Tu mènes les 6 héros ; la partie est sauvegardée sur ton compte',
        onclick: () => void this.create('solo'),
      },
      'Partie solo',
    );
    this.homeMsg = h('p', { class: 'msg' });
    this.gamesBox = h('div', { class: 'acc-games' });
    this.scoresBox = h('div', { class: 'acc-scores' });
    this.render(
      false,
      ...this.head('Survie'),
      h(
        'div',
        { class: 'acc-bar' },
        h(
          'span',
          { class: 'me' },
          user.pseudo,
          user.admin ? h('span', { class: 'tag' }, 'admin') : null,
        ),
        h(
          'button',
          { class: 'btn sm', type: 'button', onclick: () => this.open('title') },
          'Retour à l’accueil',
        ),
      ),
      this.base === 'memoire'
        ? h(
            'p',
            { class: 'warn' },
            'Serveur sans base de données : comptes et parties seront effacés au prochain redémarrage du serveur.',
          )
        : null,
      h(
        'div',
        { class: 'acc-cols' },
        FULL_MENU &&
          h(
            'div',
            { class: 'acc-box' },
            h('h2', {}, 'Nouvelle partie'),
            h(
              'p',
              { class: 'hint' },
              'En ligne : jusqu’à 6 joueurs, chacun prend les héros libres qu’il veut. Solo : toi seul avec les 6 héros. Les deux sont sauvegardées sur le serveur.',
            ),
            h('div', { class: 'acc-two' }, create, createSolo),
          ),
        FULL_MENU &&
          h(
            'div',
            { class: 'acc-box' },
            h('h2', {}, 'Rejoindre'),
            h('label', { class: 'field' }, h('span', {}, 'Code de la partie'), code),
            h(
              'button',
              {
                class: 'btn primary big',
                type: 'button',
                onclick: () => void this.join(code.value),
              },
              'Rejoindre',
            ),
          ),
        h(
          'div',
          { class: 'acc-box acc-survie' },
          h('h2', {}, 'Survie'),
          h(
            'p',
            { class: 'hint' },
            'Choisis ton héros, puis ta carte (cinq, dont une pour débuter). Fortifie-la et tiens contre 10 vagues d’ennemis de plus en plus forts, avec un boss à la 5e et à la 10e. Presque rien ne soigne et la mort est définitive. Chaque victoire ouvre un autre héros et un palier plus dur. Sauvegarde automatique, sans retour en arrière.',
          ),
          h(
            'button',
            {
              class: 'btn primary big',
              type: 'button',
              onclick: () => void this.create('survie'),
            },
            'Nouvelle run',
          ),
        ),
        this.dailyBox(),
      ),
      this.homeMsg,
      this.gamesBox,
      this.scoresBox,
      h(
        'div',
        { class: 'acc-foot' },
        h(
          'span',
          { class: 'hint' },
          `${FULL_MENU ? 'Parties' : 'Runs'} sauvegardées sur le serveur · supprimées après 30 jours sans jouer`,
        ),
        this.soloButton('btn', 'Essai sans sauvegarde'),
        FULL_MENU &&
          h(
            'button',
            {
              class: 'btn',
              type: 'button',
              title: 'Fenn seul au niveau 3, avec ses sorts de convocation, contre 4 gobelins',
              onclick: () => {
                this.hide();
                this.hooks.playEssai();
              },
            },
            'Essai : magicien niveau 3',
          ),
      ),
    );
    void this.refreshGames();
    this.refreshTimer = window.setInterval(() => void this.refreshGames(), 10000);
  }

  /** Étape E : défi du jour (carte, réglages et pacte de la date), avec son classement. */
  private dailyBox(): HTMLElement {
    const d = dailyChallenge(dailyDate());
    const map = SURVIVAL_MAPS[d.mapId];
    const pact = pactById(d.pactId);
    const words = [
      map.name,
      map.outdoor ? (d.settings.light === 'day' ? 'de jour' : 'de nuit') : '',
      d.settings.fog ? 'brume' : '',
      d.settings.ruined ? 'défenses en ruine' : '',
    ].filter(Boolean);
    this.dailyScores = h('div', { class: 'acc-daily-scores' });
    return h(
      'div',
      { class: 'acc-box acc-survie acc-daily' },
      h('img', { src: `/images/cartes/${d.mapId}.webp`, alt: '' }),
      h(
        'div',
        {},
        h('h2', {}, 'Défi du jour'),
        h('p', {}, h('b', {}, words.join(', '))),
        pact ? h('p', { class: 'hint' }, `Pacte imposé, « ${pact.name} » : ${pact.curse}`) : null,
        h(
          'p',
          { class: 'hint' },
          'La même run pour tout le monde jusqu’à minuit : mêmes menaces, mêmes événements, même boss. Autant d’essais que tu veux, le meilleur compte.',
        ),
        h(
          'button',
          {
            class: 'btn primary big',
            type: 'button',
            onclick: () => void this.create('survie', true),
          },
          'Relever le défi',
        ),
        this.dailyScores,
      ),
    );
  }

  private async refreshDaily(): Promise<void> {
    const box = this.dailyScores;
    if (!box) return;
    const r = await api<{ scores: ScoreLine[] }>('/api/scores?defi=1&limit=10');
    if (!r.ok) return;
    box.replaceChildren(
      r.scores.length === 0
        ? h('p', { class: 'hint' }, 'Personne n’a encore fini le défi d’aujourd’hui.')
        : h(
            'table',
            { class: 'acc-score-table' },
            h(
              'tbody',
              {},
              ...r.scores.map((s) =>
                h(
                  'tr',
                  { class: s.mine ? 'mine' : '' },
                  h('td', { class: 'rank' }, `${s.rank}`),
                  h('td', {}, s.pseudo),
                  h('td', {}, resultOf(s)),
                  h('td', { class: 'num' }, `${s.xp} XP`),
                ),
              ),
            ),
          ),
    );
  }

  private roadScores: HTMLElement | null = null;

  /** Classement de la Route : la meilleure partie de chacun. */
  private async refreshRoad(): Promise<void> {
    const box = this.roadScores;
    if (!box) return;
    const r = await api<{ scores: RoadLine[] }>('/api/route');
    if (!r.ok) return;
    box.replaceChildren(
      r.scores.length === 0
        ? h('p', { class: 'hint' }, 'Personne n’est encore au classement.')
        : h(
            'table',
            { class: 'acc-score-table' },
            h(
              'tbody',
              {},
              ...r.scores
                .slice(0, 10)
                .map((x) =>
                  h(
                    'tr',
                    { class: x.mine ? 'mine' : '' },
                    h('td', { class: 'rank' }, `${x.rank}`),
                    h('td', {}, x.pseudo),
                    h('td', {}, x.hero),
                    h(
                      'td',
                      {},
                      `${x.degree ? `Degré ${x.degree} · ` : ''}${x.won ? (x.ending ?? 'au bout') : `acte ${'I'.repeat(x.act)}, étape ${x.leg}`}`,
                    ),
                    h('td', { class: 'num' }, `${x.chariots} char${x.chariots > 1 ? 's' : ''}`),
                  ),
                ),
            ),
          ),
    );
  }

  /** Lot 7, étape 4 : tableau des meilleurs scores du mode survie (tous les joueurs). */
  private async refreshScores(): Promise<void> {
    const box = this.scoresBox;
    if (!box) return;
    const challenger = this.scoresOf === 'challenger';
    const r = await api<{ scores: ScoreLine[] }>(
      `/api/scores?limit=20${challenger ? '&challenger=1' : ''}`,
    );
    if (!r.ok || challenger !== (this.scoresOf === 'challenger')) return;
    const tab = (id: 'normal' | 'challenger', label: string): HTMLElement =>
      h(
        'button',
        {
          class: `btn sm${this.scoresOf === id ? ' primary' : ''}`,
          type: 'button',
          onclick: () => {
            this.scoresOf = id;
            void this.refreshScores();
          },
        },
        label,
      );
    const title = h(
      'div',
      { class: 'acc-score-head' },
      h('h2', {}, this.page === 'ranking' ? 'La survie' : 'Meilleurs scores'),
      FULL_MENU && h('span', {}, tab('normal', 'Normal'), ' ', tab('challenger', 'Challenger')),
    );
    if (r.scores.length === 0) {
      box.replaceChildren(
        title,
        h(
          'p',
          { class: 'hint' },
          'Aucune run terminée pour l’instant : à toi d’ouvrir le tableau !',
        ),
      );
      return;
    }
    const plural = (n: number, w: string): string => `${n} ${w}${n > 1 ? 's' : ''}`;
    box.replaceChildren(
      title,
      h(
        'table',
        { class: 'acc-score-table' },
        h(
          'thead',
          {},
          h(
            'tr',
            {},
            h('th', {}, 'Rang'),
            h('th', {}, 'Joueur'),
            h('th', {}, 'Carte'),
            h('th', {}, 'Résultat'),
            h('th', { class: 'num' }, 'Ennemis'),
            h('th', { class: 'num' }, 'Score'),
          ),
        ),
        h(
          'tbody',
          {},
          ...r.scores.map((s) =>
            h(
              'tr',
              { class: s.mine ? 'mine' : '' },
              h('td', { class: 'rank' }, `${s.rank}`),
              h('td', {}, s.pseudo),
              h('td', {}, MAP_NAMES[s.map ?? 'fortin'] ?? s.map ?? ''),
              h('td', {}, s.tier ? `Palier ${s.tier} · ` : '', resultOf(s)),
              h('td', { class: 'num' }, plural(s.kills, 'ennemi')),
              h('td', { class: 'num' }, `${s.xp}`),
            ),
          ),
        ),
      ),
      h(
        'p',
        { class: 'hint' },
        'Classement : les victoires d’abord, par score (l’XP gagnée, multipliée par les malédictions) ; puis les défaites, par vague atteinte. Toutes cartes confondues. Les runs d’essai sans compte n’y entrent pas.',
      ),
    );
  }

  private async refreshGames(): Promise<void> {
    void this.refreshScores();
    void this.refreshDaily();
    const box = this.gamesBox;
    if (!box) return;
    const r = await api<{ parties: PartieSummary[] }>('/api/parties');
    if (!r.ok) {
      if (r.needAuth) {
        setToken(null);
        this.showAuth('Session expirée : reconnecte-toi.');
      }
      return;
    }
    const old = r.parties.filter((p) => p.mode !== 'survie');
    const shown = this.oldGames ? r.parties : r.parties.filter((p) => p.mode === 'survie');
    const more =
      !FULL_MENU && old.length > 0
        ? h(
            'button',
            {
              class: 'btn sm',
              type: 'button',
              onclick: () => {
                this.oldGames = !this.oldGames;
                void this.refreshGames();
              },
            },
            this.oldGames
              ? 'Masquer les anciennes parties'
              : `Voir ${old.length > 1 ? `mes ${old.length} anciennes parties` : 'mon ancienne partie'} (campagne)`,
          )
        : null;
    box.replaceChildren(
      ...[
        shown.length > 0 ? h('h2', {}, FULL_MENU ? 'Mes parties' : 'Mes runs') : null,
        shown.length > 0
          ? h('ul', {}, ...shown.map((p) => this.gameRow(p)))
          : h('p', { class: 'hint' }, 'Aucune run en cours pour l’instant.'),
        more,
      ].filter((n): n is HTMLElement => !!n),
    );
  }

  private gameRow(p: PartieSummary): HTMLElement {
    if (p.mode === 'solo' || p.mode === 'survie') return this.soloRow(p);
    const where = p.combat
      ? p.combat.outcome === 'defeat'
        ? 'Combat perdu'
        : `En combat (round ${p.combat.round})`
      : `Exploration · ${MAP_NAMES[p.map] ?? p.map}`;
    const others = p.players.filter((x) => x !== this.user?.pseudo);
    const online = p.online.length
      ? h('span', {}, h('span', { class: 'dot' }), `En ligne : ${p.online.join(', ')}`)
      : null;
    const heroes = p.myCharacters.length
      ? `Tes héros : ${p.myCharacters.join(', ')}`
      : 'Aucun héros pris par toi';
    const canDelete = this.user?.admin || others.length === 0;
    return h(
      'li',
      { class: 'acc-game' },
      h('span', { class: 'code' }, p.code),
      h(
        'div',
        { class: 'info' },
        h('b', {}, where),
        ` · ${when(p.at)}`,
        h('br'),
        others.length ? `Avec ${others.join(', ')}` : 'Seul pour l’instant',
        ` · ${heroes} · ${p.free} libre${p.free > 1 ? 's' : ''}`,
        online ? h('br') : null,
        online,
      ),
      h(
        'div',
        { class: 'acts' },
        h(
          'button',
          { class: 'btn sm primary', type: 'button', onclick: () => void this.join(p.code) },
          'Reprendre',
        ),
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            title: 'Copier le lien d’invitation',
            onclick: () =>
              void copyText(inviteLink(p.code)).then((ok) => {
                if (ok) this.say(`Lien de la partie ${p.code} copié.`, true);
              }),
          },
          'Lien',
        ),
        canDelete
          ? h(
              'button',
              {
                class: 'btn sm danger',
                type: 'button',
                onclick: () => void this.remove(p.code, others.length > 0),
              },
              'Supprimer',
            )
          : null,
      ),
    );
  }

  /** Lot 6 : partie solo (pas de lien d'invitation, pas d'autres joueurs) ; lot 7 : run de survie. */
  private soloRow(p: PartieSummary): HTMLElement {
    const run = p.mode === 'survie' ? p.survival : null;
    const where = run
      ? run.phase === 'lost'
        ? `Perdue à la vague ${run.wave}`
        : run.phase === 'won'
          ? `Gagnée : ${run.wave} vagues repoussées (la suite reste jouable)`
          : run.phase === 'fight'
            ? `${waveLabel(run.wave)} en cours`
            : run.phase === 'setup'
              ? 'Choix du héros'
              : run.wave === 0
                ? 'Avant la 1re vague'
                : `${waveLabel(run.wave)} repoussée`
      : p.combat
        ? p.combat.outcome === 'defeat'
          ? 'Combat perdu'
          : `En combat (round ${p.combat.round})`
        : `Exploration · ${MAP_NAMES[p.map] ?? p.map}`;
    return h(
      'li',
      { class: 'acc-game' },
      h('span', { class: 'code' }, p.code),
      h(
        'div',
        { class: 'info' },
        h(
          'span',
          { class: 'tag' },
          run ? (run.challenger && FULL_MENU ? 'Challenger' : 'Survie') : 'Solo',
        ),
        ' ',
        h('b', {}, where),
        ` · ${when(p.at)}`,
        h('br'),
        run
          ? `${run.hero ? `${run.hero.name}, niveau ${run.hero.level}` : run.phase === 'setup' ? 'Héros à choisir' : 'Fenn, magicien niveau 3'} · ${run.kills} ennemi${run.kills > 1 ? 's' : ''} vaincu${run.kills > 1 ? 's' : ''} · ${run.xp} XP`
          : 'Toi seul avec les 6 héros',
      ),
      h(
        'div',
        { class: 'acts' },
        h(
          'button',
          { class: 'btn sm primary', type: 'button', onclick: () => void this.resume(p.code) },
          'Reprendre',
        ),
        h(
          'button',
          {
            class: 'btn sm danger',
            type: 'button',
            onclick: () => void this.remove(p.code, false),
          },
          'Supprimer',
        ),
      ),
    );
  }

  private async create(mode: 'multi' | 'solo' | 'survie', daily = false): Promise<void> {
    this.say(mode === 'survie' ? 'Préparation de la carte…' : 'Création de la partie…', true);
    const r = await api<{ code: string }>('/api/parties', {
      method: 'POST',
      body: { mode, daily },
    });
    if (!r.ok) return this.say(r.error);
    if (mode !== 'multi') await this.resume(r.code);
    else await this.join(r.code);
  }

  /** Lot 6 : reprend une partie solo. */
  private async resume(code: string): Promise<void> {
    this.say(`Chargement de la partie ${code}…`, true);
    try {
      await this.hooks.playSaved(code);
      this.hide();
    } catch (e) {
      this.renderHome();
      this.say((e as Error).message || 'Impossible de charger la partie.');
    }
  }

  private async join(raw: string): Promise<void> {
    const code = cleanCode(raw);
    if (code.length !== 4) return this.say('Le code d’une partie fait 4 lettres.');
    this.say(`Connexion à la partie ${code}…`, true);
    try {
      await this.hooks.playOnline(code);
      this.hide();
    } catch (e) {
      // Lien vers une partie solo (la sienne) : on la reprend dans le navigateur.
      if (e instanceof SoloPartieError) return this.resume(code);
      this.renderHome();
      this.say((e as Error).message || 'Impossible de rejoindre la partie.');
    }
  }

  private async remove(code: string, withOthers: boolean): Promise<void> {
    const text = withOthers
      ? `Supprimer la partie ${code} pour tous ses joueurs ? C’est définitif.`
      : `Supprimer la partie ${code} ? C’est définitif.`;
    if (!window.confirm(text)) return;
    const r = await api(`/api/parties/${code}`, { method: 'DELETE' });
    if (!r.ok) return this.say(r.error);
    this.say(`Partie ${code} supprimée.`, true);
    void this.refreshGames();
  }

  // ------------------------------------------------------------------ mot de passe

  private showPassword(): void {
    const old = h('input', {
      type: 'password',
      autocomplete: 'current-password',
    }) as HTMLInputElement;
    const pw = h('input', { type: 'password', autocomplete: 'new-password' }) as HTMLInputElement;
    const pw2 = h('input', { type: 'password', autocomplete: 'new-password' }) as HTMLInputElement;
    const msg = h('p', { class: 'msg' });
    const go = h(
      'button',
      { class: 'btn primary big', type: 'submit' },
      'Changer le mot de passe',
    ) as HTMLButtonElement;
    const form = h(
      'form',
      {},
      h('label', { class: 'field' }, h('span', {}, 'Mot de passe actuel'), old),
      h(
        'label',
        { class: 'field' },
        h('span', {}, 'Nouveau mot de passe (6 caractères au moins)'),
        pw,
      ),
      h('label', { class: 'field' }, h('span', {}, 'Confirme le nouveau mot de passe'), pw2),
      go,
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void (async () => {
        if (pw.value !== pw2.value) {
          msg.textContent = 'Les deux mots de passe ne sont pas identiques.';
          return;
        }
        go.disabled = true;
        const r = await api('/api/auth/mot-de-passe', {
          method: 'POST',
          body: { old: old.value, new: pw.value },
        });
        go.disabled = false;
        if (!r.ok) {
          msg.textContent = r.error;
          return;
        }
        this.showAccount();
        this.say('Mot de passe changé. Tes autres appareils ont été déconnectés.', true);
      })();
    });
    this.render(
      true,
      ...this.head(),
      h('h2', {}, 'Changer de mot de passe'),
      form,
      msg,
      h(
        'div',
        { class: 'acc-foot' },
        h('button', { class: 'btn', type: 'button', onclick: () => this.showAccount() }, 'Retour'),
      ),
    );
    window.setTimeout(() => old.focus(), 30);
  }

  // ------------------------------------------------------------------ administration

  private async showAdmin(): Promise<void> {
    const msg = h('p', { class: 'msg' });
    const usersBox = h('div', { class: 'acc-panel acc-admin' }, 'Chargement…');
    const partiesBox = h('div', { class: 'acc-panel acc-admin' }, 'Chargement…');
    const sayAdmin = (t: string, ok = false): void => {
      msg.textContent = t;
      msg.classList.toggle('ok', ok);
    };
    this.render(
      false,
      ...this.head('Compte'),
      this.accountTabs(),
      h(
        'div',
        { class: 'acc-bar' },
        h('span', { class: 'me' }, 'Comptes et parties'),
        h(
          'button',
          { class: 'btn sm', type: 'button', onclick: () => this.open('title') },
          'Retour à l’accueil',
        ),
      ),
      msg,
      usersBox,
      partiesBox,
    );
    const load = async (): Promise<void> => {
      const users = await api<{ users: AdminUser[] }>('/api/admin/comptes');
      if (!users.ok) {
        usersBox.replaceChildren(users.error);
      } else {
        usersBox.replaceChildren(
          h('h2', {}, `Comptes (${users.users.length})`),
          h(
            'table',
            {},
            h('tr', {}, h('th', {}, 'Pseudo'), h('th', {}, 'Dernière visite'), h('th', {}, '')),
            ...users.users.map((u) =>
              h(
                'tr',
                {},
                h('td', {}, u.pseudo, u.admin ? h('span', { class: 'tag' }, 'admin') : null),
                h('td', {}, when(u.seen)),
                h(
                  'td',
                  {},
                  h(
                    'div',
                    { class: 'acts' },
                    h(
                      'button',
                      {
                        class: 'btn sm',
                        type: 'button',
                        onclick: () =>
                          void (async () => {
                            const pw = window.prompt(
                              `Nouveau mot de passe pour ${u.pseudo} (6 caractères au moins) :`,
                            );
                            if (!pw) return;
                            const r = await api<{ pseudo: string }>(
                              `/api/admin/comptes/${u.id}/mot-de-passe`,
                              { method: 'POST', body: { password: pw } },
                            );
                            sayAdmin(
                              r.ok
                                ? `Mot de passe de ${r.pseudo} réinitialisé : donne-le-lui.`
                                : r.error,
                              r.ok,
                            );
                          })(),
                      },
                      'Réinitialiser le mot de passe',
                    ),
                    u.id !== this.user?.id
                      ? h(
                          'button',
                          {
                            class: 'btn sm',
                            type: 'button',
                            onclick: () =>
                              void (async () => {
                                const r = await api<{ pseudo: string }>(
                                  `/api/admin/comptes/${u.id}/role`,
                                  {
                                    method: 'POST',
                                    body: { admin: !u.admin },
                                  },
                                );
                                sayAdmin(
                                  r.ok
                                    ? `${r.pseudo} ${u.admin ? 'n’est plus' : 'est maintenant'} administrateur.`
                                    : r.error,
                                  r.ok,
                                );
                                void load();
                              })(),
                          },
                          u.admin ? 'Retirer admin' : 'Rendre admin',
                        )
                      : null,
                  ),
                ),
              ),
            ),
          ),
        );
      }
      const parties = await api<{ parties: PartieSummary[] }>('/api/admin/parties');
      if (!parties.ok) {
        partiesBox.replaceChildren(parties.error);
        return;
      }
      partiesBox.replaceChildren(
        h('h2', {}, `Toutes les parties (${parties.parties.length})`),
        parties.parties.length === 0
          ? h('p', { class: 'hint' }, 'Aucune partie.')
          : h(
              'table',
              {},
              h(
                'tr',
                {},
                h('th', {}, 'Code'),
                h('th', {}, 'Joueurs'),
                h('th', {}, 'Dernier coup'),
                h('th', {}, ''),
              ),
              ...parties.parties.map((p) =>
                h(
                  'tr',
                  {},
                  h('td', {}, p.code),
                  h('td', {}, p.players.join(', ')),
                  h('td', {}, when(p.at)),
                  h(
                    'td',
                    {},
                    h(
                      'button',
                      {
                        class: 'btn sm danger',
                        type: 'button',
                        onclick: () =>
                          void (async () => {
                            if (
                              !window.confirm(
                                `Supprimer la partie ${p.code} pour tous ses joueurs ?`,
                              )
                            )
                              return;
                            const r = await api(`/api/parties/${p.code}`, { method: 'DELETE' });
                            sayAdmin(r.ok ? `Partie ${p.code} supprimée.` : r.error, r.ok);
                            void load();
                          })(),
                      },
                      'Supprimer',
                    ),
                  ),
                ),
              ),
            ),
      );
    };
    await load();
  }
}
