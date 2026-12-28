/**
 * Menu du jeu (bouton en haut à gauche, ou Échap quand il n'y a rien d'autre à fermer) : reprendre,
 * aide, réglages, retour à l'accueil. La partie attend tant qu'il est ouvert (ui/pause.ts).
 */
import type { SurvivalMapId } from '@jeu-iso/shared';
import {
  CHALLENGER_TIERS,
  challengerTier,
  isChallenger,
  WAVE_COUNT,
  survivalMapOf,
} from '@jeu-iso/shared';
import type { Session } from '../session.ts';
import { changeSettings, onSettings, settings } from '../settings.ts';
import { ESCAPE, onEscape } from './escape.ts';
import { holdGame } from './pause.ts';
import type { Child } from './gamePanels.ts';
import { button, h } from './gamePanels.ts';
import { CHALLENGER_RULES } from './heroBuilder.ts';
import { ROAD_KEYS, roadHelp } from './roadHelp.ts';
import { credits, soundSettings } from './soundPanel.ts';
import { sound } from '../audio/engine.ts';
import { SPEEDS } from './speedBar.ts';

export interface MenuLinks {
  home: () => void;
  /** La partie est gardée (compte ou serveur) : quitter ne perd rien. */
  saved: boolean;
  /** Où elle est gardée, si ce n'est pas sur le compte. */
  kept?: string;
}

type Page = 'main' | 'help' | 'settings' | 'credits';
type Topic = 'road' | 'survival' | 'combat' | 'keys';

const KEYS: readonly (readonly [string, string])[] = [
  ['R', 'tourner le mur d’un sort (feu, épines, pierre) pendant la visée'],
  ['Clic', 'marcher, frapper, viser'],
  ['Clic droit', 'annuler la visée ; glissé : bouger la vue ; sur un portrait : sa fiche'],
  ['Z Q S D, flèches', 'bouger la vue'],
  ['Souris au bord de l’écran', 'bouger la vue (à couper dans les réglages)'],
  ['Espace', 'centrer sur le personnage ; sur la Route, revoir tout le convoi'],
  ['1 à 9', 'actions de la barre'],
  ['0', 'page suivante de la barre'],
  ['Tab', 'onglet suivant'],
  ['Entrée', 'fin du tour ; pendant une visée, valider la cible'],
  ['V', 'vitesse des tours des autres'],
  ['F', 'passer jusqu’au tour de votre héros'],
  ['O / N', 'répondre à une réaction'],
  ['C', 'fiche'],
  ['I', 'sac (les objets se glissent)'],
  ['J', 'journal'],
  ['L', 'quêtes (campagne)'],
  ['T', 'vue tactique : la carte à plat, sans murs qui cachent'],
  ['Maj + T', 'vue tactique : montrer les étages ou le sol'],
  ['G', 'grille'],
  ['H', 'raccourcis en haut de l’écran'],
  ['M', 'couper ou remettre le son'],
  ['Échap', 'fermer, annuler, puis menu'],
];

const COMBAT: readonly (readonly [string, string])[] = [
  ['Trois actions par tour', 'Marcher, frapper, lancer un sort… dans l’ordre que vous voulez.'],
  [
    'Attaques multiples',
    'La 2e attaque du tour subit −5, la 3e −10 (−4 et −8 avec une arme agile).',
  ],
  ['Tenaille', 'Deux alliés de part et d’autre d’un ennemi : −2 à sa CA.'],
  [
    'Masqué, caché',
    'Dans la pénombre, une cible est masquée : il faut d’abord réussir un test nu DD 5. Cachée, DD 11. Le rater perd l’action.',
  ],
  [
    'Portraits',
    'En haut de l’écran, un portrait vaut la créature : survolez-le pour la voir clignoter, cliquez-le pour la viser.',
  ],
  [
    'Se souvenir',
    'Une action pour apprendre les résistances, faiblesses et immunités d’un ennemi en vue. Sans elle, l’aperçu des dégâts n’en dit rien.',
  ],
  ['Retarder', 'Finir son tour maintenant et rejouer après la créature choisie.'],
  [
    'Sac',
    'Glissez un objet : sur une main pour le prendre, sur un portrait pour le donner, une rune sur l’arme ou l’armure pour la graver. En combat, prendre ou donner coûte 1 action, boire 2.',
  ],
  [
    'Point d’héroïsme',
    'Relancer un jet raté, une fois par action. Votre héros et les siens en gagnent un par combat gagné, trois au plus.',
  ],
];

const SURVIVAL: readonly (readonly [string, string])[] = [
  [
    'But',
    `Repousser ${WAVE_COUNT} vagues. La run est perdue si le cœur est détruit, si votre héros meurt, ou si plus personne ne peut défendre.`,
  ],
  [
    'Entre deux vagues',
    'L’Intendance, à droite, étape par étape : une récompense, une sortie sur la carte de route, puis les soins, la boutique et les constructions.',
  ],
  [
    'Carte de route',
    'Le lieu visité décide de la prochaine vague, du boss, et de ce que vous gagnez. Premier pas gratuit ; un second lieu, le même jour, coûte 2 provisions par pas, et la vague devient la sienne. Une flamme : l’ennemi brûlera ce lieu après la prochaine vague.',
  ],
  [
    'Trésor légendaire',
    'Trois fragments (gemmes violettes), un par contrée. Réunis, ils donnent un pouvoir jusqu’à la fin de la partie.',
  ],
  [
    'Blessures',
    'Une vague repoussée rend la moitié des PV perdus. Le reste se soigne : potions, sorts, ou infirmerie (1 po pour 5 PV). Le cœur et les ouvrages, eux, sont réparés.',
  ],
  [
    'Arrivées',
    'Les flèches rouges montrent par où viendra la prochaine vague, et chaque passage qu’elle peut prendre ; le trait est plus épais là où passe le gros de la troupe. Le petit plan, en bas à gauche, les montre aussi : un clic y mène la vue.',
  ],
  [
    'Danger',
    'Faible : moins d’ennemis, moitié moins d’or, pas de prime. Élevé : plus d’ennemis, une grosse prime, parfois une relique.',
  ],
  [
    'Pacte',
    'À l’autel sombre : un gain tout de suite contre un malus qui dure jusqu’à la fin de la run.',
  ],
  [
    'Événement',
    'Un par sortie, en chemin. Les chances et les effets sont écrits avant de choisir ; cliquez le héros qui tente sa chance, une séquelle serait pour lui. Raté ? Un de ses points d’héroïsme relance la roue. Certains choix ont une suite, à la prochaine sortie.',
  ],
  [
    'Séquelles et élans',
    'Traces d’un événement, bonnes ou mauvaises, pendant quelques vagues. Une séquelle se soigne plus tôt, onglet Soins de l’Intendance.',
  ],
  [
    'Boss',
    'Aux vagues 5 et 10. Il annonce sa grande attaque un round à l’avance, en rouge au sol. Vaincu, il laisse une relique à choisir parmi trois.',
  ],
  [
    'Pièces de construction',
    'Barricades, palissades, baliste, chaudron d’huile, herse, fosse à pieux, filet contre ce qui vole, baril incendiaire, étendard… Elles servent aussi à renforcer le cœur ou ferrer un ouvrage. Pendant une vague, 2 pièces et 2 actions rendent 15 PV au cœur ou à un ouvrage voisin (pour le cœur, 1 pièce par PV). En trop, elles se vendent 1 po les deux.',
  ],
  [
    'Gardes',
    'Joués par l’ordinateur. Six au plus. Ils ne s’achètent pas : récompenses, événements, primes et pactes en donnent. À côté d’une baliste ou d’un chaudron, un garde s’en sert tout seul.',
  ],
];

const BY_MAP: Partial<Record<SurvivalMapId, readonly (readonly [string, string])[]>> = {
  escalier: [
    [
      'Le grand escalier',
      'Les marches sont en terrain difficile : l’ennemi y avance deux fois moins vite. Des balcons, on tire sur tout l’escalier.',
    ],
    [
      'Boule de pierre et lustre',
      'Un défenseur voisin les déclenche en 2 actions, une fois par vague chacun. Survolez le bouton : les cases touchées s’allument, alliés compris. Un garde posté à côté s’en sert tout seul.',
    ],
    [
      'Le passage muré',
      'À l’ouest du grand palier, un mur sonne creux. Il cède quand la vague 5 est repoussée : dès la vague 6, l’ennemi passe aussi par là.',
    ],
  ],
  crypte: [
    [
      'Portes',
      'Pendant les préparatifs, un clic ouvre ou ferme une porte. L’ennemi contourne une porte fermée tant qu’une autre est ouverte ; quand toutes sont fermées, ceux qui ont des mains en ouvrent une.',
    ],
  ],
  ponts: [
    [
      'Couper un pont',
      'Un héros à deux cases ou moins du pont, du côté défendu, le coupe en 2 actions. Tout ce qui est dessus tombe. Il en faut toujours un debout ; ils sont retendus après la vague.',
    ],
    ['Pousser', 'Un ennemi poussé dans le ravin tombe : 30 dégâts, sauf s’il se rattrape au bord.'],
  ],
};

const list = (rows: readonly (readonly [string, string])[], keys = false): HTMLElement =>
  h(
    'dl',
    { class: keys ? 'gm-list keys' : 'gm-list' },
    ...rows.flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]),
  );

export class GameMenu {
  private readonly session: Session;
  private readonly links: MenuLinks;
  private readonly el = h('div', { class: 'gm-back hidden' });
  private page: Page = 'main';
  private topic: Topic;

  constructor(session: Session, links: MenuLinks) {
    this.session = session;
    this.links = links;
    this.topic = session.state.road ? 'road' : session.state.survival ? 'survival' : 'combat';
    const open = button('☰ Menu', () => this.show(), {
      title: 'Aide, réglages, retour à l’accueil (Échap)',
    });
    open.classList.add('gm-open');
    document.body.append(open, this.el);
    this.el.addEventListener('mousedown', (e) => {
      if (e.target === this.el) this.close();
    });
    onEscape(ESCAPE.menu, () => {
      if (this.el.classList.contains('hidden')) return false;
      if (this.page === 'main') this.close();
      else this.go('main');
      return true;
    });
    onEscape(ESCAPE.open, () => {
      this.show();
      return true;
    });
    // Les volumes se règlent sur place : seuls ces choix-ci redessinent la fenêtre.
    let seen = settings();
    onSettings((s) => {
      const same =
        s.speed === seen.speed &&
        s.help === seen.help &&
        s.tactical === seen.tactical &&
        s.edge === seen.edge;
      seen = s;
      if (!same) this.render();
    });
  }

  private show(): void {
    this.page = 'main';
    this.el.classList.remove('hidden');
    holdGame('menu', true);
    this.render();
  }

  private close(): void {
    this.el.classList.add('hidden');
    holdGame('menu', false);
    if (sound.trying) sound.listen(null);
  }

  private go(page: Page): void {
    this.page = page;
    if (sound.trying) sound.listen(null);
    this.render();
  }

  private render(): void {
    if (this.el.classList.contains('hidden')) return;
    const titles: Record<Page, string> = {
      main: 'Menu',
      help: 'Aide',
      settings: 'Réglages',
      credits: 'Crédits',
    };
    const back =
      this.page === 'main'
        ? null
        : button('◂ Retour', () => this.go('main'), { title: 'Retour au menu (Échap)' });
    this.el.replaceChildren(
      h(
        'div',
        { class: `gp-panel gm ${this.page}`, role: 'dialog' },
        h(
          'div',
          { class: 'gp-head' },
          back,
          h('span', { class: 'gp-title' }, titles[this.page]),
          button('✕', () => this.close(), { title: 'Fermer' }),
        ),
        h('div', { class: 'gp-body' }, ...this.content()),
      ),
    );
  }

  private content(): Child[] {
    if (this.page === 'help') return this.help();
    if (this.page === 'settings') return this.options();
    if (this.page === 'credits') return credits();
    return [
      button('Reprendre', () => this.close(), { primary: true }),
      button('Aide', () => this.go('help')),
      button('Réglages', () => this.go('settings')),
      button('Crédits', () => this.go('credits')),
      button('Quitter vers l’accueil', () => this.links.home()),
      h(
        'p',
        { class: 'gp-hint' },
        this.links.saved
          ? 'La partie se sauvegarde toute seule.'
          : (this.links.kept ?? 'Partie d’essai : elle sera perdue en quittant.'),
      ),
    ];
  }

  private help(): Child[] {
    const s = this.session.state;
    const topics: [Topic, string][] = [
      ...(s.road
        ? [['road', 'La Route'] as [Topic, string]]
        : s.survival
          ? [['survival', 'Survie'] as [Topic, string]]
          : []),
      ['combat', 'Combat'],
      ['keys', 'Touches'],
    ];
    const tabs = h(
      'div',
      { class: 'fs-tabs' },
      ...topics.map(([id, label]) => {
        const b = button(label, () => {
          this.topic = id;
          this.render();
        });
        b.classList.toggle('on', this.topic === id);
        return b;
      }),
    );
    const text =
      this.topic === 'road'
        ? roadHelp()
        : this.topic === 'keys'
          ? list(s.road ? [...ROAD_KEYS, ...KEYS.filter(([k]) => k !== 'L')] : KEYS, true)
          : this.topic === 'combat'
            ? list(COMBAT)
            : list([
                ...(isChallenger(s)
                  ? [
                      ...SURVIVAL.filter(([name]) => name !== 'Blessures'),
                      [
                        challengerTier(s) > 1
                          ? `Règles du palier ${challengerTier(s)}`
                          : 'Soins, ennemis et réparations',
                        [
                          ...CHALLENGER_RULES,
                          ...CHALLENGER_TIERS.slice(1, challengerTier(s)).map((t) => t.rule),
                        ].join(' '),
                      ] as const,
                    ]
                  : SURVIVAL),
                ...(BY_MAP[survivalMapOf(s).id] ?? []),
              ]);
    return [tabs, text];
  }

  private options(): Child[] {
    const help = settings().help;
    const choice = (label: string, on: boolean, pick: () => void): HTMLElement => {
      const b = button(label, pick);
      b.classList.toggle('on', on);
      return b;
    };
    return [
      soundSettings(),
      this.session.drivesAi
        ? h(
            'div',
            { class: 'gm-set' },
            h('span', {}, 'Vitesse des tours des autres'),
            h(
              'span',
              { class: 'gm-choices' },
              ...SPEEDS.map((n) =>
                choice(`×${n}`, settings().speed === n, () => changeSettings({ speed: n })),
              ),
            ),
          )
        : null,
      h(
        'div',
        { class: 'gm-set' },
        h('span', {}, 'Vue de la carte'),
        h(
          'span',
          { class: 'gm-choices' },
          choice('En relief', !settings().tactical, () => changeSettings({ tactical: false })),
          choice('Tactique (T)', settings().tactical, () => changeSettings({ tactical: true })),
        ),
      ),
      h(
        'div',
        { class: 'gm-set' },
        h('span', {}, 'Souris au bord de l’écran'),
        h(
          'span',
          { class: 'gm-choices' },
          choice('Déplace la vue', settings().edge, () => changeSettings({ edge: true })),
          choice('Rien', !settings().edge, () => changeSettings({ edge: false })),
        ),
      ),
      h(
        'div',
        { class: 'gm-set' },
        h('span', {}, 'Raccourcis en haut de l’écran'),
        h(
          'span',
          { class: 'gm-choices' },
          choice('Montrer', help === true, () => changeSettings({ help: true })),
          choice('Cacher', help !== true, () => changeSettings({ help: false })),
        ),
      ),
      h('p', { class: 'gp-hint' }, `Graine des dés de cette partie : ${this.session.state.seed}.`),
    ];
  }
}
