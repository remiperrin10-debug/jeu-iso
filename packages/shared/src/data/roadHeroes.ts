/**
 * Rogue Riders, lot 7 : ce que chaque héros vient faire sur la Route. Son passé réécrit, deux
 * événements à lui (l'un dans les deux premiers actes, l'autre au troisième, qui dépend du premier),
 * et son mot de la fin. Puis les trophées des boss, et les fins.
 */
import type { KitId } from '../survival/heroes.ts';
import type { FootFx } from './foot.ts';
import type { EventOption, RoadEvent } from './roadEvents.ts';

type Extra = Omit<EventOption, 'id' | 'name' | 'ok'>;
const o = (id: string, name: string, ok: FootFx, extra: Extra = {}): EventOption => ({
  id,
  name,
  ok,
  ...extra,
});

export interface HeroRoad {
  /** Son passé, sur la Route. */
  story: string;
  /** Son mot de la fin. */
  last: string;
}

export const HERO_ROADS: Readonly<Record<KitId, HeroRoad>> = {
  vesper: {
    story:
      'Elle s’est réveillée dans une ornière, avec un carnet, un manteau trop grand et une clé de wagon. Le carnet dit qu’elle a été de tous les convois perdus. Il ne dit pas lequel était le premier. L’écriture est la sienne. Les reproches aussi.',
    last: 'Elle ouvre le carnet à la dernière page. Elle est blanche. Elle la laisse comme ça.',
  },
  grisk: {
    story:
      'Sur la Ligne, le soleil est si bas que les ombres font trois cents pas. La sienne en a profité. Elle est partie la première, dans la nuit, et elle marche vite. Il a pris un convoi pour la suivre. Il lui doit de l’argent.',
    last: 'À midi pile, il baisse les yeux. Elle est là, sous ses pieds, toute petite. Aucun des deux ne dit rien.',
  },
  ost: {
    story:
      'Il gardait le dieu. Ils étaient deux cents, et il était de service ce matin-là. On lui avait dit de regarder le ciel. Il a regardé le ciel. Personne n’avait parlé de ce qui se passait à côté.',
    last: 'Il plante sa pique et se met au garde-à-vous. C’est la relève. Elle a trente ans de retard.',
  },
  couturiere: {
    story:
      'Elle recoud Grand-Mère, les bâches et les gens, dans l’ordre où ils se présentent. Un jour, un homme lui a demandé si elle pouvait recoudre la Ligne. Elle a demandé combien il y avait de tissu.',
    last: 'Elle passe le doigt le long de l’horizon. Il y a un point qui saute, là. Elle cherche son dé.',
  },
  decompte: {
    story:
      'Il a calculé le jour où le soleil s’arrêtera. Il ne le dit qu’à ceux qui insistent, et il a remarqué qu’on n’insiste jamais deux fois. Il voyage pour vérifier une retenue.',
    last: 'Il refait l’addition, une dernière fois. Il s’était trompé d’un jour. Il rit pour la première fois, et c’est assez laid.',
  },
  ismerie: {
    story:
      'Une foule allait se battre pour de l’eau. Pour la calmer, elle a inventé un cœur, au bout de la Route, qui battait encore. Tout le monde s’est tu. Depuis, il bat. Elle aimerait qu’on arrête de la remercier.',
    last: '« J’avais dit qu’il y aurait quelque chose. » Elle n’en revient pas. Elle essaie : « Et il y a du gâteau. »',
  },
  cendre: {
    story:
      'Un éclat du dieu est tombé dans sa maison. Il fallait bien le mettre quelque part, et il y avait de la place dans sa poitrine depuis l’incendie. Grand-Mère la suit des yeux. Les Cavaliers la suivent à la trace.',
    last: 'Le morceau qu’elle porte et le reste battent ensemble, une fois. Puis chacun reprend son rythme. C’est mieux comme ça.',
  },
  locataire: {
    story:
      'Trois passagers, un seul billet. Gourde était bouchère, Maître Sourcil notaire, Mouche passait par la fenêtre. Le contrôleur est venu, il a demandé qui voyageait. Ils se sont regardés, ce qui n’est pas facile.',
    last: 'Mouche veut descendre ici. Gourde veut manger. Maître Sourcil relit le billet : il était aller-retour depuis le début.',
  },
  tropiqueur: {
    story:
      'Dans les Tropiques, le soleil ne se couche pas et les barbares non plus. Il y a tout vaincu, tout bu et tout raconté. Quand la dernière femme du dernier village a bâillé, il a pris l’épée de son père, sa gourde et ses lunettes, et il est parti vers l’est, où l’on ne connaît pas encore l’histoire.',
    last: 'Il lève l’épée. Tout le convoi le regarde, et personne ne bâille. Il reste là un moment, la bouche ouverte. « C’est ça », dit-il. « C’est exactement ça. »',
  },
  garance: {
    story:
      'Ils étaient trois cents lances à garder un pont. Le pont est tombé, puis l’ordre, dans cet ordre-là. Elle avait reçu la consigne de passer la dernière. Elle l’a fait. Il n’y avait plus personne devant. Depuis, elle cherche quelqu’un à faire passer.',
    last: 'Elle descend de cheval. Elle n’avait pas prévu cette partie. Tocsin la pousse de la tête, doucement, pour qu’elle passe la première.',
  },
  treize: {
    story:
      'Treize wagons, c’est le convoi qu’elle a perdu. On l’appelle comme ça depuis. Elle est restée trois jours assise à côté de Grand-Mère, sans parler. Le quatrième jour, elles se sont levées en même temps, du même pied.',
    last: 'Elle dételle. Grand-Mère ne bouge pas. Elles regardent la Route qui n’est plus devant, et aucune des deux ne sait marcher sans.',
  },
};

/** Le premier des deux : actes I et II. Le second : acte III, si le premier a eu lieu. */
const first = (kit: KitId): NonNullable<RoadEvent['needs']> => ({ kit });
const second = (kit: KitId): NonNullable<RoadEvent['needs']> => ({
  kit,
  act: 3,
  flag: `origine-${kit}`,
});
const TALE = 'origine';

export const HERO_ROAD_EVENTS: readonly RoadEvent[] = [
  // --- Vesper
  {
    id: 'vesper-1',
    tale: TALE,
    name: 'Une tombe à la bonne taille',
    needs: first('vesper'),
    text: 'Au bord, une rangée de tombes, toutes au nom de Vesper. Huit. Les dates se suivent. La neuvième est creusée, vide, et quelqu’un y a laissé un coussin.',
    options: [
      o('lire', 'Lire les épitaphes', {
        text: '« A bien essayé. » « Presque. » « Ne pas prendre à gauche. » La dernière est utile.',
        lead: 2,
        flag: 'origine-vesper',
      }),
      o(
        'allonger',
        'S’allonger une minute',
        {
          text: 'C’est très confortable. Elle se relève avec l’envie de rester vivante, ce qui la surprend.',
          heal: 15,
          heroPoint: true,
          flag: 'origine-vesper',
        },
        {
          check: { skill: 'will', dc: 18 },
          ko: {
            text: 'On la réveille à la nuit tombante. Elle dormait si bien.',
            lead: -1,
            heal: 15,
            flag: 'origine-vesper',
          },
        },
      ),
      o('coussin', 'Prendre le coussin', {
        text: 'Il est bourré de pièces. Elle se connaît.',
        gold: 25,
        flag: 'origine-vesper',
      }),
    ],
  },
  {
    id: 'vesper-2',
    tale: TALE,
    name: 'Celle qui prend des notes',
    needs: second('vesper'),
    text: 'Une vieille femme écrit, assise sur une malle. Même nez, même encre. « Ah, te voilà. J’en étais à toi. Tu veux savoir comment ça finit, ou tu veux que ça finisse autrement ? »',
    options: [
      o('fin', 'Savoir comment ça finit', {
        text: 'Elle le lui dit. Vesper hoche la tête, et note les trois endroits où il ne faudra pas être.',
        heroPoint: true,
        lead: 2,
      }),
      o('autrement', 'Finir autrement', {
        text: 'La vieille arrache la page et la mange. « Voilà. Maintenant, je suis aussi inquiète que toi. »',
        heal: 40,
        gold: 15,
      }),
    ],
  },
  // --- Grisk
  {
    id: 'grisk-1',
    tale: TALE,
    name: 'Une ardoise à régler',
    needs: first('grisk'),
    text: 'L’aubergiste d’un relais réclame douze repas, trois lits et un cheval. « Un grand maigre, tout noir, très poli. Il a dit de mettre ça sur votre compte. » L’ombre de Grisk a bon goût.',
    options: [
      o(
        'payer',
        'Payer sans discuter',
        {
          text: 'L’aubergiste remercie, et rend un petit paquet que l’autre avait oublié. Dedans, un point d’honneur, tout neuf.',
          heroPoint: true,
          lead: 1,
          flag: 'origine-grisk',
        },
        { cost: { gold: 12 } },
      ),
      o(
        'nier',
        'Nier avoir une ombre',
        {
          text: 'Il montre le sol. Il n’y a rien. L’aubergiste s’excuse, et offre le treizième repas.',
          heal: 15,
          gold: 8,
          flag: 'origine-grisk',
        },
        {
          check: { skill: 'deception', dc: 18 },
          ko: {
            text: 'Le sol montre quelque chose. Ce n’est pas la sienne, et elle fait un signe de la main.',
            gold: -8,
            flag: 'origine-grisk',
          },
        },
      ),
      o('piste', 'Demander par où elle est partie', {
        text: 'Vers l’ouest, en sifflant. Il reconnaît l’air.',
        lead: 1,
        flag: 'origine-grisk',
      }),
    ],
  },
  {
    id: 'grisk-2',
    tale: TALE,
    name: 'La longue ombre',
    needs: second('grisk'),
    text: 'Elle l’attend sous une côte, assise, les genoux sous le menton. Trois cents pas de long, repliés avec soin. « J’ai vu le bout », dit-elle. « Tu n’y es pas très beau. »',
    options: [
      o(
        'dette',
        'Lui rendre ce qu’il lui doit',
        {
          text: 'Il compte. Elle recompte. Elle se couche à ses pieds, et la Route a l’air moins large.',
          heal: 40,
          heroPoint: true,
        },
        { cost: { gold: 15 } },
      ),
      o('libre', 'La laisser partir', {
        text: 'Elle réfléchit, puis marche à côté, sans contrat. Les Éteints la saluent.',
        rep: ['eteints', 2],
        lead: 1,
      }),
    ],
  },
  // --- Ost
  {
    id: 'ost-1',
    tale: TALE,
    name: 'La relève',
    needs: first('ost'),
    text: 'Un poste de garde, intact, au milieu de rien. Le registre est ouvert à la dernière page. Il ne manque qu’une signature, à six heures du matin, et c’est la sienne.',
    options: [
      o('signer', 'Signer', {
        text: 'À six heures, il était là. C’est vrai. C’est tout ce qu’on lui avait demandé. Un garde du poste le suit, par habitude.',
        guard: true,
        flag: 'origine-ost',
      }),
      o(
        'arracher',
        'Arracher la page',
        {
          text: 'Elle tient bon. Il tire plus fort. Le mur vient avec, et ce qu’il y avait derrière aussi.',
          works: 8,
          flag: 'origine-ost',
        },
        {
          check: { skill: 'athletics', dc: 18 },
          ko: {
            text: 'La page tient. Lui, moins : un gantelet reste sur la table.',
            harm: { count: 2, sides: 8 },
            works: 3,
            flag: 'origine-ost',
          },
        },
      ),
      o('garde', 'Reprendre son poste une heure', {
        text: 'Rien ne tombe du ciel. C’est la première fois qu’il fait bien son travail.',
        lead: -1,
        heroPoint: true,
        wagon: 15,
        flag: 'origine-ost',
      }),
    ],
  },
  {
    id: 'ost-2',
    tale: TALE,
    name: 'Deux cents armures',
    needs: second('ost'),
    text: 'Elles sont debout, sous les côtes, en rang. Vides. Quand il passe, elles tournent la tête, l’une après l’autre, avec un bruit de vaisselle. Personne ne lui en veut. C’est ce qu’il craignait.',
    options: [
      o('appel', 'Faire l’appel', {
        text: 'Cent quatre-vingt-dix-neuf réponses. À la fin, il dit son nom à lui, et il répond aussi.',
        guard: true,
        heroPoint: true,
      }),
      o('repos', 'Leur dire « repos »', {
        text: 'Elles s’effondrent, enfin. Cela fait beaucoup de bon métal, et un très long silence.',
        works: 10,
        wagon: 20,
      }),
    ],
  },
  // --- La Couturière
  {
    id: 'couturiere-1',
    tale: TALE,
    name: 'Un accroc dans l’air',
    needs: first('couturiere'),
    text: 'À hauteur d’homme, au milieu de la Route, l’air est déchiré. On voit de l’autre côté un petit bout de matin, avec des oiseaux. Cela bat au vent.',
    options: [
      o(
        'coudre',
        'Le recoudre, à points serrés',
        {
          text: 'On ne voit plus rien. Elle a gardé un oiseau, par distraction. Il chante juste.',
          heroPoint: true,
          lead: 1,
          flag: 'origine-couturiere',
        },
        {
          check: { skill: 'crafting', dc: 18 },
          ko: {
            text: 'Le fil casse. L’accroc rit. Elle n’aime pas qu’on rie de ses points.',
            harm: { count: 2, sides: 6 },
            flag: 'origine-couturiere',
          },
        },
      ),
      o('ourlet', 'Faire un ourlet, et laisser ouvert', {
        text: 'Un peu de matin entre à bord. Les blessures sèchent plus vite.',
        heal: 20,
        flag: 'origine-couturiere',
      }),
      o('chute', 'Emporter la chute', {
        text: 'Trois pouces de ciel. Personne n’en veut, sauf un collectionneur, et il paie bien.',
        gold: 25,
        flag: 'origine-couturiere',
      }),
    ],
  },
  {
    id: 'couturiere-2',
    tale: TALE,
    name: 'Le patron du dieu',
    needs: second('couturiere'),
    text: 'Entre deux côtes, quelqu’un a tracé à la craie un pointillé immense, et écrit « couper ici ». Elle reconnaît le geste d’un confrère. Un maladroit.',
    options: [
      o('reprise', 'Commencer la reprise', {
        text: 'Elle fait onze points, sur un million. Quelque chose, dessous, se détend. Grand-Mère aussi.',
        beast: 40,
        heroPoint: true,
      }),
      o('ciseaux', 'Ramasser les ciseaux', {
        text: 'Ils font la taille d’un wagon. Elle les emporte quand même, et ils finissent sur la Tour.',
        works: 8,
        wagon: 25,
      }),
    ],
  },
  // --- Décompte
  {
    id: 'decompte-1',
    tale: TALE,
    name: 'Une erreur de virgule',
    needs: first('decompte'),
    text: 'Une borne de la Compagnie annonce : « Fin du monde : 4 212 jours. » Le chiffre est faux. Décompte descend du convoi. Il a sa craie.',
    options: [
      o('corriger', 'Corriger le chiffre', {
        text: 'Il écrit le bon. Un employé qui passait le lit, s’assoit, et lui donne son déjeuner.',
        heal: 10,
        rep: ['compagnie', 1],
        flag: 'origine-decompte',
      }),
      o('arrondir', 'L’arrondir, par gentillesse', {
        text: 'Il ajoute dix ans. Il en a honte toute la nuit. Les Dételés, eux, dansent.',
        rep: ['deteles', 1],
        heroPoint: true,
        flag: 'origine-decompte',
      }),
      o(
        'parier',
        'Prendre des paris',
        {
          text: 'Il gagnera forcément. Il ne sait pas encore à qui réclamer.',
          gold: 30,
          flag: 'origine-decompte',
        },
        {
          check: { skill: 'society', dc: 18 },
          ko: {
            text: 'Un gamin parie sur « jamais », et tout le monde le suit. C’est mathématiquement très agaçant.',
            gold: -8,
            flag: 'origine-decompte',
          },
        },
      ),
    ],
  },
  {
    id: 'decompte-2',
    tale: TALE,
    name: 'La retenue',
    needs: second('decompte'),
    text: 'Gravée dans l’os, l’addition originale. Celle du dieu. Quelqu’un y a posé une retenue de un, et ne l’a jamais reportée. Décompte la trouve en quatre secondes. Il s’assoit.',
    options: [
      o('reporter', 'La reporter', {
        text: 'Un jour de plus. Pour tout le monde. Il ne le dira à personne, c’est trop intime.',
        lead: 3,
      }),
      o('garder', 'La garder pour lui', {
        text: 'Un jour entier, plié dans sa poche. On ne sait jamais.',
        heroPoint: true,
        heal: 30,
      }),
    ],
  },
  // --- Ismérie
  {
    id: 'ismerie-1',
    tale: TALE,
    name: 'Des pèlerins de la première heure',
    needs: first('ismerie'),
    text: 'Quarante personnes marchent vers l’ouest avec une bannière brodée à son effigie. « Vous l’avez connue, vous ? On dit qu’elle avait trois mètres et une voix de cloche. »',
    options: [
      o(
        'oui',
        'Dire qu’elle était bien plus grande',
        {
          text: 'À midi, elle se cogne dans une porte. Le soir, les manches sont trop courtes. Ils lui donnent tout ce qu’ils ont.',
          gold: 20,
          heal: 10,
          flag: 'origine-ismerie',
        },
        {
          check: { skill: 'deception', dc: 16 },
          ko: {
            text: '« Vous lui ressemblez, en petit », dit un enfant. On les quitte vite.',
            gold: 8,
            flag: 'origine-ismerie',
          },
        },
      ),
      o('verite', 'Dire que c’est elle, et qu’elle mentait', {
        text: 'Ils rient beaucoup. Ils la trouvent formidable. Ils repartent avec une bannière plus grande.',
        heroPoint: true,
        rep: ['deteles', 1],
        flag: 'origine-ismerie',
      }),
      o('eau', 'Annoncer un puits, à deux lieues', {
        text: 'À deux lieues, il y a un puits. Elle s’assoit au bord et ne dit plus rien jusqu’au soir.',
        lead: 1,
        rep: ['compagnie', 1],
        flag: 'origine-ismerie',
      }),
    ],
  },
  {
    id: 'ismerie-2',
    tale: TALE,
    name: 'La seule chose vraie',
    needs: second('ismerie'),
    text: 'Le battement est tout près, maintenant. Les autres la regardent. Il faudrait dire quelque chose, et elle sent que, cette fois, cela comptera double.',
    options: [
      o('courage', '« On va y arriver. »', {
        text: 'Elle l’a dit très vite, sans y penser. Tout le monde se redresse. Même elle.',
        heal: 30,
        heroPoint: true,
      }),
      o('peur', '« J’ai peur. »', {
        text: 'C’est vrai. Il n’y a rien à exaucer. La nuit, déconcertée, recule un peu.',
        lead: 3,
      }),
    ],
  },
  // --- Cendre
  {
    id: 'cendre-1',
    tale: TALE,
    name: 'Il appelle les autres',
    needs: first('cendre'),
    text: 'Tous les éclats du dieu, à un jet de pierre, se sont mis à luire en même temps. Ils battent. Le sien donne la mesure. C’est joli, et cela se voit de très loin.',
    options: [
      o('couvrir', 'Boutonner son manteau', {
        text: 'Un par un, ils s’éteignent, vexés. On ramasse les plus proches.',
        lead: 1,
        flag: 'origine-cendre',
      }),
      o(
        'chanter',
        'Leur répondre',
        {
          text: 'Elle bat plus fort. La plaine entière s’allume. Des Cavaliers s’agenouillent, sans savoir devant quoi.',
          rep: ['cavaliers', 1],
          heroPoint: true,
          flag: 'origine-cendre',
        },
        {
          check: { skill: 'religion', dc: 18 },
          ko: {
            text: 'Elle bat trop fort. On la ranime. Quelqu’un a vu la lumière, et il n’est pas seul.',
            harm: { count: 2, sides: 6 },
            trouble: true,
            flag: 'origine-cendre',
          },
        },
      ),
    ],
  },
  {
    id: 'cendre-2',
    tale: TALE,
    name: 'La place vide',
    needs: second('cendre'),
    text: 'Dans une côte, un creux de la taille d’un poing. Les bords sont lisses, comme l’intérieur d’un gant. Ce qu’elle porte s’est arrêté de battre pour écouter.',
    options: [
      o('poser', 'Le poser là, une minute', {
        text: 'Il va bien. Il s’y plaît. Puis il revient dans sa main, de lui-même, un peu plus chaud.',
        heal: 40,
        lead: 1,
      }),
      o('garder', 'Refermer la main', {
        text: '« Non », dit-elle. C’est la première fois qu’elle le lui dit. Il en a l’air fier.',
        heroPoint: true,
        beast: 25,
      }),
    ],
  },
  // --- Le Locataire
  {
    id: 'locataire-1',
    tale: TALE,
    name: 'Contrôle des billets',
    needs: first('locataire'),
    text: 'Un contrôleur monte en marche, salue, et poinçonne. Devant le Locataire, il s’arrête. Il compte sur ses doigts. « Il me manque deux billets, monsieur. Ou alors, il y a deux personnes en trop. »',
    options: [
      o(
        'notaire',
        'Laisser parler Maître Sourcil',
        {
          text: 'Article douze, alinéa quatre. Le contrôleur repart avec une dette, et trois signatures différentes.',
          gold: 25,
          flag: 'origine-locataire',
        },
        {
          check: { skill: 'society', dc: 18 },
          ko: {
            text: 'L’alinéa quatre a été abrogé. On paie. Mouche récupère la moitié au passage.',
            gold: -8,
            flag: 'origine-locataire',
          },
        },
      ),
      o('gourde', 'Laisser parler Gourde', {
        text: 'Elle ne parle pas. Le contrôleur descend en marche aussi.',
        lead: 1,
        rep: ['compagnie', -1],
        heroPoint: true,
        flag: 'origine-locataire',
      }),
      o('mouche', 'Chercher le contrôleur dans la poche de Mouche', {
        text: 'Sa montre, son poinçon, et son goûter. « Quel contrôleur ? »',
        heal: 10,
        gold: 12,
        flag: 'origine-locataire',
      }),
    ],
  },
  {
    id: 'locataire-2',
    tale: TALE,
    name: 'Le propriétaire',
    needs: second('locataire'),
    text: 'Un homme très ordonné attend sous une côte, son chapeau à la main. Le corps le reconnaît avant les trois autres. « Je passais voir si tout allait bien. Vous avez repeint. »',
    options: [
      o('bail', 'Lui proposer de revenir', {
        text: 'Il fait le tour, touche un genou, sourit. « Non. C’est mieux tenu que de mon temps. » Il laisse les clés.',
        heroPoint: true,
        heal: 40,
      }),
      o('loyer', 'Lui payer trente ans de loyer', {
        text: 'Il refuse, puis accepte, puis rend la monnaie. Il en rend trop. C’était quelqu’un de bien.',
        gold: 35,
      }),
    ],
  },
  // --- Tropiqueur
  {
    id: 'tropiqueur-1',
    tale: TALE,
    name: 'La ballade de quelqu’un',
    needs: first('tropiqueur'),
    text: 'La ballade a onze couplets. Un barbare sans chemise y terrasse un hippopotame, séduit trois sœurs et sauve un village. Tout y est exact, sauf le nom. Le chanteur a mis « Gontran ».',
    options: [
      o(
        'corriger',
        'Exiger une correction',
        {
          text: 'Le chanteur essaie. « Tropiqueur » ne rime avec rien. Il finit par déplacer l’hippopotame, et cela passe.',
          heroPoint: true,
          flag: 'origine-tropiqueur',
        },
        {
          check: { skill: 'intimidation', dc: 16 },
          ko: {
            text: '« Gontran sonne mieux », dit le chanteur. Le public est d’accord. Une vieille dame lui tapote le bras.',
            heal: 10,
            flag: 'origine-tropiqueur',
          },
        },
      ),
      o('gontran', 'Se présenter : Gontran', {
        text: 'On l’acclame. On lui offre à boire, une bourse, et un baiser sur chaque joue. Il répond à ce nom toute la soirée.',
        rep: ['deteles', 1],
        gold: 20,
        flag: 'origine-tropiqueur',
      }),
      o('montrer', 'Refaire la scène, sur-le-champ', {
        text: 'Il manquait l’hippopotame. Il a pris la charrette. Le public est debout, la charrette non, et lui guère plus.',
        rep: ['cavaliers', 1],
        harm: { count: 2, sides: 8 },
        flag: 'origine-tropiqueur',
      }),
    ],
  },
  {
    id: 'tropiqueur-2',
    tale: TALE,
    name: 'Ceux dont on ne chante plus rien',
    needs: second('tropiqueur'),
    text: 'Sous les côtes, des héros, partout, assis. Tous magnifiques, tous éteints. Chacun a eu sa ballade. Chacun la fredonne, tout bas, pour ne pas l’oublier, et aucun n’écoute celle du voisin.',
    options: [
      o('ecouter', 'Les écouter, un par un', {
        text: 'Cela prend la nuit. Il ne raconte rien de lui. C’est la première fois, et il en a mal à la mâchoire. Au matin, ils dorment.',
        lead: -1,
        rep: ['eteints', 2],
        heroPoint: true,
      }),
      o('emmener', 'En emmener un', {
        text: 'Il monte, il tient un bouclier. Il demande tout le temps si l’on connaît sa chanson. On la connaît, maintenant.',
        guard: true,
        lead: 1,
      }),
    ],
  },
  // --- Garance
  {
    id: 'garance-1',
    tale: TALE,
    name: 'Le pont',
    needs: first('garance'),
    text: 'C’est le pont. Il est par terre, en trois morceaux, et il enjambe du sable. Deux lances sont encore plantées à l’entrée, bien droites. Entre les deux, il y a la place d’un cheval.',
    options: [
      o(
        'garde',
        'Reprendre la garde, un moment',
        {
          text: 'Une famille passe, gênée, en saluant. Puis une autre. À la dixième, Garance respire enfin. « Consigne remplie », dit-elle à personne.',
          heroPoint: true,
          rep: ['deteles', 1],
          flag: 'origine-garance',
        },
        {
          check: { skill: 'religion', dc: 16 },
          ko: {
            text: 'Personne ne vient. Tocsin s’endort debout. Elle le laisse faire, et cela la repose aussi.',
            heal: 10,
            flag: 'origine-garance',
          },
        },
      ),
      o('lances', 'Prendre les deux lances', {
        text: 'Elles viennent toutes seules, comme si on les relevait enfin. Le fer vaut cher, et il sert encore.',
        works: 3,
        flag: 'origine-garance',
      }),
      o('sauter', 'Sauter par-dessus, au galop', {
        text: 'Trois cents lances en rêvaient, et aucune n’a osé. Tocsin, lui, ne savait pas que c’était interdit. L’atterrissage est moins beau.',
        lead: 1,
        harm: { count: 2, sides: 8 },
        flag: 'origine-garance',
      }),
    ],
  },
  {
    id: 'garance-2',
    tale: TALE,
    name: 'Deux cent quatre-vingt-dix-neuf',
    needs: second('garance'),
    text: 'Ils sont en rang, à cheval, dans le noir. On compte sans le vouloir : deux cent quatre-vingt-dix-neuf. Il y a un trou au premier rang, à gauche. Tocsin hennit. Un cheval répond.',
    options: [
      o('rang', 'Reprendre sa place, une minute', {
        text: 'Personne ne dit rien. Quelqu’un resserre sa sangle, comme avant. Puis le capitaine fait un signe du menton : vas-y, toi. Elle y va.',
        lead: -1,
        rep: ['eteints', 2],
        heroPoint: true,
      }),
      o('rompre', 'Leur donner l’ordre de rompre', {
        text: 'Elle n’a pas le grade. Ils obéissent quand même, un par un, avec un soulagement terrible. Le dernier décide de rester.',
        guard: true,
        lead: 1,
      }),
    ],
  },
  // --- Treize
  {
    id: 'treize-1',
    tale: TALE,
    name: 'Le quatrième wagon',
    needs: first('treize'),
    text: 'Il est là, sur le flanc, à moitié enterré. Elle le reconnaît à une rayure. C’était le quatrième des treize, celui où l’on chantait. Grand-Mère s’est arrêtée toute seule.',
    options: [
      o(
        'relever',
        'Le relever',
        {
          text: 'Il grince, il se souvient. On l’attelle en dernier. Le soir, il manque quelqu’un pour la voix du haut.',
          oldWagon: true,
          flag: 'origine-treize',
        },
        {
          check: { skill: 'athletics', dc: 20 },
          ko: {
            text: 'Il se casse en deux, proprement, comme quelqu’un qui s’excuse. On sauve le bois.',
            works: 5,
            flag: 'origine-treize',
          },
        },
      ),
      o('saluer', 'Poser la main dessus, et repartir', {
        text: 'Grand-Mère pose la sienne à côté. Elle est nettement plus grande.',
        beast: 25,
        tender: true,
        flag: 'origine-treize',
      }),
    ],
  },
  {
    id: 'treize-2',
    tale: TALE,
    name: 'Douze lanternes',
    needs: second('treize'),
    text: 'Dans le noir, en file, douze lanternes à la bonne hauteur. Le bon écart. Elles attendent la treizième. Quelqu’un, là-bas, siffle l’air du départ.',
    options: [
      o('siffler', 'Siffler la réponse', {
        text: 'Un silence, puis douze voix. « On n’est pas pressés, patronne. » Elles éclairent la route jusqu’au matin.',
        lead: 3,
      }),
      o('eteindre', 'Éteindre la sienne', {
        text: 'Elle la rallume aussitôt. Mais elle a vu que Grand-Mère, elle, n’avait pas ralenti.',
        heroPoint: true,
        beast: 35,
        tender: true,
      }),
    ],
  },
];

/** Ce qu'on prend à un boss, et ce qu'on fait au bout. */
export const ACT_EVENTS: readonly RoadEvent[] = [
  {
    id: 'trophee-1',
    fixed: true,
    name: 'Un trophée : la Douane',
    text: 'Le convoi de la Douane est arrêté en travers, portes ouvertes. Les employés sont assis dans l’herbe et mangent leur déjeuner, soulagés. On peut prendre une chose. Deux, ce serait du vol.',
    options: [
      o('caisse', 'La caisse', {
        text: 'Trente ans de péages. Une partie est en boutons.',
        gold: 60,
      }),
      o('tampon', 'Le tampon', {
        text: '« EXEMPTÉ ». Il marche sur tous les papiers, et même sur les gens.',
        find: 'tampon',
      }),
      o('barriere', 'La barrière', {
        text: 'Rouge et blanche, avec son contrepoids. On la monte à l’avant. Il suffira de freiner.',
        find: 'barriere',
      }),
      o('fourgon', 'Un wagon saisi', {
        text: 'Il avait été confisqué à quelqu’un qui le tenait bien. Il démarre au premier claquement de langue.',
        oldWagon: 'new',
      }),
      o('registres', 'Brûler les registres', {
        text: 'Tous les dossiers, y compris le vôtre. Les employés applaudissent, puis se souviennent qu’ils ont des enfants.',
        rep: ['deteles', 2],
        also: ['compagnie', 1],
        heroPoint: true,
        lead: 1,
      }),
    ],
  },
  {
    id: 'trophee-2',
    fixed: true,
    name: 'Un trophée : Midi',
    text: 'Il est assis au milieu du verre, sans son masque. C’est un homme de soixante ans, avec des coups de soleil. « Prenez ce que vous voudrez », dit-il. « Moi, je vais attendre le soir. Je n’en ai jamais vu. »',
    options: [
      o('masque', 'Son masque', {
        text: 'Fendu, mais il renvoie encore. Vous y voyez votre visage, en un peu plus courageux.',
        find: 'masque',
      }),
      o('sermon', 'Ses derniers feuillets', {
        text: 'Le sermon qu’il n’a pas fini. Quand on le lit tout haut, les Mèches s’arrêtent pour écouter la fin. Il n’y en a pas.',
        find: 'sermon',
      }),
      o('chaire', 'Démonter la Chaire', {
        text: 'Du bon bois, des miroirs, et une réserve de braise sous le plancher. Il s’en servait pour chauffer ses pieds.',
        works: 10,
        lead: 2,
        wagon: 20,
      }),
      o('meches', 'Emmener ses Mèches', {
        text: 'On leur découd la braise. L’une d’elles prend un bouclier et demande ce qu’il y a, le vendredi.',
        guard: true,
        heroPoint: true,
        rep: ['deteles', 1],
        also: ['cavaliers', 2],
      }),
    ],
  },
  {
    id: 'fin',
    fixed: true,
    name: 'Le bout de la Route',
    text: 'La Route s’arrête. Au bout, il y a une main ouverte, grande comme une ville, et dans la paume, le cœur. Il bat une fois tous les onze jours. Il attend qu’on fasse quelque chose. Ou qu’on ne fasse rien, mais bien.',
    options: [
      o(
        'regarder',
        'S’asseoir, et regarder',
        {
          text: 'On s’assoit tous dans le creux de la main. La nuit arrive, s’arrête au bord, et s’assoit aussi. Vue d’ici, elle est jolie. Personne n’a plus à courir. Demain, on verra.',
        },
        { end: 'La nuit d’en face' },
      ),
      o(
        'pousser',
        'Pousser',
        {
          text: 'Ce n’était pas une main tombée. C’était une main tendue. On pousse tous ensemble, Grand-Mère aussi, le front contre l’os. Quelque chose cède, très haut. Et le soleil, avec un bruit de vieille porte, se remet à bouger.',
        },
        { needs: { flag: 'dieu-2' }, end: 'Le jour repart' },
      ),
      o(
        'feu',
        'Rallumer le cœur',
        {
          text: 'Toute la braise, d’un coup. Il s’embrase, il bat à tout rompre, et une paupière large comme une plaine se soulève. Il vous voit. C’est un peu long, comme regard. Puis il dit : « Encore vous ? »',
        },
        { cost: { lead: 3 }, end: 'Encore vous' },
      ),
      o(
        'ouvrir',
        'Ouvrir les portes aux Éteints',
        {
          text: 'Ils montent un par un, en s’essuyant les pieds. Il y a de la place, il y en a toujours eu. Le convoi fait demi-tour, avec tout le monde à bord, et pour la première fois la nuit voyage dans le bon sens.',
        },
        { needs: { liked: ['eteints', 1] }, end: 'Tout le monde à bord' },
      ),
      o(
        'midi',
        'Appeler Midi, pour qu’il voie',
        {
          text: 'Il arrive trois jours plus tard, à pied, sans masque. Il regarde le cœur. Il demande pardon à quelqu’un de huit ans. Et ce soir-là, il y a un soir.',
        },
        { needs: { liked: ['cavaliers', 1] }, end: 'Le premier soir' },
      ),
      o(
        'enfant',
        'Laisser Midi s’approcher de la main',
        {
          text: 'Il enlève ses chaussures. Dans la paume, arrondie, il y a un garçon de huit ans, endormi, avec de la poussière dans les cheveux. Trente ans, cela n’a pas de sens, ici : la main n’a pas bougé, le temps non plus. « J’ai lâché le reste », dit Quelqu’un, tout haut, pour la première fois. « Je vous l’ai gardé. Je ne savais pas à qui le rendre. » Midi s’assoit. Il ne dit rien. Il regarde. L’enfant ouvre un œil, voit le miroir, et fronce les sourcils : « C’est toi qui m’éblouissais ? » Et, très haut, quelqu’un qui a de nouveau les deux mains libres se remet au travail.',
        },
        { needs: { degree: 5 }, end: 'Il est quelle heure ?' },
      ),
    ],
  },
];
