/**
 * Comment bien jouer chaque personnage, dit dans sa présentation (demande de Rémi, 01/01/2027).
 * Deux ou trois conseils concrets, avec les mots des boutons du jeu.
 */
export const HOW_TO_PLAY: Readonly<Record<string, string>> = {
  // Capitaines
  tropiqueur:
    'Bondissez sur le char le plus chargé, puis moulinet : il touche tout ce qui est à 10 ft. Au bord d’un pont, Poussez : qui tombe sur la route ne revient pas. Soyez revenu à bord avant la fin de la poursuite.',
  garance:
    'Sonnez la charge au round où les chars se collent : tous frappent mieux pendant deux rounds. En selle, visez les conducteurs : un char sans conducteur quitte la route. Un coup critique la désarçonne : ne la laissez pas seule au milieu d’eux.',
  treize:
    'Son ordre s’ajoute à celui du pilote, et le sien ne faiblit pas à se répéter : deux freins dans le même round, ou un frein par lui et une embardée par elle. De loin, son ordre vient un peu moins bien : gardez-la près de Grand-Mère.',
  vesper:
    'Elle se relève à chaque fois, mais y laisse son meilleur sort : lancez vos grands sorts tôt, avant de les oublier.',
  grisk:
    'Envoyez son ombre au contact d’un ennemi : il est pris au dépourvu (CA −2) contre ses dagues. Retirez-la avant qu’on la frappe : Grisk subit la moitié des coups qu’elle prend.',
  ost: 'Gardez-le devant, avec vos gardes : chaque garde perdu lui laisse un serment. Ni sort ni potion ne le soigne en combat : ne comptez pas sur un soigneur pour lui.',
  couturiere:
    'Cousez deux ennemis qui resteront proches, puis concentrez les coups sur l’un : l’autre perd la moitié. Ne cousez pas deux chars qui s’écartent : si le fil casse, elle saigne.',
  decompte:
    'Ses trois dés sont visibles : jouez le plus haut sur la Frappe qui compte, et écoulez les mauvais sur des actions sans enjeu.',
  ismerie:
    'Choisissez la prédiction que votre plan rend presque certaine : réalisée, elle devient un bonus jusqu’au bout.',
  cendre:
    'Tous les ennemis viennent à elle : placez-la au milieu des vôtres, et faites battre le cœur quand ils sont à 10 ft. Surveillez les PV du cœur : il prend chaque coup en entier, et chaque battement lui en coûte 5.',
  locataire:
    'Regardez quelle âme arrive au round suivant : Gourde au contact, Maître Sourcil pour les sorts (une action de plus), Mouche pour achever une cible prise au dépourvu. Placez-le un round à l’avance.',
  // Riders
  lucien:
    'Frappez une cible prise au dépourvu (en tenaille avec un allié, ou à terre) : l’attaque sournoise ajoute ses dés. Lame et carreau pour 2 actions ; gardez la troisième pour changer de char.',
  ysolde:
    'Ouvrez par une Convocation de mort-vivant (3 actions), posée là où l’on va aborder, puis maintenez-la d’une action par tour. Gardez l’Explosion sonore pour un pont plein, et Projectile magique, sans jet d’attaque, pour finir un conducteur.',
  orme: 'Gardez-le derrière son bouclier et frappez un char entier avec ses sorts d’orage. Il a toute la liste primale, soins compris : gardez-en un pour relever le Capitaine.',
  zelie:
    'Lancez les bombes sur les ponts pleins : même ratées, elles éclaboussent les voisins. Dix par combat : ne les gaspillez pas sur un ennemi seul.',
  valere:
    'Feintez d’abord : il gagne son panache. Placez ensuite sa botte sur un chef : elle dépense le panache pour 2d6 dégâts de plus. Il passe de char en char sans tomber : envoyez-le chercher les capitaines.',
  maelys:
    'Prenez la Posture à bout portant dès le premier tour : +2 dégâts sur tout ce qui est à 60 ft. Visez les conducteurs des chars encore au large.',
  aldis:
    'Collez-la à celui qui prend les coups, à 15 ft au plus : quand on le frappe, elle lui retire des dégâts et rend le coup.',
  bram: 'Entrez en Rage, puis Charge soudaine : deux déplacements et une Frappe pour 2 actions. Au bord d’un pont, Poussez.',
  lyra: 'De loin : Tir du chasseur, deux flèches pour une action, jusqu’à 100 ft. Abattez les conducteurs avant que les chars ne se collent.',
  kael: 'Postez-le au bord, là où l’on aborde : sa Frappe réactive punit qui bouge ou tire à côté de lui.',
  isaure:
    'Gardez-la au centre du convoi : sa Bénédiction sert à toute la ligne. Pendant un combat de la Route, ses soins ne font rien à l’équipe.',
  elio: 'Commencez par l’Hymne de courage : +1 à l’attaque et aux dégâts de tous. Faites-le parler aux barrages.',
  aubin:
    'Déluge de coups : deux attaques pour une action. Il traverse le convoi en une action : envoyez-le là où cela craque.',
  torvald:
    'En Rage, ses javelots frappent fort de loin : visez les conducteurs, puis finissez à la lance.',
  sora: 'Cherchez une cible prise au dépourvu : l’attaque sournoise ajoute ses dés. Elle saute de char en char.',
};
