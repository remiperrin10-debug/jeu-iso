/**
 * Survie, 25/12/2026 : la deuxième série d'événements, dans l'esprit de Renowned Explorers : des
 * paris dont on voit les chances, quatre degrés de réussite, des traces qui durent plusieurs vagues
 * et des suites. Les scènes peintes viendront plus tard : `image` emprunte celle d'un autre.
 */
import type { EventDef } from './events.ts';

export const MORE_EVENTS: readonly EventDef[] = [
  {
    id: 'maitre-d-armes',
    image: 'champion',
    needsGuard: true,
    title: 'Le vieux qui regarde',
    text: 'Un vieil homme observe vos gardes à l’exercice depuis une heure. Il n’a plus qu’un bras, et il compte leurs erreurs à voix basse.',
    choices: [
      {
        label: 'Lui payer une leçon',
        cost: { gold: 25 },
        success: {
          text: 'Il choisit le plus lent, lui sangle un bouclier et le frappe jusqu’au soir. Le lendemain, le plus lent ne recule plus.',
          expert: 'bouclier',
        },
      },
      {
        label: 'Lui demander son dernier coup',
        check: 'athletics',
        crit: {
          text: 'Vous le retenez du premier coup. Il en rit, puis il en pleure, puis il l’apprend à un garde.',
          expert: 'hallebarde',
          heroPoint: true,
        },
        success: {
          text: 'Une hampe, trois pas, un demi-tour. Un garde l’a mieux retenu que vous.',
          expert: 'hallebarde',
        },
        failure: { text: 'Vous l’avez reçu avant de l’avoir vu.', scars: ['cote'] },
      },
      {
        label: 'Le laisser compter',
        success: { text: 'À cent, il s’en va. Vos gardes en ont entendu une dizaine.' },
      },
    ],
  },
  {
    id: 'braconniere',
    image: 'eclaireurs',
    outdoor: true,
    title: 'La braconnière',
    text: 'Elle sort du bois avec trois lièvres et une flèche qui n’est pas à elle. « Vos ennemis tirent mal. Je leur ai rendu les autres. »',
    choices: [
      {
        label: 'L’engager',
        cost: { gold: 30 },
        success: {
          text: 'Elle choisit la tour, y monte ses lièvres et ne redescend plus.',
          expert: 'archer',
        },
      },
      {
        label: 'Parier contre elle, à cent pas',
        check: 'perception',
        hard: 2,
        success: {
          text: 'Votre flèche fend la sienne. Elle regarde la cible longtemps. « Je reste jusqu’à la revanche. »',
          expert: 'archer',
        },
        failure: { text: 'La sienne fend la vôtre. Les paris sont les paris.', gold: -15 },
      },
      {
        label: 'Lui acheter un lièvre',
        success: { text: 'Elle vous en donne deux. Le troisième avait un nom.' },
      },
    ],
  },
  {
    id: 'compagnie-dissoute',
    image: 'des',
    title: 'La compagnie dissoute',
    text: 'Trois soldats jouent leur solde aux dés sur un tambour crevé. Leur capitaine est parti avec la caisse, le drapeau et leur cuisinier.',
    choices: [
      {
        label: 'Racheter leur contrat',
        cost: { gold: 35 },
        success: {
          text: 'Deux signent. Le troisième cherche encore le cuisinier.',
          expert: 'hasard',
          guards: 1,
        },
      },
      {
        label: 'Leur promettre la caisse du capitaine',
        check: 'deception',
        success: {
          text: '« Elle est où ? » « Devant. » L’un d’eux prend sa hallebarde.',
          expert: 'hallebarde',
        },
        failure: {
          text: 'Leur capitaine disait la même chose, avec la même voix.',
          scars: ['mauvais-renom'],
        },
      },
      {
        label: 'Jouer une partie',
        success: { text: 'Vous gagnez le tambour. Vous le revendez.', gold: 10 },
      },
    ],
  },
  {
    id: 'puits',
    image: 'spectre',
    title: 'Le puits qui répond',
    text: 'Un garde a crié son nom dans le vieux puits. L’écho a mis trop longtemps à revenir, et il avait un accent.',
    choices: [
      {
        label: 'Descendre à la corde',
        check: 'athletics',
        crit: {
          text: 'Au fond, une niche, et dans la niche, un coffret que l’eau n’a jamais touché.',
          relic: true,
          gold: 20,
        },
        success: { text: 'Des siècles de vœux tapissent le fond. En pièces.', gold: 45 },
        failure: { text: 'La corde tient. Votre cheville, moins.', scars: ['cheville'] },
        fumble: {
          text: 'En tombant, vous réveillez ce qui dormait pendu sous la margelle.',
          scars: ['cheville', 'nid'],
        },
      },
      {
        label: 'Lui poser une question',
        check: 'occultism',
        success: {
          text: 'La voix connaît le chemin que prendra l’ennemi. Elle ne demande rien en échange. Pas encore.',
          boons: ['affaiblis'],
          next: 'puits-dette',
        },
        failure: { text: 'Elle répond. Toute la nuit.', scars: ['cauchemars'] },
      },
      {
        label: 'Remettre le couvercle',
        success: { text: 'Quelque chose frappe trois coups, poliment, puis plus rien.' },
      },
    ],
  },
  {
    id: 'puits-dette',
    chained: true,
    image: 'spectre',
    title: 'Le puits réclame',
    text: 'Le seau est remonté tout seul cette nuit. Il est vide, et il attend.',
    choices: [
      {
        label: 'Le remplir d’or',
        cost: { gold: 30 },
        success: {
          text: 'Le seau redescend. Le matin, il remonte plein d’une eau claire qui ne gèle pas.',
          scars: ['aguerri', 'guetteurs'],
        },
      },
      {
        label: 'Y verser une bénédiction',
        check: 'religion',
        success: { text: 'La corde casse net. Le silence est enfin vide.', heroPoint: true },
        failure: { text: 'La corde ne casse pas. Elle tire.', scars: ['marque'] },
      },
      {
        label: 'Couper la corde',
        success: {
          text: 'Le seau tombe longtemps. Au matin, le pain a le goût du fond.',
          scars: ['malediction'],
        },
      },
    ],
  },
  {
    id: 'traitre',
    image: 'des',
    needsGuard: true,
    title: 'Le garde qui compte ses pas',
    text: 'Chaque nuit, le même homme fait le tour des défenses et trace des croix dans un carnet. Il dit que c’est pour s’endormir.',
    choices: [
      {
        label: 'Fouiller ses affaires',
        check: 'perception',
        success: {
          text: 'Une lettre, une bourse, une heure de rendez-vous. Vous irez à sa place.',
          boons: ['affaiblis'],
          gold: 20,
        },
        failure: {
          text: 'Des lettres de sa mère. Il vous regarde les lire, et les autres aussi.',
          scars: ['moral'],
        },
      },
      {
        label: 'Le suivre sans bruit',
        check: 'stealth',
        crit: {
          text: 'Vous remplacez son carnet par le vôtre. L’ennemi va attaquer un plan qui n’existe pas.',
          boons: ['affaiblis', 'lents'],
          scars: ['guetteurs'],
        },
        success: {
          text: 'Il mène droit à une cache. L’or n’est pas de la solde.',
          gold: 40,
        },
        failure: {
          text: 'Il vous a vu le voir. Au matin, son lit est froid.',
          guards: -1,
          scars: ['traque'],
        },
      },
      {
        label: 'Le chasser',
        success: { text: 'Il part sans discuter. C’est une réponse, en un sens.', guards: -1 },
      },
    ],
  },
  {
    id: 'charpente',
    image: 'cache',
    title: 'Le nid dans la charpente',
    text: 'Le plafond couine. Une lanterne levée montre des dizaines d’yeux, rangés par taille.',
    choices: [
      {
        label: 'Les apprivoiser',
        check: 'nature',
        success: {
          text: 'Un peu de viande, beaucoup de patience. Elles crieront avant les cors.',
          scars: ['guetteurs'],
        },
        failure: { text: 'Un peu de viande, beaucoup de sang.', scars: ['nid'] },
        fumble: {
          text: 'La mère n’était pas dans le nid. Elle est derrière vous.',
          scars: ['nid', 'fievre'],
        },
      },
      {
        label: 'Les enfumer',
        cost: { pieces: 3 },
        success: {
          text: 'Le nuage s’envole vers les feux d’en face. On les entend jurer d’ici.',
          boons: ['effrayes'],
        },
      },
      {
        label: 'Baisser la lanterne',
        success: { text: 'Le plafond recommence à couiner. On s’y fait.' },
      },
    ],
  },
  {
    id: 'couronne',
    image: 'coffre',
    title: 'La couronne de plomb',
    text: 'Dans les affaires d’un mort, une couronne trop lourde pour sa taille. Elle est à la vôtre, quelle que soit la vôtre.',
    choices: [
      {
        label: 'En défaire le sortilège',
        check: 'occultism',
        hard: 2,
        success: {
          text: 'Le plomb coule comme de la cire. Dessous, autre chose attendait.',
          relic: true,
        },
        failure: {
          text: 'Elle s’est refermée d’un cran. Vous la portez encore, même sans elle.',
          scars: ['marque'],
        },
      },
      {
        label: 'La vendre à un collectionneur',
        success: {
          text: 'Il paie sans marchander, ce qui devrait vous inquiéter.',
          gold: 60,
          scars: ['malediction'],
        },
      },
      {
        label: 'L’enterrer profondément',
        success: { text: 'Deux mètres. Par prudence, trois.' },
      },
    ],
  },
  {
    id: 'convoi',
    image: 'marchand',
    outdoor: true,
    title: 'Le convoi renversé',
    text: 'Trois chariots sur le flanc, un essieu brisé, et une femme coincée qui tient les rênes d’un cheval mort. Les pillards ne sont pas loin.',
    choices: [
      {
        label: 'Soulever le chariot',
        check: 'athletics',
        success: {
          text: 'Le bois craque, elle rampe. Elle demande votre nom et le répète pour ne pas l’oublier.',
          pieces: 8,
          next: 'reconnaissance',
        },
        failure: {
          text: 'Le chariot retombe. Vous l’avez sortie, mais il vous est passé dessus.',
          pieces: 4,
          scars: ['cote'],
        },
      },
      {
        label: 'Se servir d’abord',
        success: {
          text: 'Elle vous regarde remplir vos sacs. Elle aussi retiendra votre visage.',
          gold: 45,
          scars: ['mauvais-renom'],
        },
      },
      {
        label: 'Ne pas quitter les murs',
        success: { text: 'Les cris durent moins longtemps que vous ne l’auriez cru.' },
      },
    ],
  },
  {
    id: 'reconnaissance',
    chained: true,
    image: 'marchand',
    title: 'Un nom bien retenu',
    text: 'La femme du convoi est revenue avec dix mules et deux clercs. « Je paie mes dettes. Choisissez vite, je déteste être en retard. »',
    choices: [
      {
        label: 'Ce qu’elle garde pour elle',
        success: {
          text: 'Elle hésite, sourit, et vous le tend enveloppé dans son châle.',
          relic: true,
        },
      },
      {
        label: 'Des hommes et des outils',
        success: {
          text: 'Elle claque des doigts. Deux gaillards descendent des mules.',
          guards: 2,
          pieces: 6,
        },
      },
      {
        label: 'Sa parole',
        success: {
          text: 'Elle parlera de vous à chaque étape. C’est une monnaie qui circule.',
          scars: ['bon-renom', 'tribut'],
        },
      },
    ],
  },
  {
    id: 'preteur',
    image: 'marchand',
    title: 'Le prêteur aux doigts d’encre',
    text: 'Il a passé les lignes ennemies avec un parapluie et un registre. « La guerre coûte cher. Je suis là pour ça. »',
    choices: [
      {
        label: 'Signer',
        success: {
          text: 'La plume est froide. L’or est tiède. « À bientôt », dit-il, et il le pense.',
          gold: 80,
          next: 'echeance',
        },
      },
      {
        label: 'Signer d’un faux nom',
        check: 'deception',
        success: {
          text: 'Il souffle sur l’encre et range le registre. Bonne chance à messire Baltazar.',
          gold: 80,
        },
        failure: {
          text: '« Baltazar, vraiment ? » Il referme le registre. Demain, tout le monde saura.',
          scars: ['mauvais-renom'],
        },
      },
      {
        label: 'Lui rendre sa plume',
        success: { text: 'Il s’incline et rouvre son parapluie. Il ne pleut pas.' },
      },
    ],
  },
  {
    id: 'echeance',
    chained: true,
    image: 'marchand',
    title: 'L’échéance',
    text: 'Le parapluie est planté devant votre porte. Le registre est ouvert à la bonne page. « Cent. Les nuits comptent double. »',
    choices: [
      {
        label: 'Payer',
        cost: { gold: 100 },
        success: { text: 'Il raye la ligne d’un trait. « Un plaisir. »', heroPoint: true },
      },
      {
        label: 'Éplucher le contrat',
        check: 'society',
        success: {
          text: 'Page neuf, une faute de date. Ce sera quarante, et votre silence sur le parapluie.',
          gold: -40,
        },
        failure: {
          text: '« Les pénalités sont page douze. » Il y a une page douze.',
          gold: -40,
          scars: ['dette'],
        },
      },
      {
        label: 'Lui montrer la sortie',
        success: {
          text: 'Il note quelque chose. Les gens à qui il vend vos dettes n’ont pas de parapluie.',
          scars: ['dette', 'traque'],
        },
      },
    ],
  },
  {
    id: 'blesse',
    image: 'deserteur',
    title: 'Celui qui n’est pas mort',
    text: 'En dépouillant les corps, un garde recule d’un bond. L’un des ennemis respire. Il est très jeune, et il vous regarde.',
    choices: [
      {
        label: 'Le soigner',
        check: 'medicine',
        success: {
          text: 'La fièvre tombe à l’aube. Il part à midi, sans un mot, en se retournant deux fois.',
          heroPoint: true,
          next: 'dette-de-vie',
        },
        failure: {
          text: 'Il meurt dans la nuit. Vous avez fait ce que vous pouviez, et il fallait que ça se sache.',
          scars: ['cauchemars'],
        },
      },
      {
        label: 'Le faire parler avant',
        check: 'will',
        success: {
          text: 'Il dit tout, très vite. Personne n’est fier, mais tout le monde est prévenu.',
          boons: ['affaiblis', 'lents'],
        },
        failure: {
          text: 'Il ne dit rien. Vos gardes, eux, en parlent beaucoup.',
          scars: ['moral'],
        },
      },
      {
        label: 'Le rendre aux siens',
        success: { text: 'On le pose à mi-chemin, sous un drap blanc. Au matin, il n’y est plus.' },
      },
    ],
  },
  {
    id: 'dette-de-vie',
    chained: true,
    image: 'deserteur',
    title: 'La dette de vie',
    text: 'Le jeune blessé est de retour, debout cette fois. Derrière lui, trois silhouettes aux mains levées. « Chez nous, une vie se rembourse. »',
    choices: [
      {
        label: 'Les prendre à votre service',
        success: { text: 'Ils choisissent le poste le plus exposé. Par politesse.', guards: 2 },
      },
      {
        label: 'Les renvoyer saboter leur camp',
        check: 'diplomacy',
        success: {
          text: 'Cette nuit, leurs tentes brûlent dans le bon ordre.',
          boons: ['effrayes', 'affaiblis'],
          scars: ['guetteurs'],
        },
        failure: {
          text: 'Leur chef les attendait. Il connaît maintenant le chemin qu’ils ont pris.',
          boons: ['renforces'],
        },
      },
      {
        label: 'Les libérer de leur dette',
        success: {
          text: 'Le jeune sourit pour la première fois. Il a quinze ans, tout au plus.',
          scars: ['inspire'],
        },
      },
    ],
  },
  {
    id: 'automate',
    image: 'coffre',
    title: 'L’automate sans tête',
    text: 'Un petit homme de cuivre est assis contre un mur. Il tend la main, paume ouverte. Il lui manque la tête, et trois vis.',
    choices: [
      {
        label: 'Le remettre en marche',
        check: 'crafting',
        crit: {
          text: 'Il se lève, salue, démonte la porte, la remonte mieux, et se rassied.',
          permanent: true,
          scars: ['filon'],
        },
        success: {
          text: 'Son ventre s’ouvre. Il gardait quelque chose pour son réparateur.',
          permanent: true,
        },
        failure: { text: 'Un ressort, une étincelle, vos doigts.', scars: ['main'] },
      },
      {
        label: 'Le démonter',
        success: {
          text: 'Bon cuivre, bonnes vis. La main reste ouverte jusqu’à la fin.',
          pieces: 9,
        },
      },
      {
        label: 'Lui serrer la main',
        success: { text: 'Le cuivre est tiède. Vous préférez ne pas y réfléchir.' },
      },
    ],
  },
  {
    id: 'cantique',
    image: 'autel',
    title: 'Le cantique dans les murs',
    text: 'À la troisième heure, les pierres chantent. Très bas, très juste. Il manque une voix.',
    choices: [
      {
        label: 'Prendre la voix manquante',
        check: 'religion',
        crit: {
          text: 'Vos gardes se réveillent en chantant. Aucun ne connaît les paroles.',
          scars: ['ferveur', 'inspire'],
        },
        success: { text: 'L’accord se referme. Les hommes dorment enfin.', scars: ['ferveur'] },
        failure: { text: 'Fausse note. Les pierres n’aiment pas.', scars: ['fissure'] },
      },
      {
        label: 'Noter la partition',
        check: 'arcana',
        success: {
          text: 'Ce n’était pas de la musique, mais une formule. Elle se vend.',
          gold: 40,
        },
        failure: {
          text: 'Vous la notez si bien qu’elle ne vous quitte plus.',
          scars: ['cauchemars'],
        },
      },
      {
        label: 'Dormir ailleurs',
        success: { text: 'Le chœur finit sans vous.' },
      },
    ],
  },
  {
    id: 'bras-de-fer',
    image: 'des',
    needsGuard: true,
    title: 'Le concours de force',
    text: 'Un tonneau, deux coudes, vingt parieurs. Le champion des gardes n’a pas perdu depuis trois hivers, et il vous cherche des yeux.',
    choices: [
      {
        label: 'S’asseoir en face de lui',
        cost: { gold: 10 },
        check: 'athletics',
        hard: 2,
        crit: {
          text: 'Le tonneau cède avant le bras. On en parlera dans trois hivers.',
          gold: 50,
          scars: ['ferveur', 'aguerri'],
        },
        success: {
          text: 'Un silence, puis un vacarme. Les mises changent de main.',
          gold: 40,
          scars: ['ferveur'],
        },
        failure: {
          text: 'Il est désolé. Il est vraiment désolé. Vous entendez encore le bruit.',
          scars: ['main'],
        },
      },
      {
        label: 'L’aider d’un petit sort',
        check: 'arcana',
        success: {
          text: 'Il gagne, vous aviez misé. Personne n’a vu vos doigts.',
          gold: 35,
        },
        failure: {
          text: 'Le tonneau s’est mis à briller. C’était moins discret que prévu.',
          scars: ['moral'],
        },
      },
      {
        label: 'Sonner le couvre-feu',
        success: { text: 'Le tonneau est rangé. Les regards, moins.' },
      },
    ],
  },
  {
    id: 'louve',
    image: 'eclaireurs',
    outdoor: true,
    title: 'La louve grise',
    text: 'Elle s’assoit chaque soir à la limite des torches, et attend. Ce soir, elle a posé un lièvre devant elle.',
    choices: [
      {
        label: 'Accepter le lièvre',
        check: 'nature',
        crit: {
          text: 'Elle pose le front contre le vôtre. Cette nuit, la forêt entière monte la garde.',
          scars: ['guetteurs', 'elan'],
          heroPoint: true,
        },
        success: {
          text: 'Elle repart en trottant. Au loin, d’autres voix lui répondent.',
          scars: ['guetteurs'],
        },
        failure: { text: 'Ce n’était pas un cadeau. C’était son dîner.', scars: ['fievre'] },
      },
      {
        label: 'Prendre sa fourrure',
        check: 'perception',
        success: { text: 'Un seul trait. Le marchand demande si vous en avez d’autres.', gold: 35 },
        failure: {
          text: 'Le trait se perd. Elle vous a vu, et elle n’était pas seule.',
          boons: ['renforces'],
        },
      },
      {
        label: 'La laisser attendre',
        success: { text: 'Au matin, le lièvre est toujours là. Elle, non.' },
      },
    ],
  },
  {
    id: 'carte',
    image: 'deserteur',
    title: 'La carte cousue',
    text: 'Dans la doublure d’un manteau, une carte. Vos murs y figurent, avec une croix à l’extérieur et un mot dans une langue de cour.',
    choices: [
      {
        label: 'Traduire le mot',
        check: 'society',
        success: {
          text: '« Pas sans pelle. » L’accent est d’ici, la croix aussi.',
          next: 'tresor',
        },
        failure: { text: 'Un mot sur deux. Le second était sans doute important.' },
        fumble: {
          text: 'Vous demandez autour de vous. Trop autour de vous.',
          scars: ['traque'],
        },
      },
      {
        label: 'La vendre telle quelle',
        success: { text: 'L’acheteur a apporté sa pelle.', gold: 25 },
      },
      {
        label: 'La brûler',
        success: { text: 'La croix brûle en dernier.' },
      },
    ],
  },
  {
    id: 'tresor',
    chained: true,
    image: 'etoile',
    title: 'Pas sans pelle',
    text: 'La croix tombe sur un tertre tassé. La terre a été remuée, il y a longtemps, par quelqu’un de pressé.',
    choices: [
      {
        label: 'Creuser au bon endroit',
        check: 'perception',
        crit: {
          text: 'Un coffre, puis un second dessous. Le premier était pour les gens comme vous.',
          relic: true,
          gold: 60,
        },
        success: { text: 'Le bois sonne creux sous la lame.', relic: true, gold: 20 },
        failure: {
          text: 'Quatre trous, une vieille bourse, et le jour qui se lève.',
          gold: 15,
          scars: ['epuise'],
        },
        fumble: {
          text: 'La lame touche un fil tendu. L’homme pressé était aussi prévoyant.',
          scars: ['cote', 'main'],
        },
      },
      {
        label: 'Y poster des hommes',
        success: {
          text: 'Ceux qui cherchent le trésor finissent par venir. Ils repartent sans leurs bourses.',
          scars: ['tribut'],
        },
      },
      {
        label: 'Laisser la terre tranquille',
        success: { text: 'Quelqu’un reviendra avec une pelle. Ce ne sera pas vous.' },
      },
    ],
  },
  {
    id: 'miroir',
    image: 'spectre',
    title: 'Le miroir du voyageur',
    text: 'Il est appuyé contre un mur où personne ne l’a posé. Votre reflet a l’air plus reposé que vous.',
    choices: [
      {
        label: 'Soutenir son regard',
        check: 'will',
        crit: {
          text: 'Il baisse les yeux le premier et vous tend ce qu’il cachait dans son dos.',
          relic: true,
          scars: ['inspire'],
        },
        success: {
          text: 'Il vous montre la vague d’après, et comment vous y tenez.',
          scars: ['inspire'],
        },
        failure: {
          text: 'Vous ne savez plus lequel des deux est parti se coucher.',
          scars: ['cauchemars'],
        },
        fumble: {
          text: 'C’est lui qui s’est levé ce matin. Il apprend vite.',
          scars: ['marque', 'cauchemars'],
        },
      },
      {
        label: 'En gratter l’argent',
        success: {
          text: 'Le reflet vous regarde faire jusqu’à ce qu’il n’y ait plus de reflet.',
          gold: 50,
          scars: ['malediction'],
        },
      },
      {
        label: 'Le tourner vers le mur',
        success: { text: 'On entend un soupir. Le vôtre, sans doute.' },
      },
    ],
  },
  {
    id: 'sape',
    image: 'cache',
    title: 'Des coups sous les murs',
    text: 'Un verre d’eau posé par terre se ride toutes les trois secondes. On creuse, juste en dessous.',
    choices: [
      {
        label: 'Les surprendre dans leur galerie',
        check: 'stealth',
        crit: {
          text: 'Ils laissent les pioches, le bois, la poudre et leurs bottes.',
          pieces: 16,
          boons: ['affaiblis', 'effrayes'],
        },
        success: {
          text: 'Une seule lampe soufflée, et la galerie change de camp.',
          pieces: 8,
          boons: ['affaiblis'],
        },
        failure: {
          text: 'Ils ont fait sauter l’étai avant de fuir. Le sol a bougé.',
          scars: ['fissure', 'epuise'],
        },
      },
      {
        label: 'Creuser une contre-mine',
        cost: { pieces: 3 },
        check: 'crafting',
        hard: -2,
        success: {
          text: 'Leur tunnel débouche dans le vôtre, que vous avez garni.',
          caltrops: 6,
          boons: ['lents'],
        },
        failure: {
          text: 'Les deux tunnels se ratent. L’eau, elle, trouve les deux.',
          scars: ['voleur'],
        },
      },
      {
        label: 'Retirer le verre d’eau',
        success: {
          text: 'Le bruit s’arrête deux jours plus tard. La fissure, non.',
          scars: ['fissure'],
        },
      },
    ],
  },
  {
    id: 'cuisinier',
    image: 'refugies',
    title: 'Le cuisinier itinérant',
    text: 'Il porte sa marmite sur le dos et une louche à la ceinture, comme une épée. « J’ai nourri les deux camps. Le vôtre mange plus mal. »',
    choices: [
      {
        label: 'Goûter sa spécialité',
        check: 'fortitude',
        success: {
          text: 'Ça brûle, ça pique, puis ça porte. Vous pourriez soulever la marmite.',
          scars: ['aguerri', 'elan'],
        },
        failure: { text: '« Ah. Il fallait retirer les yeux. »', scars: ['fievre'] },
      },
      {
        label: 'Commander un banquet',
        cost: { gold: 25 },
        success: {
          text: 'On chante, on se ressert. Même les sentinelles sentent l’ail.',
          scars: ['ferveur'],
          heroPoint: true,
        },
      },
      {
        label: 'Garder le vieux pain',
        success: { text: 'Il goûte votre pain, vous serre la main avec pitié, et s’en va.' },
      },
    ],
  },
  {
    id: 'tambour',
    image: 'refugies',
    title: 'L’enfant au tambour',
    text: 'Huit ans, peut-être neuf. Il a suivi l’armée d’en face, puis il en a eu assez de leur musique. Il demande s’il peut jouer pour vous.',
    choices: [
      {
        label: 'Retrouver les siens',
        check: 'society',
        success: {
          text: 'Une tante, trois villages plus loin. Elle a beaucoup d’amis, et une très bonne mémoire.',
          scars: ['bon-renom'],
          heroPoint: true,
        },
        failure: {
          text: 'Personne ne le réclame. Il reste, il apprend vos marches, il mange pour deux.',
          gold: -10,
        },
      },
      {
        label: 'Lui faire jouer leur retraite',
        check: 'deception',
        success: {
          text: 'La moitié de leurs rangs recule d’elle-même. L’autre se dispute.',
          boons: ['affaiblis', 'effrayes'],
        },
        failure: {
          text: 'Ils reconnaissent le tambour. Ils viennent le reprendre.',
          scars: ['traque'],
        },
      },
      {
        label: 'Le laisser à la porte',
        success: {
          text: 'Le tambour bat encore longtemps. Vos gardes ne disent rien.',
          scars: ['moral'],
        },
      },
    ],
  },
  {
    id: 'baril',
    image: 'forgeron',
    title: 'Le baril qui chauffe',
    text: 'Un baril pris à l’ennemi ronronne dans la réserve. L’étiquette dit « Ne pas », et la suite a brûlé.',
    choices: [
      {
        label: 'Le stabiliser',
        check: 'arcana',
        crit: {
          text: 'Le ronronnement devient une note pure. Vous en tirez quatre fioles et une formule.',
          item: { id: 'elixir-vie-inferieur', qty: 4 },
        },
        success: {
          text: 'Il s’apaise. C’était donc ça, la suite de la phrase.',
          item: { id: 'elixir-vie-inferieur', qty: 2 },
        },
        failure: { text: '« Ne pas ouvrir. »', scars: ['main'] },
        fumble: {
          text: '« Ne pas ouvrir à l’intérieur. »',
          pieces: -6,
          scars: ['main', 'fissure'],
        },
      },
      {
        label: 'Le faire rouler vers eux',
        check: 'reflex',
        success: {
          text: 'La colline s’éclaire comme en plein jour.',
          boons: ['affaiblis', 'effrayes'],
        },
        failure: { text: 'Il n’est pas allé bien loin.', boons: ['fendu'], scars: ['epuise'] },
      },
      {
        label: 'Vider la réserve et attendre',
        success: { text: 'Le toit de la réserve est parti. Le reste a suivi.', pieces: -3 },
      },
    ],
  },
  {
    id: 'tombe',
    image: 'autel',
    outdoor: true,
    title: 'La tombe fraîche',
    text: 'Elle n’était pas là hier. Pas de nom, mais une épée plantée en guise de stèle, et de très bonnes bottes qui dépassent.',
    choices: [
      {
        label: 'Dire les mots qu’il faut',
        check: 'religion',
        success: {
          text: 'Le vent tombe. Une main invisible redresse l’épée, garde vers vous.',
          scars: ['ferveur'],
          heroPoint: true,
        },
        failure: { text: 'Ce n’était pas son dieu.', scars: ['cauchemars'] },
      },
      {
        label: 'Prendre ce dont il n’a plus besoin',
        success: {
          text: 'Les bottes viennent toutes seules. Vous auriez préféré qu’elles résistent.',
          permanent: true,
          scars: ['marque'],
        },
      },
      {
        label: 'Passer votre chemin',
        success: { text: 'Le lendemain, les bottes ne dépassent plus.' },
      },
    ],
  },
  {
    id: 'emissaire',
    image: 'champion',
    title: 'L’émissaire blanc',
    text: 'Un drapeau blanc, trop propre. L’homme qui le porte compte vos créneaux en souriant. « Mon maître aimerait connaître vos forces, avant de les regretter. »',
    choices: [
      {
        label: 'Lui en montrer cent',
        check: 'deception',
        crit: {
          text: 'Les mêmes vingt hommes sont passés cinq fois. Il repart livide.',
          boons: ['effrayes', 'affaiblis'],
          scars: ['guetteurs'],
        },
        success: {
          text: 'Il compte des casques sur des piquets. Il compte très bien.',
          boons: ['effrayes', 'affaiblis'],
        },
        failure: {
          text: '« Le même borgne, trois fois ? » Il ne sourit plus par politesse.',
          boons: ['renforces'],
        },
      },
      {
        label: 'Négocier une trêve dans les formes',
        check: 'society',
        hard: 2,
        success: {
          text: 'Trois nuits de demi-paix, contre une poignée de mots.',
          scars: ['guetteurs', 'tribut'],
        },
        failure: { text: 'Pendant que vous parliez, ses hommes marchaient.', scars: ['traque'] },
      },
      {
        label: 'Lui fermer la porte au nez',
        success: { text: 'Le drapeau reste planté dehors. Il fait un bon chiffon.' },
      },
    ],
  },
  {
    id: 'ours',
    image: 'marchand',
    outdoor: true,
    title: 'Le montreur d’ours',
    text: 'L’ours danse mal et l’homme transpire. La chaîne n’est plus attachée à rien. Ils font semblant tous les deux.',
    choices: [
      {
        label: 'Calmer la bête',
        check: 'nature',
        success: {
          text: 'L’ours soupire et s’assoit. Le montreur vous donne sa bourse, et repart en courant.',
          gold: 35,
          heroPoint: true,
        },
        failure: {
          text: 'L’ours a décidé que c’était vous, le nouveau montreur.',
          scars: ['cote'],
        },
      },
      {
        label: 'Donner la représentation',
        cost: { gold: 10 },
        success: {
          text: 'Vos gardes rient aux larmes. L’ours salue. Le montreur pleure.',
          scars: ['ferveur'],
        },
      },
      {
        label: 'Reculer lentement',
        success: { text: 'L’homme mime « aidez-moi ». Vous mimez « bonne route ».' },
      },
    ],
  },
  {
    id: 'veille',
    image: 'fievre',
    needsGuard: true,
    title: 'La veille trop longue',
    text: 'Le tour de garde finit dans une heure depuis six heures. Deux sentinelles dorment debout, l’une contre l’autre.',
    choices: [
      {
        label: 'Hurler un bon coup',
        check: 'intimidation',
        success: { text: 'Plus personne ne dormira. Ni ce soir, ni demain.', scars: ['guetteurs'] },
        failure: {
          text: 'Ils se sont réveillés, et ils ont décidé de vous détester.',
          scars: ['moral'],
        },
      },
      {
        label: 'Prendre leur tour',
        success: {
          text: 'La nuit est longue, l’aube est belle. Au matin, quelqu’un vous a laissé une couverture.',
          scars: ['epuise', 'ferveur'],
        },
      },
      {
        label: 'Les laisser dormir',
        success: {
          text: 'Personne n’est venu. Cette fois. Il manque quand même du bois.',
          pieces: -2,
        },
      },
    ],
  },
  {
    id: 'pari',
    image: 'champion',
    title: 'La gageure du capitaine',
    text: 'Un vieux capitaine s’est installé avec ses bagages. « Je parie que vous ne faites pas le tour des murs sur la crête, d’une traite, les yeux bandés. »',
    choices: [
      {
        label: 'Tenir le pari',
        check: 'acrobatics',
        crit: {
          text: 'Vous finissez sur les mains. Il ôte son chapeau, puis sa bague.',
          permanent: true,
          scars: ['elan'],
        },
        success: {
          text: 'Le dernier pas est le plus long. Il paie, beau joueur.',
          gold: 45,
          scars: ['elan'],
        },
        failure: {
          text: 'Il fait la grimace avant même que vous touchiez le sol.',
          scars: ['cheville'],
        },
        fumble: { text: 'Vous touchez le sol en plusieurs fois.', scars: ['cheville', 'cote'] },
      },
      {
        label: 'Parier contre un garde',
        cost: { gold: 15 },
        check: 'society',
        success: { text: 'Vous saviez lequel choisir. Un ancien couvreur.', gold: 45 },
        failure: { text: 'Il disait avoir été couvreur.' },
      },
      {
        label: 'Regarder le vide, et non',
        success: { text: '« Sage », dit-il. Dans sa bouche, ce n’est pas un compliment.' },
      },
    ],
  },
  // Propres à une carte.
  {
    id: 'trone-vide',
    mapId: 'escalier',
    title: 'Le siège est tiède',
    text: 'Personne ne s’est assis sur le trône depuis quatre cents ans. La poussière dit autre chose : elle s’arrête à deux mains de chaque accoudoir.',
    choices: [
      {
        label: 'S’y asseoir',
        check: 'will',
        crit: {
          text: 'Il vous juge, et il se souvient d’avoir été juste. Vous vous relevez plus lourd, et mieux tenu.',
          relic: true,
          scars: ['inspire'],
        },
        success: {
          text: 'Une voix compte vos ennemis à votre place. Elle n’en oublie aucun.',
          heroPoint: true,
          scars: ['inspire'],
        },
        failure: {
          text: 'Il vous juge. Vous passez la nuit à chercher ce que vous auriez dû répondre.',
          scars: ['cauchemars'],
        },
      },
      {
        label: 'Desceller les gemmes du dossier',
        check: 'crafting',
        success: { text: 'Six grenats. Le septième vous regarde partir.', gold: 45 },
        failure: { text: 'La septième gemme était un verrou.', scars: ['epuise'] },
      },
      {
        label: 'L’épousseter et reculer',
        success: { text: 'Le lendemain, la poussière est revenue. Sauf à deux endroits.' },
      },
    ],
  },
  {
    id: 'marche-gravee',
    mapId: 'escalier',
    title: 'La marche au nom gratté',
    text: 'Chaque marche porte le nom du roi qui l’a payée. Sur une seule, le nom a été gratté, puis réécrit, puis gratté encore.',
    choices: [
      {
        label: 'Déchiffrer ce qui reste',
        check: 'society',
        success: {
          text: 'Le roi a triché sur le mortier. Les pierres de cette volée se démontent à la main.',
          pieces: 14,
        },
        failure: {
          text: 'Vous lisez le nom à voix haute. La marche bouge, et votre cheville avec.',
          scars: ['cheville'],
        },
      },
      {
        label: 'Graisser les marches',
        cost: { gold: 10 },
        success: { text: 'Les rois monteraient à genoux. Les autres aussi.', boons: ['lents'] },
      },
      {
        label: 'Passer par-dessus',
        success: { text: 'Vous l’enjambez. Tout le monde l’a toujours enjambée.' },
      },
    ],
  },
  {
    id: 'forge-froide',
    mapId: 'escalier',
    title: 'La forge qui n’est pas froide',
    text: 'Sous le balcon de l’est, une forge éteinte depuis des siècles. Quelqu’un a laissé des tenailles sur l’enclume, et l’enclume est chaude.',
    choices: [
      {
        label: 'Remettre le feu',
        check: 'crafting',
        crit: {
          text: 'Le marteau connaît le travail. Vous ne faites que le suivre.',
          permanent: true,
          pieces: 6,
        },
        success: {
          text: 'Des ferrures, des clous longs comme la main, et de quoi en refaire.',
          pieces: 12,
        },
        failure: { text: 'Le feu prend d’un coup, et vous avec.', scars: ['epuise'] },
      },
      {
        label: 'Laisser une offrande sur l’enclume',
        cost: { gold: 20 },
        success: {
          text: 'Au matin, l’or a disparu. À la place, un travail soigné.',
          caltrops: 5,
          heroPoint: true,
        },
      },
      {
        label: 'Rendre les tenailles',
        success: { text: 'Vous les posez au bord du noir. Quelqu’un dit merci, poliment.' },
      },
    ],
  },
  {
    id: 'archives',
    mapId: 'fortin',
    title: 'Les archives du fortin',
    text: 'Derrière le râtelier, une porte basse. Derrière la porte, deux siècles de registres, et une chaise encore tiède.',
    choices: [
      {
        label: 'Étudier les plans d’origine',
        check: 'society',
        success: {
          text: 'Une réserve de l’ancien régiment, murée et oubliée. Il y en a pour des jours.',
          scars: ['filon'],
        },
        failure: { text: 'Le plan indique une réserve. C’était une fosse.', scars: ['epuise'] },
      },
      {
        label: 'Lire le dernier registre',
        check: 'arcana',
        success: {
          text: 'Le bibliothécaire a tout prévu, même vous. Surtout vous.',
          scars: ['inspire'],
        },
        failure: { text: 'La dernière page est écrite de votre main.', scars: ['cauchemars'] },
      },
      {
        label: 'Vendre le papier au poids',
        success: { text: 'Trois quintaux. La chaise est froide, maintenant.', gold: 25 },
      },
    ],
  },
  {
    id: 'poterne',
    mapId: 'fortin',
    title: 'La poterne oubliée',
    text: 'Sous le lierre, une porte que personne ne gardait. Elle donne sur leurs feux de camp, à portée de voix.',
    choices: [
      {
        label: 'Sortir cette nuit',
        check: 'stealth',
        crit: {
          text: 'Leur coffre, leur soupe et leur étendard. Ils mettront trois jours à comprendre.',
          gold: 70,
          boons: ['affaiblis', 'effrayes'],
        },
        success: { text: 'Aller, retour, et une bourse de plus.', gold: 40, boons: ['affaiblis'] },
        failure: { text: 'Ils ont suivi vos traces jusqu’au lierre.', scars: ['traque'] },
      },
      {
        label: 'En faire un poste d’écoute',
        cost: { pieces: 4 },
        success: { text: 'On les entend préparer leurs plans, et ronfler.', scars: ['guetteurs'] },
      },
      {
        label: 'La murer',
        success: { text: 'Le lierre repoussera.' },
      },
    ],
  },
  {
    id: 'cloche',
    mapId: 'village',
    title: 'La cloche fêlée',
    text: 'Elle n’a pas sonné depuis l’incendie. Les villageois disent qu’elle annonce les morts. D’autres, qu’elle les choisit.',
    choices: [
      {
        label: 'La faire sonner',
        check: 'religion',
        success: {
          text: 'Un seul coup, faux et immense. Ceux d’en face s’arrêtent pour l’écouter.',
          boons: ['effrayes'],
          scars: ['ferveur'],
        },
        failure: {
          text: 'Elle sonne toute seule une seconde fois. Vos gardes comptent les présents.',
          scars: ['moral'],
        },
      },
      {
        label: 'La fondre',
        success: {
          text: 'Bon bronze. Les villageois vous regardent faire sans un mot.',
          pieces: 12,
          scars: ['mauvais-renom'],
        },
      },
      {
        label: 'Attacher le battant',
        success: { text: 'La nuit suivante, la corde a été dénouée. Avec soin.' },
      },
    ],
  },
  {
    id: 'grenier',
    mapId: 'village',
    title: 'Le grenier muré',
    text: 'Une fenêtre bouchée de l’intérieur, un treuil intact. Le propriétaire est mort ou parti, selon à qui l’on demande.',
    choices: [
      {
        label: 'Trouver l’héritier',
        check: 'society',
        success: {
          text: 'Une vieille dame, ravie qu’on demande. Elle connaît tout le monde.',
          pieces: 6,
          scars: ['bon-renom'],
        },
        failure: {
          text: 'Trois héritiers. Ils se disputent devant votre porte.',
          scars: ['epuise'],
        },
      },
      {
        label: 'Abattre le mur',
        check: 'athletics',
        success: { text: 'Poutres, clous, corde, tout est sec.', pieces: 14 },
        failure: {
          text: 'Quelqu’un l’avait muré pour une raison. Elle a des dents, et des petits.',
          scars: ['voleur'],
        },
      },
      {
        label: 'Le laisser muré',
        success: { text: 'On gratte, derrière. Doucement.' },
      },
    ],
  },
  {
    id: 'cable',
    mapId: 'ponts',
    title: 'Le câble effiloché',
    text: 'Un brin sur deux a lâché. Le grand pont penche, et le vide en dessous a l’air de le savoir.',
    choices: [
      {
        label: 'Aller le reprendre à la main',
        check: 'acrobatics',
        success: {
          text: 'Vous rentrez les mains en sang, avec un pont neuf et du câble de reste.',
          pieces: 10,
          heroPoint: true,
        },
        failure: {
          text: 'Le câble vous a rattrapé par le pied. C’est mieux que rien.',
          scars: ['cheville'],
        },
      },
      {
        label: 'Le tendre pour qu’il lâche au bon moment',
        cost: { pieces: 3 },
        check: 'crafting',
        success: {
          text: 'La moitié d’une colonne disparaît avec lui.',
          boons: ['affaiblis', 'effrayes'],
        },
        failure: { text: 'Il lâche en plein jour, sous un corbeau.' },
      },
      {
        label: 'Marcher au milieu',
        success: { text: 'Et ne pas regarder en bas. Et ne pas regarder en bas.' },
      },
    ],
  },
  {
    id: 'griffons',
    mapId: 'ponts',
    title: 'L’aire des griffons',
    text: 'Sur le piton voisin, un nid large comme une maison. La mère tourne haut, et vous a déjà comptés deux fois.',
    choices: [
      {
        label: 'Lui offrir votre dîner',
        cost: { gold: 10 },
        check: 'nature',
        success: {
          text: 'Elle mange, vous jauge, et adopte le secteur.',
          scars: ['guetteurs', 'elan'],
        },
        failure: { text: 'Elle mange, vous jauge, et amène ses voisines.', scars: ['nid'] },
      },
      {
        label: 'Voler un œuf',
        check: 'stealth',
        hard: 2,
        success: {
          text: 'Il est tiède et pèse un enfant. Un sorcier l’attendait depuis des années.',
          gold: 80,
        },
        failure: { text: 'Elle n’était pas si haut.', scars: ['cote', 'nid'] },
      },
      {
        label: 'Baisser la tête et rentrer',
        success: { text: 'L’ombre passe deux fois encore sur les planches.' },
      },
    ],
  },
  {
    id: 'aveugle',
    mapId: 'crypte',
    title: 'Le veilleur aveugle',
    text: 'Un squelette en robe est assis à la croisée des galeries, une chandelle éteinte dans la main. « Vous êtes en retard, dit-il. La relève était pour l’an mil. »',
    choices: [
      {
        label: 'Le relever de sa garde',
        check: 'religion',
        success: {
          text: 'Il vous tend la chandelle, se lève et tombe en poussière au troisième pas. Elle s’allume.',
          scars: ['guetteurs', 'inspire'],
        },
        failure: {
          text: '« Vous n’avez pas le mot. » Il souffle la chandelle, et autre chose avec.',
          scars: ['marque'],
        },
      },
      {
        label: 'Lui donner des ordres',
        check: 'deception',
        success: {
          text: 'Il salue et va réveiller les siens. Ils tiendront une galerie pour vous.',
          boons: ['affaiblis', 'lents'],
        },
        failure: {
          text: 'Il a servi sous votre prédécesseur. Vous n’avez pas sa voix.',
          boons: ['renforces'],
        },
      },
      {
        label: 'S’excuser du retard',
        success: { text: 'Il hoche la tête. Un an ou mille, il n’est plus à cela près.' },
      },
    ],
  },
  {
    id: 'veine',
    mapId: 'crypte',
    title: 'La veine d’argent',
    text: 'Le mur du fond brille. Les bâtisseurs l’ont vue aussi, puis ils ont posé leurs outils et sont repartis. Tous le même jour.',
    choices: [
      {
        label: 'Reprendre la taille',
        check: 'crafting',
        success: {
          text: 'La roche se laisse faire. Vous étayez, vous triez, vous chargez.',
          gold: 20,
          scars: ['filon'],
        },
        failure: {
          text: 'Vous comprenez pourquoi ils sont partis au moment où le plafond aussi.',
          scars: ['cote'],
        },
        fumble: {
          text: 'De l’autre côté de la veine, quelque chose taillait aussi.',
          scars: ['cote', 'nid'],
        },
      },
      {
        label: 'Ramasser les éclats',
        success: { text: 'Une poignée. Les outils des bâtisseurs sont encore tièdes.', gold: 25 },
      },
      {
        label: 'Poser vos outils et repartir',
        success: { text: 'Le même jour, vous aussi.' },
      },
    ],
  },
];
