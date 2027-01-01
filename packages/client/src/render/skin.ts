/**
 * Habillage, étape 5 : matières de l'interface dessinée par Phaser (cadres de bois et de laiton,
 * parchemin, boutons) et polices. Les panneaux HTML ont les mêmes dans ui/skin.css.
 */
import type Phaser from 'phaser';
import { ITEMS } from '@jeu-iso/shared';
import icones from './icones.json';
import { itemIconUrl } from './itemArt.ts';

export const FONT_TEXT = '"Texte Jeu", Arial, sans-serif';
export const FONT_TITLE = 'Cinzel, Georgia, serif';

const ICONS = new Set<string>(icones as string[]);
const FRAME = 'ui-cadre';
const PAPER = 'ui-parchemin';
const WOOD = 'sol-planches';
/** Découpe du cadre : coins de 26 pixels, le reste s'étire. */
const SLICE = 26;

export function preloadSkin(scene: Phaser.Scene): void {
  scene.load.image(FRAME, 'images/ui/cadre.webp');
  scene.load.image(PAPER, 'images/ui/parchemin.webp');
  for (const id of ICONS) scene.load.image(`ico-${id}`, `images/icones/${id}.webp`);
  // L'arc des gobelins et squelettes archers, au-dessus de leur pion.
  scene.load.image('ico-arc', 'images/objets/shortbow.webp');
  scene.load.image('ico-hallebarde', 'images/objets/spear.webp');
  // Potions et élixirs, dans la barre d'actions.
  for (const i of Object.values(ITEMS))
    if (i.heal || i.drink) scene.load.image(`ico-${i.id}`, itemIconUrl(i.id));
}

/** Les textes de Phaser sont dessinés une fois : les polices doivent être prêtes avant. */
export async function loadFonts(): Promise<void> {
  const wait = new Promise<void>((r) => window.setTimeout(r, 3000));
  const fonts = Promise.all(
    ['500 14px "Texte Jeu"', 'bold 14px "Texte Jeu"', 'bold 20px Cinzel'].map((f) =>
      document.fonts.load(f, 'Aé'),
    ),
  );
  await Promise.race([fonts.catch(() => undefined), wait]);
}

/** Fond de panneau redimensionnable : matière, puis cadre. */
export class SkinPanel {
  readonly parts: Phaser.GameObjects.GameObject[];
  private readonly base: Phaser.GameObjects.Rectangle;
  private readonly fill: Phaser.GameObjects.TileSprite | null = null;
  private readonly frame: Phaser.GameObjects.NineSlice | null = null;

  constructor(scene: Phaser.Scene, kind: 'wood' | 'paper', framed = true) {
    this.base = scene.add.rectangle(0, 0, 10, 10, 0x15100c, 0.96).setOrigin(0, 0);
    const key = kind === 'wood' ? WOOD : PAPER;
    if (scene.textures.exists(key)) {
      this.fill = scene.add.tileSprite(0, 0, 10, 10, key).setOrigin(0, 0);
      if (kind === 'wood') this.fill.setTint(0x5c4634).setAlpha(0.85).setTileScale(0.7);
    }
    if (framed && scene.textures.exists(FRAME))
      this.frame = scene.add
        .nineslice(0, 0, FRAME, undefined, 96, 96, SLICE, SLICE, SLICE, SLICE)
        .setOrigin(0, 0);
    this.parts = [this.base, this.fill, this.frame].filter((o) => o !== null);
  }

  /** Le fond arrête les clics (rien de ce qu'il cache ne se déclenche). */
  block(): this {
    this.base.setInteractive();
    return this;
  }

  place(x: number, y: number, w: number, h: number): this {
    this.base.setPosition(x, y).setSize(w, h);
    const m = this.frame ? 6 : 0;
    this.fill?.setPosition(x + m, y + m).setSize(w - 2 * m, h - 2 * m);
    this.frame?.setPosition(x - 2, y - 2).setSize(w + 4, h + 4);
    return this;
  }
}

/** Fond de bouton : bois sombre cerclé de laiton, ou laiton plein (action principale, onglet). */
export function buttonBack(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  kind: 'plain' | 'primary' | 'danger' | 'on',
): Phaser.GameObjects.Graphics {
  const [top, bottom, edge] = {
    plain: [0x3a2b1d, 0x211710, 0x6b5330],
    on: [0x5a4426, 0x3a2a16, 0xe2b857],
    primary: [0xe9c878, 0xa97c36, 0xffe9ae],
    danger: [0x6b2c22, 0x3f1712, 0xa8553f],
  }[kind] as [number, number, number];
  const g = scene.add.graphics();
  g.fillGradientStyle(top, top, bottom, bottom, 1).fillRect(x, y, w, h);
  g.lineStyle(1, 0x0b0704, 1).strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
  g.lineStyle(1, edge, 1).strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  return g;
}

/** Icône d'une action d'après son libellé (les sorts ont l'icône de leur identifiant). */
const BY_LABEL: readonly [RegExp, string][] = [
  [/^Tirer à la baliste/, 'baliste-tir'],
  [/^Lance-flammes/, 'breatheFire'],
  [/^Catapulte/, 'fireball'],
  [/^(En selle|Mener Tocsin)/, 'command'],
  [/^Lancer : Feu grégeois/, 'ignition'],
  [/^Recharger le lance-flammes/, 'recharger'],
  [/^Verser l’huile/, 'huile'],
  [/^Réparer/, 'reparer'],
  [/^Recharger/, 'recharger'],
  [/^Renverser l’échelle/, 'echelle'],
  [/^Frapper : .*(arc|arbalète|fronde|javeline)/i, 'tirer'],
  [/^Frapper : (Poings$|Griffes du tigre)/, 'shiftedClaws'],
  [/^Frapper : .*(mâchoire|morsure|croc|griffe|bec|serre|poing|pattes|sabot|queue)/i, 'morsure'],
  [/^Frapper/, 'frapper'],
  [/^Lancer : Feu grégeois/, 'ignition'],
  [/^Lancer : Flacon de foudre/, 'electricArc'],
  [/^Lancer : Fiole de givre/, 'frostbite'],
  [/^Lancer : Fiole/, 'causticBlast'],
  [/^Botte assurée/, 'sureStrike'],
  [/^Botte empalante/, 'impalingSpike'],
  [/^Botte sanglante/, 'vampiricFeast'],
  [/^Parade extravagante/, 'shield'],
  [/^Déluge de coups/, 'flurryOfClaws'],
  [/^Entaille du tigre/, 'gougingClaw'],
  [/^Avancée défensive/, 'charger'],
  [/^Posture du tigre/, 'morsure'],
  [/^Lancer :/, 'lancer'],
  [/^Se relever/, 'relever'],
  [/^S’échapper/, 'echapper'],
  [/^Vomir/, 'vomir'],
  [/^(Renversement|Croc-en-jambe|Faire trébucher)/i, 'renverser'],
  [/^(Empoignade|Empoigner|Saisir)/i, 'saisir'],
  [/^Souffle/, 'souffle'],
  [/^Ramasser/, 'ramasser'],
  [/^Deux mains/, 'deuxmains'],
  [/^Lâcher/, 'lacher'],
  [/^Prendre/, 'degainer'],
  [/^Activer le bracelet/, 'bracelet'],
  [/^Toucher guérisseur/, 'gants'],
  [/^Masque terrifiant/, 'demoraliser'],
  [/^Sac/, 'sac'],
  [/^Marcher/, 'marcher'],
  [/^Faire un pas/, 'pas'],
  [/^Être furtif/, 'furtif'],
  [/^Se cacher/, 'cacher'],
  [/^Chercher/, 'chercher'],
  [/^Se souvenir/, 'souvenir'],
  [/^Escalader/, 'escalader'],
  [/^Sauter/, 'sauter'],
  [/^Ombre/, 'relique-cape'],
  [/^Coudre/, 'web'],
  [/^Battement/, 'relique-pierre'],
  [/^Passer la main/, 'relique-masque'],
  [/^Échanger/, 'translocate'],
  [/^Charge/, 'charger'],
  [/^Lever le bouclier/, 'bouclier'],
  [/^Se mettre à l’abri/, 'abri'],
  [/porte$/, 'porte'],
  [/^Démoraliser/, 'demoraliser'],
  [/^Retarder/, 'retarder'],
  [/^Couper un pont/, 'pont'],
  [/^(Les rênes|Parler à Grand)/, 'relique-bottes'],
  [/^Le moulinet/, 'rage'],
  [/^Traverser/, 'feinter'],
  [/^Repositionner/, 'route-epaule'],
  [/^Déblayer/, 'renverser'],
  [/^Coup brutal/, 'ecraser'],
  [/^Posture d’effroi/, 'heros-regard'],
  [/^En cadence/, 'trouvaille-tambour'],
  [/^Assurance/, 'heros-retenue'],
  [/^Charge de cavalerie/, 'allonge'],
  [/^Sonner la charge/, 'courageousAnthem'],
  [/^Décrocher/, 'relique-bottes'],
  [/^S’élancer/, 'sauter'],
  [/^Tirer le harpon/, 'impalingSpike'],
  [/^Glisser/, 'escalader'],
  [/^(Lancer|Conduire) la Guêpe/, 'accelerer'],
  [/^Siffler/, 'summonAnimal'],
  [/^Trancher les grappins/, 'desarmer'],
  [/^Se coucher/, 'renverser'],
  [/^Rage/, 'rage'],
  [/^Chasser une proie/, 'proie'],
  [/^Tir du chasseur/, 'tirer'],
  [/^(Double|Triple) tir/, 'tirer'],
  [/^Posture/, 'arc'],
  [/^Rappeler/, 'ramasser'],
  [/^Médecine/, 'soigner'],
  [/^Maintenir/, 'maintenir'],
  [/^(Pousser|Bousculer|Repousser)/i, 'pousser'],
  [/^Désarmer/, 'desarmer'],
  [/^Feinter/, 'feinter'],
  [/^Allonge/, 'allonge'],
  [/^Élargissement/, 'elargir'],
  [/^Accélérée/, 'accelerer'],
  [/^Énergie écrasante/, 'ecraser'],
  [/^Ablation/, 'ablation'],
  [/^Arrivée explosive/, 'arrivee'],
  [/^Conservation/, 'conservation'],
  [/^(Parchemin|Baguette)/, 'parchemin'],
];

export function iconKey(scene: Phaser.Scene, label: string, id?: string): string {
  if (id && scene.textures.exists(`ico-${id}`)) return `ico-${id}`;
  const name = BY_LABEL.find(([re]) => re.test(label))?.[1] ?? 'objet';
  const key = `ico-${name}`;
  return scene.textures.exists(key) ? key : 'ico-objet';
}
