/**
 * Rogue Riders : ce que les Riders ont à dire (demande de Rémi, 01/01/2027). Ils viennent d'eux-mêmes
 * trouver le Capitaine à une halte. Une histoire se joue en trois temps : une confidence, un lieu marqué
 * sur la carte où l'on peut aller ou non, puis une nuit. Selon ce que l'on répond, on finit amis, ou plus.
 *
 * Les romances sont entre un homme et une femme (choix de Rémi) : `heart` n'est proposé que là. Tout le
 * monde est majeur, et la porte se ferme avant la suite.
 */
import type { FootFx } from './foot.ts';
import type { KitId } from '../survival/heroes.ts';
import { LUCIEN_TALE } from './riderLucien.ts';
import { MAELYS_TALE } from './riderMaelys.ts';
import { ORME_TALE } from './riderOrme.ts';
import { VALERE_TALE } from './riderValere.ts';
import { ZELIE_TALE } from './riderZelie.ts';

export type RiderId = 'ysolde' | 'lucien' | 'maelys' | 'orme' | 'valere' | 'zelie';
export type RiderSceneId =
  | 'veillee'
  | 'cercueil'
  | 'nuit'
  | 'tour'
  | 'boite'
  | 'rideau'
  | 'cible'
  | 'potence'
  | 'repos'
  | 'eclair'
  | 'racines'
  | 'beautemps'
  | 'gala'
  | 'noces'
  | 'duel'
  | 'carnet'
  | 'grumeau'
  | 'essai';

export interface RiderLine {
  /** Sans nom : ce que l'on voit. `guest` : quelqu'un d'autre (RiderTale.guest). */
  who?: 'rider' | 'guest';
  /** `{capitaine}` : son nom. */
  text: string;
}
export interface RiderOption {
  id: string;
  name: string;
  /** Nœud suivant ; absent : la conversation s'arrête là. */
  to?: string;
  /** Ce qu'elle en pense. */
  bond?: number;
  /** Un pas vers autre chose que l'amitié : proposé seulement si une romance est possible. */
  heart?: number;
  kit?: KitId;
  fx?: FootFx;
  /** Le lieu est marqué sur la carte. */
  quest?: boolean;
}
export interface RiderNode {
  lines: readonly RiderLine[];
  options: readonly RiderOption[];
}
export interface RiderSceneDef {
  /** Au registre. */
  name: string;
  nodes: Readonly<Record<string, RiderNode>>;
}
export interface RiderTale {
  name: string;
  /** Qui d'autre prend la parole dans ses scènes. */
  guest?: string;
  /** Son portrait ; sans lui, son nom en minuscules. */
  face?: string;
  /** Une amitié, et rien d'autre, quel que soit le Capitaine. */
  friendOnly?: boolean;
  /** Les trois temps : la confidence, après la quête, la nuit. */
  steps: readonly [RiderSceneId, RiderSceneId, RiderSceneId];
  /** Par où commence la nuit : en amis, ou plus. */
  night: { friend: string; heart: string };
  /** Le lieu de la quête, sur la carte. */
  quest: { name: string; text: string; pursuit: string };
  scenes: Readonly<Partial<Record<RiderSceneId, RiderSceneDef>>>;
}

const sees = (text: string): RiderLine => ({ text });
const says = (text: string): RiderLine => ({ who: 'rider', text });

export const RIDER_TALES: Readonly<Record<RiderId, RiderTale>> = {
  lucien: LUCIEN_TALE,
  maelys: MAELYS_TALE,
  orme: ORME_TALE,
  valere: VALERE_TALE,
  zelie: ZELIE_TALE,
  ysolde: {
    name: 'Ysolde',
    steps: ['veillee', 'cercueil', 'nuit'],
    night: { friend: 'amie', heart: 'coeur' },
    quest: {
      name: 'Le cercueil d’Ysolde',
      text: 'Mortemain et Filles, pompes funèbres roulantes. Nombreux, et très polis. Rien n’oblige à y aller.',
      pursuit: 'mortemain',
    },
    scenes: {
      // ------------------------------------------------------------------------------------------
      veillee: {
        name: 'Une seule bougie',
        nodes: {
          debut: {
            lines: [
              sees(
                'Une bougie, loin des autres feux. Ysolde est assise à côté, robe noire, bottes croisées, un registre ouvert sur les genoux. Elle ne lève pas les yeux.',
              ),
              says(
                'Vous marchez comme quelqu’un qui n’a jamais été enterré. Asseyez-vous, Capitaine.',
              ),
            ],
            options: [
              { id: 'ecris', name: 'Qu’est-ce que tu écris ?', to: 'noms' },
              {
                id: 'deja',
                name: 'Et toi, tu parles comme quelqu’un qui l’a été.',
                to: 'metier',
                bond: 1,
              },
              {
                id: 'place',
                name: 'Je m’assieds si tu me fais un peu de place.',
                to: 'place',
                bond: 1,
                heart: 1,
              },
              {
                id: 'bougie',
                name: 'Écris que je suis encore plus beau à la bougie.',
                to: 'place',
                bond: 1,
                heart: 1,
                kit: 'tropiqueur',
              },
              { id: 'vite', name: 'Il est tard. Fais vite.', to: 'vite', bond: -1 },
            ],
          },
          place: {
            lines: [
              says('Oh. Il est joueur.'),
              sees(
                'Elle se décale d’une largeur de main, pas plus. Elle sent la cire froide et la violette.',
              ),
              says('Je note les morts de la journée. Les leurs, surtout. Ne soyez pas jaloux.'),
            ],
            options: [
              { id: 'pourquoi', name: 'Pourquoi les leurs ?', to: 'noms' },
              {
                id: 'page',
                name: 'Et moi, j’aurai droit à une page ?',
                to: 'page',
                heart: 1,
              },
            ],
          },
          page: {
            lines: [
              says(
                'Pas avant longtemps. J’en ai gardé une belle, au milieu, là où le registre s’ouvre tout seul.',
              ),
              sees('Elle a dit cela sans sourire. C’est le bout de ses oreilles qui a rougi.'),
            ],
            options: [{ id: 'metier', name: 'Où as-tu appris ça ?', to: 'metier' }],
          },
          vite: {
            lines: [
              says('Tout le monde dit cela. Et puis tout le monde a le temps, à la fin.'),
              sees('Elle souffle sur l’encre, et tourne une page.'),
            ],
            options: [
              { id: 'pardon', name: 'Pardon. Je t’écoute.', to: 'metier', bond: 1 },
              { id: 'noms', name: 'Qu’est-ce que c’est, ce registre ?', to: 'noms' },
            ],
          },
          noms: {
            lines: [
              says(
                'Des noms. Personne ne les prend, alors je m’en charge. Celui qui avait une dent en or s’appelait Mathurin. Il jurait très bien.',
              ),
            ],
            options: [
              { id: 'tuer', name: 'Il voulait nous tuer.', to: 'liens' },
              { id: 'metier', name: 'C’est une drôle d’habitude.', to: 'metier' },
              {
                id: 'bien',
                name: 'C’est bien que quelqu’un le fasse.',
                to: 'metier',
                bond: 1,
              },
            ],
          },
          liens: {
            lines: [says('Oui. Cela crée des liens.')],
            options: [{ id: 'metier', name: 'D’où te vient cette habitude ?', to: 'metier' }],
          },
          metier: {
            lines: [
              says(
                'De mon premier métier. J’étais pleureuse, chez Mortemain et Filles. Pompes funèbres roulantes, discrétion, fleurs en supplément. Un inconnu par jour, et j’y mettais du mien.',
              ),
              says(
                'Et puis un matin, au milieu d’un psaume, le sang s’est réveillé. J’ai mis le feu au corbillard, au prêtre et à ma réputation.',
              ),
            ],
            options: [
              { id: 'pretre', name: 'Au prêtre aussi ?', to: 'pretre', bond: 1 },
              { id: 'sang', name: 'Le sang ?', to: 'sang' },
              { id: 'partir', name: 'Et ils t’ont laissée partir ?', to: 'dette' },
            ],
          },
          pretre: {
            lines: [says('Les sourcils, surtout. Il en a refait d’autres, mais moins convaincus.')],
            options: [
              { id: 'sang', name: 'Et ce sang qui se réveille ?', to: 'sang' },
              { id: 'partir', name: 'Et ils t’ont laissée partir ?', to: 'dette' },
            ],
          },
          sang: {
            lines: [
              says(
                'Une de mes grands-mères s’est mal conduite avec un dragon. Ou très bien, selon qui raconte. Il m’en reste la main chaude et un mauvais sommeil.',
              ),
            ],
            options: [
              {
                id: 'main',
                name: '(Lui tendre la main, pour voir.)',
                to: 'main',
                heart: 1,
                bond: 1,
              },
              { id: 'partir', name: 'Et tes patrons t’ont laissée partir ?', to: 'dette' },
            ],
          },
          main: {
            lines: [
              sees(
                'Elle regarde votre main comme un cadeau mal emballé. Puis elle pose la sienne dessus. On dirait une pierre qui a passé la journée au soleil.',
              ),
              says('Voilà. Maintenant, vous savez quelque chose de moi, et il fait moins froid.'),
            ],
            options: [{ id: 'partir', name: 'Et tes patrons, dans tout ça ?', to: 'dette' }],
          },
          dette: {
            lines: [
              says(
                'C’est là que cela devient gênant. Chez Mortemain, on paie son monde en nature. J’ai reçu mon cercueil d’avance : ébène, soie rouge, à mes mesures d’il y a dix ans.',
              ),
              says(
                'Il est à mon nom. Il roule derrière nous depuis les Salines, et ils tiennent à le livrer plein.',
              ),
            ],
            options: [
              { id: 'prendre', name: 'Alors on va le leur prendre.', to: 'marque', bond: 1 },
              { id: 'laisser', name: 'Pourquoi ne pas le leur laisser ?', to: 'dedans' },
              { id: 'moment', name: 'Ce n’est pas le moment, Ysolde.', to: 'moment', bond: -1 },
            ],
          },
          dedans: {
            lines: [
              says(
                'Parce qu’il y a quelque chose dedans. Quelque chose à moi. Je préfère vous le montrer que vous le dire.',
              ),
            ],
            options: [
              { id: 'prendre', name: 'Montre-moi, alors.', to: 'marque', bond: 1 },
              { id: 'moment', name: 'Une autre fois.', to: 'moment' },
            ],
          },
          moment: {
            lines: [
              says('Cela ne l’est jamais. C’est même leur devise, peinte sur le côté.'),
              sees('Elle a déjà sorti votre carte de sa manche. Elle la pose entre vous.'),
            ],
            options: [{ id: 'carte', name: 'Qu’est-ce que tu as écrit dessus ?', to: 'marque' }],
          },
          marque: {
            lines: [
              says(
                'Je vous ai marqué l’endroit où ils passent, à l’encre noire. Je n’en ai pas d’autre. Ils seront nombreux, et très polis. On peut aussi passer à côté : ils ont l’habitude d’attendre.',
              ),
            ],
            options: [
              { id: 'irons', name: 'On ira.', bond: 1, quest: true },
              { id: 'verrons', name: 'Si la route le permet.', quest: true },
              {
                id: 'gagne',
                name: 'Et qu’est-ce que j’y gagne ?',
                to: 'gratitude',
                heart: 1,
              },
            ],
          },
          gratitude: {
            lines: [
              says('Ma gratitude.'),
              sees('Elle referme le registre, souffle la bougie, et se lève dans le noir.'),
              says('Elle est bien plus dangereuse qu’eux.'),
            ],
            options: [{ id: 'bien', name: 'J’y survivrai.', bond: 1, quest: true }],
          },
        },
      },
      // ------------------------------------------------------------------------------------------
      cercueil: {
        name: 'Le cercueil d’Ysolde',
        nodes: {
          debut: {
            lines: [
              sees(
                'Le grand corbillard est couché sur le flanc. Le cercueil a glissé dans la poussière sans une éraflure. Sur la plaque de cuivre : YSOLDE. Pas de date. Ils avaient laissé la place.',
              ),
              says(
                'Il est plus petit que dans mon souvenir. Ou c’est moi qui prends de la place, maintenant.',
              ),
            ],
            options: [
              {
                id: 'nouvelle',
                name: 'C’est plutôt une bonne nouvelle.',
                to: 'ouvrir',
                bond: 1,
              },
              {
                id: 'exacte',
                name: 'Tu prends exactement la place qu’il faut.',
                to: 'ouvrir',
                bond: 1,
                heart: 1,
              },
              { id: 'ouvre', name: 'On l’ouvre ?', to: 'ouvrir' },
            ],
          },
          ouvrir: {
            lines: [
              sees(
                'Sur la soie rouge, une écaille noire, large comme la main, encore tiède. Et des feuilles, par dizaines. Son écriture, en plus rond.',
              ),
              says(
                'Mes morts. Ceux des six premières années. J’ai cru qu’ils les avaient brûlés avec mes gages.',
              ),
            ],
            options: [
              { id: 'lire', name: 'Lis-m’en un.', to: 'lire', bond: 1 },
              {
                id: 'taire',
                name: '(Ne rien dire, et rester à côté d’elle.)',
                to: 'taire',
                bond: 1,
              },
              { id: 'ecaille', name: 'Et l’écaille ?', to: 'ecaille' },
            ],
          },
          lire: {
            lines: [
              says(
                'Josépha, lavandière. Elle chantait faux et elle le savait. J’ai pleuré pour de vrai, ce jour-là. Ils ont retenu la différence sur ma paie.',
              ),
              sees('Elle plie la feuille en quatre et la glisse contre elle, pas dans la pile.'),
            ],
            options: [{ id: 'boite', name: 'Et la boîte ?', to: 'boite' }],
          },
          taire: {
            lines: [
              sees(
                'Elle lit tout, debout, à voix basse. Cela prend longtemps. Personne au convoi ne demande pourquoi l’on ne repart pas. À la fin, elle a l’épaule contre la vôtre.',
              ),
              says('Merci. Les gens parlent toujours, à ce moment-là. C’est épuisant.'),
            ],
            options: [{ id: 'boite', name: 'Qu’est-ce qu’on fait de la boîte ?', to: 'boite' }],
          },
          ecaille: {
            lines: [
              says('Ma grand-mère. Ou lui. On se ressemble beaucoup, dans la famille.'),
              sees('Elle la pose contre sa joue une seconde. Il y a de la fumée, un peu.'),
            ],
            options: [{ id: 'boite', name: 'Et la boîte ?', to: 'boite' }],
          },
          boite: {
            lines: [
              says(
                'Je n’ai jamais su quoi faire d’une boîte à mes mesures. Décidez, Capitaine. Je vous préviens, j’aurai un avis.',
              ),
            ],
            options: [
              {
                id: 'bruler',
                name: 'On la brûle, et on se réchauffe.',
                to: 'feu',
                bond: 1,
                fx: {
                  text: 'L’ébène brûle bleu, et longtemps.',
                  fuel: 4,
                  heroPoint: true,
                  flag: 'ysolde-brulee',
                },
              },
              {
                id: 'garder',
                name: 'Garde-la. C’est un bon lit.',
                to: 'lit',
                fx: { text: 'On la cale entre deux caisses.', flag: 'ysolde-lit' },
              },
              {
                id: 'donner',
                name: 'Donnons-la à quelqu’un qui en a besoin.',
                to: 'don',
                bond: 1,
                fx: {
                  text: 'Une famille de Dételés attendait, un peu plus loin, avec une pelle et rien d’autre.',
                  rep: ['deteles', 1],
                  card: 2,
                  flag: 'ysolde-donnee',
                },
              },
            ],
          },
          feu: {
            lines: [
              says(
                'Dix ans de cauchemars, et cela fait de très jolies braises. J’aurais dû être incendiaire tout de suite.',
              ),
              sees('Elle a jeté la plaque en dernier. Elle n’a gardé que les noms, et l’écaille.'),
            ],
            options: [{ id: 'fin', name: 'En route.' }],
          },
          lit: {
            lines: [
              says(
                'Vous n’imaginez pas comme on y dort bien. Aucun courant d’air, et personne ne vient vous demander l’heure.',
              ),
              sees('Elle y a déjà mis un coussin. Et un second, après réflexion.'),
            ],
            options: [{ id: 'fin', name: 'En route.' }],
          },
          don: {
            lines: [
              sees(
                'Elle retire la plaque elle-même, avec l’ongle. Puis elle demande le nom du vieux, le répète deux fois, et l’écrit dans son registre.',
              ),
              says(
                'Il ira très bien dedans. Il avait de belles épaules. Merci de ne pas avoir ri.',
              ),
            ],
            options: [{ id: 'fin', name: 'En route.' }],
          },
        },
      },
      // ------------------------------------------------------------------------------------------
      nuit: {
        name: 'La page du milieu',
        nodes: {
          amie: {
            lines: [
              sees(
                'Tout le monde dort, sauf Grand-Mère, qui fait semblant. Ysolde arrive avec deux gobelets et une bouteille sans étiquette.',
              ),
              says(
                'Vin de messe. Je l’ai volé chez Mortemain, avec l’intention de le boire à un enterrement. Personne n’est mort aujourd’hui. J’ai pensé que cela comptait.',
              ),
            ],
            options: [
              { id: 'boire', name: 'À ceux qui ne sont pas morts.', to: 'registre', bond: 1 },
              { id: 'page', name: 'Et ce registre, tu l’as fini ?', to: 'registre' },
            ],
          },
          registre: {
            lines: [
              says(
                'J’ai fini votre page. C’est la seule de tout le registre où je n’ai pas mis de date. Je vous la lis ?',
              ),
              says(
                '« Capitaine. S’arrête quand on lui demande. Rit au mauvais moment, mais avec le bon visage. À enterrer en dernier. »',
              ),
            ],
            options: [
              {
                id: 'touche',
                name: 'C’est la plus belle chose qu’on ait écrite sur moi.',
                to: 'finamie',
                bond: 1,
              },
              { id: 'rire', name: '(Rire, au mauvais moment.)', to: 'finamie' },
            ],
          },
          finamie: {
            lines: [
              sees(
                'Elle trinque contre votre gobelet, puis contre la ridelle, puis contre la nuit.',
              ),
              says('Ne mourez pas, d’accord ? J’ai horreur de recommencer une page.'),
            ],
            options: [
              {
                id: 'fin',
                name: 'D’accord.',
                fx: {
                  text: 'Elle vous a cousu quelque chose dans la doublure. On ne sent rien, sauf que c’est chaud.',
                  flag: 'ysolde-amie',
                  heroPoint: true,
                },
              },
            ],
          },
          coeur: {
            lines: [
              sees(
                'On frappe au montant de votre roulotte. Deux coups, puis un troisième, pour la politesse. Ysolde a lâché ses cheveux et oublié ses bottes.',
              ),
              says(
                'J’ai fini le registre. Il ne me reste qu’une page, la vôtre. Je n’arrive à rien écrire, et cela m’agace énormément.',
              ),
            ],
            options: [
              { id: 'voix', name: 'Essaie de vive voix.', to: 'heure', heart: 1 },
              {
                id: 'bras',
                name: 'Commence par mes bras. Tout le monde commence par mes bras.',
                to: 'bras',
                heart: 1,
                kit: 'tropiqueur',
              },
              {
                id: 'finie',
                name: 'C’est peut-être qu’elle n’est pas finie.',
                to: 'heure',
                bond: 1,
              },
              { id: 'amis', name: 'Je t’aime bien, Ysolde. Comme amie.', to: 'amis' },
            ],
          },
          amis: {
            lines: [
              sees('Elle hoche la tête, deux fois, comme on range quelque chose de fragile.'),
              says(
                'C’est une très bonne page aussi. Poussez-vous, j’ai apporté du vin de messe, il serait vexé.',
              ),
            ],
            options: [{ id: 'registre', name: 'Lis-la-moi.', to: 'registre', bond: 1 }],
          },
          bras: {
            lines: [
              says(
                'J’y ai consacré trois lignes. J’ai barré la troisième, elle manquait de tenue.',
              ),
              sees('Elle les regarde quand même. Elle vérifie, en somme.'),
            ],
            options: [{ id: 'suite', name: 'Et après les bras ?', to: 'heure' }],
          },
          heure: {
            lines: [
              says(
                'J’ai passé six ans à regarder des gens trop tard. C’est un métier, regarder trop tard. Et vous, je vous regarde à l’heure. C’est très désagréable. Ne riez pas.',
              ),
            ],
            options: [
              { id: 'serieux', name: '(Ne pas rire.)', to: 'veut', bond: 1 },
              { id: 'veux', name: 'Qu’est-ce que tu veux, toi, Ysolde ?', to: 'veut', heart: 1 },
            ],
          },
          veut: {
            lines: [
              says(
                'Que tu ne meures pas demain. Et que tu arrêtes de parler ce soir. Dans l’ordre qui te plaira.',
              ),
              sees(
                'C’est la première fois qu’elle vous dit « tu ». Elle s’en aperçoit une seconde après vous. Elle tend la main, paume ouverte, et elle attend.',
              ),
            ],
            options: [
              { id: 'prendre', name: '(Prendre sa main.)', to: 'bougie', heart: 2 },
              {
                id: 'doucement',
                name: 'Reste. On n’est pas obligés de courir.',
                to: 'doucement',
                heart: 1,
                bond: 1,
              },
              {
                id: 'amis',
                name: 'Je ne peux pas, Ysolde. Mais reste boire un verre.',
                to: 'amis',
              },
            ],
          },
          bougie: {
            lines: [
              sees(
                'Elle est brûlante, et elle tremble un peu. Elle vous embrasse comme on signe : vite, puis lentement, pour être sûre que ce soit lisible.',
              ),
              sees(
                'Puis elle souffle la bougie. Dans le noir, elle a un rire que personne ne lui connaît. Dehors, Grand-Mère regarde poliment de l’autre côté.',
              ),
            ],
            options: [{ id: 'matin', name: '(Le matin.)', to: 'matin' }],
          },
          doucement: {
            lines: [
              sees(
                'Elle s’installe contre vous avec son registre, et tout son poids, d’un coup, comme quelqu’un qui pose enfin ses valises. Elle s’endort au milieu d’une phrase sur les lis.',
              ),
              sees('Vous n’avez plus froid de la nuit. Votre bras, lui, ne répond plus.'),
            ],
            options: [{ id: 'matin', name: '(Le matin.)', to: 'matin' }],
          },
          matin: {
            lines: [
              sees(
                'Il y a un peigne noir sur votre table, et le registre, ouvert tout seul à la page du milieu. En face de votre nom, trois mots, et pas de date : « Vivant. À surveiller. »',
              ),
              says('De très près.'),
            ],
            options: [
              {
                id: 'fin',
                name: '(Refermer le registre, sans la réveiller tout à fait.)',
                fx: {
                  text: 'Au convoi, personne n’a rien remarqué. Ils le répètent toute la matinée.',
                  flag: 'ysolde-coeur',
                  heroPoint: true,
                },
              },
            ],
          },
        },
      },
    },
  },
};
