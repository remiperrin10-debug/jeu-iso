/**
 * Rogue Riders, lot 5 : les passagers. Ils ne se battent pas et ne trahissent pas : chacun rend un
 * service, et pose une condition. Si on la rompt, il descend au prochain arrêt, sans un mot de trop.
 */
export type PassengerId =
  | 'charronne'
  | 'percepteur'
  | 'nine'
  | 'medecin'
  | 'precheur'
  | 'cartographe'
  | 'braconnier'
  | 'veuve';

/** Ce qui fait descendre un passager. */
export type Grievance =
  /** Un wagon abandonné, cédé ou décroché. */
  | 'wagon'
  /** Quelqu'un laissé en arrière. */
  | 'abandon'
  /** Monseigneur Midi payé. */
  | 'midi'
  /** La nuit a rattrapé le convoi. */
  | 'night'
  /** De l'argent à la Compagnie. */
  | 'toll'
  /** La nuit à un cran, à l'arrivée d'une étape (avant le 01/01/2027 : plus de braise). */
  | 'hungry'
  /** Son salaire n'est pas payé. */
  | 'wage'
  /** Un campement pillé, un barrage forcé. */
  | 'raid';

export interface Passenger {
  id: PassengerId;
  name: string;
  who: string;
  gain: string;
  demand: string;
  quits: Grievance;
  /** Ce qu'il dit en montant, et en descendant. */
  hello: string;
  bye: string;
}

export const PASSENGERS: Readonly<Record<PassengerId, Passenger>> = {
  charronne: {
    id: 'charronne',
    name: 'Odile Brême',
    who: 'Charronne. Son convoi à elle est derrière, dans le sable.',
    gain: 'Après chaque combat, elle rend 20 PV au wagon le plus abîmé.',
    demand: 'Aucun wagon laissé derrière : ni décroché, ni cédé, ni donné à la nuit.',
    quits: 'wagon',
    hello: '« Je ne parle pas aux gens. Aux moyeux, si. »',
    bye: '« Vous l’avez laissé. Il roulait encore. »',
  },
  percepteur: {
    id: 'percepteur',
    name: 'Anselme Quitus',
    who: 'Percepteur de la Compagnie des Puits, égaré avec tous ses tampons.',
    gain: 'Il signe : les barrages de la Compagnie vous laissent passer sans payer.',
    demand: 'Pas de violence contre la Compagnie : ni barrage forcé, ni campement pillé.',
    quits: 'raid',
    hello: '« Un convoi en règle, enfin. Presque. Nous arrangerons les dates. »',
    bye: '« Je serai obligé de le mentionner. »',
  },
  nine: {
    id: 'nine',
    name: 'Nine',
    who: 'Une petite qui compte tout, à voix basse. Elle est née sur la Route.',
    gain: 'Elle connaît les pistes : un lieu en chemin ne coûte plus de cran.',
    demand: 'Ne jamais laisser la nuit vous rattraper.',
    quits: 'night',
    hello: '« Il y a quarante et un rivets sur votre porte. Il en manque un. »',
    bye: 'Au matin, sa couverture est pliée. Elle avait compté juste, pas vous.',
  },
  medecin: {
    id: 'medecin',
    name: 'Docteur Fagot',
    who: 'Médecin. Le diplôme a brûlé, dit-il, et le malade aussi.',
    gain: 'Se reposer rend 10 PV de plus à chacun.',
    demand: 'Personne d’abandonné en arrière.',
    quits: 'abandon',
    hello: '« Ne me montrez pas où vous avez mal. Montrez-moi où vous n’avez pas mal. »',
    bye: '« Celui-là, je l’aurais recousu. »',
  },
  precheur: {
    id: 'precheur',
    name: 'Frère Cendreux',
    who: 'Ancien Crieur du Zénith. Il a raconté quatre cents morts, et il en rêve.',
    gain: 'Il parle aux Mèches : à chaque poursuite, deux d’entre elles hésitent à sauter.',
    demand: 'Ne jamais rien céder à Monseigneur Midi.',
    quits: 'midi',
    hello:
      '« Je les regardais tous. C’était mon métier. Ne me demandez pas leurs noms : je les ai. »',
    bye: '« Il tient toujours parole. C’est bien pour cela qu’il ne fallait pas. »',
  },
  cartographe: {
    id: 'cartographe',
    name: 'Isolde Vair',
    who: 'Cartographe d’un endroit qui change. Elle a l’habitude d’avoir tort.',
    gain: 'Sur la carte, deux étapes d’avance.',
    demand: 'De la marge : ne jamais finir une étape avec la nuit à un cran.',
    quits: 'hungry',
    hello: '« Je vous préviens, la carte est exacte. C’est la Route qui se trompe. »',
    bye: '« Je ne dessine pas dans le noir. »',
  },
  braconnier: {
    id: 'braconnier',
    name: 'Sosthène',
    who: 'Braconnier de braise. Il gratte les os du dieu, la nuit, avec une cuillère.',
    gain: 'À chaque os du dieu, 1 cran d’avance de plus.',
    demand: 'Pas une pièce à la Compagnie. Elle lui doit une main.',
    quits: 'toll',
    hello: '« Il m’en reste une. C’est la bonne. »',
    bye: '« Vous leur avez payé ma main, là. »',
  },
  veuve: {
    id: 'veuve',
    name: 'Marthe Sillon',
    who: 'La veuve d’un cocher. Elle siffle, et les bêtes lèvent la tête.',
    gain: 'Grand-Mère part tendre à chaque poursuite : une fois, elle améliore un ordre d’un degré.',
    demand: 'Un salaire : 4 po par étape, pour les orphelins du métier.',
    quits: 'wage',
    hello: '« Elle a les pieds secs, votre bête. On ne vous a rien appris ? »',
    bye: '« Ce n’est pas pour moi que je demandais. »',
  },
};
export const PASSENGER_IDS = Object.keys(PASSENGERS) as PassengerId[];
