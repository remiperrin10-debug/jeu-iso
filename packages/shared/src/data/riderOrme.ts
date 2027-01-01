/**
 * Rogue Riders : l'histoire d'Orme (réponses de Rémi, 01/01/2027, 20 h 30). Vieux gnome toulousain, sage
 * dont les proverbes ne veulent rien dire. L'orage le suit, il ne lui a jamais obéi. Un arbre, le dernier
 * du désert, s'est mis en marche pour trouver la pluie. Avec une Capitaine : cailloux et poèmes affreux.
 */
import type { RiderTale } from './riderTales.ts';
import { node, say, sees, says, they } from './taleTools.ts';

const PLANTED =
  'Il creuse avec ses mains, tasse la terre, et pose sa pipe à côté, pour qu’on retrouve l’endroit.';

export const ORME_TALE: RiderTale = {
  name: 'Orme',
  guest: 'Le chêne',
  face: 'chene-pere',
  steps: ['eclair', 'racines', 'beautemps'],
  night: { friend: 'ami', heart: 'coeur' },
  quest: {
    name: 'Un arbre qui marche',
    text: 'Le dernier chêne du désert s’est levé, et il cherche la pluie. La pluie, c’est Orme. Rien n’oblige à y aller.',
    pursuit: 'chene',
  },
  scenes: {
    // --------------------------------------------------------------------------------------------
    eclair: {
      name: 'Le ciel en laisse',
      nodes: {
        debut: node(
          [
            sees(
              'Un nuage, un seul, gros comme une charrette, pleut sur Orme et sur rien d’autre. Il fume sa pipe dessous, à l’abri d’une écuelle.',
            ),
            says(
              'Adieu, Capitaine. Approchez, approchez, c’est que de l’eau. Comme disaient les anciens : qui a un parapluie a deux mains gauches.',
            ),
          ],
          [
            say('proverbe', 'Qu’est-ce que ça veut dire ?', 'proverbe', { bond: 1 }),
            say('nuage', 'Tu commandes ce nuage ?', 'nuage'),
            say('ecuelle', 'Fais-moi une place sous ton écuelle.', 'ecuelle', {
              bond: 1,
              heart: 1,
            }),
            say('respect', 'Moi, la pluie m’évite. Par respect.', 'respect', {
              bond: 1,
              kit: 'tropiqueur',
            }),
            say('vite', 'Fais-le partir, il mouille la poudre.', 'nuage', { bond: -1 }),
          ],
        ),
        proverbe: node(
          [
            says(
              'Boudu, si je le savais ! Mon maître en disait quarante par jour. J’en ai compris deux, et c’était pour le sel.',
            ),
          ],
          [say('nuage', 'Et le nuage ?', 'nuage')],
        ),
        ecuelle: node(
          [
            sees(
              'Vous tenez à deux sous une écuelle à soupe, ce qui est beaucoup. Il vous tend un caillou, avec gravité.',
            ),
            says('Tenez. C’est pour vous. Il est joli d’un côté.'),
          ],
          [
            say('garder', '(Garder le caillou.)', 'nuage', { heart: 1 }),
            say('caillou', 'C’est un caillou, Orme.', 'caillou', { bond: 1 }),
          ],
        ),
        caillou: node(
          [says('Hé oui. Les fleurs, ici, il faudrait les faire venir.')],
          [say('nuage', 'Et ce nuage, tu l’as fait venir ?', 'nuage')],
        ),
        respect: node(
          [
            says(
              'Té, elle vous évite pas, elle vous cherche. Il pleut toujours sur ce qui dépasse.',
            ),
            sees('Il a l’air surpris. C’était presque un vrai proverbe.'),
          ],
          [say('nuage', 'Et celui-là, il t’obéit ?', 'nuage')],
        ),
        nuage: node(
          [
            says(
              'Le nuage, l’éclair, la bourrasque : quarante ans que je les mène au doigt et à l’œil. Je dis « frappe », ça frappe. Pardi.',
            ),
            sees(
              'Derrière lui, la foudre tombe sur une marmite. Il n’avait rien dit. Il sursaute plus haut que vous.',
            ),
          ],
          [
            say('marmite', 'Et la marmite ?', 'marmite'),
            say('expres', 'Tu ne l’as pas fait exprès.', 'aveu', { bond: 1 }),
          ],
        ),
        marmite: node(
          [
            says('La marmite m’avait manqué de respect.'),
            sees('Il regarde la marmite, puis ses mains, puis vous.'),
          ],
          [say('verite', 'Orme. La vérité.', 'aveu')],
        ),
        aveu: node(
          [
            sees('Il retire l’écuelle. La pluie lui coule dans la barbe, et il la laisse faire.'),
            says(
              'Hé bé voilà. Je commande rien du tout, moi. L’orage me suit. Depuis que je suis pitchoun. Je lève la main quand je sens qu’il va taper, et les gens disent : oh, le grand druide.',
            ),
            says(
              'Quarante ans que je fais semblant, et que j’ai peur qu’un jour, il pleuve ailleurs.',
            ),
          ],
          [
            say('suit', 'Pourquoi te suit-il ?', 'suit'),
            say('cote', 'Il frappe toujours du bon côté, pourtant.', 'cote', { bond: 1 }),
            say('mouille', 'Alors je paie un homme mouillé.', 'mouille'),
          ],
        ),
        suit: node(
          [
            says(
              'J’en sais rien, et j’ose pas lui demander. Si ça se trouve, il me prend pour un autre.',
            ),
          ],
          [say('inquiet', 'Et ce soir, qu’est-ce qui t’inquiète ?', 'arbre')],
        ),
        cote: node(
          [
            says(
              'Presque toujours. J’ai pas la liste ici, mais il y a eu un clocher, à Castelmoure, et un mariage.',
            ),
            sees('Il se mouche dans sa barbe.'),
            says('C’est gentil de l’avoir remarqué.'),
          ],
          [say('inquiet', 'Et ce soir, qu’est-ce qui t’inquiète ?', 'arbre')],
        ),
        mouille: node(
          [says('Mouillé et cher, oui. Mais je chante juste.')],
          [say('inquiet', 'Et ce soir, qu’est-ce qui t’inquiète ?', 'arbre')],
        ),
        arbre: node(
          [
            says(
              'Il y a un arbre, sur la Route. Le dernier. Un chêne vieux comme le pain. Ils avaient bâti un village autour. Et puis l’eau est partie, et le village l’a suivie.',
            ),
            says(
              'Lui aussi, il est parti. Il s’est levé, et il marche. Il cherche la pluie, et il écrase ce qu’il y a entre elle et lui. Et la pluie, Capitaine, c’est moi.',
            ),
          ],
          [
            say('vient', 'Il vient pour toi.', 'vient'),
            say('vite', 'Un arbre, ça ne va pas bien vite.', 'vient'),
          ],
        ),
        vient: node(
          [
            says(
              'Il me suit comme l’orage me suit. Macarel, j’ai une de ces allures, vu de dos. Je vous ai fait une croix sur la carte, avec du jus de figue.',
            ),
            says('Comme disaient les anciens : un arbre qui marche arrive avant son ombre.'),
          ],
          [
            say('irons', 'On ira lui parler.', undefined, { bond: 1, quest: true }),
            say('verrons', 'Si la route le permet.', undefined, { quest: true }),
          ],
        ),
      },
    },
    // --------------------------------------------------------------------------------------------
    racines: {
      name: 'Le dernier chêne',
      nodes: {
        debut: node(
          [
            sees(
              'Le chêne s’est couché en travers de la Route. Il respire comme une porte. Dans un creux de l’écorce, il y a un nid vide, une plaque de rue, et une balançoire.',
            ),
            they('Pluie.'),
            says('Oh, mon beau. Mon pauvre beau. Il a plus de racines, il a que des pieds.'),
          ],
          [
            say('marche', '(Au chêne.) Pourquoi marches-tu ?', 'marche'),
            say('boire', 'Orme, fais-le boire.', 'boire'),
          ],
        ),
        marche: node(
          [
            they('Petits partis. Eau partie. Moi, attendre. Puis, plus attendre.'),
            says('Il les a cherchés. Il a cherché les gosses de la balançoire.'),
          ],
          [say('boire', 'Il a soif, Orme.', 'boire')],
        ),
        boire: node(
          [
            says(
              'Capitaine, je sais pas faire pleuvoir. Vous le savez. Il y a que vous à qui je l’ai dit.',
            ),
            sees(
              'Il lève quand même les deux mains. Il ne récite rien. Il demande, tout bas, comme on demande un service à un ami qu’on a toujours eu peur de déranger.',
            ),
          ],
          [say('attendre', '(Attendre.)', 'pluie', { bond: 1 })],
        ),
        pluie: node(
          [
            sees(
              'Il pleut. Pas sur Orme : sur l’arbre. Une pluie droite, tiède, sans un éclair. Orme est sec, pour la première fois de sa vie, et ses joues ne le sont pas.',
            ),
            they('Tiens.'),
            sees(
              'Une branche s’ouvre. Dedans, une graine, une seule, grosse comme un poing. Puis le chêne ne bouge plus. Il est redevenu un arbre.',
            ),
          ],
          [
            say('planter', 'On la plante ici.', 'plante', {
              bond: 1,
              fx: { text: PLANTED, heroPoint: true, flag: 'orme-graine' },
            }),
            say('bruler', 'Une graine pareille, c’est un hiver de braise.', 'brule', {
              bond: -1,
              fx: {
                text: 'Elle brûle longtemps, et elle sent la pluie. Les braises sont belles, rondes, et personne ne plaisante en les ramassant.',
                lead: 3,
                flag: 'orme-braise',
              },
            }),
            say('toi', 'C’est à toi qu’il l’a donnée.', 'donnee', { bond: 2 }),
          ],
        ),
        donnee: node(
          [
            says('Hé bé. Comme disaient les anciens…'),
            sees('Il cherche. Il ne trouve pas. Cela le fait sourire.'),
            says('Non. Comme je dis, moi : on la plante.'),
          ],
          [
            say('planter', '(Lui faire de la place.)', 'plante', {
              fx: { text: PLANTED, heroPoint: true, flag: 'orme-graine' },
            }),
          ],
        ),
        plante: node(
          [says('Celui-là, il aura de l’ombre avant d’avoir un village. Ça le changera.')],
          [say('fin', 'En route.')],
        ),
        brule: node(
          [
            says(
              'Ça se comprend. Il faut bien rouler. Comme disaient les anciens… Non. Ils auraient rien dit, les anciens.',
            ),
          ],
          [say('fin', 'En route.')],
        ),
      },
    },
    // --------------------------------------------------------------------------------------------
    beautemps: {
      name: 'Beau temps',
      nodes: {
        ami: node(
          [
            sees(
              'Orme a mis une nappe. Dessus, deux verres, et le nuage, tout petit, qui attend à côté comme un chien.',
            ),
            says('Asseyez-vous. Je lui ai demandé de pas mouiller le fromage. Il réfléchit.'),
          ],
          [
            say('parle', 'Tu lui parles, maintenant ?', 'parle', { bond: 1 }),
            say('fromage', 'Où as-tu trouvé du fromage ?', 'fromage'),
          ],
        ),
        parle: node(
          [
            says(
              'Je lui parle, et macarel, il écoute. Quarante ans à lui crier des ordres, et il suffisait de dire s’il te plaît.',
            ),
          ],
          [say('suite', 'Et il te répond ?', 'repond')],
        ),
        fromage: node(
          [
            says(
              'Faut pas demander d’où vient un fromage, Capitaine. Ça, c’est un vrai proverbe. Il est de moi, de ce matin.',
            ),
          ],
          [say('suite', 'Et lui, il en mange ?', 'repond')],
        ),
        repond: node(
          [
            says(
              'Et vous savez pourquoi il me suivait ? Je lui ai posé la question. J’étais le seul à le regarder passer.',
            ),
            sees('Le nuage fait un petit bruit de tonnerre. On dirait un chat.'),
          ],
          [
            say('fin', 'À lui, alors.', undefined, {
              bond: 1,
              fx: {
                text: 'Cette nuit-là, il pleut sur le convoi, juste ce qu’il faut, et seulement au-dessus des tonneaux.',
                flag: 'orme-ami',
                heroPoint: true,
              },
            }),
          ],
        ),
        coeur: node(
          [
            sees(
              'Devant votre porte, il y a onze cailloux, rangés du plus petit au plus gros. Au bout du onzième, Orme, la barbe peignée, un papier à la main. Il ne pleut pas. Il a dû le demander.',
            ),
            says('Madame. Je vais vous lire un poème. Je vous préviens, il est affreux.'),
          ],
          [
            say('lis', 'Lis.', 'poeme', { heart: 1 }),
            say('cailloux', 'Et les cailloux ?', 'cailloux', { bond: 1 }),
            say('amis', 'Garde-le, Orme. On est mieux en amis.', 'amis'),
          ],
        ),
        cailloux: node(
          [
            says(
              'Un par jour depuis le premier. J’ai pas osé les porter. Je me suis dit : si ça se trouve, le premier, elle s’est assise dessus.',
            ),
          ],
          [say('lis', 'Lis ton poème.', 'poeme', { bond: 1 })],
        ),
        poeme: node(
          [
            says(
              'Vos yeux sont comme deux mares. L’une à gauche, l’autre à droite. On y verrait des canards, s’il y avait de la place.',
            ),
            sees('Il attend. Au-dessus de lui, le ciel aussi.'),
          ],
          [
            say('rire', '(Rire.)', 'rire', { bond: 1 }),
            say('suite', 'Il y a une suite ?', 'suite', { heart: 1, bond: 1 }),
          ],
        ),
        rire: node(
          [says('Ah, vous riez. Boudu, que c’est joli. J’en écrirai de pires.')],
          [say('vrai', 'Et en vrai, sans poème ?', 'vrai')],
        ),
        suite: node(
          [says('Il y a onze strophes. Une par caillou. La dernière, c’est juste « voilà ».')],
          [say('vrai', 'Et en vrai, sans poème ?', 'vrai')],
        ),
        vrai: node(
          [
            says(
              'En vrai, j’ai deux cents ans, un nuage, et une pipe que j’ai laissée à un arbre. Je me croyais rangé, comme une chaise. Et vous arrivez, et je me remets à peigner ma barbe.',
            ),
            sees(
              'Il n’ose pas avancer. Une goutte lui tombe sur le nez. « Toi, tais-toi », dit-il au nuage.',
            ),
          ],
          [
            say('embrasser', '(Vous baisser, et l’embrasser.)', 'tonnerre', { heart: 2 }),
            say('main', '(Lui prendre la main.)', 'main', { heart: 1 }),
            say('amis', 'C’est le plus beau poème affreux du monde. Restons amis.', 'amis'),
          ],
        ),
        tonnerre: node(
          [
            sees(
              'Le tonnerre roule d’un bout à l’autre de la plaine, interminable, et très content de lui. Dans les roulottes, on allume les lampes. Orme est rouge comme une braise.',
            ),
            says('C’est pas moi, c’est lui. Enfin, si. C’est un peu moi.'),
          ],
          [say('entrer', '(Rentrer avant la pluie.)', 'matin')],
        ),
        main: node(
          [
            sees(
              'Elle est calleuse, chaude, et elle tremble. Vous restez sur la marche jusqu’au jour, à donner des noms aux cailloux.',
            ),
          ],
          [say('matin', '(Le matin.)', 'matin')],
        ),
        matin: node(
          [
            sees(
              'Au matin, le désert a fleuri, sur cent pas, tout autour de votre roulotte. Des fleurs minuscules, qui n’ont rien à faire là, et qui ne durent qu’un jour.',
            ),
            says('Ah, ben vous voyez. Il a fallu les faire venir. Mais elles sont venues.'),
          ],
          [
            say('fin', '(En cueillir une.)', undefined, {
              fx: {
                text: 'Vous la glissez dans votre gant. Elle y est encore, et elle ne fane pas. Personne ne sait l’expliquer, et surtout pas Orme.',
                flag: 'orme-coeur',
                heroPoint: true,
              },
            }),
          ],
        ),
        amis: node(
          [
            says('En amis, c’est très bien aussi. C’est même plus sec.'),
            sees('Il range le poème dans sa barbe, pour une autre fois, ou pour le feu.'),
          ],
          [say('verre', 'Viens donc boire un verre. Avec ton nuage.', 'parle', { bond: 1 })],
        ),
      },
    },
  },
};
