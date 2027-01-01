/**
 * Rogue Riders : l'histoire de Maëlys (réponses de Rémi, 01/01/2027, 20 h 30). Noble déchue, langue
 * soignée, franche jusqu'à l'impolitesse. Exécutrice d'une armée, elle a raté exprès un condamné ; il
 * tue depuis, et l'appelle « ma bienfaitrice ». Avec un Capitaine, c'est elle qui fait le premier pas.
 */
import type { RiderTale } from './riderTales.ts';
import { node, say, sees, says, they } from './taleTools.ts';

export const MAELYS_TALE: RiderTale = {
  name: 'Maëlys',
  guest: 'Vaudrac',
  face: 'gracie-manque',
  steps: ['cible', 'potence', 'repos'],
  night: { friend: 'amie', heart: 'coeur' },
  quest: {
    name: 'Le Manqué',
    text: 'Corentin Vaudrac et ses Graciés, tous sauvés de la corde. Il y a quatre ans, Maëlys a tiré deux doigts à gauche. Rien n’oblige à y aller.',
    pursuit: 'manque',
  },
  scenes: {
    // --------------------------------------------------------------------------------------------
    cible: {
      name: 'Cent vingt pas',
      nodes: {
        debut: node(
          [
            sees(
              'Maëlys tire sur une caisse, à la lanterne. Douze flèches, un seul trou. Elle vous a entendu venir depuis longtemps.',
            ),
            says(
              'Vous marchez du talon. C’est laid, et cela s’entend à deux cents pas. Bonsoir, Capitaine.',
            ),
          ],
          [
            say('belle', 'Tu me regardes marcher, donc.', 'regarde', { bond: 1, heart: 1 }),
            say('tir', 'Joli tir.', 'tir'),
            say('sol', 'Je marche comme un homme que le sol admire.', 'sol', {
              bond: 1,
              kit: 'tropiqueur',
            }),
            say('tot', 'Et moi, je trouve que tu lâches trop tôt.', 'tot', {
              bond: 1,
              kit: 'garance',
            }),
            say('ordre', 'Va dormir. C’est un ordre.', 'ordre', { bond: -1 }),
          ],
        ),
        regarde: node(
          [
            says(
              'Je regarde tout ce qui bouge. Ne vous en flattez pas : hier, c’était une chèvre.',
            ),
            says('Elle avait plus d’allure.'),
          ],
          [
            say('metier', 'Où as-tu appris à tirer ?', 'metier'),
            say('maison', 'Et à parler ?', 'maison'),
          ],
        ),
        tir: node(
          [
            says(
              'Non. La troisième a dévié d’un doigt. Vous dites « joli » parce que vous n’y connaissez rien. C’est aimable, mais cela ne m’aide pas.',
            ),
          ],
          [
            say('metier', 'Où as-tu appris ?', 'metier'),
            say('maison', 'Tu parles toujours comme ça ?', 'maison'),
          ],
        ),
        sol: node(
          [
            says('Le sol vous supporte. C’est autre chose.'),
            sees('Elle regarde votre pagne, puis le ciel, comme pour le prendre à témoin.'),
          ],
          [say('metier', 'Et toi, qui t’a appris à tirer ?', 'metier')],
        ),
        tot: node(
          [
            sees(
              'Elle vise, attend une respiration de plus, et lâche. La flèche fend la précédente en deux.',
            ),
            says('Vous avez raison. C’est extrêmement désagréable.'),
          ],
          [say('metier', 'Qui t’a appris le reste ?', 'metier')],
        ),
        ordre: node(
          [
            says(
              'Je vous obéirai au combat. La nuit, je trouve vos ordres d’assez mauvais goût. Et je ne dors pas.',
            ),
          ],
          [say('metier', 'Depuis quand ?', 'metier')],
        ),
        maison: node(
          [
            says(
              'Chez les Hautecombe, on apprenait la révérence avant la marche. Puis mon père a joué le domaine aux cartes. Il m’est resté les manières et l’arc. L’arc nourrit mieux.',
            ),
          ],
          [say('metier', 'Et tu t’es engagée.', 'metier')],
        ),
        metier: node(
          [
            says(
              'L’armée du Levant m’a prise à vingt ans. On a vite vu que je ne tremblais pas. Alors on m’a donné les condamnés.',
            ),
            sees('Elle retire ses flèches de la caisse, une par une, sans se presser.'),
            says(
              'À cent vingt pas, un tireur, une flèche. C’est plus digne que la corde, paraît-il. Je n’ai jamais eu à tirer deux fois.',
            ),
          ],
          [
            say('combien', 'Combien ?', 'combien'),
            say('rien', 'Et cela ne te faisait rien ?', 'rien'),
          ],
        ),
        combien: node(
          [
            says(
              'Quarante et un. Je connais les noms. Ne me demandez pas de les dire, je le ferais.',
            ),
          ],
          [say('jamais', 'Et tu n’as jamais raté ?', 'jamais')],
        ),
        rien: node(
          [
            says(
              'Si. Cela me faisait quelque chose après, vers trois heures du matin. L’intendance ne fournissait rien pour cela.',
            ),
          ],
          [say('jamais', 'Et tu n’as jamais raté ?', 'jamais', { bond: 1 })],
        ),
        jamais: node(
          [
            sees('Le silence dure un peu trop pour elle.'),
            says(
              'Une fois. Il s’appelait Corentin Vaudrac. Il souriait. Il m’a demandé si j’avais bien dormi. Personne ne m’avait demandé cela depuis des mois.',
            ),
            says('J’ai tiré deux doigts à gauche. Le vent, ai-je dit. Il n’y avait pas de vent.'),
          ],
          [
            say('sauve', 'Tu as sauvé un homme.', 'sauve', { bond: 1 }),
            say('depuis', 'Qu’est-il devenu ?', 'depuis'),
          ],
        ),
        sauve: node(
          [says('C’est ce que j’ai cru onze jours durant. C’était très agréable.')],
          [say('depuis', 'Et le douzième ?', 'depuis')],
        ),
        depuis: node(
          [
            says(
              'Le douzième jour, il a pendu le greffier qui avait écrit sa sentence. Depuis, il ouvre les prisons, et il garde ceux qui lui ressemblent. On l’appelle le Manqué.',
            ),
            says(
              'Il porte ma flèche au cou. Il m’envoie des lettres. Elles commencent par « Ma bienfaitrice ».',
            ),
          ],
          [
            say('lettres', 'Qu’est-ce qu’elles disent ?', 'lettres'),
            say('morts', 'Ces morts-là ne sont pas les tiens.', 'morts', { bond: 1 }),
            say('viser', 'Il fallait mieux viser.', 'viser', { bond: 1 }),
          ],
        ),
        lettres: node(
          [
            says(
              'Qu’il vit pour deux, et qu’il pense à moi à chaque fois. L’orthographe est irréprochable. C’est le plus pénible.',
            ),
          ],
          [say('ou', 'Où est-il ?', 'carte')],
        ),
        morts: node(
          [
            says(
              'Vous avez du cœur, et vous comptez mal. Vingt-six, à ce jour. Je les ai ajoutés aux miens.',
            ),
          ],
          [say('ou', 'Où est-il ?', 'carte')],
        ),
        viser: node(
          [says('Enfin quelqu’un qui le dit. Merci. C’est odieux, et c’est exact.')],
          [say('ou', 'Où est-il ?', 'carte')],
        ),
        carte: node(
          [
            says(
              'Tout près. Il campe toujours là où je peux le voir. J’ai marqué l’endroit. Je ne vous demande rien : j’ai une flèche, et cette fois, il n’y aura pas de vent.',
            ),
          ],
          [
            say('irons', 'On ira ensemble.', undefined, { bond: 1, quest: true }),
            say('verrons', 'Si la route le permet.', undefined, { quest: true }),
          ],
        ),
      },
    },
    // --------------------------------------------------------------------------------------------
    potence: {
      name: 'Deux doigts à gauche',
      nodes: {
        debut: node(
          [
            sees(
              'Le Manqué est assis contre une roue brisée, une flèche dans l’épaule, avec l’air d’un homme qu’on vient de servir. Autour de lui, les Graciés ont posé leurs armes.',
            ),
            they('Ma bienfaitrice. Vous avez maigri. Avez-vous bien dormi ?'),
            says('Mal. C’est votre faute. Taisez-vous.'),
          ],
          [
            say('pourquoi', '(À Vaudrac.) Pourquoi tous ces morts ?', 'pourquoi'),
            say('tir', '(À Maëlys.) C’est ton tir.', 'tir'),
          ],
        ),
        pourquoi: node(
          [
            they(
              'Des juges, des greffiers, deux bourreaux. Pas un innocent, Capitaine, j’y veille. Elle m’a rendu la vie, je n’allais pas la gaspiller.',
            ),
            says('Le greffier avait un fils. Il m’a demandé, très poliment, où était son père.'),
            sees('Pour la première fois, le sourire de Vaudrac bouge un peu.'),
          ],
          [say('tir', 'Maëlys ?', 'tir')],
        ),
        tir: node(
          [
            sees(
              'Elle a encoché. Elle vise à trois pas comme elle visait à cent vingt. La corde ne tremble pas. Sa voix, un peu.',
            ),
            says(
              'J’ai toujours tiré parce qu’un autre avait décidé. Je vous demande votre avis, Capitaine, et c’est la dernière fois que je le demande à quelqu’un.',
            ),
            they('Prenez votre temps. Il n’y a pas de vent.'),
          ],
          [
            say('tuer', 'Finis ce que tu as commencé.', 'sentence', {
              fx: {
                text: 'Une flèche. Il avait raison : il n’y avait pas de vent. Sa tête était mise à prix, et le prix est bon.',
                gold: 30,
                flag: 'maelys-sentence',
              },
            }),
            say('grace', 'Laisse-le vivre. Et qu’il le mérite, cette fois.', 'grace', {
              fx: {
                text: 'Les Graciés se relèvent un par un. Personne ne leur a dit qu’ils pouvaient. C’est la première fois qu’ils demandent.',
                heroPoint: true,
                flag: 'maelys-grace',
              },
            }),
            say('toi', 'Non. Décide, toi.', 'choisit', { bond: 2 }),
          ],
        ),
        choisit: node(
          [
            says('Vous êtes insupportable.'),
            sees(
              'L’arc monte, redescend. Elle respire. Puis elle regarde Vaudrac, enfin, et non sa poitrine.',
            ),
            says('Alors je vous rate, monsieur. Exprès, et devant témoins.'),
          ],
          [
            say('fin', '(La laisser faire.)', 'grace', {
              fx: {
                text: 'La flèche part vers le ciel. Tout le monde la regarde monter. Elle retombe très loin, et ne touche personne.',
                heroPoint: true,
                flag: 'maelys-grace',
              },
            }),
          ],
        ),
        sentence: node(
          [
            sees(
              'Il tombe comme on s’assied. Sa main cherche la vieille flèche à son cou. Elle la prend, la casse, et lui ferme les yeux.',
            ),
            says('Quarante-deux. Celui-là, je l’ai connu.'),
            says('Ne me consolez pas. Restez là un moment, ce sera suffisant.'),
          ],
          [
            say('rester', '(Rester là.)', undefined, { bond: 1 }),
            say('fin', 'La route n’attend pas.'),
          ],
        ),
        grace: node(
          [
            sees('Elle prend la vieille flèche au cou de Vaudrac, et la casse sur son genou.'),
            says(
              'Vous me devez vingt-six vies, monsieur. Vous commencerez demain. Si vous en prenez une de plus, je le saurai, et je serai à cent vingt pas.',
            ),
            they('Ce sera un honneur, dans les deux cas.'),
          ],
          [say('fin', 'En route.')],
        ),
      },
    },
    // --------------------------------------------------------------------------------------------
    repos: {
      name: 'Bien dormi',
      nodes: {
        amie: node(
          [
            sees('Maëlys a posé son arc. C’est assez rare pour que deux gardes soient venus voir.'),
            says('Capitaine. Asseyez-vous, et marchez moins fort.'),
          ],
          [
            say('dormi', 'Tu as bien dormi ?', 'dormi', { bond: 1 }),
            say('arc', 'Et ton arc ?', 'arc'),
          ],
        ),
        dormi: node(
          [
            sees(
              'Elle ouvre la bouche, la referme. Puis elle rit. C’est un rire bref, bien élevé, et qui n’avait pas servi.',
            ),
            says('Six heures d’affilée. C’est indécent.'),
          ],
          [say('suite', 'Tu voulais me dire quelque chose.', 'verite')],
        ),
        arc: node(
          [says('Il se repose. Il paraît que cela se fait.')],
          [say('suite', 'Et toi ?', 'verite')],
        ),
        verite: node(
          [
            says(
              'Je vais vous dire une chose désagréable, car je n’en sais pas dire d’autres. Vous vous exposez trop, vous criez trop, et vos cartes sont mal pliées.',
            ),
            says('Et je n’ai jamais si bien tiré que derrière vous.'),
          ],
          [
            say('merci', 'C’est le plus beau compliment qu’on m’ait fait.', undefined, {
              bond: 1,
              fx: {
                text: 'Elle vous laisse une flèche à l’empennage bleu. « Gardez-la. Si vous la perdez, je vous en ferai une autre. Ne la perdez pas. »',
                flag: 'maelys-amie',
                heroPoint: true,
              },
            }),
            say('cartes', 'Mes cartes sont pliées comme mes ennemis.', undefined, {
              bond: 1,
              kit: 'tropiqueur',
              fx: {
                text: 'Elle replie la carte elle-même, en huit, sans un mot. À l’intérieur, elle a glissé une flèche à l’empennage bleu. « Gardez-la. Ne la pliez pas. »',
                flag: 'maelys-amie',
                heroPoint: true,
              },
            }),
          ],
        ),
        coeur: node(
          [
            sees(
              'On frappe. Un seul coup, bien au milieu de la porte. C’est une flèche. Un billet y est noué : « Ouvrez. »',
            ),
            sees(
              'Maëlys est derrière, très droite, gants à la main, cheveux défaits. Elle a répété. Cela se voit, et cela la contrarie.',
            ),
            says(
              'J’ai tourné la phrase de plusieurs façons. La plus courte est la meilleure. Vous me plaisez. Beaucoup. Depuis un certain temps. J’ai la date, si cela vous intéresse.',
            ),
          ],
          [
            say('date', 'Quelle date ?', 'date', { bond: 1 }),
            say('aussi', 'Toi aussi, tu me plais.', 'aussi', { heart: 1 }),
            say('normal', 'C’est normal. Je plais aussi aux chèvres.', 'date', {
              heart: 1,
              kit: 'tropiqueur',
            }),
            say('amis', 'Je t’estime, Maëlys. Mais comme une amie.', 'amis'),
          ],
        ),
        date: node(
          [
            says(
              'Un mardi. Vous étiez couvert de poussière, vous hurliez sur un char, et vous avez ramassé mes flèches sans que je le demande. Les douze. Personne ne compte les douze.',
            ),
          ],
          [
            say('aussi', 'J’attendais que tu le remarques.', 'aussi', { heart: 1 }),
            say('amis', 'C’était pour les flèches. Restons amis.', 'amis'),
          ],
        ),
        aussi: node(
          [
            says('Bien. C’est réglé.'),
            sees('Elle reste là. Il est clair que le plan s’arrêtait à cette phrase.'),
            says('Je ne sais absolument pas ce qu’on fait ensuite. On ne m’a appris que le bal.'),
          ],
          [
            say('bal', 'Alors, on danse.', 'danse', { heart: 1 }),
            say('assis', 'On peut commencer par s’asseoir.', 'assis', { bond: 1 }),
          ],
        ),
        danse: node(
          [
            sees(
              'Il n’y a pas de musique, et le plancher penche. C’est elle qui conduit. Elle vous marche sur le pied, et ne s’excuse pas.',
            ),
            says('Vous dansez du talon. C’est laid.'),
            sees('Elle ne vous lâche pas.'),
          ],
          [
            say('embrasser', '(Vous pencher vers elle.)', 'porte', { heart: 2 }),
            say('tourner', '(Continuer de tourner.)', 'porte', { bond: 1 }),
          ],
        ),
        assis: node(
          [
            sees(
              'Elle s’assied tout contre vous, le dos droit, comme à table. Au bout d’un moment, sa tête se pose sur votre épaule, avec précaution, comme on pose une arme chargée.',
            ),
          ],
          [
            say('bouger', '(Ne plus bouger.)', 'matin', { bond: 1 }),
            say('embrasser', '(Vous pencher vers elle.)', 'porte', { heart: 2 }),
          ],
        ),
        porte: node(
          [
            sees(
              'Elle vous arrête d’un doigt. « Celui-là est à moi », dit-elle, et c’est elle qui vous embrasse. Puis, sans se retourner, elle ferme la porte du pied.',
            ),
          ],
          [say('matin', '(Le matin.)', 'matin')],
        ),
        matin: node(
          [
            sees(
              'Au matin, elle dort encore. Toute droite, les mains croisées, comme une gisante qui aurait gagné. Il est presque midi.',
            ),
            says('Ne dites rien. Huit heures. Si vous le racontez, je vous manque d’un doigt.'),
          ],
          [
            say('fin', '(Ne rien dire.)', undefined, {
              fx: {
                text: 'Toute la journée, elle sourit à des gens qui n’ont rien fait pour le mériter. Le convoi s’en inquiète.',
                flag: 'maelys-coeur',
                heroPoint: true,
              },
            }),
          ],
        ),
        amis: node(
          [
            sees('Elle remet ses gants, un doigt après l’autre.'),
            says('C’est net. Je préfère. Je vous en voudrai jusqu’à jeudi.'),
          ],
          [say('assis', 'Assieds-toi quand même.', 'verite', { bond: 1 })],
        ),
      },
    },
  },
};
