/** Rogue Riders, lot C : le passé de chaque héros, et les trois créatures captives, pas à pas. */
import { hurt, o, roll, say } from './tools.ts';
import type { Tales } from './tools.ts';

export const HERO_WALKS: Tales = {
  'vesper-1': {
    at: ['ruine', 'piste', 'os', 'puits'],
    prop: 'tombe',
    omen: 'Un petit cimetière, bien tenu. Vesper dit qu’elle connaît le jardinier.',
    beats: [
      'Elle a fait arrêter le convoi avant que personne ait rien vu. « Ici, je tourne toujours à droite », dit-elle. « Je ne sais pas pourquoi. »',
      'On tourne à droite.',
    ],
    before: say(
      'Il y a un arrosoir, au bout de l’allée. Il est plein. Son nom est peint dessus, avec un numéro.',
      o(
        'arroser',
        'Arroser',
        'Chaque tombe a ses fleurs. Pas les mêmes. Elle a changé de goûts, d’une fois sur l’autre.',
        { ease: 3, heal: 6 },
        { cost: { lead: 1 } },
      ),
      o(
        'dates',
        'Comparer les dates',
        'L’écart grandit. Un mois, trois mois, un an. Elle compte sur ses doigts, et se redresse un peu.',
        { ease: 2, heroPoint: true },
        roll(
          'perception',
          14,
          'Elle mélange la cinquième et la sixième. Elle ne s’en remet pas tout de suite.',
          {},
        ),
      ),
      o(
        'carnet',
        'Ouvrir le carnet',
        'La page du jour est déjà écrite. « N’y passe pas la nuit. »',
      ),
    ),
  },
  'vesper-2': {
    at: ['os', 'noir', 'ruine'],
    prop: 'homme',
    omen: 'Une vieille femme, sur une malle. Elle a levé les yeux au bon moment.',
    beats: ['Le carnet pèse plus lourd depuis ce matin. Vesper l’ouvre. Il ne reste qu’une page.'],
    before: say(
      'La vieille ne se lève pas. Elle tapote la malle, à côté d’elle. Il y a exactement la place.',
      o(
        'asseoir',
        'S’asseoir',
        'Elles ont le même soupir. Personne ne parle pendant une page entière.',
        { heal: 10 },
        { cost: { lead: 1 } },
      ),
      o(
        'malle',
        'Demander ce qu’il y a dans la malle',
        '« Les autres carnets. » Il y en a neuf. Vesper en prend un. Il est écrit de la main gauche, et il est drôle.',
        { card: 1 },
        roll('occultism', 18, '« Rien que tu n’aies déjà perdu. »', {}),
      ),
      o(
        'debout',
        'Rester debout',
        '« Toi aussi, tu restes debout », dit la vieille. « Nous restons toujours debout. »',
      ),
    ),
  },
  'grisk-1': {
    at: ['camp', 'ruine', 'borne', 'puits'],
    prop: 'homme',
    omen: 'Une auberge. L’aubergiste fait de grands signes à Grisk. Il a l’air fâché, ou ami.',
    beats: ['Grisk n’est jamais venu ici. Le chien lui fait la fête. La servante rougit.'],
    before: say(
      'Au mur, une ardoise. Une colonne entière est à son nom, avec de jolis dessins.',
      o(
        'lire',
        'Étudier l’ardoise',
        'Du gibier, du vin vieux, un bain chaud. Grisk, qui mange debout depuis dix ans, a un petit pincement.',
        { ease: 3 },
      ),
      o(
        'chambre',
        'Demander à voir la chambre',
        'Le lit est fait au carré. Sous l’oreiller, elle lui a laissé la moitié d’un biscuit.',
        { heal: 8, ease: 2 },
        roll(
          'stealth',
          16,
          'La servante l’attendait dans l’escalier. Il en redescend très digne, et tout ébouriffé.',
          {},
        ),
      ),
      o(
        'nier',
        'Dire bonjour comme si de rien n’était',
        '« Et elle se moque, en plus. » C’est mal parti.',
        { ease: -1 },
      ),
    ),
  },
  'grisk-2': {
    at: ['os', 'noir'],
    prop: 'homme',
    omen: 'Une ombre, au pied d’une côte. Il n’y a rien pour la faire.',
    beats: [
      'Grisk marche devant depuis l’aube. Il siffle. Devant lui, on siffle la suite.',
      'Il a ciré ses bottes. Il dit que c’est pour la poussière.',
    ],
    before: say(
      'Elle ne bouge pas quand il bouge. C’est très déroutant, pour les deux.',
      o(
        'danse',
        'Lui apprendre un pas',
        'Un, deux, elle est en retard. Un, deux, elle est en avance. À la fin, on ne sait plus qui mène.',
        { heal: 15 },
        roll(
          'acrobatics',
          16,
          'Elle lui marche sur les pieds. Il ne savait pas que c’était possible.',
          hurt(1),
        ),
      ),
      o(
        'loin',
        'Lui demander ce qu’elle a vu',
        'Elle a vu la mer. Elle la lui montre, de la main, sur le sol. Elle est très bien faite.',
        { heroPoint: true },
      ),
      o(
        'excuse',
        'S’excuser le premier',
        'Il ne savait pas de quoi. Elle non plus. Cela marche quand même.',
        { heal: 8 },
      ),
    ),
  },
  'ost-1': {
    at: ['ruine', 'borne', 'piste', 'camp'],
    prop: 'armures',
    omen: 'Un poste de garde. Ost s’est mis au pas sans s’en rendre compte.',
    beats: [
      'Il n’y a pas de mur, à cet endroit. Il n’y a rien à garder. Il y a tout de même une porte, et elle est fermée.',
      'Ost a la clé. Il l’a toujours eue. Il pensait qu’elle faisait partie de l’armure.',
    ],
    before: say(
      'À l’intérieur, tout est en ordre, sauf une chaise, un peu écartée. Quelqu’un est parti en courant.',
      o(
        'ranger',
        'Remettre la chaise',
        'Elle grince au même endroit. Il sait que, sous la table, il y a un nom gravé au couteau. Il ne regarde pas.',
        { ease: 3 },
      ),
      o(
        'nom',
        'Regarder sous la table',
        '« Ost, garde de nuit, fatigué. » C’est son écriture. Il était donc fatigué. Il n’avait jamais osé se le dire.',
        { heroPoint: true, ease: 2 },
        roll('will', 16, 'Il se penche. Il se relève. On lui dit que ce n’est pas grave.', {}),
      ),
      o(
        'ronde',
        'Faire la ronde',
        'Douze pas, demi-tour, douze pas. Au onzième, une dalle creuse : la réserve du poste.',
        { works: 3 },
        { cost: { lead: 1 } },
      ),
    ),
  },
  'ost-2': {
    at: ['os', 'noir', 'ruine'],
    prop: 'armures',
    omen: 'Cela brille en rang, sous les côtes. Ost a ralenti.',
    beats: [
      'On entend un petit bruit de fer, très régulier. C’est lui qui tremble. Il dit que c’est la route.',
    ],
    before: say(
      'La première a un visage peint à l’intérieur du heaume. Une fille, avec des taches de rousseur.',
      o(
        'visages',
        'Regarder tous les visages',
        'Deux cents. Quelqu’un avait pris le temps. Il s’arrête devant le dernier : l’intérieur est vide, et propre. C’était la place du sien.',
        { heroPoint: true, heal: 8 },
        { cost: { lead: 1 } },
      ),
      o(
        'polir',
        'Redresser une épaulière',
        'Un coup de coude, un coup de chiffon. L’armure se tient plus droite. Les cent quatre-vingt-dix-neuf autres aussi, par jalousie.',
        { wagon: 10 },
        roll(
          'crafting',
          16,
          'L’épaulière lui reste dans la main. Il la remet, très vite, et très mal.',
          {},
        ),
      ),
      o(
        'passer',
        'Traverser le rang sans s’arrêter',
        'Il compte ses pas. Il aurait préféré qu’on lui crie dessus.',
      ),
    ),
  },
  'couturiere-1': {
    at: ['piste', 'ruine', 'puits', 'borne'],
    prop: 'eclat',
    omen: 'L’air fait un pli, à un endroit. La Couturière a déjà mis son dé.',
    beats: [
      'Elle vous demande de vous écarter, et de ne pas respirer trop fort. « C’est du voile. »',
    ],
    before: say(
      'De près, on sent l’herbe coupée. Quelque part, de l’autre côté, quelqu’un étend du linge.',
      o(
        'etoffe',
        'Étudier l’étoffe',
        'Trame serrée, un peu ancienne. Cela n’a pas cédé : cela a été tiré, de l’intérieur, par quelqu’un qui voulait voir.',
        { ease: 4 },
        roll('crafting', 14, 'Elle passe le doigt au travers. Il en revient hâlé.', { heal: 3 }),
      ),
      o(
        'appeler',
        'Dire bonjour à travers',
        'Le linge s’arrête. « Il y a quelqu’un ? » On n’a pas su quoi répondre.',
        { heroPoint: true },
      ),
      o(
        'fil',
        'Chercher un fil assorti',
        'Il faut du bleu de sept heures du matin. Elle en avait. Elle en a toujours.',
        { ease: 3 },
        { cost: { works: 1 } },
      ),
    ),
  },
  'couturiere-2': {
    at: ['os', 'noir'],
    prop: 'os',
    omen: 'Un trait de craie, long de trois lieues. Elle le suit du bout du pied.',
    beats: [
      'La Couturière marche le long du trait en marmonnant. « Pas dans le biais. On ne coupe jamais un dieu dans le biais. »',
    ],
    before: say(
      'Au milieu, le trait hésite, tremble, et recommence un peu plus loin. Le coupeur a eu peur, juste là.',
      o(
        'effacer',
        'Effacer le pointillé',
        'À la manche, sur cent pas. Sous la craie, l’os est plus clair, comme une peau qu’on n’a pas osé toucher.',
        { beast: 15 },
        { cost: { lead: 1 } },
      ),
      o(
        'confrere',
        'Chercher la marque du confrère',
        'Une petite étiquette cousue dans la pierre : « Taille unique ». Elle la découd, et la met dans sa boîte.',
        { card: 1 },
        roll('perception', 18, 'Elle ne trouve qu’une aiguille, avec le pied.', hurt(1)),
      ),
      o(
        'dos',
        'Prendre les mesures',
        'Trois mille aunes de tour de poitrine. Elle siffle. « Il se tenait mal. »',
        { heroPoint: true },
      ),
    ),
  },
  'decompte-1': {
    at: ['borne', 'piste', 'ruine'],
    prop: 'borne',
    omen: 'Une borne avec un très grand chiffre. Décompte a froncé tout le visage.',
    beats: [
      'On passait. On serait passés. Puis on a entendu, derrière, un petit bruit de craie que l’on casse.',
    ],
    before: say(
      'Il fait le tour de la borne. Il tapote un zéro. Le zéro sonne creux.',
      o(
        'refaire',
        'Refaire le calcul depuis le début',
        'Cela prend la borne entière, et un peu de la suivante. À la fin, il tire un trait, et l’air se remet en ordre.',
        { ease: 4 },
        { cost: { lead: 1 } },
      ),
      o(
        'zero',
        'Dévisser le zéro',
        'Derrière, une boîte à suggestions, jamais ouverte. Il y a dedans la recette d’un employé modèle.',
        { gold: 12 },
        roll(
          'crafting',
          16,
          'Le zéro lui reste dans la main. La fin du monde vient de se rapprocher d’un facteur dix.',
          {},
        ),
      ),
      o(
        'virgule',
        'Regarder la virgule de travers',
        'Elle ne bouge pas. Elle a mauvaise conscience, cela se voit.',
        { ease: 1 },
      ),
    ),
  },
  'decompte-2': {
    at: ['os', 'noir', 'ruine'],
    prop: 'os',
    omen: 'Une paroi couverte de chiffres. Décompte dit qu’il en connaît l’accent.',
    beats: [
      'Il ne parle plus depuis la veille. Il compte. Pas des choses : il compte, tout court.',
    ],
    before: say(
      'L’addition monte à trente pieds. Elle est belle. Il faudrait un escabeau, et trois vies.',
      o(
        'monter',
        'Grimper lire le début',
        'La première ligne ne dit pas un nombre. Elle dit : « Bon, alors. »',
        { heroPoint: true },
        roll('athletics', 16, 'Il glisse au deuxième million.', hurt(1, 8)),
      ),
      o(
        'eponge',
        'Compter les coups d’éponge',
        'Quarante-deux ratures. Il en a donc fait, lui aussi. Décompte respire mieux.',
        { heal: 12 },
      ),
      o(
        'craie',
        'Laisser sa craie',
        'Au cas où quelqu’un reviendrait finir. On ne laisse pas un tableau sans craie.',
        { heroPoint: true },
        { cost: { works: 1 } },
      ),
    ),
  },
  'ismerie-1': {
    at: ['camp', 'piste', 'puits', 'borne'],
    prop: 'foule',
    omen: 'Une bannière. Ismérie remonte son col.',
    beats: [
      'Ils chantent. Les paroles sont d’elle. Elle les avait inventées un soir, pour faire dormir quelqu’un.',
      'Le portrait est très réussi, sauf la taille, les ailes, et le regard bienveillant.',
    ],
    before: say(
      'Ils vous font une place dans la file. Une petite fille porte une relique : une chaussette.',
      o(
        'chaussette',
        'Regarder la chaussette',
        'C’est bien la sienne. Elle la cherche depuis onze ans. Elle ne dit rien.',
        { ease: 2, heroPoint: true },
      ),
      o(
        'chanter',
        'Chanter avec eux',
        'Elle connaît le quatrième couplet, celui que personne n’a jamais entendu. Ils tombent à genoux.',
        { ease: 4 },
        roll('diplomacy', 16, 'Elle se trompe au refrain. On la reprend, gentiment.', { ease: -1 }),
      ),
      o('cape', 'Garder son capuchon', 'On la prend pour la servante. Elle porte les paquets.', {
        works: 2,
      }),
    ),
  },
  'ismerie-2': {
    at: ['os', 'noir'],
    prop: 'os',
    omen: 'Tout se tait. On attend qu’Ismérie dise quelque chose.',
    beats: [
      'Elle n’a rien prédit depuis trois jours. Personne n’ose le lui faire remarquer. Il fait beau, et c’est inquiétant.',
    ],
    before: say(
      'Elle ouvre la bouche, la referme. Une phrase s’est présentée. Elle ne sait pas d’où elle vient.',
      o(
        'feu',
        'Commencer par une petite',
        '« Ce soir, il y aura des crêpes. » Il y a des crêpes. Personne ne sait qui les a faites.',
        { heal: 15 },
      ),
      o(
        'ecrire',
        'L’écrire, sans la dire',
        'Elle plie le papier, et le donne à garder à Grand-Mère, qui le mange. C’était la meilleure solution.',
        { beast: 15 },
        roll('occultism', 16, 'L’encre refuse. Elle a sa dignité.', {}),
      ),
      o(
        'taire',
        'Regarder chacun, l’un après l’autre',
        'Elle ne voit rien. Rien du tout. C’est merveilleux, rien.',
        { heroPoint: true },
        { cost: { lead: 1 } },
      ),
    ),
  },
  'cendre-1': {
    at: ['os', 'piste', 'epave', 'puits'],
    prop: 'eclat',
    omen: 'Des petites lumières, à perte de vue. Elles clignotent en même temps que Cendre.',
    beats: [
      'Elle s’est arrêtée, une main sur la poitrine. Pas la sienne : celle qu’elle porte.',
      '« Il fait ça quand il est content », dit-elle. Cela ne rassure personne.',
    ],
    before: say(
      'Le plus proche est à dix pas. Il palpite, un peu vite, comme quelqu’un qui a couru.',
      o(
        'proche',
        'En prendre un dans la main',
        'Il se calme. Il se met à la mesure. Elle le pose dans le brasero, et il y ronronne.',
        { lead: 1, ease: 2 },
        roll('medicine', 16, 'Il s’affole, il chauffe, il s’excuse.', hurt(1, 8)),
      ),
      o(
        'parler',
        'Lui expliquer qu’il faut être discret',
        'Le sien réfléchit. Un battement sur deux. C’est un progrès.',
        { ease: 3 },
      ),
      o(
        'regarder',
        'Laisser faire un moment',
        'La plaine respire. On n’avait jamais vu la plaine respirer. C’est long, et c’est beau.',
        { heal: 12 },
        { cost: { lead: 1 } },
      ),
    ),
  },
  'cendre-2': {
    at: ['os', 'noir'],
    prop: 'os',
    omen: 'Une côte avec un creux. Cendre a pressé le pas.',
    beats: [
      'Elle porte son manteau fermé jusqu’au menton. Dessous, cela cogne, comme quelqu’un qui reconnaît sa rue.',
    ],
    before: say(
      'Au bord du creux, quelqu’un avait posé un linge plié, et un petit bol. Il y a très longtemps. On attendait un retour.',
      o(
        'linge',
        'Déplier le linge',
        'Il est doux, il est immense. On pourrait y langer une colline.',
        { heal: 12 },
      ),
      o(
        'bol',
        'Remplir le bol',
        'Un peu de braise, un peu de sucre. Ce qu’elle porte fait un petit bruit, qui n’est pas un battement.',
        { heroPoint: true, beast: 10 },
        { cost: { lead: 1 } },
      ),
      o(
        'toucher',
        'Passer la main sur le bord',
        'Lisse, tiède. L’os se souvient. Cendre aussi, un peu, et ce ne sont pas ses souvenirs.',
        { card: 1 },
        roll(
          'religion',
          18,
          'L’os se souvient d’un coup. Il faut la retenir par la ceinture.',
          hurt(2),
        ),
      ),
    ),
  },
  'locataire-1': {
    at: ['piste', 'borne', 'camp', 'epave'],
    prop: 'homme',
    omen: 'Un homme en uniforme court derrière le convoi, une pince à la main.',
    beats: [
      '« Billets, s’il vous plaît. » On n’a jamais vendu de billets. Il y a pourtant une odeur de cuir et de règlement.',
    ],
    before: say(
      'Il remonte le convoi, wagon après wagon. Il salue Grand-Mère, vérifie, et la note comme bagage.',
      o(
        'conseil',
        'Tenir conseil, à quatre',
        'Gourde est pour le jeter. Sourcil est pour un recours. Mouche a déjà la pince. Le corps voudrait seulement s’asseoir.',
        { ease: 4 },
        { cost: { lead: 1 } },
      ),
      o(
        'dormir',
        'Faire semblant de dormir',
        'Ils font semblant tous les quatre, avec quatre ronflements. Il en compte cinq.',
        { ease: 2, heroPoint: true },
        roll('deception', 16, 'Mouche rit.', { ease: -1 }),
      ),
      o(
        'ouvrir',
        'Lui ouvrir la porte',
        'Il essuie ses pieds. C’est un homme correct. Cela ne facilite rien.',
        { rep: ['compagnie', 1] },
      ),
    ),
  },
  'locataire-2': {
    at: ['os', 'noir', 'ruine'],
    prop: 'homme',
    omen: 'Quelqu’un attend, chapeau à la main. Le Locataire a cessé de se disputer.',
    beats: [
      'Pour une fois, il fait très calme, là-dedans. Gourde a ciré les chaussures. Personne ne le lui avait demandé.',
    ],
    before: say(
      'Il regarde les mains, les siennes, qui ne sont plus à lui. « Vous avez soigné l’ongle. Il me faisait souffrir. »',
      o(
        'visite',
        'Lui faire visiter',
        'On lui montre la cicatrice, la nouvelle dent, le petit coin de peur qu’on n’a pas osé repeindre. « Gardez-le », dit-il. « Il est d’origine. »',
        { heal: 15 },
        { cost: { lead: 1 } },
      ),
      o(
        'inventaire',
        'Sortir l’état des lieux',
        'Maître Sourcil l’avait rédigé. Quarante pages. Le propriétaire signe sans lire, ce qui le scandalise.',
        { gold: 15 },
        roll('society', 16, 'Il manque un paraphe, page trente-huit. On recommence demain.', {}),
      ),
      o(
        'taire',
        'Le laisser parler',
        'Il parle d’une rue, d’un chien, d’une dette. Quatre personnes écoutent avec les mêmes oreilles.',
        { heroPoint: true },
      ),
    ),
  },
  'tropiqueur-1': {
    at: ['piste', 'borne', 'camp', 'ruine'],
    prop: 'foule',
    omen: 'Un cercle de gens, un homme qui chante. Tropiqueur a reconnu l’hippopotame.',
    beats: [
      'C’est un chanteur de rien, avec un tambour de rien. Mais on l’écoute.',
      'Tropiqueur s’est redressé au premier couplet. Au deuxième, il a essuyé ses lunettes. Il attend son nom.',
    ],
    before: say(
      'On en est au refrain. Il n’a toujours pas entendu son nom.',
      o(
        'poser',
        'Se placer dans la lumière',
        'Il prend la pose du troisième couplet. Une femme pouffe, et son voisin compare. Le chanteur perd un peu le fil.',
        { ease: 3 },
      ),
      o(
        'boire',
        'Boire une gorgée, et écouter',
        'C’est bien raconté. Il avait oublié la tortue. Il avait oublié qu’il avait eu peur, aussi.',
        { ease: 2, heal: 5 },
        { cost: { lead: 1 } },
      ),
      o(
        'couplet',
        'Lancer le douzième couplet',
        'Il l’invente à mesure. Il y a un volcan. Le public tape des mains, le chanteur prend des notes.',
        { heroPoint: true, ease: 2 },
        roll(
          'deception',
          16,
          'Il manque un pied, puis deux. Quelqu’un crie « Gontran ! », et l’on n’entend plus que cela.',
          {},
        ),
      ),
    ),
  },
  'tropiqueur-2': {
    at: ['noir', 'os'],
    prop: 'feu',
    omen: 'On fredonne, là-bas. Cent chansons en même temps, et toutes sur le même air.',
    beats: [
      'Il a demandé à y aller seul. On a dit oui. On l’a suivi quand même, d’assez loin pour qu’il s’en aperçoive.',
    ],
    before: say(
      'L’un d’eux le détaille, des sandales aux lunettes. « Joli », dit-il. Puis il reprend son refrain.',
      o(
        'asseoir',
        'S’asseoir',
        'Le sable est tiède. C’est la première fois de sa vie qu’il est au deuxième rang.',
        { heal: 15 },
      ),
      o(
        'paroles',
        'Leur demander les paroles',
        'Il y en a pour deux heures. Il les apprend toutes. Il ne savait pas qu’il savait écouter.',
        { heroPoint: true, card: 1 },
        { cost: { lead: 1 } },
      ),
      o(
        'bras',
        'Proposer un bras de fer',
        'Ils font la queue. Il en bat onze. Le douzième le laisse gagner, et c’est très délicat.',
        { lead: 1 },
        roll(
          'athletics',
          16,
          'Ils étaient vraiment des héros. Son coude s’en souviendra.',
          hurt(1, 8),
        ),
      ),
    ),
  },
  'garance-1': {
    at: ['ruine', 'borne', 'puits', 'piste'],
    prop: 'armures',
    omen: 'Deux lances debout, au milieu de nulle part. Tocsin a pressé le pas.',
    beats: [
      'Il n’y a plus de rivière. Il y avait une rivière.',
      'Garance est descendue de cheval. Elle compte les pierres, et elle en remet une à sa place.',
    ],
    before: say(
      'Tocsin refuse d’avancer plus loin. Il connaît l’endroit, il attend l’ordre.',
      o(
        'nettoyer',
        'Nettoyer les deux lances',
        'Sous le sable, le bois est encore bon. On lit deux prénoms, gravés au couteau.',
        { ease: 3 },
      ),
      o(
        'manger',
        'Partager une pomme avec Tocsin',
        'Une moitié chacun. C’était la règle des jours de garde. Lui n’a pas oublié.',
        { ease: 2, heal: 5 },
        { cost: { lead: 1 } },
      ),
      o(
        'appel',
        'Faire l’appel',
        'Trois cents noms, par cœur. À chaque silence, elle marque le temps d’un « présent ».',
        { heroPoint: true, ease: 2 },
        roll('religion', 16, 'Elle bute au deux cent douzième. Elle recommence, et s’arrête.', {}),
      ),
    ),
  },
  'garance-2': {
    at: ['noir', 'os'],
    prop: 'armures',
    omen: 'Des chevaux immobiles dans le noir, sur trois rangs. Aucun ne souffle.',
    beats: [
      'Elle a remis son heaume, puis l’a ôté. Elle y va tête nue, à pied, Tocsin derrière elle.',
    ],
    before: say(
      'Au premier rang, quelqu’un s’écarte d’un pas de côté, sans tourner la tête.',
      o(
        'saluer',
        'Saluer, comme au terrain',
        'Deux cent quatre-vingt-dix-neuf mains gantées montent en même temps. Le bruit fait du bien.',
        { heal: 15 },
      ),
      o(
        'revue',
        'Passer les rangs en revue',
        'Elle retrouve chaque visage. Un fer est mal mis, elle le dit. On sourit, au deuxième rang.',
        { heroPoint: true, card: 1 },
        { cost: { lead: 1 } },
      ),
      o(
        'joute',
        'Accepter une dernière joute',
        'Le lieutenant lui devait une revanche. Il ne l’a pas eue, et il l’en remercie.',
        { lead: 1 },
        roll('athletics', 16, 'Le lieutenant avait bien progressé, depuis sa mort.', hurt(1, 8)),
      ),
    ),
  },
  'treize-1': {
    at: ['epave', 'piste'],
    prop: 'wagon',
    omen: 'Un wagon couché, à demi mangé par le sable. Treize a dit : « Stop. »',
    beats: [
      'Elle n’a pas crié. Grand-Mère a freiné des quatre pattes. On a tout pris sur les genoux.',
      'Treize descend, fait trois pas, et s’arrête. Elle attend que quelqu’un d’autre voie la même chose.',
    ],
    before: say(
      'Le sable a gardé la forme des roues. Il y a une chanson, quelque part, coincée dans le bois.',
      o(
        'deblayer',
        'Dégager le sable à la main',
        'On s’y met tous, sans pelle. Sous la fenêtre, un gobelet, encore accroché. C’est le sien.',
        { ease: 4 },
        { cost: { lead: 1 } },
      ),
      o(
        'entrer',
        'Se glisser à l’intérieur',
        'Quatre bancs, une guirlande, un jeu de cartes en cours. Elle gagnait. Elle ramasse la mise.',
        { gold: 15 },
        roll(
          'acrobatics',
          16,
          'Une planche cède. Le wagon proteste, et elle s’excuse auprès de lui.',
          hurt(1, 8),
        ),
      ),
      o(
        'chanter',
        'Fredonner l’air',
        'Elle fait la voix du milieu. On entend très bien l’endroit où manquent les autres.',
        { ease: 2, heroPoint: true },
      ),
    ),
  },
  'treize-2': {
    at: ['noir', 'os'],
    prop: 'convoi',
    omen: 'Des lanternes, dans le noir. Treize les compte deux fois.',
    beats: ['Elle a pris les rênes, sans expliquer. On va droit sur le noir. Personne ne discute.'],
    before: say(
      'À cent pas, elle arrête tout. On n’entend que Grand-Mère, qui respire comme on se retient.',
      o(
        'nommer',
        'Appeler chaque wagon par son nom',
        'La Bavarde. Le Borgne. Tante Suie. Une à une, les lanternes montent d’un cran.',
        { heroPoint: true, heal: 8 },
        { cost: { lead: 1 } },
      ),
      o(
        'lanterne',
        'Lever la sienne',
        'Trois fois à gauche, une fois à droite. En face, on répond sans une faute. Ils s’étaient entraînés.',
        { ease: 2, lead: 1 },
        roll(
          'perception',
          14,
          'Elle se trompe d’un côté. En face, on se trompe aussi, pour ne pas la gêner.',
          {},
        ),
      ),
      o(
        'bete',
        'Laisser Grand-Mère décider',
        'Elle ne recule pas. Elle n’avance pas. Elle pose la patte de devant sur la ligne, et l’y laisse.',
        { beast: 15 },
      ),
    ),
  },

  // ------------------------------------------------------------------------------------------
  // Les trois captives
  'captif-1': {
    at: ['puits'],
    prop: 'machine',
    omen: 'Une pompe, au milieu du sel. Elle respire.',
    beats: [
      'Un bruit très grave, et très lent. On le sent dans les dents avant de l’entendre.',
      'Des tuyaux, des vannes, une cantine. Et tout autour, le sel, qui ondule un peu, comme une couverture sur quelqu’un.',
    ],
    before: say(
      'Un ouvrier mange, assis sur ce qu’il croit être un tuyau. « Vous venez pour la visite, ou pour lui ? »',
      o(
        'ouvrier',
        'Parler de lui avec l’ouvrier',
        '« Il aime qu’on lui raconte la mer. Le maillon usé, c’est le septième. Je dis ça, je ne dis rien. »',
        { ease: 5 },
        roll('diplomacy', 16, '« La visite, alors. » Il vous vend un billet.', { gold: -4 }),
      ),
      o(
        'main',
        'Poser la main sur le sel',
        'Il est tiède, et il se soulève. Dessous, on a senti votre main, et l’on a retenu son souffle, pour ne pas vous faire peur.',
        { ease: 3 },
        { cost: { lead: 1 } },
      ),
      o(
        'plan',
        'Compter les gardes',
        'Deux, dont un qui dort, et un chien, qui est de votre avis.',
        { ease: 2, heroPoint: true },
        roll('perception', 14, 'On compte le chien deux fois.', {}),
      ),
    ),
  },
  'captif-2': {
    at: ['piste'],
    prop: 'bete',
    omen: 'Du verre, à perte de vue. Il y a une ombre dedans, et rien au-dessus.',
    beats: [
      'On roule au pas. Le verre renvoie le ciel, le convoi, et, entre les deux, quelque chose qui n’est ni l’un ni l’autre.',
      'Des pèlerins ont peint des flèches. « Tête », « Aile », « Ne pas marcher sur l’œil, merci ».',
    ],
    before: say(
      'L’œil est ouvert. Il vous suit, avec énormément de retard.',
      o(
        'saluer',
        'Lui parler, à travers le verre',
        'On met les mains en cornet. On dit bonjour. La semaine prochaine, elle répondra.',
        { ease: 3, heroPoint: true },
      ),
      o(
        'sonder',
        'Chercher l’endroit le plus mince',
        'On tape, tous les dix pas. Près de l’aile gauche, cela sonne comme un verre à pied.',
        { ease: 5 },
        roll('perception', 18, 'Cela sonne creux partout. C’est le pied qui est engourdi.', {}),
      ),
      o(
        'pelerins',
        'Demander conseil aux pèlerins',
        'Ils ne veulent pas qu’elle parte. Puis l’un d’eux dit : « Elle n’a jamais vu de dimanche. » Ils rangent leurs pinceaux.',
        { ease: 4 },
        { cost: { lead: 1 } },
      ),
    ),
  },
  'captif-3': {
    at: ['os'],
    prop: 'bete',
    omen: 'Un beffroi, entre deux côtes. Il a cligné des yeux.',
    beats: [
      'On a pris cela pour un clocher. On a cherché le village autour. Il n’y a pas de village. Il y a un tibia.',
    ],
    before: say(
      'Elle se penche. C’est très long, une échassière qui se penche. On a le temps de se recoiffer.',
      o(
        'immobile',
        'Ne pas bouger',
        'Un œil grand comme une roue s’arrête à deux pas. Il vous lit, de haut en bas, et tourne la page.',
        { ease: 4 },
        roll(
          'will',
          16,
          'On bouge. Tout le monde bouge. Elle se redresse, vexée, et il faut tout recommencer.',
          { lead: -1 },
        ),
      ),
      o(
        'patte',
        'Examiner la patte',
        'L’os a poussé autour, comme un arbre autour d’une clôture. Il y a un joint, juste là, tout bête.',
        { ease: 4 },
        roll('medicine', 16, 'C’est le joint. On appuie dessus. C’était son cor.', hurt(2)),
      ),
      o(
        'nid',
        'Nettoyer autour',
        'Trente ans de choses tombées : des lances, des chapeaux, une charrette. On fait trois tas.',
        { works: 4, ease: 1 },
        { cost: { lead: 1 } },
      ),
    ),
  },
};
