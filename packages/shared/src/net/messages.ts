/**
 * Messages échangés entre le serveur (salle « partie ») et les navigateurs, en partie en ligne.
 * Client → serveur : intents { intents }, prendre { id }, rendre { id }, recommencer.
 * Serveur → client : init, etat, membres, refus { message }, ferme { message }, info { message }.
 */
import type { GameEvent, GameState } from '../state/types.ts';

export interface EtatMessage {
  state: GameState;
  events: GameEvent[];
  /** Pseudo du joueur qui a agi, ou null (serveur : ennemis, prise de personnage). */
  by: string | null;
  /** L'état a été remplacé d'un bloc (rencontre recommencée). */
  reset: boolean;
  /** Personnages pris : id du personnage → id du compte. */
  controllers: Record<string, number>;
  /** Pseudo de chaque joueur de la partie (clé : id du compte). */
  names: Record<string, string>;
  canRestart: boolean;
  /** Lot 5 : joueur qui mène la conversation en cours (null : aucune). */
  talker: number | null;
  /** Lot 6 : nom du point de sauvegarde qui vient d'être rechargé (avec reset). */
  loaded?: string;
}

export interface MembresMessage {
  /** Joueurs connectés en ce moment. */
  online: { userId: number; pseudo: string }[];
}

export interface InitMessage extends EtatMessage, MembresMessage {
  code: string;
  /** Id du compte du joueur qui reçoit le message. */
  me: number;
}
