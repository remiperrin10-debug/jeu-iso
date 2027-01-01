/**
 * Rogue Riders : l'histoire de Lucien, l'Escamoteur (demande de Rémi, 01/01/2027). Kleptomane, assassin
 * et beau parleur ; il parle québécois, un peu. Son ancienne complice, qu'il a laissée derrière lui, l'a
 * retrouvé. Il ne vole le Capitaine que dans ces scènes, et il finit toujours par rendre.
 */
import type { RiderLine, RiderTale } from './riderTales.ts';

const sees = (text: string): RiderLine => ({ text });
const says = (text: string): RiderLine => ({ who: 'rider', text });
const she = (text: string): RiderLine => ({ who: 'guest', text });

const LOOT = 'Dans le lot, il y a une bourse que vous n’aviez jamais vue. Il n’en dit rien.';

export const LUCIEN_TALE: RiderTale = {
  name: 'Lucien',
  guest: 'Delphine',
  steps: ['tour', 'boite', 'rideau'],
  night: { friend: 'ami', heart: 'coeur' },
  quest: {
    name: 'L’autre moitié',
    text: 'Delphine Tranchemontagne et sa Troupe. Une seule représentation, et Lucien en est la vedette. Rien n’oblige à y aller.',
    pursuit: 'troupe',
  },
  scenes: {
    // --------------------------------------------------------------------------------------------
    tour: {
      name: 'Rien dans les manches',
      nodes: {
        debut: {
          lines: [
            sees(
              'Lucien est assis sur votre coffre, jambes croisées, gilet impeccable. Il fait rouler une pièce d’or sur ses doigts. Vous connaissez cette pièce. Elle était à vous ce matin.',
            ),
            says(
              'Bonsoir, mon Capitaine. Tirez-vous une bûche. Vous avez l’air de chercher quelque chose.',
            ),
          ],
          options: [
            { id: 'rends', name: 'Rends-la-moi.', to: 'rendu' },
            {
              id: 'montre',
              name: 'Je cherche l’heure. Et toi, tu as encore ta montre ?',
              to: 'chapeau',
              bond: 1,
            },
            {
              id: 'mains',
              name: 'Tu as de belles mains. Dommage qu’elles soient toujours dans mes affaires.',
              to: 'mains',
              heart: 1,
              bond: 1,
            },
            {
              id: 'pagne',
              name: 'Je n’ai pas de poches. J’ai un pagne.',
              to: 'pagne',
              bond: 1,
              kit: 'tropiqueur',
            },
            { id: 'jeter', name: 'Ici, on jette les voleurs du wagon.', to: 'menace', bond: -1 },
          ],
        },
        rendu: {
          lines: [
            says(
              'Voyons donc. Je l’emprunte, je la rends, tout le monde est content. C’est quasiment une banque.',
            ),
            sees(
              'Il vous la rend. Le temps de la ranger, votre couteau n’est plus à votre ceinture.',
            ),
          ],
          options: [
            { id: 'couteau', name: 'Le couteau, Lucien.', to: 'metier' },
            {
              id: 'combien',
              name: 'Combien de choses à moi as-tu, au juste ?',
              to: 'compte',
              bond: 1,
            },
          ],
        },
        chapeau: {
          lines: [
            sees(
              'Il tâte son gilet. Sa montre n’y est plus. Elle se balance au bout de votre doigt.',
            ),
            says('Oh, ben là. Je pense que je viens de tomber en amour.'),
          ],
          options: [
            { id: 'rendre', name: '(Lui rendre sa montre.)', to: 'metier', bond: 1 },
            { id: 'combien', name: 'On échange. Qu’est-ce que tu as à moi ?', to: 'compte' },
          ],
        },
        mains: {
          lines: [
            says(
              'Arrêtez, je vais rougir, et j’ai pas le teint pour. Des mains de pianiste, qu’on m’a dit. J’ai jamais su jouer. Mais j’ai très bien vendu le piano.',
            ),
          ],
          options: [
            { id: 'metier', name: 'Et avant les pianos ?', to: 'metier' },
            { id: 'combien', name: 'Vide-les, ces mains.', to: 'compte' },
          ],
        },
        pagne: {
          lines: [
            says(
              'Je le sais bien. J’ai cherché. Une soirée que j’oublierai pas, malgré mes efforts.',
            ),
            sees('Il regarde ailleurs. Vous vérifiez quand même votre pagne.'),
          ],
          options: [{ id: 'metier', name: 'C’est ton métier, ça ?', to: 'metier' }],
        },
        menace: {
          lines: [
            says(
              'On les jette, on les jette. Mais qui c’est qui va ouvrir les serrures, après ? Vous, avec votre épaule ?',
            ),
            sees(
              'Il dit cela avec un sourire parfaitement aimable. La lame avec laquelle il se cure les ongles, vous ne l’aviez pas vue sortir.',
            ),
          ],
          options: [
            { id: 'metier', name: 'Où as-tu appris à faire ça ?', to: 'metier' },
            { id: 'combien', name: 'Pose tout ce qui est à moi. Tout de suite.', to: 'compte' },
          ],
        },
        compte: {
          lines: [
            says(
              'Sept. Huit, si on compte votre confiance. Mais elle, je l’ai pas volée, vous l’avez laissée traîner.',
            ),
          ],
          options: [{ id: 'metier', name: 'D’où sors-tu, Lucien ?', to: 'metier' }],
        },
        metier: {
          lines: [
            says(
              'J’ai fait la scène, dans le temps. L’Escamoteur, avec un grand E pis des affiches. Pendant que le monde regardait en avant, ma partenaire et moi, on s’occupait de leurs poches.',
            ),
            says(
              'Pis des fois, pas souvent, un monsieur du premier rang se relevait pas pour applaudir. Ça, c’était payé à part.',
            ),
          ],
          options: [
            { id: 'tuais', name: 'Tu tuais des gens.', to: 'tues' },
            { id: 'qui', name: 'Ta partenaire ?', to: 'delphine' },
            {
              id: 'rang',
              name: 'Et moi, je suis au premier rang ?',
              to: 'rang',
              heart: 1,
            },
          ],
        },
        tues: {
          lines: [
            says(
              'Un assassin, c’est un voleur qui manque d’imagination. Ou qui manque de temps. Moi, c’était le temps.',
            ),
          ],
          options: [
            { id: 'qui', name: 'Et ta partenaire, elle en pensait quoi ?', to: 'delphine' },
          ],
        },
        rang: {
          lines: [
            says('Vous, mon Capitaine ? Vous êtes sur la scène, pis c’est moi qui paye ma place.'),
            sees(
              'C’est très bien dit. C’est sûrement la quarantième fois qu’il le dit, et c’est quand même très bien dit.',
            ),
          ],
          options: [{ id: 'qui', name: 'Et ta partenaire, tu lui disais quoi ?', to: 'delphine' }],
        },
        delphine: {
          lines: [
            says(
              'Delphine Tranchemontagne. La femme coupée en deux. Deux représentations par soir, trois le dimanche, jamais une égratignure.',
            ),
            says('Elle est morte, la pauvre. Une fièvre. J’étais à son chevet.'),
            sees('Il a baissé les yeux juste ce qu’il faut. Une larme arrive, bien à l’heure.'),
          ],
          options: [
            { id: 'peine', name: 'Tu as toute ma sympathie.', to: 'avale' },
            { id: 'mens', name: 'Tu mens. Tu mens même très bien.', to: 'verite', bond: 1 },
            {
              id: 'larme',
              name: 'Jolie larme. L’autre œil n’est pas au courant.',
              to: 'verite',
              bond: 1,
            },
          ],
        },
        avale: {
          lines: [
            says('Vous êtes quelqu’un de bon. C’est rare, pis c’est pratique.'),
            sees(
              'Il se lève. Une affiche pliée glisse de sa manche. L’encre est fraîche : « Delphine Tranchemontagne et sa Troupe. La femme coupée en deux cherche l’autre moitié. »',
            ),
          ],
          options: [
            { id: 'affiche', name: 'Elle se porte bien, pour une morte.', to: 'verite', bond: 1 },
          ],
        },
        verite: {
          lines: [
            sees(
              'Il vous regarde longtemps. Le sourire reste en place, mais il n’y a plus personne derrière.',
            ),
            says(
              'Bon. Elle est pas morte. Un soir, aux Salines, on nous attendait. Il y avait une trappe, pis de la place pour une personne. Delphine était dans la boîte. J’ai barré la boîte, pis je suis parti.',
            ),
            says(
              'Elle a fait quatre ans de cachot. Astheure, elle a une troupe, des chars, pis des couteaux à mon nom. Ça fait une semaine qu’elle nous suit.',
            ),
          ],
          options: [
            { id: 'pourquoi', name: 'Pourquoi me le dire maintenant ?', to: 'parceque' },
            { id: 'excuses', name: 'Tu lui dois des excuses.', to: 'excuses', bond: 1 },
            { id: 'livrer', name: 'Et si je te livrais à elle ?', to: 'livrer', bond: -1 },
          ],
        },
        parceque: {
          lines: [
            says(
              'Parce que ses couteaux vont traverser votre monde avant d’arriver au mien. Pis parce que je dors mal. Écrivez pas ça nulle part.',
            ),
          ],
          options: [{ id: 'ou', name: 'Où est-elle ?', to: 'carte' }],
        },
        excuses: {
          lines: [
            says(
              'Des excuses. Ben oui. Avec un petit bouquet, tant qu’à faire. Mon Capitaine, j’ai volé un évêque en plein sermon, pis c’est ça qui me fait peur.',
            ),
          ],
          options: [{ id: 'ou', name: 'Où est-elle ?', to: 'carte' }],
        },
        livrer: {
          lines: [
            says('Vous auriez un bon prix. J’ai vérifié.'),
            sees(
              'Il a vraiment vérifié. Un avis de recherche, avec la somme, est déjà dans votre main. Vous ne savez pas depuis quand.',
            ),
          ],
          options: [{ id: 'ou', name: 'Et où est-ce qu’on la trouve ?', to: 'carte' }],
        },
        carte: {
          lines: [
            says(
              'Elle joue ce soir, pas loin d’ici. Je vous ai mis une petite croix sur la carte. On peut y aller, on peut passer tout droit. Mais elle aime pas ça, quand on manque une représentation.',
            ),
            sees('Votre carte était pourtant dans un coffre fermé à clef.'),
          ],
          options: [
            { id: 'irons', name: 'On ira. Et c’est toi qui lui parleras.', bond: 1, quest: true },
            { id: 'verrons', name: 'Si la route le permet.', quest: true },
            { id: 'affaires', name: 'D’abord, mes affaires. Sur la table.', to: 'tout' },
          ],
        },
        tout: {
          lines: [
            sees(
              'Il pose votre couteau, votre gourde, la clef du coffre, et une cuillère qui n’est pas à vous.',
            ),
            says('La cuillère, c’est un cadeau.'),
          ],
          options: [
            {
              id: 'bien',
              name: 'On ira, Lucien.',
              bond: 1,
              quest: true,
              fx: { text: LOOT, gold: 15 },
            },
            {
              id: 'garde',
              name: 'Garde la cuillère. On verra.',
              quest: true,
              fx: { text: LOOT, gold: 15 },
            },
          ],
        },
      },
    },
    // --------------------------------------------------------------------------------------------
    boite: {
      name: 'La femme coupée en deux',
      nodes: {
        debut: {
          lines: [
            sees(
              'La scène roulante s’est arrêtée de travers. Les lampions brûlent encore. Au milieu, une boîte : laque noire, étoiles d’argent, serrure neuve. Delphine Tranchemontagne est assise dessus, une main sur les côtes, l’autre sur un couteau.',
            ),
            she('Tiens donc. L’autre moitié. T’as maigri, Lucien.'),
            says('Pis toi, t’es encore plus belle qu’avant, Delphine.'),
            she('Fais-moi pas ton numéro. C’est moi qui l’ai écrit.'),
          ],
          options: [
            { id: 'toi', name: '(À Lucien.) C’est à toi de parler.', to: 'excuse', bond: 1 },
            { id: 'vous', name: '(À Delphine.) Que voulez-vous, au juste ?', to: 'veut' },
            { id: 'fini', name: 'Posez ce couteau. C’est fini.', to: 'couteau' },
          ],
        },
        couteau: {
          lines: [
            she('C’est fini quand je salue, mon cœur.'),
            sees(
              'Le couteau se plante entre les bottes de Lucien. Il n’a pas bougé. C’est la boîte qu’il regardait.',
            ),
          ],
          options: [
            { id: 'vous', name: 'Alors dites ce que vous voulez.', to: 'veut' },
            { id: 'toi', name: 'Lucien, parle-lui.', to: 'excuse', bond: 1 },
          ],
        },
        veut: {
          lines: [
            she(
              'Quatre ans à compter les planches d’un plafond. Je veux qu’il rentre là-dedans, pis que quelqu’un d’autre tienne la clef. Une nuit. Juste pour voir.',
            ),
            sees(
              'La clef, Lucien l’a déjà dans la main. Vous ne l’avez pas vu la prendre. Elle non plus.',
            ),
          ],
          options: [{ id: 'toi', name: 'Lucien ?', to: 'excuse' }],
        },
        excuse: {
          lines: [
            says(
              'J’ai eu peur. C’est tout. J’ai cherché quatre ans une meilleure raison, pis j’en ai trouvé des belles, mais c’était pas les vraies.',
            ),
            sees(
              'Il ne sourit pas. Cela lui fait un visage que vous ne connaissiez pas, plus vieux et plus honnête. Il tend la clef.',
            ),
          ],
          options: [
            { id: 'truc', name: '(À Delphine.) C’est encore un de ses tours ?', to: 'truc' },
            { id: 'suite', name: 'Et maintenant ?', to: 'choix' },
          ],
        },
        truc: {
          lines: [
            she(
              'Non. Ses oreilles bougent, quand il ment. Regardez-les. Elles bougent pas pantoute.',
            ),
          ],
          options: [{ id: 'suite', name: 'Alors, qu’est-ce qu’on fait ?', to: 'choix' }],
        },
        choix: {
          lines: [
            she(
              'C’est votre homme, Capitaine. Décidez. Moi, j’ai assez décidé toute seule, dans le noir.',
            ),
          ],
          options: [
            {
              id: 'boite',
              name: 'Une nuit dans la boîte, Lucien. Tu la lui dois.',
              to: 'nuitboite',
              fx: {
                text: 'Il y entre en soulevant un chapeau qu’il n’a pas. Elle ferme, et garde la clef sur ses genoux jusqu’au matin.',
                flag: 'lucien-boite',
                heroPoint: true,
              },
            },
            {
              id: 'payer',
              name: 'Je rachète sa dette. Combien ?',
              to: 'paye',
              fx: {
                text: 'Elle vous laisse une carte, la seule de son paquet qui ne soit pas truquée.',
                gold: -20,
                card: 2,
                flag: 'lucien-paye',
              },
            },
            {
              id: 'engager',
              name: 'On manque de bras. Montez avec nous.',
              to: 'engager',
              bond: 1,
              fx: {
                text: 'Un des siens reste avec vous. Elle, elle suivra de loin, avec ses couteaux.',
                guard: true,
                flag: 'lucien-delphine',
              },
            },
          ],
        },
        nuitboite: {
          lines: [
            sees(
              'Au matin, elle ouvre. Il est assis au fond, les yeux grands ouverts. Il a gravé des planches dans la laque, à l’ongle, une par une, avec des numéros.',
            ),
            she('T’en as manqué une.'),
            says('Je sais. Je me suis endormi.'),
            sees(
              'Elle rit la première. C’est un rire qui a pris la poussière, mais il marche encore.',
            ),
          ],
          options: [{ id: 'fin', name: 'En route.' }],
        },
        paye: {
          lines: [
            she('Vingt pièces. Il m’a vendue pour moins que ça.'),
            sees(
              'Elle embrasse Lucien sur la joue. Il porte la main à son gilet, puis ferme les yeux : la montre n’y est plus.',
            ),
            says('C’est moi qui lui ai montré ça.'),
          ],
          options: [{ id: 'fin', name: 'En route.' }],
        },
        engager: {
          lines: [
            she('Avec lui ? Dans le même convoi ? Qui c’est qui tient la caisse ?'),
            says('Pas moi.'),
            she('Bon. Ça s’améliore.'),
          ],
          options: [{ id: 'fin', name: 'En route.' }],
        },
      },
    },
    // --------------------------------------------------------------------------------------------
    rideau: {
      name: 'Le dernier tour',
      nodes: {
        ami: {
          lines: [
            sees(
              'Il est tard. Lucien a mis une caisse en guise de table, deux verres et un jeu de cartes. Il a retroussé ses manches jusqu’aux coudes. C’est la première fois.',
            ),
            says('Pigez une carte, mon Capitaine. N’importe laquelle. Je triche pas, à soir.'),
          ],
          options: [
            { id: 'piger', name: '(Tirer une carte.)', to: 'carte', bond: 1 },
            { id: 'truc', name: 'Où est le truc ?', to: 'truc' },
            {
              id: 'roi',
              name: 'Pas la peine. C’est le roi. C’est toujours moi, le roi.',
              to: 'roi',
              bond: 1,
              kit: 'tropiqueur',
            },
          ],
        },
        truc: {
          lines: [says('Il y en a pas. Je sais, ça m’inquiète aussi.')],
          options: [{ id: 'piger', name: '(Tirer une carte.)', to: 'carte' }],
        },
        roi: {
          lines: [
            says(
              'C’est un sept de carreau. Mais vous avez tellement l’air sûr de vous que j’ai envie de la changer.',
            ),
          ],
          options: [{ id: 'piger', name: '(Retourner la carte.)', to: 'carte' }],
        },
        carte: {
          lines: [
            sees('La carte est blanche. Toutes le sont. Il a passé la soirée à les gratter.'),
            says(
              'J’ai volé à peu près tout ce qui se vole. Mais dans ce convoi-là, j’ai une paillasse, une assiette, pis du monde qui me surveille les mains en riant. Ça, je l’ai pas volé. Je sais pas quoi faire avec.',
            ),
          ],
          options: [
            { id: 'garder', name: 'Garde-le. C’est à toi.', to: 'sante', bond: 1 },
            { id: 'surveiller', name: 'On continuera à te surveiller, alors.', to: 'sante' },
          ],
        },
        sante: {
          lines: [
            says(
              'Santé, mon Capitaine. Pis si quelqu’un vous fait du tort, dites-moi juste son nom. Je vous demanderai pas pourquoi.',
            ),
            sees('Il trinque. Votre verre est vide. Le sien est plein. Vous n’avez rien vu.'),
          ],
          options: [
            {
              id: 'fin',
              name: 'À la tienne.',
              fx: {
                text: 'Sous votre oreiller, au matin : tout ce qu’il vous a pris depuis le départ, et un peu plus.',
                gold: 30,
                flag: 'lucien-ami',
                heroPoint: true,
              },
            },
          ],
        },
        coeur: {
          lines: [
            sees(
              'La lampe de votre roulotte est déjà allumée. Lucien est sur le seuil, et il n’est pas entré. Pour un homme qui entre partout, cela se remarque.',
            ),
            says('J’ai pas forcé la serrure. Je voulais que ça soit noté. Je peux rentrer ?'),
          ],
          options: [
            { id: 'entre', name: 'Entre.', to: 'discours', heart: 1 },
            { id: 'frapper', name: 'Tu aurais pu frapper.', to: 'discours', bond: 1 },
            { id: 'amis', name: 'Bonne nuit, Lucien. On est bien comme on est.', to: 'amis' },
          ],
        },
        amis: {
          lines: [
            sees('Il soulève un chapeau qu’il n’a pas.'),
            says(
              'C’est correct. J’ai apporté des cartes, au cas où. Un gars prévoyant, ça se voit pas refuser les deux.',
            ),
          ],
          options: [{ id: 'piger', name: 'Une partie, alors.', to: 'carte', bond: 1 }],
        },
        discours: {
          lines: [
            says(
              'J’avais préparé un beau discours. Trois compliments, une petite tristesse, une main sur la vôtre au bon moment. Ça marche tout le temps.',
            ),
            says(
              'Pis je suis arrivé devant votre porte, pis je l’ai oublié. C’est ben la première fois que je me fais voler.',
            ),
          ],
          options: [
            { id: 'reste', name: 'Dis-moi ce qu’il en reste.', to: 'reste', heart: 1 },
            {
              id: 'preuve',
              name: 'Et si c’était ça, le discours ?',
              to: 'oreilles',
              bond: 1,
            },
          ],
        },
        oreilles: {
          lines: [
            says(
              'Mes oreilles. Elles bougent, quand je mens. Il y avait juste une personne au monde qui le savait. Ça fait deux. Regardez-les tant que vous voulez.',
            ),
            sees('Elles ne bougent pas. Elles sont très rouges.'),
          ],
          options: [{ id: 'reste', name: 'Continue.', to: 'reste' }],
        },
        reste: {
          lines: [
            says(
              'Il reste que je vous vole des affaires pour avoir une raison de vous les rapporter. C’est niaiseux, hein ?',
            ),
            sees(
              'Il pose sur la table votre peigne, un gant, trois boutons, et un ruban que vous cherchez depuis les Salines. Il les aligne. Puis il montre ses deux mains, vides.',
            ),
          ],
          options: [
            { id: 'prendre', name: '(Prendre ses mains.)', to: 'lampe', heart: 2 },
            { id: 'ruban', name: 'Garde le ruban.', to: 'ruban', heart: 1, bond: 1 },
            { id: 'amis', name: 'Merci, Lucien. Restons-en là, et restons amis.', to: 'amis' },
          ],
        },
        lampe: {
          lines: [
            sees(
              'Ses mains ne prennent rien. Elles ont l’air surprises elles-mêmes. Il vous embrasse un peu de travers, comme un acteur qui a perdu son texte et qui s’en moque.',
            ),
            sees(
              'Il éteint la lampe de loin, d’un claquement de doigts. « Ça, c’est un truc », dit-il dans le noir.',
            ),
          ],
          options: [{ id: 'matin', name: '(Le matin.)', to: 'matin' }],
        },
        ruban: {
          lines: [
            sees(
              'Il le noue à son poignet, sous la manche, là où il cachait ses cartes. Vous parlez jusqu’à ce que la lampe baisse. Il ment deux fois, et se corrige tout seul.',
            ),
          ],
          options: [{ id: 'matin', name: '(Le matin.)', to: 'matin' }],
        },
        matin: {
          lines: [
            sees(
              'Au matin, il est encore là. Cela a l’air de l’étonner autant que vous. Votre bourse est sur la table, à sa place, et un peu plus lourde que la veille.',
            ),
            says(
              'Bon matin, ma belle. J’ai rien volé. J’ai fait le tour deux fois, pis j’ai rien volé.',
            ),
          ],
          options: [
            {
              id: 'fin',
              name: '(Vérifier quand même vos poches.)',
              fx: {
                text: 'Au fond de la gauche, un sept de cœur. Au dos : « Celui-là, vous pouvez le garder. »',
                gold: 15,
                flag: 'lucien-coeur',
                heroPoint: true,
              },
            },
          ],
        },
      },
    },
  },
};
