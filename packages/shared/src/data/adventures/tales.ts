/** Rogue Riders, lot C : les sept histoires, telles qu'on y entre. */
import { hurt, o, roll, say } from './tools.ts';
import type { Tales } from './tools.ts';

export const TALE_WALKS: Tales = {
  // ------------------------------------------------------------------------------------------
  // Le convoi d'à côté
  'jumeau-1': {
    at: ['piste', 'noir', 'borne'],
    prop: 'convoi',
    omen: 'Des lanternes, au sud. Le bon nombre, mais pas les vôtres.',
    beats: [
      'Hier soir, celui qui compte les lanternes en a trouvé deux fois trop. On l’a envoyé dormir.',
      'Ce matin, le compte était juste. Les autres étaient seulement parties plus loin.',
    ],
    before: say(
      'Le jour baisse, et elles sont de nouveau là, posées sur l’horizon. On n’a pas encore décidé que c’était un problème.',
      o(
        'attendre',
        'S’arrêter pour bien les regarder',
        'Vous vous arrêtez. Elles s’arrêtent. On a tout le temps de voir que la troisième clignote, comme la vôtre.',
        { ease: 4 },
        { cost: { lead: 1 } },
      ),
      o(
        'eteindre',
        'Éteindre les vôtres, et rouler à l’aveugle',
        'Un quart d’heure dans le noir. Quand on rallume, elles rallument aussi, bien plus près. Quelqu’un a déposé de la braise sur le marchepied.',
        { lead: 1, ease: 2 },
        roll('stealth', 16, 'Un quart d’heure dans le noir, et dans un rocher.', { wagon: -10 }),
      ),
      o(
        'registre',
        'Noter au registre qu’on n’a rien vu',
        'C’est écrit, daté et signé. Tout le monde regarde quand même au sud.',
      ),
    ),
    after: {
      from: ['signal+'],
      ...say(
        'Il attend, maintenant. Il lui reste un signal à donner, et c’est à vous de le lire.',
        o(
          'lire',
          'Le lire',
          '« Gauche, au troisième pont. » Au troisième pont, on tourne à gauche. L’autre route n’existe plus depuis ce matin.',
          { lead: 1 },
          roll(
            'perception',
            20,
            'On lit « droite ». On y perd deux heures, et un peu d’amour-propre.',
            {
              lead: -1,
            },
          ),
        ),
        o(
          'nuit',
          'Souhaiter bonne nuit',
          'Les deux convois éteignent ensemble. C’est idiot, et l’on dort très bien.',
          { heal: 8 },
        ),
      ),
    },
  },
  'jumeau-2': {
    at: ['piste', 'epave', 'borne'],
    prop: 'caisse',
    omen: 'Une caisse, seule, posée bien droite entre les ornières.',
    beats: [
      'Des traces de roues vous précèdent depuis deux heures. Vos traces, à la rayure près. Vous n’êtes jamais passés ici.',
    ],
    before: say(
      'Elles s’arrêtent net. Au bout, il y a quelque chose, et le vent n’a pas osé mettre de sable dessus.',
      o(
        'mesurer',
        'Mesurer l’écartement des roues',
        'Identique. Sauf que l’essieu arrière boitait. Le vôtre s’est mis à grincer ce matin : on le resserre, d’un coup.',
        { wagon: 10, ease: 2 },
        roll('crafting', 16, 'Identique. On se coince un doigt pour l’apprendre.', hurt(1)),
      ),
      o(
        'tour',
        'Faire le tour, de loin, en prenant son temps',
        'Rien ne claque, rien ne mord. Derrière, dans le sable, quelqu’un s’est assis longtemps pour vous attendre.',
        { mark: 'assis' },
        { cost: { lead: 1 } },
      ),
      o('droit', 'Y aller', 'Au troisième pas, on a la certitude ridicule d’être attendu.'),
    ),
    more: [
      o(
        'assis',
        'Vous asseoir à la même place',
        'La forme est encore tiède. De là, on voit ce que l’autre regardait : votre propre convoi, vu de dos. On sait désormais lequel des wagons fait pitié.',
        { flag: 'jumeau-2', wagon: 25, heroPoint: true },
        { needs: { mark: 'assis' } },
      ),
    ],
    after: {
      from: ['prendre'],
      ...say(
        'Au fond, sous le reste, un double fond. Votre double fond. Vous n’en avez parlé à personne.',
        o(
          'ouvrir',
          'L’ouvrir',
          'La cachette est là, avec dedans ce que vous comptiez y mettre un jour.',
          { gold: 25 },
          roll(
            'will',
            18,
            'Un miroir. On y a l’air plus vieux de trente ans. On referme trop vite, sur les doigts.',
            hurt(1, 8),
          ),
        ),
        o(
          'laisser',
          'Le laisser fermé',
          'Il y a des choses que l’on préfère se cacher soi-même. Grand-Mère approuve d’un souffle.',
          {
            beast: 8,
          },
        ),
      ),
    },
  },
  'jumeau-3': {
    at: ['piste', 'noir', 'os'],
    prop: 'homme',
    omen: 'Un marcheur, tout seul, à la vitesse exacte des roues.',
    beats: [
      'L’autre convoi roule à portée de voix. On entend rire à son bord. C’est votre rire, un peu plus fatigué.',
      'Une porte s’ouvre, là-bas. Quelqu’un en descend, sans que rien ralentisse.',
    ],
    before: say(
      'Il vient vers vous. Il n’a pas d’arme, ou bien il les a toutes déjà utilisées.',
      o(
        'descendre',
        'Descendre marcher à sa rencontre',
        'Le sable est frais. On se met au pas, et c’est le même. Il hoche la tête, comme devant un bon élève.',
        { ease: 3 },
        { cost: { lead: 1 } },
      ),
      o(
        'observer',
        'Chercher ce qui vous distingue',
        'Il boite du côté où vous tombez toujours. Il vous manque encore cette blessure-là. On saura l’éviter.',
        { ease: 2, heroPoint: true },
        roll('perception', 18, 'Rien. Il n’y a que l’ordre des événements.', {}),
      ),
      o(
        'rester',
        'Rester à bord, une main sur la rampe',
        'Il voit la main. Il a fait pareil, le jour où c’était son tour.',
      ),
    ),
  },
  'jumeau-3b': {
    at: ['piste', 'epave', 'camp'],
    prop: 'caisse',
    omen: 'La même caisse que l’autre fois, mais quelqu’un l’a repeinte.',
    beats: [
      'On la reconnaît de loin. On accélère, on ne sait pas pourquoi, comme pour le courrier.',
      'Elle a été réparée avec des clous que vous n’avez pas encore achetés.',
    ],
    before: say(
      'Une ficelle ferme le couvercle, avec un nœud que vous seul faites aussi mal.',
      o(
        'denouer',
        'Le défaire proprement',
        'Il cède du premier coup : on se connaît. La ficelle est meilleure que la vôtre, on la garde.',
        {
          works: 2,
          ease: 2,
        },
        roll('acrobatics', 16, 'On y laisse un ongle et un quart d’heure de dignité.', {
          lead: -1,
        }),
      ),
      o(
        'couper',
        'Le couper',
        'Un petit bruit sec. Quelque part, très en retard, quelqu’un dit : « Eh. »',
      ),
    ),
    after: {
      from: ['liste'],
      ...say(
        'La dernière ligne de la liste est rayée, d’un trait, avec soin. On lit encore, en dessous : « Ne pas oublier de ».',
        o(
          'deviner',
          'Deviner la fin',
          '« Dire merci. » On le dit, tout haut, à personne. Très loin, une lanterne s’allume deux fois.',
          { heroPoint: true, card: 1 },
          roll('society', 18, 'On propose plusieurs choses. Le soir, chacun oublie la sienne.', {}),
        ),
        o(
          'rayer',
          'La rayer aussi',
          'Ce qui est rayé est rayé. On respecte les ratures des autres.',
        ),
      ),
    },
  },

  // ------------------------------------------------------------------------------------------
  // Les lettres de Midi
  'lettres-1': {
    at: ['piste', 'borne'],
    prop: 'char',
    omen: 'Un cavalier seul, et un chiffon blanc. Il est très bien repassé.',
    beats: [
      'Un point blanc, au sud, qui ne se cache pas. Il vient droit, au petit trot, comme on vient sonner chez quelqu’un.',
    ],
    before: say(
      'Il s’arrête à trente pas, lève les deux mains, et attend qu’on ait fini de le viser.',
      o(
        'fouiller',
        'Le fouiller d’abord',
        'Pas une lame. Dans sa botte, une image pieuse et un plan de la semaine. On lui rend l’image.',
        { ease: 2, lead: 1 },
        roll('intimidation', 16, 'Pas une lame. Il a beaucoup chatouillé, et cela s’est vu.', {
          rep: ['cavaliers', -1],
        }),
      ),
      o(
        'boire',
        'Lui offrir à boire',
        'Il boit d’un trait, essuie le gobelet, le remet dans le bon sens. « Personne ne fait ça », dit-il.',
        { rep: ['cavaliers', 1] },
        { cost: { gold: 4 } },
      ),
      o(
        'ouvrir',
        'Lui dire d’approcher',
        'Il approche. Il a quinze ans, peut-être, et la moustache dessinée.',
      ),
    ),
    after: {
      from: ['merci', 'piste'],
      ...say(
        'Au dos du pli, d’une écriture plus petite : « Si vous passez près d’un four, mangez chaud. »',
        o(
          'four',
          'Chercher le four',
          'Il y en a un, à une demi-lieue, avec un pain dedans, et la clé sur la porte.',
          { heal: 15 },
          { cost: { lead: 1 } },
        ),
        o(
          'plier',
          'Replier la lettre',
          'On la range avec les choses que l’on ne sait pas où ranger.',
        ),
      ),
    },
  },
  'lettres-2': {
    at: ['piste', 'ruine'],
    prop: 'table',
    omen: 'Du blanc, très blanc, au milieu du sable. Et l’odeur d’un rôti.',
    beats: [
      'On sent d’abord le pain. Puis le beurre. Personne n’avait prononcé ce mot depuis les Salines.',
      'Une flèche en papier découpé indique la direction. Elle est jolie. Quelqu’un s’est appliqué.',
    ],
    before: say(
      'Pas de char, pas de guetteur. Seulement la nappe qui se soulève un peu, d’un côté, et se rassoit.',
      o(
        'piege',
        'Chercher le piège',
        'On cherche sous la nappe, sous les chaises, sous la salade. Il n’y a pas de piège. C’est très malpoli, tout ça.',
        { ease: 3 },
        roll('perception', 16, 'On ne trouve rien, longtemps. Le rôti refroidit.', { lead: -1 }),
      ),
      o(
        'mains',
        'Se laver les mains',
        'Il y avait une bassine, et du savon. On y voit repartir trois jours de route.',
        { heal: 5 },
      ),
      o(
        'goutte',
        'Faire goûter Grand-Mère',
        'Elle prend la corbeille à pain, l’osier compris. Elle va bien.',
        { beast: 10 },
      ),
    ),
    after: {
      from: ['manger', 'noms+'],
      ...say(
        'Au moment de partir, on s’aperçoit qu’une treizième assiette attendait, retournée, un peu à l’écart.',
        o(
          'retourner',
          'La retourner',
          'Un prénom d’enfant, en faïence bleue, et une cuillère assortie. On la remet comme elle était, sans bruit.',
          { rep: ['cavaliers', 1] },
          roll('will', 16, 'On n’y arrive pas. C’est une assiette. On n’y arrive pas.', {}),
        ),
        o(
          'tartines',
          'Prendre les restes pour la route',
          'On fait des paquets. Quelqu’un avait prévu le papier.',
          { heal: 6 },
        ),
      ),
    },
  },
  'lettres-3': {
    at: ['borne', 'piste', 'ruine'],
    prop: 'homme',
    omen: 'Un cavalier perdu. Il relit une adresse, et il regarde le ciel.',
    beats: [
      'Le même garçon, la même moustache, un peu passée. Il compte les convois sur ses doigts et n’arrive pas au bon total.',
    ],
    before: say(
      'Il vous tend un pli, soulagé, et il est déjà reparti. Le cachet n’est pas celui de d’habitude.',
      o(
        'rappeler',
        'Le rappeler',
        'Il revient, il lit le nom sur l’enveloppe, il devient tout rouge. « C’est la bonne, monsieur. C’est moi qui ne devais pas la porter. » Il n’ose plus la reprendre.',
        { ease: 2, rep: ['cavaliers', 1] },
        { cost: { lead: 1 } },
      ),
      o(
        'lampe',
        'La lire par transparence',
        'On lit « mon », puis « huit ans ». On ouvre, parce qu’on ne peut plus faire autrement.',
        {
          ease: 2,
        },
        roll('perception', 16, 'On ne lit que ses propres doigts. On ouvre quand même.', {}),
      ),
      o('ouvrir', 'L’ouvrir', 'La cire est fraîche, le papier est vieux. Il l’a recopiée souvent.'),
    ),
  },
  'lettres-3b': {
    at: ['borne', 'puits', 'camp'],
    prop: 'homme',
    omen: 'Quelqu’un attend au bord, assis sur ses mains.',
    beats: [
      'De loin, on dirait une borne. Puis la borne vous fait signe, et range vite son bras.',
      'Elle a gardé la robe, les grelots, et le trait de charbon sous les yeux. Elle a changé de chaussures.',
    ],
    before: say(
      'Personne ne sait où se tenir. Une Mèche, normalement, cela ne reste pas en place assez longtemps pour poser la question.',
      o(
        'asseoir',
        'S’asseoir à côté',
        'On regarde passer le vent. Au bout d’un moment, elle dit son prénom. C’est Lise.',
        { ease: 4 },
        { cost: { lead: 1 } },
      ),
      o(
        'repas',
        'Lui donner à manger',
        'Elle mange comme on apprend une langue. « C’est quoi ? » Du pain, Lise. C’est du pain.',
        { ease: 2, heroPoint: true },
        { cost: { gold: 4 } },
      ),
      o(
        'debout',
        'Rester debout, à bonne distance',
        'Dix pas. C’est la distance réglementaire. Elle recule d’un pas, pour être gentille.',
      ),
    ),
    after: {
      from: ['decoudre+', 'garde'],
      ...say(
        'Le soir, elle tourne autour du feu sans oser s’en approcher. « Je peux regarder ? Juste regarder. »',
        o(
          'chauffer',
          'Lui faire de la place',
          'Elle tend les mains. Elle rit. Toute sa vie, elle avait cru que c’était l’inverse.',
          { heal: 10 },
        ),
        o(
          'histoire',
          'Lui demander ce qu’on lui avait promis',
          'Elle raconte tout : les chars, les tours de garde, par où l’on contourne. Elle avait très bien écouté.',
          { lead: 1, card: 1 },
          roll('diplomacy', 18, '« Une place », dit-elle. Puis plus rien. On n’insiste pas.', {}),
        ),
      ),
    },
  },

  // ------------------------------------------------------------------------------------------
  // Le courrier des Éteints
  'courrier-1': {
    at: ['noir', 'borne'],
    prop: 'homme',
    omen: 'Une silhouette au bord du noir. Elle a l’air d’attendre une levée.',
    beats: [
      'Il fait froid d’un seul côté du convoi. C’est toujours mauvais signe, ou du courrier.',
      'Il est debout là où la lumière s’arrête, la pointe des chaussures exactement sur la ligne.',
    ],
    before: say(
      'Personne ne crie, ni chez vous, ni chez lui. On n’est pas habitués, ni les uns ni les autres.',
      o(
        'lanterne',
        'Baisser les lanternes',
        'Il plisse moins les yeux. Il fait un pas, puis il se souvient qu’on ne fait pas de pas.',
        { ease: 3, rep: ['eteints', 1] },
        { cost: { lead: 1 } },
      ),
      o(
        'signe',
        'Lui faire signe',
        'Il répond avec retard, en levant l’autre bras, comme devant une glace.',
        { ease: 1 },
      ),
      o(
        'contour',
        'Passer au plus loin',
        'On passe au plus loin. Il a tourné sur lui-même pour ne pas vous perdre. On finit par s’arrêter.',
        { beast: 5 },
      ),
    ),
    after: {
      from: ['prendre'],
      ...say(
        'Il reste au fond de la sacoche un objet qui n’est pas une lettre : un petit marteau à timbrer, encore encré.',
        o(
          'timbrer',
          'Timbrer le convoi',
          'Un cachet rond, sur chaque wagon : « Affranchi ». On jurerait que le bois se tient plus droit.',
          { wagon: 15 },
        ),
        o(
          'rendre',
          'Le lui rendre',
          'Il le serre contre lui. C’est la seule chose qui était à son nom.',
          { rep: ['eteints', 1] },
        ),
      ),
    },
  },
  'courrier-2': {
    at: ['camp', 'puits'],
    prop: 'tentes',
    omen: 'Des tentes, du linge, et personne qui chante. C’est rare, chez eux.',
    beats: [
      'Le paquet s’est mis à peser. À l’entrée du campement, il pèse le poids d’un enfant endormi.',
    ],
    before: say(
      'Un gamin vous arrête à la corde à linge. « Vous vendez quoi ? » On n’a pas de réponse toute prête.',
      o(
        'verite',
        'Dire ce que l’on apporte',
        'Le gamin court. Quand on arrive au feu, tout le monde est debout, et coiffé.',
        { ease: 3 },
      ),
      o(
        'trier',
        'S’arrêter pour trier d’abord',
        'Par famille, puis par date. Certains en ont six. D’autres, on ne dira rien.',
        { ease: 4 },
        { cost: { lead: 1 } },
      ),
      o(
        'tisane',
        'Dire « de la tisane »',
        'On vous en achète. On n’avait pas prévu cela.',
        { gold: 8 },
        roll(
          'deception',
          16,
          '« De la tisane », répète le gamin, en regardant les timbres. Il n’est pas idiot.',
          { rep: ['deteles', -1] },
        ),
      ),
    ),
    after: {
      from: ['distribuer', 'reponses+'],
      ...say(
        'Il en reste une. Pas de nom, une seule ligne : « À celui qui aura porté tout cela. »',
        o(
          'lire',
          'L’ouvrir',
          '« Merci. C’était lourd, n’est-ce pas ? » C’est tout, et c’est assez.',
          { heroPoint: true, heal: 8 },
        ),
        o(
          'garder',
          'La garder pour un mauvais jour',
          'On la glisse sous la planche du siège. On roule autrement, avec une lettre d’avance.',
          { card: 1 },
          roll('will', 18, 'On l’ouvre au bout de cent pas. « Merci. » On aurait dû attendre.', {}),
        ),
      ),
    },
  },
  'courrier-2b': {
    at: ['camp', 'ruine', 'noir'],
    prop: 'caisse',
    omen: 'Des papiers blancs, dans le sable. Ils sont posés sur la tranche.',
    beats: [
      'On s’arrête pour dormir dans un endroit très banal. On dort mal, d’un sommeil où l’on vous cherche.',
      'Quelqu’un a marché dans le wagon, cette nuit. Pieds nus, et mouillés d’encre.',
    ],
    before: say(
      'Les pas vont de la porte à votre lit, puis du lit à la porte. Il en manque un.',
      o(
        'suivre',
        'Suivre les pas dehors',
        'Ils mènent au bord du noir, bien rangés. Le dernier est là. On y pose le pied, il est à votre taille.',
        { ease: 2 },
        roll('stealth', 16, 'Ils mènent au bord du noir, qui s’est avancé d’autant.', { lead: -1 }),
      ),
      o('laver', 'Laver le plancher', 'Cela part très bien. Dessous, le bois est neuf.', {
        wagon: 8,
      }),
      o('compter', 'Compter ce qui manque', 'Rien ne manque. On compte deux fois, vexé.', {
        works: 2,
      }),
    ),
  },
  'courrier-3': {
    at: ['noir', 'borne'],
    prop: 'foule',
    omen: 'Une file d’attente, au bord du noir. Personne ne pousse.',
    beats: [
      'De loin, on compte quarante. De près, on ne compte plus : on reconnaît. On a lu leurs lettres, ou porté leurs mots.',
      'Quand le convoi s’arrête, ils retirent leurs chapeaux. Ceux qui n’en ont pas font le geste.',
    ],
    before: say(
      'Il manque un bureau, un tampon et un samedi matin. À part cela, c’est un guichet.',
      o(
        'rang',
        'Prendre la file, comme tout le monde',
        'Quarante personnes devant vous. Ils vous font passer, un par un, avec insistance. On dit merci quarante fois.',
        { rep: ['eteints', 1], heal: 5 },
        { cost: { lead: 1 } },
      ),
      o(
        'nouvelles',
        'Donner des nouvelles des vivants',
        'On raconte la vieille, le gamin, la soupe. Un homme tout au fond demande si elle a gardé le chien.',
        { ease: 2, heroPoint: true },
        roll(
          'diplomacy',
          16,
          'On s’embrouille dans les prénoms. Ils sont trop polis pour corriger.',
          {},
        ),
      ),
      o('avancer', 'Aller droit au facteur', 'La file s’ouvre. Il fait un froid de couloir.'),
    ),
  },

  // ------------------------------------------------------------------------------------------
  // Le dossier 1 107
  'dossier-1': {
    at: ['borne', 'piste'],
    prop: 'table',
    omen: 'Une table, une chaise, et quelqu’un qui taille un crayon.',
    beats: [
      'Un panneau : « Contrôle à cent pas ». À cent pas, un autre : « Merci de votre patience ».',
    ],
    before: say(
      'Il n’y a pas de barrière. On pourrait passer à côté. Elle le sait, et elle a écrit l’heure.',
      o(
        'papiers',
        'Préparer ses papiers',
        'On en trouve trois, dont une recette et un dessin. Elle les agrafe ensemble, touchée par l’effort.',
        { ease: 3 },
      ),
      o(
        'presser',
        'Lui dire que la nuit arrive',
        'Elle regarde la nuit, puis sa montre. « Elle est en avance. Je le note aussi. » Elle se dépêche un peu.',
        { lead: 1 },
        roll('intimidation', 16, '« Alors nous allons prendre le formulaire long. »', { lead: -1 }),
      ),
      o(
        'chaise',
        'Apporter sa propre chaise',
        'Elle n’avait jamais vu quelqu’un s’asseoir en face. Elle vous offre un bonbon, très ancien.',
        { heal: 4, ease: 1 },
      ),
    ),
    after: {
      from: ['remplir', 'mentir+'],
      ...say(
        'Elle tamponne. Puis elle pose un second formulaire sur le premier. « Réclamations. C’est facultatif. Personne ne le prend. »',
        o(
          'reclamer',
          'Le prendre',
          'On réclame la pluie, l’ombre, et un pont à Sel-le-Haut. Trois jours plus tard, il y a un pont à Sel-le-Haut.',
          { lead: 1 },
          roll('society', 18, 'Il fallait cocher avant d’écrire. Amende forfaitaire.', {
            gold: -8,
          }),
        ),
        o(
          'refuser',
          'La remercier',
          '« Tout va bien », dit-on. Elle vous regarde comme un collègue.',
          { rep: ['compagnie', 1] },
        ),
      ),
    },
  },
  'dossier-2': {
    at: ['borne', 'ruine'],
    prop: 'table',
    omen: 'La même table. Elle a pris de l’avance sur vous.',
    beats: [
      'On est passés par les pistes, sans s’arrêter, en brouillant les traces. Elle est là quand même, avec un parasol.',
    ],
    before: say(
      'Votre dossier a grossi. Il lui sert maintenant de cale, sous un pied de la table.',
      o(
        'condoleances',
        'Accepter ses condoléances',
        'Elle les avait préparées. Elles sont courtes, sincères, et adressées à vous-même.',
        { heroPoint: true },
      ),
      o(
        'verifier',
        'Vérifier que l’on est vivants',
        'On se pince, à tour de rôle. Elle coche : « présumés ».',
        { ease: 2, heal: 4 },
        roll('medicine', 14, 'On se pince trop fort.', hurt(1, 4)),
      ),
      o(
        'parasol',
        'Lui demander où elle trouve ses parasols',
        '« Fournitures. » Elle vous signe un bon. On ne saura jamais pourquoi il a été honoré.',
        { works: 4 },
        roll('deception', 18, '« C’est une question personnelle. » Elle note cela aussi.', {
          rep: ['compagnie', -1],
        }),
      ),
    ),
  },
  'dossier-2b': {
    at: ['epave', 'borne', 'camp'],
    prop: 'caisse',
    omen: 'Une cargaison au bord de la Route, avec une étiquette, et un nom.',
    beats: [
      'À la dernière borne, un inconnu vous a félicités pour votre ponctualité. On n’a pas compris tout de suite.',
      'À celle-ci, votre faux nom est gravé. Avec une couronne de fleurs, pour l’employé du mois.',
    ],
    before: say(
      'Un commis dort contre la cargaison. Il a l’air d’attendre quelqu’un de très bien.',
      o(
        'reveiller',
        'Se faire passer pour quelqu’un de très bien',
        'Il se met au garde-à-vous. « Le vrai ! » Il vous serre la main longtemps, et vous rend votre monnaie du mois.',
        { gold: 15 },
        roll(
          'deception',
          18,
          '« Vous êtes plus petit que je ne pensais. » Il garde un œil ouvert.',
          { trouble: true },
        ),
      ),
      o(
        'doucement',
        'Ne pas le réveiller',
        'On lit l’étiquette sur la pointe des pieds. Fragile. Tout est fragile.',
        { ease: 2 },
        roll('stealth', 16, 'On marche sur le tampon. Il couine. Le commis aussi.', {
          rep: ['compagnie', -1],
        }),
      ),
      o('fleurs', 'Remettre de l’eau aux fleurs', 'Quelqu’un a pensé à vous. Enfin, à lui.', {
        heal: 5,
      }),
    ),
  },
  'dossier-3': {
    at: ['ruine', 'borne'],
    prop: 'chaise',
    omen: 'Des papiers volent, au loin. Quelqu’un court après, sans conviction.',
    beats: [
      'Un petit bâtiment sans porte. « Archives, annexe ». Le vent a déjà rangé la moitié des étagères.',
      'On entre par le M. Il faut traverser tout le P pour arriver jusqu’à elle.',
    ],
    before: say(
      'Elle n’a pas levé la tête. Elle tient un tampon qu’elle n’a jamais utilisé. Il est neuf, et il fait peur.',
      o(
        'ranger',
        'Ramasser les feuilles',
        'On ramasse, on classe, on souffle sur la poussière. À la lettre R, elle dit : « Merci. » C’est la première fois.',
        { ease: 3, rep: ['compagnie', 1] },
        { cost: { lead: 1 } },
      ),
      o(
        'ouvrir',
        'Lire par-dessus son épaule',
        'La dernière page est vierge, avec votre numéro en haut, et la date de demain.',
        { heroPoint: true },
        roll('stealth', 18, '« On se tient à la ligne jaune, s’il vous plaît. »', {}),
      ),
      o(
        'chaise',
        'Lui rendre sa chaise',
        'On l’avait encore. Elle s’y assoit, à côté du dossier. Vous voilà trois.',
        { heal: 6 },
      ),
    ),
  },

  // ------------------------------------------------------------------------------------------
  // Huit
  'huit-1': {
    at: ['piste', 'epave'],
    prop: 'machine',
    omen: 'Une petite poussière vous suit. Elle s’arrête quand on la regarde.',
    beats: [
      'Il y a eu un premier coup de klaxon ce matin. Tout petit. On a tous dit que ce n’était pas nous.',
    ],
    before: say(
      'On fait un arrêt pour en avoir le cœur net. Derrière le dernier wagon, quelque chose freine trop tard.',
      o(
        'cacher',
        'Se cacher, et attendre',
        'Il passe le coin, il voit tout le monde, il recule d’un mètre en cachant ses phares sous une bâche.',
        { ease: 2, beast: 5 },
        roll(
          'stealth',
          16,
          'On éternue. Il s’enfuit sur dix mètres, puis revient demander si ça va.',
          {},
        ),
      ),
      o(
        'gamelle',
        'Poser une braise par terre',
        'On s’éloigne. On entend manger, très poliment, avec un petit bruit de bielle.',
        { ease: 2, mark: 'nourri' },
        { cost: { lead: 1 } },
      ),
      o(
        'appeler',
        'L’appeler',
        'On essaie « petit », puis « viens », puis « monsieur ». C’est à « monsieur » qu’il répond.',
      ),
    ),
    more: [
      o(
        'confiance',
        'Lui tendre la main',
        'Il y pose un pneu, très doucement. Puis il monte tout seul, et choisit la meilleure place.',
        { flag: 'huit-1', beast: 15, heroPoint: true },
        { needs: { mark: 'nourri' } },
      ),
    ],
  },
  'huit-2': {
    at: ['epave', 'camp', 'borne'],
    prop: 'foule',
    omen: 'Des Ferrailleurs, bras croisés. Ils cherchent quelque chose de petit.',
    beats: [
      'Huit roule collé à Grand-Mère depuis l’aube. Il klaxonne à chaque virage, tout bas.',
      'Au détour d’un tas de tôle, ils sont cinq. Ils ont une affiche. Le dessin est bien fait, on reconnaît les phares.',
    ],
    before: say(
      '« On cherche un moteur. Il est à nous. Il répond au nom de Deux-Quatre, mais il ne répond pas. »',
      o(
        'cacher',
        'Mettre une bâche sur Huit',
        'Une bâche, avec des phares qui dépassent. « Et ça ? » C’est un réchaud. « Ah. » Ils ne sont pas dupes, mais ils aiment le geste.',
        { ease: 3, rep: ['ferrailleurs', 1] },
        roll('deception', 16, 'La bâche klaxonne.', { ease: -2 }),
      ),
      o(
        'raconter',
        'Leur raconter comment il va',
        'On parle de ses progrès. L’un d’eux se mouche dans un chiffon plein d’huile.',
        { ease: 2 },
      ),
      o(
        'hausser',
        'Leur demander des preuves',
        'Ils en ont : une facture, un carnet, une mèche de câbles. C’est embêtant.',
      ),
    ),
    after: {
      from: ['acheter', 'course+'],
      ...say(
        'Le plus vieux des Ferrailleurs s’attarde. « Il manquait une pièce, quand on l’a fait. On n’a jamais trouvé laquelle. »',
        o(
          'chercher',
          'Chercher avec lui',
          'On démonte, on regarde, on remonte. Il manquait un ressort. Huit fait trois tours sur lui-même.',
          { works: 3, beast: 10 },
          roll(
            'crafting',
            18,
            'On démonte, on regarde, on remonte. Il manque maintenant deux pièces.',
            { works: -1 },
          ),
        ),
        o(
          'rien',
          'Lui dire qu’il ne manque rien',
          'Le vieux regarde Huit, puis vous. « Non », dit-il. « C’est vrai. »',
          { heroPoint: true },
        ),
      ),
    },
  },
  'huit-3': {
    at: ['piste', 'puits', 'epave'],
    prop: 'bete',
    omen: 'On n’avance plus très droit. Quelqu’un s’en est rendu compte avant vous.',
    beats: [
      'Grand-Mère a marché sur quelque chose, hier. Elle n’a rien dit. Elle ne dit jamais rien, avec beaucoup de bruit.',
    ],
    before: say(
      'On soulève la patte. Il faut être trois, et ne pas respirer par le nez.',
      o(
        'epine',
        'Retirer ce qui est dedans',
        'Un clou de borne, long comme un bras. Elle soupire, et trois wagons reculent.',
        { beast: 15, ease: 1 },
        roll('medicine', 18, 'On en retire la moitié. Elle en retire une planche.', {
          beast: 5,
          wagon: -8,
        }),
      ),
      o(
        'eau',
        'Lui baigner la patte',
        'Deux heures dans une bassine à lessive. Huit monte la garde, phares allumés, très sérieux.',
        { beast: 20 },
        { cost: { lead: 1 } },
      ),
      o('repartir', 'Repartir doucement', 'Doucement, cela existe. On l’avait oublié.'),
    ),
  },

  // ------------------------------------------------------------------------------------------
  // Le convoi de Brasse
  'brasse-1': {
    at: ['piste', 'borne'],
    prop: 'foule',
    omen: 'Une file de gens, avec des trous entre eux. Les trous ont tous la même taille.',
    beats: [
      'De loin, on a cru à un convoi. On en voyait les lanternes, tenues à bout de bras, à la bonne hauteur.',
      'De près, il n’y a que les bras.',
    ],
    before: say(
      'Ils tiennent la droite. Au virage, ils prennent large, tous ensemble, pour ne pas accrocher les essieux.',
      o(
        'suivre',
        'Rouler derrière un moment',
        'On roule au pas. On finit par voir les wagons, presque. Le deuxième a besoin de peinture.',
        { ease: 2, heroPoint: true },
        { cost: { lead: 1 } },
      ),
      o(
        'doubler',
        'Doubler en demandant pardon',
        'On double. Quelqu’un ferme un volet qui n’existe pas, pour la poussière.',
        { rep: ['deteles', 1] },
      ),
      o(
        'klaxon',
        'Klaxonner',
        'Ils se rangent. Le quatrième wagon manque verser. On a honte tout l’après-midi.',
        { lead: 1, rep: ['deteles', -1] },
      ),
    ),
  },
  'brasse-2': {
    at: ['noir', 'camp'],
    prop: 'foule',
    omen: 'Un petit feu, tout près du noir. Trop près.',
    beats: [
      'Neuf lanternes sur onze. On n’a pas demandé. On a posé deux gobelets de trop, et personne ne les a bus.',
    ],
    before: say(
      'Brasse regarde l’est, une main en visière, comme si le noir faisait de la lumière.',
      o(
        'ecouter',
        'Écouter avec elle',
        'Au bout d’un moment, on entend aussi. Une cloche, cinq essieux, et quelqu’un qui jure très bien.',
        { ease: 3 },
        roll(
          'perception',
          16,
          'On n’entend que son propre estomac. Elle vous tape sur l’épaule.',
          {},
        ),
      ),
      o(
        'soupe',
        'Faire de la soupe pour neuf',
        'On en fait pour onze. Ils finissent tout, y compris les deux parts.',
        { rep: ['deteles', 1], heal: 5 },
        { cost: { gold: 4 } },
      ),
      o(
        'dissuader',
        'Lui rappeler que personne n’en revient',
        '« Il faut bien que quelqu’un commence. » Elle a dit cela sans se retourner.',
      ),
    ),
    after: {
      from: ['corde'],
      ...say(
        'Ils sont entrés dans le noir en se tenant par la ceinture. La dernière corde est attachée à votre essieu. Elle vient de bouger.',
        o(
          'tirer',
          'Tirer',
          'Une main, une manche, un juron. C’en est un, vivant, que le noir voulait garder. Il en avait mis de côté dans ses poches.',
          { lead: 1, heroPoint: true },
          roll(
            'athletics',
            18,
            'On tire. En face, on tire aussi. La corde casse, et le timon avec.',
            { wagon: -12 },
          ),
        ),
        o(
          'attendre',
          'La laisser filer',
          'Elle file longtemps. Puis elle s’arrête, et donne trois petits coups. C’est ce qu’on avait convenu.',
          { rep: ['deteles', 1] },
        ),
      ),
    },
  },
  'brasse-3': {
    at: ['piste', 'noir'],
    prop: 'convoi',
    omen: 'Une cloche. Vraie, cette fois, et qui vient très vite.',
    beats: [
      'D’abord la cloche. Puis la suie. Puis une odeur de soupe à deux cents pas du premier wagon.',
      'Le pilote se range. On se met tous du même côté, et le convoi penche.',
    ],
    before: say(
      'Il sort du noir comme on sort de l’eau. Il en dégouline encore, par les portières.',
      o(
        'courir',
        'Courir à côté',
        'On court, on tape sur les planches. Elles sont là. Elles font mal à la main, c’est magnifique.',
        { heroPoint: true },
        roll('athletics', 14, 'On court, on tombe, on applaudit par terre.', hurt(1, 4)),
      ),
      o(
        'cloche',
        'Sonner la nôtre',
        'On n’en a pas. On tape sur une gamelle. Grand-Mère se charge du reste, une octave plus bas.',
        { beast: 10 },
      ),
      o('compter', 'Les compter', 'Quatorze. On recompte, pour le plaisir.', { heal: 8 }),
    ),
  },

  // ------------------------------------------------------------------------------------------
  // Celui qui poussait
  'dieu-1': {
    at: ['camp', 'puits', 'os'],
    prop: 'feu',
    omen: 'On a mal dormi. Tous. De la même façon.',
    beats: [
      'On campe tôt, au pied de quelque chose de tiède. On se dit que c’est la pierre qui a gardé le soleil.',
      'Dans la nuit, tout le convoi pousse un soupir. En même temps.',
    ],
    before: say(
      'L’aube est encore grise. Quelqu’un a fait du café, et le tient sans le boire.',
      o(
        'noter',
        'Donner à chacun du papier, sans parler',
        'On écrit chacun dans son coin. Douze fois le même mot, avec douze fautes différentes.',
        { ease: 4 },
        { cost: { lead: 1 } },
      ),
      o(
        'blague',
        'Dire une bêtise',
        'On rit, un peu, à côté. Cela desserre.',
        { ease: 1, heal: 5 },
        roll('diplomacy', 14, 'Personne ne rit. La bêtise reste là, au milieu du cercle.', {}),
      ),
      o('cafe', 'Boire son café', 'Il est froid. Il avait donc attendu longtemps.'),
    ),
  },
  'dieu-2': {
    at: ['os', 'ruine'],
    prop: 'os',
    omen: 'La vallée a cinq bouts. On la regarde deux fois.',
    beats: [
      'La carte dit « cuvette ». La carte n’a jamais serré la main de personne.',
      'On descend par le pouce. Le convoi suit un pli, puis un autre. Quelqu’un, à voix basse, dit « ligne de cœur ».',
    ],
    before: say(
      'Au milieu, il fait bon. Beaucoup trop bon. Grand-Mère s’est couchée sans qu’on le lui demande.',
      o(
        'mesurer',
        'Mesurer la main',
        'Trois cents pas d’un bord à l’autre. L’auriculaire est cassé, et ressoudé de travers. Il y a une petite bague de pierre fondue.',
        { ease: 2, lead: 1 },
        { cost: { lead: 1 } },
      ),
      o(
        'paume',
        'Poser la sienne dessus',
        'On sent un pouls, ou le sien. On n’est pas sûr de vouloir savoir.',
        { heroPoint: true },
        roll('religion', 18, 'On sent un pouls. Il s’arrête quand on s’en aperçoit.', { heal: -4 }),
      ),
      o('avancer', 'Chercher un abri', 'Le vent tourne en rond, dans la paume, comme une bille.'),
    ),
    after: {
      from: ['paume', 'chapelle+'],
      ...say(
        'En remontant par l’index, on trouve une entaille toute droite. Quelqu’un a voulu couper ce doigt, et a renoncé.',
        o(
          'entaille',
          'Y descendre',
          'Des outils, bien rangés, et une lettre d’excuses signée de quatre noms. Le cinquième a gravé un soleil.',
          { thing: true },
          roll('athletics', 18, 'On glisse. L’entaille est profonde, et chaude au fond.', hurt(2)),
        ),
        o(
          'refermer',
          'La reboucher',
          'Trois brouettes de sable. Grand-Mère regarde faire, et pose la dernière.',
          { beast: 12 },
        ),
      ),
    },
  },
  'dieu-3': {
    at: ['os', 'piste', 'puits'],
    prop: 'os',
    omen: 'Depuis ce matin, les oiseaux ne se posent plus. Ils attendent quelque chose.',
    beats: [
      'L’eau tremble dans les gobelets. Un rond, au milieu, qui s’élargit, et s’arrête au bord.',
    ],
    before: say(
      'Tout le monde s’est tu, sans se concerter. On regarde l’ouest, comme on regarde une porte.',
      o(
        'oreille',
        'Coller l’oreille au sol',
        'Très loin, quelque chose prend son élan.',
        { ease: 4 },
        roll('perception', 14, 'Quelque chose vous entre dans l’oreille. C’est une fourmi.', {}),
      ),
      o(
        'amarrer',
        'Attacher tout ce qui bouge',
        'On amarre, on cale, on ferme les bocaux. Personne ne demande pourquoi.',
        { wagon: 12 },
      ),
      o('main', 'Se donner la main', 'C’est ridicule. On le fait. On est douze.', {
        heroPoint: true,
      }),
    ),
  },
};
