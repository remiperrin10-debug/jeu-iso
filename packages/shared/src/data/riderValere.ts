/**
 * Rogue Riders : l'histoire de Valère (réponses de Rémi, 01/01/2027, 20 h 30). Bretteur à l'accent
 * espagnol, théâtral, jaloux de Lucien et de sa moustache. Ses trente et une victoires étaient achetées
 * par la famille de sa fiancée. Il fait semblant d'être brave, et il finit par l'être. Avec une
 * Capitaine : un duel, et le reste.
 */
import type { RiderTale } from './riderTales.ts';
import { node, say, sees, says, they } from './taleTools.ts';

const choices = [
  say('mort', 'L’Invaincu est tombé ici. Face à dix hommes.', 'legende', {
    fx: {
      text: 'Le prêtre lit enfin sa page. C’est une très belle oraison. Valère pleure à son propre enterrement, et corrige deux adjectifs.',
      gold: 30,
      flag: 'valere-legende',
    },
  }),
  say('vie', 'Il dit la vérité, et il reste vivant.', 'vie', {
    bond: 1,
    fx: {
      text: 'Valère monte sur une caisse et raconte tout, devant ses beaux-frères et vos gens. Il raconte très mal. Il n’en rajoute pas.',
      heroPoint: true,
      flag: 'valere-vie',
    },
  }),
] as const;

export const VALERE_TALE: RiderTale = {
  name: 'Valère',
  guest: 'Inés',
  face: 'ines',
  steps: ['gala', 'noces', 'duel'],
  night: { friend: 'ami', heart: 'coeur' },
  quest: {
    name: 'Le marié',
    text: 'Les Montalbe : six frères, trois chars et un prêtre. Ils veulent la main de Valère, ou sa tête. Rien n’oblige à y aller.',
    pursuit: 'montalbe',
  },
  scenes: {
    // --------------------------------------------------------------------------------------------
    gala: {
      name: 'Trente et une victoires',
      nodes: {
        debut: node(
          [
            sees(
              'Valère s’escrime contre une ombre, la sienne. Il la salue, la touche, et s’applaudit.',
            ),
            says(
              'Et Valère feinte, et Valère pique ! La foule est debout, hombre ! Ah. Capitaine. C’est vous, la foule ?',
            ),
          ],
          [
            say('applaudir', '(Applaudir.)', 'applaudi', { bond: 1 }),
            say('encore', 'Recommence. Je n’ai regardé que toi.', 'rougit', { bond: 1, heart: 1 }),
            say('face', 'Joli. Moi, je fais pareil, mais avec quelqu’un en face.', 'face', {
              bond: 1,
              kit: 'tropiqueur',
            }),
            say('moustache', 'Lucien dit que ta moustache est de travers.', 'moustache', {
              bond: 1,
            }),
            say('assez', 'Garde tes forces pour demain.', 'applaudi'),
          ],
        ),
        moustache: node(
          [
            says(
              'Lucien ! Lucien a une moustache de notaire ! La mienne, señores, la mienne a été chantée. Deux fois. Dans la même auberge, mais deux fois.',
            ),
            sees('Il vérifie quand même, dans la lame de son épée.'),
          ],
          [say('duels', 'Et l’escrime, on l’a chantée aussi ?', 'applaudi')],
        ),
        rougit: node(
          [
            sees(
              'Il recommence. Il rate sa botte, se prend le pied dans sa cape, et salue comme si c’était prévu.',
            ),
            says('C’est votre faute. On ne regarde pas un artiste comme ça, à bout portant.'),
          ],
          [say('duels', 'Je croyais que tu avais l’habitude.', 'applaudi')],
        ),
        face: node(
          [says('En face, en face… Quelle vulgarité. L’adversaire, c’est un détail.')],
          [say('duels', 'Tu en as eu beaucoup, des détails ?', 'applaudi')],
        ),
        applaudi: node(
          [
            says(
              'Gracias, gracias. Trente et une victoires, pas une défaite. On m’appelait l’Invaincu, de Sel-Haut jusqu’à la mer. Il y avait des éventails à mon effigie !',
            ),
            sees('Il range son épée. La lame est neuve. Pas bien entretenue : neuve.'),
          ],
          [
            say('lame', 'Cette lame n’a jamais touché personne.', 'aveu', { bond: 1 }),
            say('dur', 'Raconte-moi le plus dur.', 'dur'),
          ],
        ),
        dur: node(
          [
            says(
              'Le plus dur ? Facile. Don Ramiro, la Faucheuse de Belmonte. Un géant. Il m’a… enfin, je l’ai… Il est tombé, voilà. Très bien tombé. On l’avait payé pour.',
            ),
            sees('Il s’entend le dire. Vous aussi.'),
          ],
          [say('paye', 'Payé ?', 'aveu')],
        ),
        aveu: node(
          [
            says(
              'Tous. On les avait payés, tous. Moi, je ne le savais pas, madre mía, je le jure sur ma cape ! Trente et une fois, j’ai cru que j’étais bon.',
            ),
            says(
              'Depuis, à chaque combat, j’ai les genoux qui jouent des castagnettes. Je parle fort pour qu’on ne les entende pas.',
            ),
          ],
          [
            say('brave', 'Tu te bats quand même.', 'brave', { bond: 1 }),
            say('disais', 'Je me disais bien.', 'disais'),
            say('qui', 'Payés par qui ?', 'montalbe'),
          ],
        ),
        brave: node(
          [
            sees('Il ne trouve rien à répondre. Chez lui, c’est un événement.'),
            says('Personne n’avait vu la chose sous cet angle. Moi non plus.'),
          ],
          [say('qui', 'Payés par qui ?', 'montalbe')],
        ),
        disais: node(
          [
            says(
              'Ah, vous vous disiez. Et vous n’avez rien dit. C’est très élégant. C’est affreux, mais c’est élégant.',
            ),
          ],
          [say('qui', 'Payés par qui ?', 'montalbe')],
        ),
        montalbe: node(
          [
            says(
              'Les Montalbe. Une grande maison, six fils, une fille, et l’envie d’un gendre célèbre. Alors ils l’ont fabriqué. Moi, j’étais le tissu.',
            ),
            says(
              'Le matin des noces, j’apprends la coutume : le marié affronte l’aîné. Un vrai duel. J’ai regardé Don Hernán s’échauffer. Et je suis parti acheter des fleurs.',
            ),
          ],
          [say('fleurs', 'Des fleurs.', 'fleurs'), say('mariee', 'Et la mariée ?', 'mariee')],
        ),
        fleurs: node(
          [says('C’était il y a trois ans. J’hésite encore sur la couleur.')],
          [say('suite', 'Et maintenant ?', 'carte')],
        ),
        mariee: node(
          [
            says(
              'Doña Inés. Je l’ai vue quatre fois. Elle m’a dit une seule phrase : « Monsieur, vous tenez votre épée comme une cuillère. » J’aurais dû comprendre.',
            ),
          ],
          [say('suite', 'Et maintenant ?', 'carte')],
        ),
        carte: node(
          [
            says(
              'Maintenant, ils sont là. Six frères, trois chars et un prêtre. Le prêtre, c’est pour les noces ou pour l’enterrement, selon comment ça tourne.',
            ),
            sees(
              'Il vous montre l’endroit sur la carte. Son doigt tremble. Il appuie, pour que cela ressemble à de la colère.',
            ),
          ],
          [
            say('irons', 'On ira. Et tu tiendras ton épée.', undefined, { bond: 1, quest: true }),
            say('verrons', 'Si la route le permet.', undefined, { quest: true }),
          ],
        ),
      },
    },
    // --------------------------------------------------------------------------------------------
    noces: {
      name: 'Le marié',
      nodes: {
        debut: node(
          [
            sees(
              'Six frères assis par terre, par ordre de taille. Le prêtre a gardé sa page. De la dernière voiture descend une femme en robe de mariée, qui a coupé la traîne pour courir.',
            ),
            they('Trois ans, señor. J’espère que les fleurs sont belles.'),
            says('Doña Inés. Vous êtes… Vous avez… une épée.'),
            they(
              'Elle a toujours été à moi. Qui réglait vos trente et un duels, d’après vous ? Mes frères ne savent pas compter jusque-là.',
            ),
          ],
          [
            say('pourquoi', '(À Inés.) Pourquoi l’avoir fait ?', 'pourquoi'),
            say('veut', '(À Inés.) Et maintenant, que voulez-vous ?', 'veut'),
          ],
        ),
        pourquoi: node(
          [
            they(
              'Pour qu’on ne me marie pas à un vrai duelliste. J’en voulais un faux, poli, et qui chante. Et je ne voulais pas me marier du tout.',
            ),
            says('Vous auriez pu me le dire !'),
            they('Vous couriez vite.'),
          ],
          [say('veut', 'Et maintenant, que voulez-vous ?', 'veut')],
        ),
        veut: node(
          [
            they(
              'La maison a une légende : l’Invaincu. Elle vaut trois villages. Si l’Invaincu est un lâche, nous sommes ridicules. S’il est mort, nous sommes en deuil. Le noir me va bien.',
            ),
            sees('Elle regarde Valère, puis vous.'),
            they('Décidez, vous. Lui, il irait acheter des fleurs.'),
          ],
          [
            ...choices,
            say('duel', 'Qu’il se batte, d’abord. Une fois. Pour de vrai.', 'vraiduel', {
              bond: 1,
            }),
          ],
        ),
        vraiduel: node(
          [
            sees(
              'Il dégaine. Ses genoux jouent des castagnettes, et tout le monde les entend. Don Hernán le désarme en trois passes. Valère ramasse son épée, et se remet en garde. Puis encore. Puis encore.',
            ),
            they('Il perd très bien. C’est le premier duel honnête de cette famille.'),
          ],
          [...choices],
        ),
        legende: node(
          [
            they('Reposez en paix, señor. Ailleurs, si possible.'),
            says('On va me faire une statue, à Sel-Haut ? De face, ou de profil ?'),
          ],
          [say('fin', 'En route, le défunt.')],
        ),
        vie: node(
          [
            says(
              'Trente et une victoires, messieurs dames, et pas une de vraie. Si quelqu’un en a d’autres à vendre, je n’en veux plus.',
            ),
            sees(
              'Il y a un silence. Puis Don Hernán se lève, et lui tend la main. Il serre trop fort. Valère ne crie presque pas.',
            ),
          ],
          [say('fin', 'En route, Valère.')],
        ),
      },
    },
    // --------------------------------------------------------------------------------------------
    duel: {
      name: 'La trente-deuxième',
      nodes: {
        ami: node(
          [
            sees(
              'Valère a posé deux épées de bois sur une caisse. Il a aussi posé sa cape, ce qui ne s’était jamais vu.',
            ),
            says('Capitaine, un service. Apprenez-moi. Pas les saluts. Le reste.'),
          ],
          [
            say('garde', 'En garde.', 'lecon', { bond: 1 }),
            say('moi', 'Pourquoi moi ?', 'pourquoimoi'),
            say('chemise', 'Première leçon : on enlève la chemise.', 'chemise', {
              bond: 1,
              kit: 'tropiqueur',
            }),
          ],
        ),
        chemise: node(
          [
            says(
              'C’est une règle ? C’est vraiment une règle, chez vous. Je comprends mieux beaucoup de choses.',
            ),
          ],
          [say('garde', 'En garde.', 'lecon')],
        ),
        pourquoimoi: node(
          [
            says(
              'Parce que vous avancez. J’ai bien regardé. Vous avez peur, comme tout le monde, et vous avancez quand même. Je croyais qu’il y avait un truc.',
            ),
          ],
          [say('garde', 'Il n’y en a pas. En garde.', 'lecon', { bond: 1 })],
        ),
        lecon: node(
          [
            sees(
              'Vous le touchez douze fois. À la treizième, il pare. Il regarde sa propre main, puis vous, puis sa main.',
            ),
            says('Et Valère pare ! Non. J’ai paré. Moi. Sans commentaire.'),
          ],
          [
            say('fin', 'Encore.', undefined, {
              bond: 1,
              fx: {
                text: 'Au petit jour, il a douze bleus, et il les montre à tout le monde. Même au cocher, qui n’avait rien demandé.',
                flag: 'valere-ami',
                heroPoint: true,
              },
            }),
          ],
        ),
        coeur: node(
          [
            sees(
              'Minuit. Sous votre fenêtre, une guitare mal accordée, puis un bruit de chute. Valère se relève, une épée de bois dans chaque main.',
            ),
            says(
              'Señora. J’avais une sérénade, mais je suis tombé dessus. Alors, je vous propose un duel. Au premier touché, l’autre pose une question. On ne ment pas.',
            ),
          ],
          [
            say('accepte', 'En garde, monsieur l’Invaincu.', 'passe', { heart: 1 }),
            say('tremble', 'Tu trembles.', 'tremble', { bond: 1 }),
            say('amis', 'Demain, au grand jour, et en amis.', 'amis'),
          ],
        ),
        tremble: node(
          [says('Les genoux, oui. C’est l’habitude. Les mains, c’est vous.')],
          [say('accepte', 'En garde.', 'passe', { bond: 1 })],
        ),
        passe: node(
          [
            sees(
              'Il attaque. Vous passez sous sa lame, et vous le touchez au cœur, du bout du bois. C’est à vous de demander.',
            ),
          ],
          [
            say('serenades', 'Combien de sérénades, avant celle-ci ?', 'serenades'),
            say('personne', 'Pourquoi parles-tu de toi comme d’un autre ?', 'personne', {
              bond: 1,
            }),
          ],
        ),
        serenades: node(
          [says('Vingt. Toutes très réussies. C’est la première fois que je tombe.')],
          [say('garde', '(Reprendre la garde.)', 'seconde')],
        ),
        personne: node(
          [
            says(
              'Parce que lui, il n’a peur de rien. C’est un ami à moi. Il n’est pas venu, ce soir.',
            ),
          ],
          [say('garde', '(Reprendre la garde.)', 'seconde', { bond: 1 })],
        ),
        seconde: node(
          [
            sees(
              'Il ne commente plus. Il avance, il feinte, il avance encore. Sa lame s’arrête contre votre épaule. Il a gagné. Vous ne l’avez pas laissé faire, et il le sait.',
            ),
            says('J’ai… C’est… Une.'),
            sees(
              'Les épées sont encore croisées. Vous êtes très près l’un de l’autre. Il cherche une phrase. On voit qu’il cherche.',
            ),
          ],
          [
            say('question', 'Tu as droit à une question.', 'question', { bond: 1 }),
            say('embrasser', '(L’embrasser.)', 'baiser', { heart: 2 }),
          ],
        ),
        question: node(
          [
            says('Je peux ?'),
            sees('C’est tout. C’est la phrase la plus courte qu’il ait jamais dite.'),
          ],
          [
            say('oui', 'Oui.', 'baiser', { heart: 2 }),
            say('amis', 'Non, Valère. Mais c’était un beau duel.', 'amis'),
          ],
        ),
        baiser: node(
          [
            sees(
              'Les épées tombent. Il vous embrasse comme il aurait toujours dû se battre : sans regarder s’il y a du monde. Il y en a. Quelqu’un applaudit, dans le noir. Il n’entend pas.',
            ),
          ],
          [say('matin', '(Fermer la porte au public.)', 'matin')],
        ),
        matin: node(
          [
            sees(
              'Au matin, il est assis au bord du lit, la moustache dans tous les sens. Il a l’épée de bois sur les genoux, et il grave quelque chose dans la garde.',
            ),
            says('Un trait. Je n’en mets qu’un. Les trente et un autres, je les ai effacés.'),
          ],
          [
            say('fin', '(Regarder de plus près.)', undefined, {
              fx: {
                text: 'À côté du trait, il a gravé votre initiale. Elle est de travers. Il dit que c’est le style.',
                flag: 'valere-coeur',
                heroPoint: true,
              },
            }),
          ],
        ),
        amis: node(
          [
            sees('Il salue. Pour une fois, le salut est simple.'),
            says('Claro. Un duel perdu, et honnête. J’en fais collection, maintenant.'),
          ],
          [say('parade', 'Viens. Je t’apprends une parade.', 'lecon', { bond: 1 })],
        ),
      },
    },
  },
};
