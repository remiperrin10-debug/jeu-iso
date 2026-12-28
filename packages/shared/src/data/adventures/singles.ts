/** Rogue Riders, lot C : les rencontres qui se suffisent, et comment on y entre. */
import { hurt, o, roll, say } from './tools.ts';
import type { Tales } from './tools.ts';

export const SINGLE_WALKS: Tales = {
  'puits-sec': {
    at: ['puits'],
    prop: 'puits',
    omen: 'Un puits au milieu de rien. La margelle est balayée.',
    beats: [
      'Pas une trace autour, pas un chameau, pas un tonneau. Quelqu’un a planté des fleurs. Elles vont bien.',
    ],
    before: say(
      'La corde descend toute seule sur deux mètres, puis s’arrête, comme si elle vous invitait à faire le reste.',
      o(
        'pierre',
        'Jeter une pierre, et compter',
        'On compte jusqu’à neuf. Pas de plouf. À dix, la pierre remonte, et retombe à vos pieds.',
        { ease: 3 },
      ),
      o(
        'boire',
        'Laisser Grand-Mère sentir l’eau',
        'Elle se penche, écoute, et pose tout doucement une oreille sur la pierre. Elle a l’air de connaître.',
        { beast: 8, ease: 2 },
        { cost: { lead: 1 } },
      ),
      o(
        'piece',
        'Jeter une pièce, pour le vœu',
        'Un petit bruit de tiroir-caisse. Quelque chose, en bas, fait de la monnaie.',
        { mark: 'client' },
        { cost: { gold: 4 } },
      ),
    ),
    more: [
      o(
        'monnaie',
        'Réclamer votre monnaie',
        'Le seau remonte avec un paquet ficelé, et un ticket : « Merci de votre fidélité ».',
        { thing: true },
        { needs: { mark: 'client' } },
      ),
    ],
    after: {
      from: ['bas+', 'corde'],
      ...say(
        'Le seau tire, une dernière fois. Il y a un mot : « On est bien, ici. Vous pouvez descendre. »',
        o(
          'descendre',
          'Descendre jeter un œil',
          'Une petite chambre ronde, un lit fait, une étagère. Personne. On prend un livre, on en laisse un autre.',
          { card: 1 },
          roll('athletics', 18, 'La corde neuve n’était neuve qu’en haut.', hurt(2)),
        ),
        o(
          'poli',
          'Décliner poliment',
          'On écrit « une autre fois ». Le seau redescend avec le mot, et le lit sans doute à quelqu’un.',
          { heal: 5 },
        ),
      ),
    },
  },
  pendu: {
    at: ['borne'],
    prop: 'borne',
    omen: 'Un signal, au loin. Il balance un peu, sans vent.',
    beats: [
      'La Route se sépare en trois. Au milieu, un poteau de signalisation, avec toutes les flèches arrachées.',
      'Il reste quelque chose, accroché tout en haut. Cela vous dit bonjour.',
    ],
    before: say(
      '« Faites comme si je n’étais pas là », ajoute la voix. Elle vient de la hauteur où l’on ne met pas les voix.',
      o(
        'question',
        'Lui demander à quoi il réfléchit',
        '« À savoir si c’est moi qui suis à l’envers. » On retourne la tête. Vu comme cela, il a de très bons arguments.',
        { ease: 3, heroPoint: true },
        roll('will', 16, 'On retourne la tête trop longtemps. On s’assoit un moment.', {
          lead: -1,
        }),
      ),
      o(
        'fleches',
        'Chercher les flèches',
        'Elles sont au pied du poteau, bien empilées. Il les a enlevées pour ne pas être influencé.',
        { works: 2 },
      ),
      o(
        'attendre',
        'Attendre avec lui',
        'On se tait ensemble. Il fait remarquer que c’est la première fois. Il en devient bavard.',
        { ease: 4 },
        { cost: { lead: 1 } },
      ),
    ),
    after: {
      from: ['decrocher+', 'sel'],
      ...say(
        'Avant de vous laisser partir, il vous confie sa conclusion. Il l’a mise dans une boîte.',
        o(
          'ouvrir',
          'Ouvrir la boîte',
          '« Tout dépend du pied. » On ne sait pas pourquoi, mais cela servira.',
          { card: 1 },
          roll('occultism', 18, 'La boîte est vide. « Exactement », dit-il.', {}),
        ),
        o('garder', 'La garder fermée', '« Ah », dit-il, très ému. « Vous, vous avez compris. »', {
          heroPoint: true,
        }),
      ),
    },
  },
  'marche-ombres': {
    at: ['camp', 'noir'],
    prop: 'tentes',
    omen: 'Un marché. Les gens y ont l’air légers, et ne laissent rien derrière eux.',
    beats: [
      'Il est midi passé, et pourtant, sous les auvents, il fait nuit pliée.',
      'Les clients marchandent à voix basse. On remarque leurs pieds, d’abord, parce que rien n’en part.',
    ],
    before: say(
      'Un marchand vous évalue. Pas vous : un peu à gauche, et par terre.',
      o(
        'toucher',
        'Toucher la marchandise',
        'C’est doux, froid, et cela se souvient. La coupe est ancienne. On sait maintenant reconnaître une bonne ombre.',
        { ease: 4 },
        roll(
          'society',
          14,
          'On touche à celle d’un bourreau. Les doigts restent engourdis.',
          hurt(1),
        ),
      ),
      o(
        'cacher',
        'Se tenir au soleil de midi',
        'Droit sur vos pieds, à la verticale. Il ne voit plus rien à acheter, et perd un peu de sa superbe.',
        { ease: 2 },
      ),
      o('the', 'Accepter le thé', 'Il est très bon. Votre ombre en a pris aussi.', { heal: 6 }),
    ),
    after: {
      from: ['vendre', 'voler+'],
      ...say(
        'À la sortie du marché, une ombre sans personne vous attend. Elle fait la manche, avec un chapeau.',
        o(
          'adopter',
          'L’adopter',
          'Elle se glisse sous le premier wagon. Les jours de grand soleil, on y est mieux qu’avant.',
          { heal: 10, card: 1 },
          roll(
            'diplomacy',
            18,
            'Elle hésite, elle regarde vos chaussures, elle préfère attendre quelqu’un d’autre.',
            {},
          ),
        ),
        o(
          'aumone',
          'Mettre quelque chose dans le chapeau',
          'Le chapeau dit merci. C’était donc lui.',
          { heroPoint: true },
          { cost: { gold: 4 } },
        ),
      ),
    },
  },
  noces: {
    at: ['camp', 'piste'],
    prop: 'foule',
    omen: 'De la musique. Deux musiques. Elles ne sont pas d’accord.',
    beats: [
      'La Route est bouchée. Il y a des guirlandes, des essieux enrubannés, et un formulaire en trois exemplaires.',
    ],
    before: say(
      'À droite, on porte des gants. À gauche, on porte des boulons. Au milieu, une nappe sert de frontière.',
      o(
        'cadeau',
        'Apporter un cadeau',
        'Un tampon forgé à la main. Les deux familles le regardent, et se taisent pour la première fois de la journée.',
        { ease: 4 },
        { cost: { works: 2 } },
      ),
      o(
        'danser',
        'Danser d’abord',
        'On danse avec une tante de chaque côté, dans l’ordre. C’était un ordre très important.',
        { ease: 3, heal: 5 },
        roll('acrobatics', 16, 'On marche sur la traîne, puis sur l’oncle.', { ease: -2 }),
      ),
      o(
        'ecouter',
        'Écouter les discours',
        'Le premier dure une heure. Le second répond au premier. On sait tout, désormais.',
        { ease: 5 },
        { cost: { lead: 1 } },
      ),
    ),
    after: {
      from: ['temoin+'],
      ...say(
        'La mariée lance le bouquet : des chardons et une clé de treize. Il vient droit sur vous.',
        o(
          'attraper',
          'L’attraper',
          'On l’attrape. Les Ferrailleurs hurlent de joie. La clé ouvrait leur coffre, et c’est la coutume.',
          { thing: true },
          roll('reflex', 16, 'On l’attrape avec la joue.', hurt(1, 8)),
        ),
        o(
          'laisser',
          'Le laisser à la petite cousine',
          'Elle pleure, elle rit, elle démonte le bouquet. Elle ira loin.',
          { rep: ['ferrailleurs', 1] },
        ),
      ),
    },
  },
  mue: {
    at: ['puits', 'piste', 'os'],
    prop: 'bete',
    omen: 'Un endroit tranquille. Grand-Mère a ralenti toute seule en le voyant.',
    beats: [
      'Depuis deux jours, elle se frotte contre tout ce qui dépasse : les bornes, les dunes, un percepteur.',
      'Elle s’arrête, tourne trois fois sur elle-même, avec les wagons, et s’allonge.',
    ],
    before: say(
      'Elle vous regarde, vous, en particulier. Elle voudrait qu’on tourne le dos.',
      o(
        'dos',
        'Tourner le dos',
        'On regarde l’horizon, très dignes. Derrière, cela craque, cela souffle, cela dit « ouf ».',
        { beast: 10, ease: 2 },
        { cost: { lead: 1 } },
      ),
      o(
        'gratter',
        'Lui gratter le flanc à la pelle',
        'À trois, en rythme. Elle trouve l’endroit, ou l’endroit vous trouve.',
        { ease: 4 },
        roll('nature', 16, 'Ce n’était pas là. Elle vous le fait savoir.', hurt(1, 8)),
      ),
      o(
        'siffler',
        'Siffloter, comme si de rien n’était',
        'Personne n’est dupe. On siffle quand même tout l’air.',
        { ease: 1 },
      ),
    ),
    after: {
      from: ['plaques', 'huiler+'],
      ...say(
        'Sous la dernière plaque, un nom, gravé à la pointe. Pas le sien. Le premier qu’on lui ait donné.',
        o(
          'dire',
          'Le dire tout haut',
          'Elle tourne la tête, très lentement. Elle fait oui. Puis elle vous fait comprendre qu’elle préfère Grand-Mère.',
          { tender: true, beast: 15 },
          roll('diplomacy', 16, 'On l’écorche. Elle a la délicatesse de ne rien entendre.', {}),
        ),
        o(
          'garder',
          'Remettre la plaque dessus',
          'On visse, sans regarder. Chacun a le droit d’avoir été quelqu’un d’autre.',
          { wagon: 10 },
        ),
      ),
    },
  },
  echo: {
    at: ['ruine', 'piste'],
    prop: 'borne',
    omen: 'Deux falaises, et du vent. On entend votre nom avant d’arriver.',
    beats: [
      '« Bonjour », dit l’écho. On n’avait encore rien prévu de dire.',
      'On décide de ne pas ouvrir la bouche. « C’est malin », dit l’écho, avec votre voix.',
    ],
    before: say(
      'On entend maintenant une conversation entière, à trois. Elle a l’air d’avoir lieu dans dix minutes.',
      o(
        'ecouter',
        'Écouter jusqu’au bout',
        'On y parle d’argent, d’une roue, et de quelqu’un qui a eu raison trop tôt. On prend des notes.',
        { ease: 4 },
        { cost: { lead: 1 } },
      ),
      o(
        'mentir',
        'Dire le contraire de ce qu’il annonce',
        'Il hésite. C’est la première fois. On l’entend tourner des pages.',
        { ease: 3, heroPoint: true },
        roll('will', 18, 'On dit exactement ce qu’il avait annoncé, y compris le juron.', {}),
      ),
      o('traverser', 'Passer en silence', 'On passe en silence. « Dommage », dit l’écho.'),
    ),
    after: {
      from: ['question+', 'roue'],
      ...say(
        'À la sortie du défilé, il parle une dernière fois, tout bas, avec une voix que personne ici ne connaît.',
        o(
          'retourner',
          'Revenir sur ses pas pour l’entendre',
          'Une voix de femme. Elle lit une liste de courses. On a tous un peu pleuré, on ne sait pas pourquoi.',
          { heal: 10, heroPoint: true },
          { cost: { lead: 1 } },
        ),
        o(
          'repondre',
          'Répondre « oui »',
          'On ne sait pas à quoi l’on vient de dire oui. Le soir, il y a une couverture de plus à bord.',
          { heal: 8 },
        ),
      ),
    },
  },
  'percepteur-vide': {
    at: ['borne'],
    prop: 'borne',
    omen: 'Un poste de péage. La barrière est baissée, et personne ne crie.',
    beats: [
      'On prépare les papiers, la monnaie, et la tête qu’il faut. On attend. Une mouche tamponne le comptoir.',
    ],
    before: say(
      'Le tabouret est encore tiède. Le registre est à jour, jusqu’à ce matin, où l’écriture tremble.',
      o(
        'registre',
        'Lire le registre',
        '« Convois : 0. Convois : 0. Convois : 0. » Dix pages. Puis, hier : « J’ai cru en voir un. »',
        { ease: 2, mark: 'seul' },
      ),
      o(
        'cloche',
        'Sonner',
        'On sonne une fois. L’air vibre longtemps. Quelque part, derrière une dune, quelqu’un renifle et se relève.',
        { mark: 'seul' },
        { cost: { lead: 1 } },
      ),
      o(
        'passer',
        'Lever la barrière soi-même',
        'Elle grince, puis elle se bloque à mi-hauteur. Elle non plus n’a pas l’habitude.',
      ),
    ),
    more: [
      o(
        'inscrire',
        'Écrire « Convois : 1 »',
        'On signe, on date, on ajoute un petit dessin de Grand-Mère. Le lendemain, trois postes plus loin, les barrières sont déjà levées.',
        { lead: 2, rep: ['compagnie', 1] },
        { needs: { mark: 'seul' } },
      ),
    ],
    after: {
      from: ['caisse', 'attendre'],
      ...say(
        'Sous le comptoir, un tiroir fermé à clé, avec une étiquette : « Personnel ».',
        o(
          'forcer',
          'Le forcer',
          'Un sandwich, une fronde, et la prime de Noël, jamais touchée.',
          { gold: 25 },
          roll('crafting', 18, 'La cloche sonne toute seule. Elle sonne très loin.', {
            trouble: true,
          }),
        ),
        o(
          'laisser',
          'Le laisser fermé',
          'C’est écrit « Personnel ». On n’est pas des bêtes. Grand-Mère, derrière, s’en offusque un peu.',
          { rep: ['compagnie', 1] },
        ),
      ),
    },
  },
  harpon: {
    at: ['epave', 'piste'],
    prop: 'homme',
    omen: 'Quelque chose glisse derrière vous depuis un moment. Cela tourne des pages.',
    beats: [
      'La porte du dernier wagon ne ferme plus. On croyait que c’était l’humidité.',
      'C’est un harpon. Il a traversé la porte, le porte-manteau, et un très beau chapeau.',
    ],
    before: say(
      'Le câble est tendu. À chaque virage, quelqu’un, au bout, dit « houp ».',
      o(
        'tirer',
        'Donner deux petits coups sur le câble',
        'Deux petits coups répondent. Puis un troisième, qui veut dire « moins vite, s’il vous plaît ».',
        { ease: 3 },
      ),
      o(
        'chapeau',
        'Sauver le chapeau',
        'Il a un trou de chaque côté. Il est encore mieux.',
        { heroPoint: true },
        roll('crafting', 14, 'Il n’est pas mieux.', {}),
      ),
      o(
        'accelerer',
        'Accélérer, pour voir',
        '« Houp. Houp. Houp. » Il n’a pas perdu sa page. Vous avez gagné du terrain.',
        { lead: 1 },
        roll('nature', 18, 'Grand-Mère accélère d’un coup. La porte aussi s’en va.', {
          wagon: -10,
        }),
      ),
    ),
    after: {
      from: ['remonter', 'livre+'],
      ...say(
        'Il s’appelle Goupil. Il vous fait remarquer, avec tact, que votre essieu arrière en est au dernier chapitre.',
        o(
          'ecouter',
          'Le laisser faire',
          'Il répare en lisant. On ne sait pas ce qu’il a fait, mais c’est bien écrit.',
          { wagon: 20 },
          { cost: { lead: 1 } },
        ),
        o(
          'echanger',
          'Lui prêter un livre',
          'Il choisit le registre. « C’est qui, l’assassin ? » On attend de voir.',
          { rep: ['ferrailleurs', 1], heroPoint: true },
        ),
      ),
    },
  },
  tempete: {
    at: ['piste'],
    prop: 'eclat',
    omen: 'L’horizon scintille. C’est joli, et cela grandit.',
    beats: ['Les cheveux se dressent. Puis les lanternes tintent, toutes, sur la même note.'],
    before: say(
      'On a quelques minutes. C’est le genre de minutes dont on se souvient.',
      o(
        'creuser',
        'Se mettre à l’abri d’une dune',
        'On pousse, on tasse, on range les enfants que l’on n’a pas. La dune prend le premier choc.',
        { ease: 3, wagon: 5 },
        { cost: { lead: 1 } },
      ),
      o(
        'lire',
        'Lire le vent',
        'Il respire. Entre deux souffles, il y a un trou, et le trou a exactement la largeur d’un convoi.',
        { ease: 5 },
        roll('nature', 18, 'Il respire. Sur vous.', hurt(1, 8)),
      ),
      o(
        'lunettes',
        'Mettre tout ce qu’on a sur les yeux',
        'Des lunettes, des passoires, un bocal. On a l’air très bien.',
        { ease: 2, heroPoint: true },
      ),
    ),
    after: {
      from: ['foncer+', 'abri'],
      ...say(
        'Le calme revient d’un coup. Partout, le sol est couvert de petites formes. Ce ne sont pas des éclats : ce sont des bêtes, des fleurs, un cheval.',
        o(
          'ramasser',
          'Choisir le cheval',
          'Il tient dans la main. À la halte, un inconnu l’achète sans marchander, et s’en va en le portant à deux mains.',
          { gold: 25 },
          roll(
            'acrobatics',
            18,
            'Il se brise au premier souffle. On garde la crinière dans la paume.',
            hurt(1),
          ),
        ),
        o(
          'regarder',
          'Regarder sans toucher',
          'Au bout d’une heure, le soleil les reprend, l’une après l’autre.',
          { heal: 8 },
        ),
      ),
    },
  },
  statue: {
    at: ['borne', 'ruine'],
    prop: 'bottes',
    omen: 'Un monument. Il manque l’essentiel.',
    beats: [
      'Une plaque, au pied : « À celui qui a continué ». Pas de nom. Quelqu’un a ajouté au crayon : « sans nous ».',
    ],
    before: say(
      'La Route fait un détour respectueux, autour du socle. Ce détour a été usé par trente ans de gens polis.',
      o(
        'chapeau',
        'Retirer son chapeau',
        'On fait le détour, comme tout le monde. Au bout, il y a un tronc, et le tronc est ouvert, plein.',
        { gold: 12 },
        roll(
          'society',
          14,
          'On retire son chapeau. On ne savait pas qu’il fallait le reposer du pied gauche.',
          {},
        ),
      ),
      o(
        'traces',
        'Lire les traces',
        'Des pas d’homme lourd, tranquilles. Il s’est arrêté pour refaire un lacet. De bronze.',
        { ease: 2, mark: 'lacet' },
        roll('perception', 14, 'On suit longtemps ses propres traces.', { lead: -1 }),
      ),
      o(
        'droit',
        'Passer tout droit',
        'On passe tout droit, contre le socle. Les bottes ont bougé, d’un pouce, pour vous laisser la place.',
        { lead: 1 },
      ),
    ),
    more: [
      o(
        'lacet',
        'Rapporter le lacet',
        'Il l’attendait, plus loin, assis, un pied en l’air. Il vous remercie d’un signe. Il fait une demi-lieue avec vous, et la Route s’élargit.',
        { lead: 2, heroPoint: true },
        { needs: { mark: 'lacet' } },
      ),
    ],
    after: {
      from: ['suivre', 'bottes'],
      ...say(
        'En revenant au convoi, on remarque que quelqu’un a ciré les vôtres.',
        o(
          'payer',
          'Laisser quelque chose sur le socle',
          'Une pièce, un bouton, un biscuit. Le lendemain, on n’a mal nulle part.',
          { heal: 15 },
          { cost: { gold: 4 } },
        ),
        o('rouler', 'Repartir, bien chaussé', 'On marche mieux, il n’y a pas à dire.', { heal: 4 }),
      ),
    },
  },
  enfants: {
    at: ['borne', 'camp'],
    prop: 'foule',
    omen: 'Une barrière. Elle est basse. Elle est même très basse.',
    beats: ['Un panneau en carton : « ALTE ». En dessous, en plus petit : « sil vou plé ».'],
    before: say(
      'Le chef a six ans, un casque, et un registre. Il tourne une page blanche avec sévérité.',
      o(
        'sage',
        'S’arrêter exactement sur la ligne',
        'Il vérifie. À genoux. « C’est bon. » Il est bouleversé. Personne ne s’arrête jamais sur la ligne.',
        { ease: 4 },
      ),
      o(
        'grand',
        'Demander à voir un responsable',
        '« C’est moi. » Un temps. « Le responsable est à la sieste. » On a marqué un point, et l’on s’en veut.',
        { ease: 2 },
        roll('intimidation', 14, 'La petite soupèse son caillou.', hurt(1, 4)),
      ),
      o(
        'gouter',
        'Proposer un goûter',
        'La réunion est suspendue. On goûte. On parle boutique.',
        { ease: 3, heal: 5 },
        { cost: { gold: 4 } },
      ),
    ),
    after: {
      from: ['histoire+', 'piece'],
      ...say(
        '« On a aussi un trésor », dit la petite. Les deux autres la regardent, horrifiés. « On avait dit qu’on disait pas. »',
        o(
          'voir',
          'Jurer de garder le secret',
          'Trois boulons, une plume, un éclat du dieu gros comme une noix. « On savait pas quoi en faire. Vous, vous avez une grosse bête. »',
          { fuel: 3 },
          roll(
            'diplomacy',
            16,
            'On a juré avec la mauvaise main. Tout est à refaire, et il se fait tard.',
            { lead: -1 },
          ),
        ),
        o(
          'garder',
          'Leur dire de bien le garder',
          'Ils se mettent au garde-à-vous. On leur a fait un cadeau immense, apparemment.',
          { heroPoint: true },
        ),
      ),
    },
  },
  meteore: {
    at: ['os', 'piste'],
    prop: 'eclat',
    omen: 'Une colonne de fumée, bien droite. D’autres que vous l’ont vue.',
    beats: [
      'Cette nuit, quelque chose est tombé sans bruit. Le bruit est arrivé ce matin, avec des excuses.',
      'Quatre poussières convergent, plus la vôtre. Chacun fait semblant de se promener.',
    ],
    before: say(
      'Au bord du cratère, on se salue. Personne ne lâche sa pelle.',
      o(
        'premier',
        'Arriver le premier',
        'Grand-Mère fait un effort. On a le temps de glisser un éclat dans une chaussette avant les politesses.',
        { fuel: 1 },
        roll('nature', 18, 'Grand-Mère fait un effort, un essieu aussi.', { wagon: -10 }),
      ),
      o(
        'presentations',
        'Faire les présentations',
        'Le Cavalier s’appelle Hector. La Compagnie s’appelle Odette. C’est plus dur de se détester, après.',
        { ease: 4 },
        { cost: { lead: 1 } },
      ),
      o(
        'observer',
        'Regarder qui regarde qui',
        'Le Ferrailleur a peur du Cavalier, qui a peur des Éteints, qui n’ont pas l’air au courant.',
        { ease: 3 },
        roll('perception', 16, 'Tout le monde vous regarde, vous.', {}),
      ),
    ),
    after: {
      from: ['partager+', 'rendre'],
      ...say(
        'Le cratère refroidit. Tout au fond, sous la cendre, il reste une chose que personne n’a réclamée. Elle est petite, et ronde.',
        o(
          'prendre',
          'Descendre la chercher',
          'Une bille. Une bille d’enfant, en verre, grosse comme un poing. Elle roule toute seule vers l’ouest.',
          { card: 2 },
          roll('reflex', 18, 'La cendre était encore chaude, et profonde.', hurt(2)),
        ),
        o(
          'couvrir',
          'Remettre la cendre dessus',
          'Les deux Éteints hochent la tête. Ils n’avaient rien dit, eux non plus.',
          { rep: ['eteints', 1] },
        ),
      ),
    },
  },
  jeu: {
    at: ['camp', 'ruine'],
    prop: 'feu',
    omen: 'Un feu, quatre ombres, et une cinquième place.',
    beats: [
      'On cherchait seulement du bois. On en trouve : il brûle déjà, au milieu d’eux.',
      'Personne ne se retourne. Un tabouret est tiré, d’un pied, sans que l’on voie lequel.',
    ],
    before: say(
      'Les cartes sont usées au point d’être transparentes. On voit les visages à travers.',
      o(
        'regarder',
        'Regarder une partie',
        'Le grand triche, la dame le sait, le petit pleure un peu à chaque tour. Le quatrième gagne, et s’en excuse.',
        { ease: 4 },
        { cost: { lead: 1 } },
      ),
      o(
        'melanger',
        'Demander à mélanger',
        'On mélange. Il y a cinquante-trois cartes. On remet la cinquante-troisième, sans rien dire. Le vieux a vu, et sourit.',
        { ease: 3, heroPoint: true },
        roll(
          'perception',
          18,
          'Cinquante-deux. Ou cinquante-trois. On vous reprend le paquet.',
          {},
        ),
      ),
      o('asseoir', 'S’asseoir', 'Le tabouret est à la bonne hauteur. C’est presque vexant.'),
    ),
    after: {
      from: ['petit+', 'pieces+'],
      ...say(
        '« Une dernière ? » dit le vieux. Il pose sur la table une clé, sans dire de quoi.',
        o(
          'suivre',
          'Suivre',
          'Un brelan de tantes. La clé ouvre une malle, à l’aube, au bord de la Route. Elle vous attendait depuis avant la partie.',
          { thing: true },
          roll(
            'deception',
            20,
            'Il avait mieux. Il a toujours mieux. On rentre à pied, et de mémoire.',
            { gold: -15 },
          ),
        ),
        o(
          'lever',
          'Se lever pendant qu’on gagne',
          'Les quatre applaudissent, doucement. « Personne n’y arrive jamais. »',
          { heroPoint: true },
        ),
      ),
    },
  },
  epidemie: {
    at: ['camp', 'epave'],
    prop: 'wagon',
    omen: 'On rit, là-bas. On rit depuis longtemps.',
    beats: [
      'C’est contagieux dès la dernière dune. Le pilote pouffe. On lui met une claque, il remercie, il recommence.',
    ],
    before: say(
      'Le médecin a les yeux rouges et deux bouchons de cire. Il vous en tend une paire.',
      o(
        'cire',
        'Mettre la cire',
        'Le silence. On voit seulement les épaules qui montent, et qui descendent. C’est pire, mais c’est plus sûr.',
        { ease: 3 },
      ),
      o(
        'blague',
        'Demander quelle était la blague',
        'Il l’écrit, plie le papier en huit, et refuse de vous le donner. On sait au moins qu’il y a un canard.',
        { ease: 4 },
        roll('diplomacy', 16, 'Il la commence. Il ne peut pas finir. Vous non plus.', hurt(1, 8)),
      ),
      o(
        'deuil',
        'Se rappeler quelque chose de triste',
        'On a l’embarras du choix. Cela tient chaud, contre ce genre de froid.',
        { ease: 2, heal: 4 },
      ),
    ),
    after: {
      from: ['soigner+', 'fagot'],
      ...say(
        'Le dernier guéri vous retient par la manche. Il voudrait vous raconter la blague, maintenant qu’elle n’est plus dangereuse.',
        o(
          'ecouter',
          'L’écouter',
          'Elle est mauvaise. Elle est vraiment très mauvaise. On la raconte jusqu’au bout de la Route.',
          { card: 1, heroPoint: true },
          roll('will', 18, 'Elle est encore dangereuse.', hurt(2)),
        ),
        o(
          'refuser',
          'Lui faire promettre de l’oublier',
          'Il promet. On voit bien qu’il se mord la joue.',
          { rep: ['deteles', 1] },
        ),
      ),
    },
  },
  duel: {
    at: ['piste'],
    prop: 'char',
    omen: 'Un char seul, en travers. Il est astiqué comme pour une fête.',
    beats: [
      'Douze silhouettes, assises en haut de la dune, sur des couvertures. Elles ont apporté à manger.',
      'En bas, un homme fait des moulinets pour s’échauffer. On entend craquer l’épaule d’ici.',
    ],
    before: say(
      'Il vous a attendus trois jours. Il a balayé le terrain, et planté deux petits drapeaux.',
      o(
        'terrain',
        'Faire le tour du terrain',
        'Un trou, à gauche. Il l’avait signalé lui-même, avec un ruban. C’est quelqu’un de bien.',
        { ease: 2 },
      ),
      o(
        'boire',
        'Boire un verre avec lui avant',
        'Il parle de sa femme, de ses genoux. Il baisse sa garde du côté droit, quand il est ému.',
        { ease: 4 },
        { cost: { lead: 1 } },
      ),
      o(
        'public',
        'Saluer le public',
        'La dune applaudit. On vous lance une orange.',
        { heal: 5, heroPoint: true },
        roll('diplomacy', 14, 'Quelqu’un tousse. Une orange vous arrive dessus, un peu fort.', {}),
      ),
    ),
    after: {
      from: ['passe+'],
      ...say(
        'Les douze descendent de la dune, un par un. Le dernier tient la lance du vieux, à plat sur ses deux mains.',
        o(
          'accepter',
          'L’accepter',
          'Elle est plus légère qu’elle n’en a l’air. Il l’avait fait équilibrer pour quelqu’un d’autre que lui.',
          { thing: true },
        ),
        o(
          'planter',
          'La planter là où il est tombé',
          'Ils ne disent rien. Ce soir-là, sur votre route, les bornes ont été rallumées.',
          { lead: 1, rep: ['cavaliers', 1] },
        ),
      ),
    },
  },
  cloche: {
    at: ['noir'],
    prop: 'cloche',
    omen: 'Une odeur de ragoût, venue du mauvais côté.',
    beats: ['On a déjà dîné. On regarde quand même les assiettes, l’air de rien.'],
    before: say(
      'Ding. Une pause, le temps de se laver les mains. Ding.',
      o(
        'nez',
        'Reconnaître la recette',
        'Laurier, navet, un peu de regret. C’est la cuisine de quelqu’un qui a cuisiné trop longtemps pour trop de monde.',
        { ease: 4 },
        roll(
          'crafting',
          16,
          'On reconnaît celle de sa mère. On fait trois pas dehors avant de s’en rendre compte.',
          { heal: -4 },
        ),
      ),
      o(
        'attacher',
        'S’attacher à la rampe',
        'On se ligote les uns les autres. Les nœuds sont mauvais, mais l’intention tient.',
        { ease: 3 },
      ),
      o(
        'repondre',
        'Sonner aussi',
        'On tape sur une casserole. Ding. Un très long silence, puis, tout heureux : ding, ding, ding.',
        { rep: ['eteints', 1] },
      ),
    ),
    after: {
      from: ['repondre'],
      ...say(
        'Une des assiettes est revenue pleine.',
        o(
          'gouter',
          'Goûter',
          'C’est froid, c’est gris, c’est délicieux. On entend, un instant, une table de quarante personnes.',
          { heal: 20 },
          roll('fortitude', 16, 'C’est froid. Cela le reste, à l’intérieur.', hurt(2)),
        ),
        o(
          'rendre',
          'La renvoyer, avec du pain',
          'Au matin, l’assiette est encore là. Le pain, non.',
          { rep: ['eteints', 1] },
        ),
      ),
    },
  },
  'convoi-riche': {
    at: ['piste', 'puits'],
    prop: 'convoi',
    omen: 'Un orchestre joue, très loin de toute salle.',
    beats: [
      'On entend d’abord les violons. Ils jouent quelque chose de gai, avec une pointe de panique.',
      'Un valet vous arrête d’un gant blanc. « Livraisons, par derrière. »',
    ],
    before: say(
      'Derrière, douze domestiques poussent un wagon qui a encore ses freins serrés. Personne n’ose le leur dire.',
      o(
        'freins',
        'Desserrer les freins, discrètement',
        'Clic. Les douze domestiques vous regardent comme on regarde un saint. Ils vous diront tout.',
        { ease: 5 },
        roll('stealth', 16, 'Clic. Le wagon part. Les domestiques aussi, derrière.', { ease: -2 }),
      ),
      o(
        'buffet',
        'Visiter les cuisines',
        'Il y avait un wagon rien que pour les desserts. On compatit longuement.',
        { heal: 10 },
      ),
      o(
        'orchestre',
        'Demander un morceau',
        'Ils n’osaient plus s’arrêter. Le chef pleure de soulagement, et joue ce que vous voulez.',
        { ease: 2, heroPoint: true },
        { cost: { gold: 4 } },
      ),
    ),
    after: {
      from: ['juste+', 'cher+'],
      ...say(
        'La dame se penche. « Et pour être moins ennuyée, combien ? »',
        o(
          'conseil',
          'Lui conseiller de conduire elle-même',
          'Elle prend les rênes. On entend crier l’orchestre, puis la dame, de joie. Elle vous jette son collier au passage.',
          { gold: 30 },
          roll(
            'diplomacy',
            18,
            'Elle réfléchit. « Non, c’est trop près des chevaux. » Il n’y a pas de chevaux.',
            {},
          ),
        ),
        o(
          'histoire',
          'Lui raconter la Route',
          'Elle écoute, le menton dans la main. Au bout d’une heure, elle a l’air moins vernie.',
          { heroPoint: true, rep: ['deteles', 1] },
          { cost: { lead: 1 } },
        ),
      ),
    },
  },
  'nine-compte': {
    at: ['epave', 'borne', 'ruine'],
    prop: 'homme',
    omen: 'Un endroit sans rien à signaler. Nine n’aime pas cela.',
    beats: [
      'On s’arrête parce qu’elle a levé la main. Elle ne lève jamais la main. Elle compte dessus.',
    ],
    before: say(
      'Personne ne sait quoi dire à quelqu’un pour qui tout est juste.',
      o(
        'recompter',
        'Recompter avec elle',
        'On recompte, à deux voix. Quarante et un. Elle a raison. C’est terrible.',
        { ease: 5 },
        { cost: { lead: 1 } },
      ),
      o(
        'the',
        'S’asseoir à côté, sans compter',
        'On regarde passer trois nuages. Ou quatre. Elle ne dit pas combien. Elle va un peu mieux.',
        { ease: 2, heal: 5 },
      ),
      o(
        'mentir',
        'Lui dire qu’on en a perdu un',
        '« C’est vrai ? » Elle n’y croit pas, mais elle le note.',
        { ease: 3 },
        roll(
          'deception',
          18,
          '« C’est gentil », dit-elle. C’est la première fois que cela sonne comme un reproche.',
          {},
        ),
      ),
    ),
    after: {
      from: ['chercher+'],
      ...say(
        'Le mouchard clignote encore, dans sa paume. Quelqu’un, très loin, écoute.',
        o(
          'parler',
          'Parler dedans',
          'On annonce, très distinctement, que le convoi part vers l’est. Trois patrouilles partent vers l’est.',
          { lead: 2 },
          roll(
            'deception',
            18,
            'On s’embrouille entre l’est et l’ouest. En face, on prend des notes.',
            { trouble: true },
          ),
        ),
        o(
          'nine',
          'Le donner à Nine',
          'Elle le visse à la place du quarante et unième. « Comme cela, il en manque un, mais seulement pour eux. »',
          { wagon: 15 },
        ),
      ),
    },
  },
  'veuve-siffle': {
    at: ['piste', 'ruine', 'puits'],
    prop: 'bete',
    omen: 'Le vent joue un air. Marthe a tourné la tête.',
    beats: ['On n’avait jamais entendu Marthe Sillon faire autre chose que se plaindre du thé.'],
    before: say(
      'Elle est montée sur le banc du pilote, sans demander, comme on rentre chez soi.',
      o(
        'place',
        'Lui laisser les rênes',
        'Elle ne les prend pas. Elle les pose sur ses genoux, à plat, et les lisse.',
        { ease: 3, heroPoint: true },
      ),
      o(
        'mari',
        'Lui demander comment il conduisait',
        '« Mal. Mais elle lui pardonnait. » On regarde Grand-Mère. Elle regarde ailleurs.',
        { ease: 3, beast: 8 },
        roll('diplomacy', 14, '« Droit », dit-elle. La conversation prend le même chemin.', {}),
      ),
      o(
        'taire',
        'Arrêter les machines, et écouter',
        'On coupe tout. On n’avait pas remarqué que le silence, ici, avait une note.',
        { ease: 4 },
        { cost: { lead: 1 } },
      ),
    ),
  },
  prison: {
    at: ['piste', 'borne'],
    prop: 'foule',
    omen: 'Un bruit de chaîne, régulier. On marche au pas, là-bas.',
    beats: [
      'Huit hommes, en file. Le neuvième anneau est vide, et il traîne. Ils font attention à ne pas marcher dessus.',
    ],
    before: say(
      'Quand vous arrivez à leur hauteur, ils s’arrêtent, posent leur paquetage, et attendent qu’on les compte.',
      o(
        'compter',
        'Les compter',
        '« Huit. » Un soupir passe dans la file. Cela faisait un jour que personne n’avait vérifié.',
        { ease: 3 },
      ),
      o(
        'eau',
        'Leur donner à boire',
        'Le premier boit une gorgée, passe la gourde, et personne ne triche. On les regarderait des heures.',
        { ease: 2, rep: ['deteles', 1] },
        { cost: { gold: 4 } },
      ),
      o(
        'crime',
        'Leur demander ce qu’ils ont fait',
        '« Du retard, monsieur. » Tous les huit. Au bout de la chaîne, le registre du gardien le confirme. Il y note aussi une cache.',
        { mark: 'registre' },
        roll(
          'society',
          16,
          '« C’est écrit », dit le premier. Il ne sait pas lire. Personne ne sait.',
          {},
        ),
      ),
    ),
    more: [
      o(
        'cache',
        'Suivre le registre du gardien',
        'Le vieux mettait de côté, pour les libérer un jour, dans l’ordre d’arrivée. Il y avait de quoi. On finit ce qu’il avait commencé.',
        { rep: ['deteles', 2], thing: true },
        { needs: { mark: 'registre' }, cost: { lead: 1 } },
      ),
    ],
    after: {
      from: ['briser+'],
      ...say(
        'Sept s’en vont. Le huitième reste au milieu de la Route, les deux mains libres, à ne pas savoir où les mettre.',
        o(
          'main',
          'Lui en serrer une',
          'Il regarde sa main. Il serre la vôtre. Puis il part serrer celles des autres, en courant.',
          { heroPoint: true },
        ),
        o(
          'travail',
          'Lui demander de graisser les roues',
          'Il fait cela à la perfection, en silence, et disparaît à la dernière. Il a gardé le pinceau.',
          { wagon: 15 },
        ),
      ),
    },
  },
  'haine-midi': {
    at: ['borne', 'piste'],
    prop: 'borne',
    omen: 'Une borne fraîchement peinte. Le visage vous dit quelque chose.',
    beats: [
      'À la première, on a cru à une coïncidence. À la troisième, on se coiffe.',
      'Un petit groupe s’est arrêté devant la quatrième. Ils comparent.',
    ],
    before: say(
      'Quelqu’un se retourne. Il regarde la borne. Il vous regarde. Il a de la peinture sur le menton.',
      o(
        'profil',
        'Se mettre de profil',
        'De profil, c’est quelqu’un d’autre. On passe de profil, le convoi entier, comme sur un vase.',
        { ease: 3 },
        roll('stealth', 16, 'De profil, c’est encore plus ressemblant.', { trouble: true }),
      ),
      o(
        'peintre',
        'Parler au peintre',
        'Il est désolé. Il avait hésité sur le nez. Il vous donne le reste du pot.',
        { ease: 4 },
        { cost: { gold: 4 } },
      ),
      o(
        'autographe',
        'Signer',
        'On signe la borne. Les gens s’écartent. On ne sait plus trop qui fait peur à qui.',
        { heroPoint: true, rep: ['cavaliers', -1] },
      ),
    ),
    after: {
      from: ['chapeau+', 'moustache'],
      ...say(
        'Il reste un fond de peinture, et une borne toute neuve, encore blanche.',
        o(
          'midi',
          'Peindre Midi',
          'De mémoire, avec ses coups de soleil. Quelqu’un s’arrête devant, le lendemain, et ne repart pas avant le soir.',
          { rep: ['cavaliers', 1], heroPoint: true },
          roll('crafting', 18, 'On dirait un œuf. On signe d’un autre nom.', {}),
        ),
        o(
          'fleche',
          'Peindre une flèche, dans le mauvais sens',
          'Deux poursuites plus tard, on croise des gens très perdus, et très fâchés.',
          { lead: 1 },
        ),
      ),
    },
  },
  'ami-eteints': {
    at: ['noir', 'ruine', 'camp'],
    prop: 'chaise',
    omen: 'Quelqu’un a mis une chaise au bord du noir, et l’a époussetée.',
    beats: ['Le froid, quand on s’approche, se pousse un peu, comme on se pousse sur un banc.'],
    before: say(
      'Ils sont trois ou quatre, derrière. Ils font semblant de ne pas vous avoir attendus.',
      o(
        'saluer',
        'Les saluer par leurs noms',
        'On en connaît deux, à force. Le troisième dit le sien, tout fier. Il l’avait gardé pour une occasion.',
        { heroPoint: true },
        roll('society', 16, 'On se trompe d’un prénom. Il décide de le garder.', {
          rep: ['eteints', 1],
        }),
      ),
      o(
        'bougie',
        'Apporter une bougie',
        'Ils la regardent brûler, à bonne distance, comme on regarde la mer.',
        { rep: ['eteints', 1] },
        { cost: { fuel: 1 } },
      ),
      o(
        'approcher',
        'Approcher sans rien dire',
        'On fait quelques pas. On ne sent pas exactement quand cela devient la nuit.',
      ),
    ),
  },
};
