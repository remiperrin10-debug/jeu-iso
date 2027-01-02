/**
 * Rogue Riders : état d'une poursuite (lot 1 : « La Route de Midi »).
 *
 * Le convoi reste fixe à l'écran, la route défile dessous. Les chars ennemis glissent le long de
 * bandes parallèles : proche (on saute à bord) ou lointaine, au nord ou au sud.
 */
import type { RoadWon } from './won.ts';
import type { CureId } from '../data/cures.ts';
import type { Speed } from './speed.ts';
import type { DrillId } from '../data/drills.ts';
import type { FactionId, SceneId } from '../data/scenes.ts';
import type { Pos } from '../grid/types.ts';
import type { FootFx, FootId } from '../data/foot.ts';
import type { PassengerId } from '../data/passengers.ts';
import type { LandId, SignId } from '../data/lands.ts';
import type { GhostConvoy, ModuleFx } from '../data/convoys.ts';
import type { VowId } from '../data/wagons.ts';
import type { EventRoll } from '../state/types.ts';
import type { EliteId } from '../data/elites.ts';
import type { RiderId, RiderSceneId } from '../data/riderTales.ts';
import type { UnlockId } from '../data/starts.ts';
import type { RoadCardId } from '../data/roadCards.ts';
import type { FindId } from '../data/roadFinds.ts';
import type { Reward } from '../survival/hero.ts';

export type RoadSide = 'north' | 'south';
export type RoadLane = 'near' | 'far';

export type WagonKind =
  | 'plateau'
  | 'dortoir'
  | 'tour'
  | 'forge'
  | 'serre'
  | 'citerne'
  | 'chapelle'
  | 'cage'
  | 'belier'
  | 'catapulte';
/** `batterie` : un char à mangonneau ; `guepe` : votre char à vous. */
export type ChariotKind =
  'char' | 'lourd' | 'chaire' | 'fourgon' | 'batterie' | 'guepe' | 'cheval' | 'sidecar';
/** Équipement d'un wagon ouvert : un tremplin, ou un harpon à filin. */
export type WagonGear = 'ramp' | 'harpoon' | 'flamer';

/** Manœuvre annoncée un round d'avance, jouée au début du round suivant. */
export type Manoeuvre =
  /** Glisse le long du convoi jusqu'à cette position. */
  | { kind: 'slide'; slot: number }
  /** Monté : longe le convoi au galop jusqu'à cette position, et frappe au passage. */
  | { kind: 'charge'; slot: number }
  /** Se colle au convoi : on peut sauter d'un bord à l'autre. */
  | { kind: 'close' }
  /** S'écarte. */
  | { kind: 'drift' }
  /** Change de côté : la bande disparaît. */
  | { kind: 'merge' }
  /** Heurte le wagon d'en face. */
  | { kind: 'ram' }
  /** Jette ses planches et ses grappins. */
  | { kind: 'hook' }
  /** Accroché : tire sur le wagon, qui s'arrache. */
  | { kind: 'haul' }
  /** Reste où il est. */
  | { kind: 'hold' }
  /** Mangonneau : le pot à braise tombera là au début du round. */
  | { kind: 'fire'; at: { x: number; y: number } }
  /** Mangonneau : on recharge. */
  | { kind: 'load' };

export interface RoadVehicle {
  id: string;
  kind: WagonKind | ChariotKind;
  name: string;
  /** Coin nord-ouest, en cases. */
  x: number;
  y: number;
  hp: number;
  hpMax: number;
  /** Chars : leur place à côté du convoi. */
  side?: RoadSide;
  lane?: RoadLane;
  slot?: number;
  /** Qui tient les rênes de ce char. */
  driverId?: string;
  /** Celui que l'on chasse (road/hunt.ts). */
  prey?: boolean;
  /** Planches et grappins en place. */
  hooked?: boolean;
  /** Plus personne aux rênes, mais encore accroché : il reste tant que son équipage tient. */
  loose?: boolean;
  /** Il abandonne la poursuite : son équipage s'en va, il ne tombe pas. */
  fled?: boolean;
  plan?: Manoeuvre;
  /** Au début de ce round, il quitte la route avec ceux qui sont restés dessus. */
  leaving?: number;
  /** Convoi ennemi : ce que ce fourgon donne aux siens ; pris ; sans planches. */
  module?: ModuleFx;
  taken?: boolean;
  sealed?: boolean;
  /** Mangonneau en état, ou brisé ; dernier round où il a tiré. */
  gun?: 'ready' | 'broken';
  shot?: number;
  /** Votre char. */
  own?: boolean;
  /** Tenu par un filin tiré de cette case, jusqu'au début de ce round. */
  line?: { x: number; y: number; until: number };
  /** Wagon : tremplin ou harpon. */
  gear?: WagonGear;
  /** Cheval : la créature qui porte le cavalier ; charges déjà faites. */
  mountId?: string;
  passes?: number;
  /** Entouré de barbelés (road/spikes.ts). */
  spikes?: boolean;
  /** Wagon : amélioration choisie. */
  up?: 'a' | 'b';
  /** Wagon décroché par les nôtres. */
  cut?: boolean;
  /** Wagon piégé : il explose en quittant la route. */
  rigged?: boolean;
}

/** Humeur passagère de Grand-Mère (affamée et tendre se lisent ailleurs, voir road/mood.ts). */
export interface BeastMood {
  kind: 'stubborn' | 'nervous';
  /** Dernier round où elle dure. */
  until: number;
  /** Têtue : l'ordre qu'elle refuse. */
  refuses?: RoadOrder;
}

/** Lieux de la Route (road/journey.ts). */
export type StopKind =
  | 'chasse'
  | 'arret'
  | 'pied'
  | 'marchand'
  | 'gisement'
  | 'epave'
  | 'abri'
  | 'autel'
  | 'captif'
  /** Un lieu-dit : une aventure, et rien d'autre. */
  | 'lieu'
  | 'col';

/** Ce que l'on trouve à une halte (road/stalls.ts). */
export type StallId = 'marchand' | 'soigneur' | 'atelier' | 'entraineur' | 'mercenaires' | 'cadeau';

/** Un lieu en chemin, avant le combat de la piste. */
export interface Way {
  kind: StopKind;
  land: LandId;
  event?: string;
  foot?: FootId;
}

export interface Stop {
  id: number;
  /** Étape, de 1 au col. */
  leg: number;
  /** Voie : −1 au nord, 1 au sud. */
  lane: -1 | 0 | 1;
  kind: StopKind;
  /** Le paysage que l'on voit de loin. */
  land?: LandId;
  /** L'aventure qui attend là (data/adventures). */
  event?: string;
  /** Ce que l'on en sait (road/signs.ts) : une phrase, des indices, des traces, un danger. */
  omen?: string;
  signs?: { id: SignId; lie?: boolean }[];
  trace?: string;
  danger?: number;
  /** Une couronne sur une borne : une élite, ou un faussaire. */
  crown?: boolean;
  /** 1 : la carte dit vrai (toujours, depuis 2027) ; 2 : on sait ce que c'est. */
  clear?: 1 | 2;
  /** Poursuite qui s'y joue (stages.ts). */
  pursuit?: string;
  /** Une élite la mène (data/elites.ts). */
  elite?: EliteId;
  /** Un Rider l'a marqué sur la carte (data/riderTales.ts). */
  quest?: RiderId;
  /** Carte où l'on descend à pied. */
  foot?: FootId;
  /** Ce qu'il y a en chemin (un cran de plus), et les étals de la halte au bout. */
  way?: Way;
  stalls?: StallId[];
  next: number[];
}

export interface Trip {
  /** Acte en cours (absent : le premier). */
  act?: 1 | 2 | 3;
  stops: Stop[];
  /** Où l'on est ; null : pas encore parti. */
  at: number | null;
  /** Crans d'avance sur la nuit. */
  lead: number;
  /** Combats passés. */
  wins: number;
  /** Où l'on allait quand la nuit est venue. */
  pending?: number;
  /** On est en chemin : le combat de la piste est encore devant. */
  onWay?: boolean;
  path: number[];
}

export interface RoadScene {
  id: SceneId;
  /** Travail fait, gens à bord ou caisses prises. */
  done: number;
  /** Caisses déjà prises, « x,y ». */
  gone: string[];
  /** On peut repartir. */
  open?: boolean;
  /** Round où l'alerte a été donnée. */
  alarm?: number;
  /** Ennemis de plus, après une parole de trop. */
  extra?: number;
}

export interface WalkState {
  id: FootId;
  /** Ce que cache chaque place, tiré en descendant (rang dans FOOT_MAPS[id].spots). */
  places?: number[];
  /** Places déjà repérées : deux au départ, les autres en s'approchant. */
  found?: number[];
  /** Places déjà tentées. */
  done: number[];
  /** Ce que l'on rapporte, pour la halte. */
  gains: string[];
  /** Où chacun se tenait sur le convoi. */
  back: Record<string, Pos>;
  /** Ce qui vient d'arriver. */
  note?: { spot: number; ok: boolean; text: string; roll?: string; lines: [string, boolean][] };
  /** Combat en cours, et ce qu'il rapportera. */
  fight?: { spot: number; spoils?: Omit<FootFx, 'fight' | 'spoils'> };
}

/** À pied, et les passagers. */
export type WalkAct =
  | { do: 'down' }
  | { do: 'up' }
  | { do: 'try'; spot: number; option: string; who?: string }
  | { do: 'seat'; take: boolean }
  | { do: 'dropOff'; passenger: PassengerId };

/** Une des trois récompenses d'un combat gagné. */
export type RoadPrize =
  | { kind: 'card'; card: RoadCardId }
  | { kind: 'thing'; reward: Reward }
  | { kind: 'gold'; po: number }
  | { kind: 'works'; n: number }
  | { kind: 'cures'; cure: CureId; qty: number };

/** Un étal cadeau : une chose parmi trois. */
export interface RoadGift {
  why: string;
  options: RoadPrize[];
}

/** Ce que proposent les mercenaires : un homme d'armes, un cocher, ou une leçon pour un Rider. */
export type MercOffer =
  | { kind: 'man'; id: string }
  | { kind: 'pilot'; id: string }
  | { kind: 'drill'; rider: string; drill: DrillId };

/** Les étals de cette halte, et ce qu'ils proposent. Sans `stalls` : tous (poursuites d'affilée). */
export interface RoadMarket {
  stalls?: StallId[];
  /** Atelier. */
  wagons: WagonKind[];
  /** Mercenaires. */
  offers?: MercOffer[];
  /** Soigneur. */
  cures?: { cure: CureId; qty: number }[];
  /** Cadeaux à ouvrir : on n'en part pas sans avoir choisi. */
  gifts?: RoadGift[];
  /** Offres déjà renouvelées, étal par étal. */
  rolls?: Partial<Record<StallId, number>>;
  /** Articles de Pathfinder 2e, et cartes de la Route (road/prizes.ts). */
  goods?: string[];
  cards?: RoadCardId[];
  /** L'entraîneur a déjà donné sa carte. */
  taught?: boolean;
  /** On y a déjà acheté : trop tard pour le racketter. */
  used?: boolean;
}

/** Ce que l'on fait à une halte. */
export type HaltAct =
  | { do: 'buy'; wagon: WagonKind }
  | { do: 'upgrade'; wagon: string; pick: 'a' | 'b' }
  /** Monter un tremplin ou un harpon sur un wagon ouvert ; acheter un char à soi. */
  | { do: 'gear'; wagon: string; gear: WagonGear }
  /** Des barbelés autour d'un wagon ; une munition de catapulte. */
  | { do: 'spikes'; wagon: string }
  | { do: 'shell' }
  /** Racketter le marchand, au lieu de lui acheter. */
  | { do: 'extort'; who?: string }
  | { do: 'repair'; id: string }
  | { do: 'heal'; id: string }
  | { do: 'order'; ids: string[] }
  /** Chez les mercenaires : la énième offre. */
  | { do: 'hire'; index: number }
  /** Chez le soigneur : des élixirs pour la réserve, ou une chute effacée. */
  | { do: 'pack'; index: number }
  | { do: 'mend'; id: string }
  /** Un élixir de la réserve, pour celui-là. */
  | { do: 'cure'; cure: CureId; id: string }
  /** Un cadeau : lequel, et ce que l'on garde. */
  | { do: 'gift'; gift: number; index: number }
  /** D'autres offres, payées dans la monnaie de l'étal. */
  | { do: 'reroll'; stall: StallId }
  /** Un Rider attend près du feu : il monte. */
  | { do: 'welcome'; companion: string }
  /** Un prisonnier rendu contre rançon, ou enrôlé. */
  | { do: 'ransom'; index: number }
  | { do: 'enlist'; index: number }
  | { do: 'train' }
  | { do: 'feed' }
  | { do: 'swap'; give: 'gold' | 'scrap' }
  /** Un article, pour l'un des vôtres ; une carte. */
  | { do: 'good'; item: string; forId?: string }
  /** Vendre un objet du sac de l'un des vôtres. */
  | { do: 'sell'; item: string; who: string }
  /** Une arme de base, faite à bord avec des pièces de construction. */
  | { do: 'craft'; item: string; forId?: string }
  | { do: 'card'; card: RoadCardId }
  | { do: 'vow'; vow: VowId }
  /** Prendre du temps : un cran d'avance contre des soins, des réparations ou une fouille. */
  | { do: 'linger'; what: 'repair' | 'rest' | 'dig' }
  /** Partir vers ce lieu de la carte. */
  | { do: 'travel'; to: number }
  | { do: 'leave' };

export type RoadOrder = 'steady' | 'weave' | 'brake' | 'gallop' | 'swerve' | 'close';
/** Allure du convoi : elle gêne les attaques de tout le monde. */
export type RoadPace = 'steady' | 'rough' | 'bolt';
/** Un ordre du pilote réussit toujours : faible, normal ou fort. */
export type OrderGrade = 'weak' | 'normal' | 'strong';

/** Une Mèche allumée vise cette case : elle y sautera à son prochain tour. */
export interface Fuse {
  creatureId: string;
  at: { x: number; y: number };
}

export interface RoadReport {
  result: 'passed' | 'paid' | 'lost';
  text: string;
  /** Ce que Monseigneur en pense. */
  midi: string;
  /** Rogue Riders jusqu'au bout : la fin choisie, et le mot de votre héros. */
  ending?: { name: string; text: string; hero: string };
  act?: 1 | 2 | 3;
}

export interface RoadTally {
  /** Mèches parties sous les yeux des leurs ; Mèches qui n'ont pas osé, faute de témoin. */
  seen: string[];
  unseen: string[];
  /** Tombés sur la route : ennemis, et les nôtres. */
  thrown: number;
  lost: string[];
  wagons: string[];
  chariots: number;
}

export type RoadAnswer = 'accept' | 'refuse' | 'bargain' | 'faithful';
export type RoadTongue = 'diplomacy' | 'deception' | 'intimidation';

export interface RoadParley {
  /** Déjà tenté (une fois chacun). */
  bargained?: boolean;
  spoke?: boolean;
  /** Prix demandé : le dernier wagon, ou de la ferraille après un marchandage réussi. */
  price: 'wagon' | 'ferraille';
  /** Wagons demandés (1 par défaut ; 2 la seconde fois). */
  count?: number;
  /** Ce que la dernière tentative a donné. */
  note?: { ok: boolean; text: string; roll: string };
}

/** Ordres du conducteur de votre char. */
export type SteerOrder = 'launch' | 'slide' | 'lane' | 'cross' | 'ram' | 'dock';

/** Où reprendre quand le jet est décidé. */
export type RoadResume =
  | { do: 'event'; option: string; who: string }
  | { do: 'foot'; spot: number; option: string; who: string }
  | { do: 'extort'; who: string }
  | { do: 'approach'; choice: string; who: string }
  | { do: 'midi'; answer: 'bargain' | 'faithful'; who: string };

export interface GivenOrder {
  round: number;
  by: string;
  kind: RoadOrder;
  failed?: boolean;
  /** Qualité de l'ordre : il réussit toujours, plus ou moins bien. */
  grade?: OrderGrade;
}

/** Une aventure en cours : on la découvre pas à pas (road/encounters.ts). */
export interface RoadAdventure {
  id: string;
  /** Lignes d'arrivée déjà lues. */
  beat?: number;
  /** Où l'on en est : avant le cœur de l'histoire, au cœur, après. */
  at?: 'avant' | 'coeur' | 'apres';
  /** Ce que l'on a remarqué, et de combien la suite en est facilitée. */
  marks?: string[];
  ease?: number;
  /** Le dernier choix, et ce qu'il a donné. */
  chose?: string;
  note?: { ok: boolean; text: string; roll?: string; lines: [string, boolean][] };
  /** Après cette note : la suite, ou plus rien. */
  next?: 'coeur' | 'apres';
}

/** Achever, laisser partir, racketter, capturer. */
export type MercyId = 'kill' | 'free' | 'rob' | 'take';
export interface Captive {
  name: string;
  templateId: string;
}

export interface RoadState {
  /** crew : on compose l'équipage ; offer : Monseigneur parle ; chase : poursuite ; over : fini. */
  step:
    | 'setup'
    | 'crew'
    | 'halt'
    | 'approach'
    | 'walk'
    | 'event'
    | 'night'
    | 'offer'
    /** Avant l'abordage : chacun se place (le nom date de la salve d'ouverture, retirée). */
    | 'salvo'
    | 'chase'
    | 'over';
  /** La carte de la Route (absente : poursuites d'affilée, lot 2). */
  trip?: Trip;
  /** Un Rider vous parle (road/confidences.ts) ; `done` : il a fini, on lit ce qui en sort. */
  rider?: {
    id: RiderId;
    scene: RiderSceneId;
    node: string;
    mood?: 'bien' | 'mal' | 'coeur';
    text?: string;
    gains?: [string, boolean][];
    done?: boolean;
  };
  /** Ce qu'il y a entre le Capitaine et chaque Rider ; `at` : étape de leur dernière conversation. */
  bonds?: Partial<Record<RiderId, { bond: number; heart: number; at?: number }>>;
  /** Le dernier combat gagné, que l'écran raconte une fois (road/won.ts). */
  won?: RoadWon;
  /** Votre char, s'il vous en reste un ; `out` : il roule. */
  buggy?: { hp: number; hpMax: number; name?: string; out?: boolean };
  /** Tocsin est tombé dans ce combat. */
  steedDown?: boolean;
  /** Rencontre à l'arrêt : le convoi est garé, le décor change (road/scene.ts). */
  scene?: RoadScene;
  /** À pied : la carte, ce qu'on y a déjà vu (road/walk.ts). */
  walk?: WalkState;
  /** En chemin : l'événement devant lequel on est, puis ce qu'il en est sorti. */
  event?: RoadAdventure;
  /** Lieu d'où l'on a déjà observé l'horizon (−1 : le départ). */
  scouted?: number;
  /** Expérience de l'équipe depuis le dernier niveau. */
  xp?: number;
  /** Événements déjà vus, avec leur issue ; étapes des histoires. */
  tales?: { id: string; choice: string; text: string }[];
  flags?: string[];
  /** Jet hors combat raté, point d'héroïsme en poche : s'y tenir, ou relancer (road/fate.ts). */
  fate?: { title: string; roll: EventRoll; then: RoadResume };
  /** Le dernier jet hors combat, que la roue montre une fois ; `n` les compte. */
  thrown?: { n: number; title: string; roll: EventRoll };
  /** Rien n'arrive en chemin (essais). */
  calm?: boolean;
  /** Degré choisi au départ, de 0 à 5 (data/degrees.ts) ; les trois premiers wagons. */
  degree?: number;
  first?: readonly WagonKind[];
  /** Ce que ce joueur n'a pas encore débloqué (data/starts.ts). */
  locked?: readonly UnlockId[];
  /** Riders ouverts à ce joueur, à bord ou chez les marchands ; absent : tous. */
  riders?: readonly string[];
  /** Munitions de la catapulte. */
  shells?: number;
  /** L'élite que l'on affronte ; une créature a déjà été appelée dans ce combat. */
  elite?: EliteId;
  called?: boolean;
  /** Marchands rackettés : les suivants l'ont su. */
  robbed?: number;
  /** Un ennemi de plus au prochain combat. */
  trouble?: boolean;
  /** Le chef est tombé, les autres se sont rendus ; un trophée attend. */
  yielded?: boolean;
  trophy?: boolean;
  /** Monseigneur a perdu son masque. */
  unmasked?: boolean;
  /** Le convoi de votre dernière défaite. */
  ghost?: GhostConvoy;
  /** Poursuites, rencontres et lieux des actes précédents. */
  seen?: string[];
  /** Treize : dernier round où elle a parlé à Grand-Mère. */
  bound?: { round: number; count: number };
  /** Alliés déjà venus aider dans cet acte. */
  aided?: FactionId[];
  /** Passagers à bord, déjà rencontrés, descendus depuis la dernière étape ; place proposée. */
  passengers?: PassengerId[];
  met?: PassengerId[];
  departed?: PassengerId[];
  seatOffer?: PassengerId;
  /** Ce que chaque faction pense de vous, de −3 à 3. */
  rep?: Partial<Record<FactionId, number>>;
  /** Où l'on s'arrête, et combien de fois on y a fouillé. */
  site?: {
    kind: StopKind | 'entracte' | 'depart' | 'victoire' | 'aube' | 'passage';
    land?: LandId;
    digs?: number;
    foot?: FootId;
  };
  /** Ce que l'arrivée a rapporté, ligne par ligne. */
  gains?: string[];
  /** Combat de nuit : première colonne dans le noir, et Éteints déjà montés. */
  dark?: number;
  risen?: number;
  /** Poursuite en cours, de 0 à 2 (absent : partie du lot 1, « La Route de Midi »). */
  stage?: number;
  /** Abscisse des positions le long du convoi, fixée au départ : un wagon perdu laisse sa place vide. */
  slots?: number[];
  market?: RoadMarket;
  /** La réserve commune de soins en bouteille (data/cures.ts). */
  cures?: Partial<Record<CureId, number>>;
  /** Riders qui attendent à cette halte : on en choisit un. */
  hire?: string[];
  /** Avant le départ : ce Rider propose un bonus parmi trois (data/riderStart.ts). */
  dowry?: string;
  /** Combats gagnés à pied depuis la dernière halte : autant de cadeaux de plus. */
  spoils?: number;
  /** Cartes et objets uniques gagnés depuis le départ (data/roadCards.ts, data/roadFinds.ts). */
  cards?: RoadCardId[];
  finds?: FindId[];
  /** Ceux qui se sont rendus : on décide de leur sort avant le butin (road/morale.ts). */
  mercy?: { who: Captive[] };
  /** Prisonniers à bord. */
  captives?: Captive[];
  /** Combat gagné : une récompense à choisir parmi trois. */
  prize?: { why: string; options: RoadPrize[] };
  /** La nappe de Rosalie : dernier round où elle a servi ; ennemis vus à bord. */
  tripped?: number;
  climbers?: string[];
  /** Le chat des Brandon a déjà repêché quelqu'un dans ce combat. */
  catUsed?: boolean;
  mood?: BeastMood;
  /** Allure du convoi, de 0 (au pas) à 4 (à tombeau ouvert) ; 2 par défaut (road/speed.ts). */
  speed?: Speed;
  /** Poursuite où c'est nous qui chassons (road/hunt.ts) : longueurs d'écart, et prise ou non. */
  hunt?: { gap: number; taken?: boolean; gone?: boolean };
  /** Ordres ratés de suite. */
  missed?: number;
  /** Bien nourrie : une fois, elle rattrape un ordre raté. */
  tender?: boolean;
  /** PV de Grand-Mère au début du round. */
  beastHp?: number;
  /** Pilote formé à une halte. */
  trained?: boolean;
  /** Vœux en cours. */
  vows?: VowId[];
  /** Dernier round où la Forge a servi. */
  forged?: number;
  /** La bête de la Cage est lâchée. */
  loosed?: boolean;
  /** Mèches déjà nommées depuis le départ. */
  torches?: number;
  /** On a payé Monseigneur : il demandera plus. */
  paid?: boolean;
  /** Bilan des poursuites déjà passées. */
  total?: RoadTally;
  vehicles: RoadVehicle[];
  pace: RoadPace;
  /** L'ordre du siège : le dernier, et le round où il l'a été (Treize en donne en plus). */
  order?: GivenOrder;
  /** Tous les ordres de ce round et du précédent, dans l'ordre où ils ont été donnés. */
  given?: GivenOrder[];
  /** Le convoi zigzague : sauter d'un bord à l'autre demande un jet, jusqu'à la fin de ce round. */
  weaving?: number;
  /** PV que le pilote ajoute à Grand-Mère, ou lui retire. */
  hide?: number;
  /** Pilote recruté (absent : le Cocher). */
  pilot?: string;
  /** Le pilote est tombé (annoncé une fois). */
  pilotDown?: boolean;
  parley: RoadParley;
  /** Renforts déjà sur la route. */
  arrived: string[];
  /** Un char de plus, promis à qui marchande mal. */
  extra?: boolean;
  /** Fanatiques qui doutent : autant de Mèches qui n'oseront pas. */
  doubt: number;
  /** Monseigneur se souvient : ses Cavaliers partent galvanisés. */
  grudge?: boolean;
  fuses: Fuse[];
  /** Jusqu'à la fin de ce round, les Cavaliers portés par une Mèche ont +1 à l'attaque. */
  zeal?: number;
  /** Monseigneur s'est retiré. */
  midiGone?: boolean;
  /** Le col est atteint. */
  passed?: boolean;
  tally: RoadTally;
  report?: RoadReport;
}
