# Jeu iso — RPG tactique isométrique

RPG tactique isométrique au tour par tour, jouable seul ou à plusieurs en ligne, sur les règles de Pathfinder 2e Remaster (licence ORC).

**Lot 1** : une carte isométrique jouable en solo, avec hauteurs, escaliers et pont. On déplace au clic un groupe de 4 personnages et on passe d'une carte à l'autre.

**Lot 2** : le combat au tour par tour, sans magie. Quatre personnages prétirés de niveau 1 (Kael guerrier, Lyra rôdeuse, Bram barbare, Sora roublarde) affrontent 4 gobelins près de la boue. Un clic sur un ennemi lance le combat ; les gobelins sont joués par une IA simple. Il n'y a pas encore de réseau.

**Lot 2b** : la magie et les dons de niveau 1. Le groupe passe à 6 avec Isaure (clerc cloîtrée) et Fenn (magicien, magie de bataille), qui lancent 14 sorts du Player Core. Les 12 gobelins (le triple du lot 2) forment un seul groupe. S'ajoutent les états à terre et endormi, le Bond et les chutes, l'abri quand une ligne frôle un coin, l'Attaque surprise de Sora et un don de classe, d'ascendance ou de compétence par personnage.

**Lot 3** : le multijoueur. Un serveur Colyseus fait autorité : il reçoit les intentions des joueurs, les valide avec le même `applyIntent` et renvoie le nouvel état à tous ; il joue aussi les gobelins. Comptes (pseudo + mot de passe), écran d'accueil, parties à code de 4 lettres et lien d'invitation sont repris d'Epic Table. Chacun prend les héros libres qu'il veut ; un héros libre peut être joué par n'importe qui. Les parties sont sauvegardées (Postgres) et reprennent là où on les a laissées. Le jeu seul hors ligne reste disponible sans compte. On peut aussi frapper un allié ou frapper dans le vide.

**Lot 5** : dialogues, quêtes et inventaire. Trois habitants à qui parler (Aldric le fermier, sa fille Mira, Brunehilde la marchande), écrits en [ink](https://www.inklestudios.com/ink/) et joués par inkjs, avec choix de réponses et jets de compétence. Trois quêtes suivies dans un journal : chasser les gobelins, retrouver l'amulette de Mira, rapporter la caisse de Brunehilde. Chaque héros a un sac ; on ne frappe qu'avec une arme en main (Interagir pour en changer) ; potions de soins ; butin des gobelins vaincus et coffres à fouiller ; achat et revente chez la marchande avec la bourse commune du groupe. En ligne, seul le joueur qui a lancé une conversation choisit les répliques ; les autres la suivent en direct.

**Valère, le bretteur** (26 décembre 2026) : renfort à 80 po, style de l'escrimeur (`data/pregensLotB.ts`, `combat/swashbuckler.ts`). Feinter lui donne du **panache** (Vitesse, +2 dégâts) ; une **botte** le dépense : +2d6 dégâts, et la moitié même ratée, puis plus d'attaque jusqu'à la fin du tour. Parade extravagante (+2 CA ; un coup raté lui donne du panache), Riposte opportune sur un échec critique. Botte empalante au niveau 4 (deux ennemis alignés), précise au 6, sanglante au 8, exemplaire au 9, riposte réflexe au 10. Règles : Player Core 2 p. 158-167 ; Traverser et Faire diversion ne sont pas codés. Les autres classes du lot B (sorcière, oracle, enquêteur) ne sont pas faites, à la demande de Rémi.

**Recrues, lot A : Aldis, Aubin, Orme et Zélie** (26 décembre 2026) : quatre renforts de plus à 80 po (`data/pregensLotA.ts`). **Aldis**, championne de la justice : Frappe de représailles (2 + niveau dégâts de moins à un allié à 15 ft, et un coup en retour), Avancée défensive, Bouclier béni (solidité 8), Gardien au bouclier au niveau 6. **Aubin**, moine (`combat/monk.ts`) : Déluge de coups, Posture du tigre, Coups étourdissants, Dévier un projectile (4), Entaille du tigre (6) ; ses bandelettes se gravent comme une arme. **Orme**, druide de l'orage : Déferlante de tempête, liste primale entière. **Zélie**, alchimiste (`combat/bombs.ts`) : 10 bombes par vague (feu, foudre, givre), puis des fioles instables sans limite ; l'éclaboussure touche les voisins même quand la bombe rate, et épargne ses alliés. En Challenger rien ne soigne : Aldis a les Boucliers spirituels (`combat/spirits.ts`) au lieu de l'Imposition des mains, et Orme ne prépare aucune Guérison. Règles : Player Core 2 (champion, moine, alchimiste) et Player Core (druide). Images empruntées en attendant leur peinture.

**L'Escalier des Rois** (26 décembre 2026) : cinquième carte de survie (`buildEscalier` dans `maps/survivalMaps.ts`), « Pour débuter » et proposée d'office à un nouveau joueur. Forteresse naine : 25 ft de dénivelé, trois volées de 14, 8 puis 4 cases en terrain difficile, deux balcons, trois gardes au départ, cœur sur le trône derrière une porte de fer. Deux mécanismes (`combat/levers.ts`, intention `pullLever`), une fois par vague, 2 actions : la boule de pierre (4d6 contondants, à terre sur un échec) et le lustre (4d6 de feu), Réflexes de base DD 18, alliés compris ; un garde voisin s'en sert. Passage muré à l'ouest (`survival/passage.ts`) : annoncé dès la vague 3 repoussée, il cède après la 5e. Trois événements propres. Pression 1,2 : en Survie (Challenger, palier 1, danger moyen, Vesper, 48 runs), l'ordinateur gagne 10 % et tient 6,4 vagues, contre 0 % et 4,3 au fortin. Les fichiers de carte ne sont plus gardés une heure par le navigateur.

**Rogue Riders, janvier 2027, lot 1** (1er janvier 2027) : accueil (Compte, Réglages, Crédits ; la survie ne se propose plus, `?tout=1` la fait revenir), règles de Pathfinder à lire, profil de ce que l'on a débloqué, deux Capitaines et six Riders au départ, équipe de départ mixte, runes de base toujours en vente, revente à moitié prix. Voir « Demandes du 01/01/2027 » plus bas.

**Rogue Riders, janvier 2027, lot 2** (1er janvier 2027) : une fenêtre de dialogue à part, en bas, à la manière de Baldur's Gate 2 (visage, texte qui arrive mot à mot, réponses rouges numérotées, taille réglable à la souris) pour les aventures, les endroits à pied, les rencontres, Monseigneur Midi, la nuit, les chefs et le butin ; un d20 d'os et de fer qui roule pour les jets de l'équipe ; une grande roue qui tourne pour de bon ; l'expérience, 1000 par niveau ; une icône par notion ; une carte qui dit toujours vrai.

**Rogue Riders, janvier 2027, lot 3** (1er janvier 2027) : avant chaque poursuite, on se place où l'on veut sur le convoi ; bandeau, halo et coup d'œil de la caméra au début de chaque tour ; ralenti et bandeau à l'entrée en combat, ralenti et gros plan sur le dernier coup ; zoom à la molette en poursuite (réglable) ; cris de bataille et premières phrases dites par des voix de synthèse ; musiques propres aux palabres et à la nuit.

**Rogue Riders, janvier 2027, lot 4** (1er janvier 2027) : l'histoire d'Ysolde, en trois temps. Elle vient parler d'elle-même à une halte, marque un lieu sur la carte (facultatif, plus dur, mieux payé), puis revient une nuit : amitié, ou romance si le Capitaine est un homme. Ses premières phrases sont dites.

**Rogue Riders, 1er janvier 2027, 20 h 19** : Traverser et Repositionner ; aux niveaux 4 et 6, un don de compétence et un don d'archétype pour Tropiqueur et Garance ; les histoires de Maëlys, d'Orme, de Valère et de Zélie, avec leurs voix et quatre poursuites nouvelles.

**Rogue Riders, 2 janvier 2027, cartes vivantes** :

- Le sol de la Route est peint : terre, piste à ornières, sel du Miroir, composés à partir des
  textures de `public/images/terrain` par `tools/assets/sol_route.py`, posés en multiplication sur la
  couleur de l'acte (`render/roadGround.ts`). Des plaques (herbe sèche, vieux pavés, sel) et l'ombre
  des nuages passent dessus. Une seule passe plein écran.
- Le décor défile par groupes (amas de rochers, bosquets morts, ossuaires, champs de cristaux), selon
  l'acte, à la vitesse du sol.
- Les cartes à pied sont entourées du même désert peint (`render/footMarks.ts`). Le vent plie les
  plantes, l'eau miroite (`MapView.breathe`), des rapaces tournent et leur ombre passe au sol, des
  voiles de poussière traversent (`render/ambience.ts`). Rien de tout cela en poursuite.
- Les histoires de Riders ont un tableau derrière la fenêtre de dialogue (`ui/riderBacks.ts`,
  `TalkScene.back`).

**Rogue Riders, 2 janvier 2027, Ysolde et les conseils de jeu** :

- Ysolde connaît Convocation de mort-vivant à tous les niveaux, et c'est un de ses sorts emblématiques
  à partir du niveau 3 (`data/pregens.ts`).
- Chaque Capitaine et chaque Rider a une ligne « Comment le jouer » dans sa présentation
  (`ui/playTips.ts`, lue par `ui/heroPick.ts` et `ui/statCard.ts`).
- Treize, après le retrait de la braise : son Sifflet d'os fait que ses ordres ne faiblissent pas à se
  répéter (`road/drive.ts`) ; « Flair » et « À pleins crins » disent ce qu'ils font aujourd'hui.
- Le Vœu de braise s'appelle Vœu de hâte. « D'un cran » ne désigne plus que l'avance sur la nuit : un
  ordre s'améliore « d'un degré ».

**Rogue Riders, 2 janvier 2027, règles allégées** : les ordres du pilote réussissent toujours, sans jet : faibles, normaux ou forts selon le pilote et ce qui pèse sur l'ordre (`orderQuality` dans `road/drive.ts`) ; « Louvoyer » devient « Zigzaguer ». Plus de braise : une étape ne coûte que des crans, et ce qui donnait de la braise donne de l'avance (2 braise pour 1 cran) ; les « pièces » s'appellent la ferraille. À 0 PV, le Capitaine est inconscient et stable, sans jet ni point d'héroïsme, et l'on ne se rattrape plus au bord quand on est inconscient. L'arche s'annonce en grand un round avant. Le second Rider attend la fin de l'acte I pour se confier. À la halte, on réordonne les wagons en les glissant (liste ou route), et les améliorations ne s'affichent que là où on peut les acheter. Le dé et la question du point d'héroïsme se rangent côte à côte.

**Rogue Riders, 1er janvier 2027 au soir** : Tropiqueur guerrier et seul Capitaine au départ, grand saut ; Lucien l'Escamoteur et son histoire ; Garance à cheval partout où il y a de la terre ; plus de salve, seulement le placement ; toutes les voix refaites avec Gemini.

**Wagons et chars repeints** (1er janvier 2027) : flancs peints selon le wagon (planches, pierre, boucliers, plaques, bande bleue, pillards), éperons, barbelés, fougères de la Serre, ombre de la raie, fosse, baril et étendard.

**Gardes spécialisés** (26 décembre 2026) : dès la vague 2, un garde s'entraîne contre de l'or (Intendance, « Garnison », « Former ») : 30 po, puis 10 de plus à chaque formation, perdue si le garde meurt. **Porte-bouclier** : 35 PV, CA 18, réaction de parade (+2 de circonstance à la CA d'un allié voisin, d'après la « Guard's Parry » du garde de palais, NPC Core p. 14). **Hallebardier** : 1d10+4 à 10 ft, Frappe réactive comprise. **Archer** : arc long sans rechargement, faible au contact. On en gagne aussi tout formés : cartes « Recrues », trois événements (le maître d'armes, la braconnière, la compagnie dissoute) et l'embuscade des archers. Code : `packages/shared/src/survival/drill.ts` ; `npm run sim -- --gardes archer,bouclier`.

**Rayon d'armes, Maëlys et Torvald** (26 décembre 2026) : la boutique a un rayon toujours ouvert : javelot, lance, dague, hachette, arcs courts et longs (et composites), arbalète, rune de retour (GM Core p. 238), bandoulière du lanceur (Treasure Vault p. 146). Deux renforts à distance : **Maëlys**, guerrière archère (Posture à bout portant, Double tir au niveau 4, Triple tir au 6) et **Torvald**, barbare lanceur (Lanceur enragé : la rage compte aussi au lancer). Règles dans `packages/shared/src/combat/ranged.ts`, fiches dans `data/pregensRanged.ts`. Hypothèses du jeu : les runes d'une arme de lancer valent pour tous ses exemplaires ; la bandoulière passe à toutes les armes de lancer à une main les runes de la meilleure. `npm run sim -- --renforts maelys,torvald` les engage d'abord.

**Accueil réduit à la survie, gobelins à lame et archers** (26 décembre 2026) : l'accueil ne propose plus que la survie (l'ancien mode Challenger, dont le premier palier s'appelle « Survie ») et le défi du jour, qui en suit désormais les règles. Rien n'est supprimé : campagne, parties à plusieurs et survie normale reviennent avec `?tout=1` à la fin de l'adresse (`packages/client/src/vitrine.ts`), et les anciennes parties se reprennent par le bouton sous « Mes runs ». Dans les vagues, un gobelin ou un squelette a une lame ou un arc, jamais les deux (`armRoster` dans `bestiary.ts` : trois lames et deux arcs sur cinq, puis un tiers d'archers). L'archer tire avant tout, s'écarte de qui le serre et chasse les héros ; au contact il n'a que ses poings (Player Core p. 277) ou ses griffes.

**Héros à débloquer, premier lot** (26 décembre 2026) : la run commence par le choix d'un héros prétiré, au pouvoir hors règles et au prix assorti. Vesper se relève à 0 PV mais oublie un sort à chaque fois ; Grisk envoie son ombre et lance ses dagues de là où elle se tient ; Ost, armure vide que rien ne soigne, reçoit un serment de chaque garde mort. Chacun a sa relique, dix cartes, trois événements, et une question à la victoire dont la réponse ouvre une variante. Le magicien personnalisé devient la dernière récompense. Voir « Héros ».

**Test joueur 2, au village** (26 décembre 2026) : 38 des 40 points d'un test Challenger joué à la souris, mode sans fin compris (un refusé). Visée honnête, jetons ronds en vue tactique, cartes de récompense en sept familles et trois raretés, étal tiré à chaque vague, dix reliques et cinq pactes de pouvoir, **deuxième moitié de run** (vagues 11 à 20, malédictions, pièce de maître, triomphe), création sur une seule page. Voir « Test joueur 2 » plus bas.

**Niveaux 6 à 10** (24 décembre 2026) : en mode sans fin, un niveau après les vagues 12, 15, 18, 21 et 24, pour le magicien (rangs 4 et 5, incantation experte, dons jusqu'au niveau 10) et les renforts. Dix familles d'ennemis nouvelles : ogres, trolls qui se régénèrent, wyvernes, géants des collines, de pierre, du givre et de feu ; cinq boss aux vagues 15, 20 et 25. Voir « Niveaux 6 à 10 ».

**Vue tactique** (25 décembre 2026) : touche T ou bouton sous le menu. La carte s'aplatit, façon Dofus : murs, remparts, arbres et toits deviennent des dalles sombres, un trait marque les bords infranchissables. Sur les cartes à étage, Maj+T montre le sol ou l'étage. Affichage seulement : la vision, la couverture et les règles ne changent pas (`mapViewMode` dans `shared/src/grid/projection.ts`, `layFlat` dans `client/src/render/mapView.ts`). En relief, 12 % des cases du fortin ne pouvaient pas être visées en leur centre.

**Carte de route** (25 décembre 2026) : entre deux vagues, l'équipe fait une sortie dans une région tirée au hasard (30 lieux, 11 sortes, trois contrées). Le lieu visité décide de la prochaine vague, du boss, de ce qu'on gagne et si l'on croise un pacte (autels seulement). Brume et rumeurs, provisions, clés, incendies annoncés, et un trésor légendaire en trois fragments. Un événement en chemin à chaque sortie. Un point d'héroïsme relance un jet raté.

**Événements à la Renowned Explorers** (25 décembre 2026) : 35 événements de plus (52 en tout, dont 5 suites et 11 propres à une carte). Le magicien ou un renfort tente le jet, avec ses chances affichées ; une roue à vingt faces donne le résultat ; quatre degrés de réussite ; des séquelles et des élans qui durent plusieurs vagues, sur un héros ou sur toute la défense ; des choix qui ont une suite. Tous les effets sont écrits avant de choisir. Scènes empruntées à d'autres événements en attendant leur peinture.

**Test à la crypte** (25 décembre 2026) : 32 des 34 points d'un test joué à la souris dans la crypte en Challenger. Trajets ennemis tous dessinés, portes qui s'ouvrent et se ferment d'un clic en préparation (l'ennemi contourne une porte fermée tant qu'une autre est ouverte), petit plan de la carte, salles teintées et hauts de mur bordés, barre de vie du cœur et alertes, événements propres à la crypte, filet anti-volants. Grimoire façon Baldur's Gate 2 dans la barre d'actions (une page par rang), Projectile magique tiré projectile par projectile, icônes d'états, question de réaction posée sur la barre avec les deux combattants encadrés. En Challenger : briseurs et chasseurs, boss à la mesure de l'équipe, Se souvenir en jet secret, renforts qui ne montent de niveau qu'en payant ou en récompense. Les gardes ne sont plus en vente. Création et montée de niveau en cartes, « Même départ », achats dans le sac du héros choisi, infobulles du jeu partout.

**Test au village et paliers Challenger** (24 décembre 2026) : 34 des 35 points d'un test joué à la souris au village, et un mode Challenger plus dur : huit paliers, un de plus à chaque victoire, ennemis rusés, action de boss entre les tours. Voir « Corrections après le test au village ».

**Pièces de construction, suite** (24 décembre 2026) : fosse à pieux, baril incendiaire et étendard à bâtir ; cœur renforcé, ouvrages ferrés contre des pièces. En Challenger, le cœur coûte une pièce par PV, un clic à la fois.

**Mode Challenger, 21 pactes et 12 reliques** (24 décembre 2026) : une case à cocher au lancement de la survie. Seuls soignent les potions, les élixirs de vie, l'infirmerie (1 po par PV) et les PV gagnés avec un niveau ; une vague repoussée ne rend rien ; gardes et renforts meurent à 0 PV ; le magicien tombé repart à 1 PV ; pas de prêtre, et Lyra et Elio perdent leur soin ; le cœur et les ouvrages ne se réparent que contre des pièces de construction. Classement séparé. L'effet de chaque pacte, prime, relique ou objet d'événement est écrit avant le choix.

**Corrections du test joueur** (décembre 2026) : une partie jouée à la souris sur les trois ponts a donné 35 points, dont 32 sont faits : Intendance par étapes, moitié des PV rendue entre deux vagues, infirmerie, relique de boss au choix, huile bouillante, herse, réparation, Se souvenir, sac à la façon de Baldur's Gate 2, vitesse des tours, visite de la carte. Voir « Corrections après le test joueur ».

**Survie, deuxième version, étape E** : mode sans fin après la victoire, défi du jour avec son classement, difficulté réglée sur les quatre cartes.

**Survie, deuxième version, étape D** : engins de siège. L'ennemi peut amener bélier, échelles et catapulte ; le joueur bâtit une baliste, que ses gardes servent.

**Survie, deuxième version, étape C** : six boss, trois possibles à la vague 5 et trois à la vague 10, avec une zone annoncée un round à l'avance et un changement de phase à mi-vie. Le boss de la vague 5 donne une relique.

**Survie, deuxième version, étape B** : un événement après chaque vague impaire (14 textes à choix, certains avec un jet du magicien) et 14 reliques aux effets permanents, 4 au plus par run.

**Survie, deuxième version, étape A** : après chaque vague, trois menaces au choix (danger faible, moyen ou élevé, avec une prime), sauf avant le chef ; après les vagues 2, 4, 6 et 8, trois pactes : un malus jusqu'à la fin de la run contre un gain immédiat. Difficulté pas encore réglée (elle le sera à l'étape E).

**Cartes de survie** : cinq cartes au choix avant la run : l'Escalier des Rois, le fortin, le village assiégé, les trois ponts et la crypte. Trois réglages : nuit ou jour, brume, défenses intactes ou en ruine (jour et brume : à ciel ouvert seulement). Entre les vagues, on construit barricades, palissades, braseros et chausse-trappes avec des pièces comptées. Un seul tableau des scores, avec le nom de la carte. Les vagues sont les mêmes partout : ces cartes n'ont **pas** été équilibrées. Voir « Cartes de survie ».

**Lot 8** : ligne de vue, brouillard et discrétion, nouveau fortin. L'écran ne montre que ce que voit son personnage (lumière, vision nocturne ou dans le noir, murs, hauteurs) ; le terrain déjà vu reste en grisé. Les règles de détection du Player Core sont complètes : masqué, caché (« ? » sur la case d'une créature qu'on entend), non détecté, inaperçu, tests nus, Se cacher, Être furtif, Chercher, Éviter d'être remarqué ; les ennemis suivent les mêmes règles. Le fortin du mode survie, la nuit, a été refait : fossé, pont et poterne, chemin de ronde d'où l'on tire par-dessus la palissade, tours à meurtrières, donjon à fenêtres et toit-terrasse, butte et ruines dehors, sous-bois qui masquent ; on peut escalader (Athlétisme), et les ennemis aussi. Sort Lumière et lanterne pour y voir. Les vagues ont été réglées à nouveau par simulation.

**Lot 7, étape 1** (mode survie en préparation) : le magicien de niveau 3 et les convocations. Les fiches se calculent désormais à tout niveau ; les emplacements de sorts ont un rang ; un sort préparé dans un emplacement plus haut est intensifié, comme les tours de magie (rang = moitié du niveau). Trois sorts de convocation du Player Core : Convocation d'animal, de mort-vivant (rang 1) et d'élémentaire (rang 2), avec 2 à 4 créatures du Monster Core au choix selon le rang. La créature apparaît à 30 ft, agit aussitôt (2 actions), puis à chaque Maintenir ; c'est le joueur qui la fait agir. S'ajoutent les capacités de ces créatures : renversement, empoignade et S'échapper, attaque en meute, venin, toile, souffle des diablotins, lenteur des zombis, résistances, faiblesses et immunités. Accueil → « Essai : magicien niveau 3 » (ou `?essai=magicien`) : Fenn seul au niveau 3 contre 4 gobelins.

**Lot 7, étape 2** : le mode survie jouable de bout en bout. Accueil → « Nouvelle run de survie » : Fenn, magicien de niveau 3, défend un fortin avec deux gardes (NPC Core) contre 10 vagues de plus en plus fortes, dosées par le budget d'XP du GM Core : gobelins, loups, kobolds, morts-vivants, orques, puis le chef de guerre orque et sa garde. Le fortin a une palissade, une porte et deux barricades qui ont de la Solidité et des PV et peuvent céder, un cœur à protéger au centre et des chausse-trappes devant ses entrées. La run est perdue si le cœur est détruit, si Fenn meurt ou si plus personne ne peut se battre. Après chaque vague, tout est récupéré (PV, sorts) et le fortin est réparé. La run s'enregistre toute seule sur le compte, sans point de sauvegarde ni retour en arrière ; elle reprend depuis « Mes parties ». `?survie=essai` lance une run hors ligne, sans sauvegarde. Le tableau des scores arrive à l'étape 4.

**Lot 7, étape 3** : les écrans de choix du mode survie. Avant la run, on crée son magicien de niveau 3 : nom et couleur, ascendance (elfe, humain, gobelin, orc), école (magie de bataille, frontière, forme protéenne), dons d'ascendance, de magicien et généraux, arme, tours de magie et sorts préparés, avec la fiche calculée en direct. 12 nouveaux sorts du Player Core (dont Boule de feu, Lenteur, Festin vampirique, les sorts d'école Fortification de convocation et Corps chamboulé) et les états qu'ils posent (affaibli, nauséeux, lent, immobilisé…). Entre deux vagues, le panneau « Intendance » : de l'or (10 po + 5 po par vague), une récompense à choisir parmi trois (consommable, renfort, objet permanent), l'intendant (potions, parchemins, baguettes, runes +1, gardes, chausse-trappes), et les chausse-trappes à poser d'un clic sur la carte. Le magicien passe au niveau 4 après la vague 3 et au niveau 5 (sorts de rang 3) après la vague 7.

**Lot 7, étape 4** : le tableau des meilleurs scores et l'équilibrage. Chaque run terminée sur un compte entre au tableau commun à tous les joueurs, affiché sur l'accueil : rang, joueur, vague atteinte (ou victoire) et cause de la défaite, ennemis vaincus, XP. Le classement se fait sur la vague atteinte (une victoire d'abord), puis sur l'XP ; la fenêtre de fin de run donne la place obtenue. Les vagues ont été réglées par simulation : `npm run sim` fait jouer des runs complètes par l'ordinateur pour les 12 combinaisons école × ascendance. Les vagues gardent maintenant la même taille quand le magicien monte de niveau ; les dernières amènent des ennemis d'élite (Monster Core).

**Lot 6** : sauvegardes et réactions en direct. Une partie solo se crée depuis l'accueil et se sauvegarde toute seule sur le compte du joueur ; elle reprend depuis « Mes parties » ou son lien. En solo comme en ligne, des points de sauvegarde nommés gardent un moment de la partie ; n'importe quel joueur en crée un ou en recharge un (après confirmation), et toute la partie revient alors à ce moment. Quand un héros peut réagir (Frappe réactive, Blocage au bouclier, Esquive agile…), la partie s'arrête et son joueur répond Oui ou Non dans les 10 secondes ; sans réponse, la case de la fiche décide.

## Lancer le jeu

Prérequis : **Node.js 22.18 ou plus récent** (il exécute directement le TypeScript du serveur et du script de cartes).

| Commande             | Effet                                                                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `npm install`        | Installe les dépendances (une seule fois)                                                                                              |
| `npm run dev`        | Lance le jeu en développement sur http://localhost:5173                                                                                |
| `npm run dev:server` | Lance le serveur en développement sur le port 2567 (à côté de `npm run dev`)                                                           |
| `npm start`          | Lance le serveur, qui distribue aussi le jeu construit (`dist`)                                                                        |
| `npm test`           | Lance les tests unitaires (Vitest)                                                                                                     |
| `npm run build`      | Produit le dossier `dist`, autonome, à servir comme site statique                                                                      |
| `npm run preview`    | Sert le dossier `dist` en local pour le vérifier                                                                                       |
| `npm run lint`       | ESLint + Prettier (interdit notamment tout import de Phaser dans `shared`)                                                             |
| `npm run typecheck`  | Vérifie les types de tout le dépôt (TypeScript strict)                                                                                 |
| `npm run maps`       | Régénère les deux cartes de test (`packages/client/public/maps`)                                                                       |
| `npm run sim`        | Simule des runs du mode survie (`npm run sim -- --seeds 8` : 96 runs ; `--sans-renforts` ; options en tête de `tools/sim-survival.ts`) |
| `npm run dialogues`  | Recompile les dialogues ink (`packages/shared/ink` vers `story.gen.ts`)                                                                |

## Commandes de jeu

| Action                                     | Commande                                                                 |
| ------------------------------------------ | ------------------------------------------------------------------------ |
| Déplacer la sélection                      | Clic gauche sur une case                                                 |
| Sélectionner un personnage                 | Clic sur son pion ou son portrait, ou touches 1 à 6                      |
| Ajouter / retirer de la sélection          | Maj + clic, ou Maj + 1 à 6                                               |
| Tout le groupe                             | A (le personnage sélectionné en premier reste le meneur)                 |
| Centrer la caméra sur la sélection         | Espace                                                                   |
| Déplacer la caméra                         | ZQSD, flèches, clic droit glissé, ou souris au bord                      |
| Zoom                                       | Aucun à la main : la vue est figée (`keepFraming` dans `WorldScene.ts`)  |
| Grille de debug (hauteur, couche, terrain) | G (ou F1)                                                                |
| Compteur d'images par seconde              | P (ou F2)                                                                |
| Lancer un combat                           | Clic sur un ennemi                                                       |
| Fiche du personnage                        | C, ou clic sur un portrait pendant un combat                             |
| Préparer les sorts (Isaure, Fenn)          | Fiche (C) hors combat : clic sur un emplacement                          |
| Éviter d'être remarqué (Sora)              | Fiche (C) hors combat : clic sur l'activité d'exploration                |
| Journal des jets                           | J (masqué par défaut ; en combat, les jets flottent au-dessus des pions) |
| Aide en haut à gauche                      | H (affichée en exploration, masquée en combat)                           |
| Menu, aide et réglages                     | Échap ou bouton « Menu » (en haut à gauche)                              |

Au survol, le chemin du premier personnage sélectionné est tracé avec son coût, par exemple « 35 ft · 2 actions Marcher ». Une case inaccessible apparaît en rouge. Avec plusieurs personnages sélectionnés, le premier va sur la case visée et les autres sur les cases libres les plus proches.

### En combat

| Action                         | Commande                                                                                                                                |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Marcher                        | Clic sur une case (en bleu : 1 action, jaune : 2, orange : 3)                                                                           |
| Frapper                        | Clic sur un ennemi (corps à corps si possible, sinon arme à distance)                                                                   |
| Choisir une action de la barre | Touches 1 à 9, ou clic sur le bouton                                                                                                    |
| Onglets de la barre            | Tab, ou clic : Actions, Déplacement, Sorts, Manœuvres, Objets                                                                           |
| Page suivante de la barre      | 0, ou le bouton « ▸ 1/2 »                                                                                                               |
| Rang, nombre d'actions         | Petit menu au-dessus du sort quand il y a un choix (1 à 9, Échap)                                                                       |
| Détails d'une action           | Survol : infobulle en bas à droite (portée, zone, DD, raison si grisé)                                                                  |
| Annuler l'action choisie       | Échap, clic droit sans glisser, ou « Annuler » du bandeau de visée                                                                      |
| Fin du tour                    | Entrée                                                                                                                                  |
| Sorts                          | Onglet « Sorts » : groupés par rang, emplacements en pastilles (●●○)                                                                    |
| Viser                          | La barre devient un bandeau : sort, zone, DD ; curseur en croix                                                                         |
| Viser une zone                 | Survol : la zone s'affiche (violet, rouge si elle touche un allié)                                                                      |
| Arc électrique sur 2 cibles    | Clic sur la 1re cible, puis la 2e (ou la même pour une seule)                                                                           |
| Sauter                         | Bouton « Sauter », puis une case en surbrillance                                                                                        |
| Charge soudaine (Kael, Bram)   | Bouton, puis clic sur l'ennemi : le trajet s'affiche au survol                                                                          |
| Réagir (Frappe réactive…)      | Fenêtre au centre : Oui (O) ou Non (N), 10 secondes                                                                                     |
| Réponse par défaut             | Cases à cocher de la fiche (C) : appliquées sans réponse à temps                                                                        |
| Recommencer la rencontre       | Bouton en fin de combat (victoire ou défaite)                                                                                           |
| Frapper un allié               | Bouton « Frapper » de la barre, puis clic sur l'allié                                                                                   |
| Frapper dans le vide           | Bouton « Frapper », puis clic sur une case vide (1 action, aucun jet)                                                                   |
| Porte du donjon (survie)       | Bouton « Ouvrir / Fermer la porte » à côté d'elle (1 action) ; hors combat : clic sur la porte avec un héros à côté                     |
| Viser par un portrait          | Barre d’initiative : survol, la créature clignote sur la carte ; clic, elle est visée ; clic droit, sa fiche                            |
| Se souvenir (Recall Knowledge) | Onglet « Actions », « Se souvenir ◆ », puis clic sur un ennemi : résistances, faiblesses, immunités ; sans cela, l’aperçu n’en dit rien |
| Vitesse des tours des autres   | V : ×1, ×2, ×4 ; F : passer jusqu’au tour de son héros                                                                                  |

Au survol d'un ennemi, une infobulle donne les chances de toucher et de critique, les dégâts moyens et le détail du jet (bonus, malus d'attaques multiples, portée, tenaille, abri). Une action impossible est grisée ; son infobulle dit pourquoi.

**Graine des dés** : les jets viennent d'un générateur pseudo-aléatoire. La graine est affichée en tête du journal. Pour rejouer exactement une partie, ouvrez l'adresse avec `?graine=1234` (par exemple `https://…onrender.com/?graine=4242`) et refaites les mêmes actions.

Codes de la grille de debug : chiffre = hauteur z, P = pont (couche 1), X = bloquée, E = escalier, B = boue (difficile), R = ronces (très difficile), T = transition.

### Convocations (lot 7)

| Action                                | Commande                                                                                                                                      |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Lancer une convocation                | onglet « Sorts », la convocation, son rang et la créature dans le petit menu, puis une case à 30 ft                                           |
| Fiche d'une créature avant de choisir | Survol de son bouton : PV, CA, Vitesse, attaques, capacités, page du Monster Core                                                             |
| Faire agir la créature                | Elle a la main aussitôt (2 actions, 1 pour un zombi lent) : mêmes commandes qu'un héros                                                       |
| Rendre la main au lanceur             | « Rendre la main (Entrée) »                                                                                                                   |
| Maintenir (tours suivants)            | « Maintenir : Loup ◆ » dans la barre du lanceur : la créature agit de nouveau                                                                 |
| Renversement, Empoignade              | Bouton qui apparaît juste après une Frappe réussie qui le permet (1 action)                                                                   |
| Lâcher une main (Bram)                | Onglet « Manœuvres » : « Lâcher une main : Grande hache » (action libre) ; pour frapper de nouveau : « Deux mains : Grande hache » (1 action) |
| S'échapper                            | Bouton quand le personnage est empoigné ou pris dans une toile (1 action)                                                                     |
| Souffle (diablotins)                  | « Souffle … ◆◆ », puis une direction (cône de 15 ft)                                                                                          |

### Dialogues, quêtes et inventaire

| Action                         | Commande                                                                                                                                                                    |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Parler à un habitant           | Clic sur lui : le premier héros sélectionné s'approche et lui parle (le groupe sélectionné suit)                                                                            |
| Choisir une réponse            | Clic sur la réponse, ou touches 1 à 9                                                                                                                                       |
| Quitter la conversation        | Bouton « Partir »                                                                                                                                                           |
| Fouiller un coffre ou un butin | Clic dessus : le héros s'approche, puis « Prendre » ou « Tout prendre »                                                                                                     |
| Sac des héros                  | Touche I ou bouton « Sac » : glisser un objet sur une main (prendre), la grille (ranger), un portrait (donner), une arme ou l’armure (graver une rune), la figurine (boire) |
| Journal des quêtes             | Touche L ou bouton « Quêtes »                                                                                                                                               |
| Acheter, vendre                | Dans la conversation avec Brunehilde : « Montrez-moi vos marchandises »                                                                                                     |
| Changer d'arme en combat       | Onglet « Objets » : « Prendre : Épée courte ◆ » (Interagir, 1 action)                                                                                                       |
| Potion en combat               | Onglet « Objets » : la potion, puis « Boire » ou « Faire boire à… » (allié au contact), 2 actions                                                                           |

Un « ! » au-dessus d'un habitant signale une quête à proposer ; un « ? », une quête à rendre. Un message bleu annonce chaque mise à jour du journal.

### En ligne

| Action                                | Commande                                                                   |
| ------------------------------------- | -------------------------------------------------------------------------- |
| Créer un compte, se connecter         | Écran d'accueil (le tout premier compte créé est administrateur)           |
| Créer une partie                      | « Partie en ligne » : un code de 4 lettres, par exemple `KQVB`             |
| Inviter                               | Bouton « Inviter » en jeu ou « Lien » dans « Mes parties » : copie le lien |
| Rejoindre                             | Ouvrir le lien, ou saisir le code dans « Rejoindre »                       |
| Prendre un héros                      | Ligne « Libre · prendre » sous son portrait                                |
| Rendre un héros (il redevient libre)  | Ligne « À toi · rendre »                                                   |
| Reprendre le héros d'un joueur absent | Ligne « Pseudo (absent) · prendre »                                        |
| Quitter (la partie reste sauvegardée) | Bouton « Quitter » en haut à droite                                        |
| Mot de passe oublié                   | L'administrateur le réinitialise depuis « Administration »                 |

### Mode survie (lot 7)

| Action                            | Commande                                                                                                                                                                          |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nouvelle run                      | Accueil : « Nouvelle run » (compte nécessaire) ; `?survie=essai` sans sauvegarde                                                                                                  |
| Choisir son héros                 | Écran « Qui défend ? » au début de la run ; « Défendre… »                                                                                                                         |
| Préparer la vague                 | Entre deux vagues : se déplacer dans la cour, préparer ses sorts (C : fiche)                                                                                                      |
| Récompense, achats, constructions | Panneau « Intendance » à droite, par étapes : récompense, pacte, menace, puis préparatifs (Soins, Boutique, Construction) ; « Poser », puis clic sur les cases (Échap : terminer) |
| Monter de niveau                  | Après les vagues 3 et 7 : fenêtre de montée de niveau (« Plus tard » possible, avant la vague suivante)                                                                           |
| Métamagie, parchemins, baguettes  | Onglet « Sorts » : Allonge, Élargissement, puis le sort ; onglet « Objets » : « Parchemin : … », « Baguette : … »                                                                 |
| Nauséeux, immobilisé              | Boutons « Vomir » et « S’échapper » dans la barre d'actions                                                                                                                       |
| Meilleurs scores                  | Accueil, sous « Mes runs » ; la fenêtre de fin de run donne la place de la run                                                                                                    |
| Lancer la vague suivante          | Bandeau du haut : « Lancer la vague N » ; les flèches rouges montrent les côtés d’arrivée                                                                                         |
| Fiche d'un ouvrage ou d'un garde  | Clic dessus hors combat : PV, Solidité                                                                                                                                            |
| Reprendre une run                 | « Mes runs » : ligne marquée « Survie » (vague atteinte, ennemis vaincus), « Reprendre »                                                                                          |
| Fin de run                        | Fenêtre « … est tombé » ou « … a tenu ! » : nouvelle run ou accueil                                                                                                               |

### Ligne de vue, brouillard et discrétion (lot 8)

| Action                    | Commande                                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Voir ce que voit son pion | Automatique : l'écran montre ce que voit le personnage actif (hors combat : le personnage sélectionné)                                |
| Terrain déjà vu           | Affiché en grisé ; les ennemis n'y apparaissent pas                                                                                   |
| Ennemi masqué             | Pion à demi effacé (pénombre) : test nu DD 5 pour le viser                                                                            |
| Ennemi caché              | « ? » sur sa case (on l'entend) : cliquer dessus pour le viser, test nu DD 11                                                         |
| Ennemi non détecté        | Rien à l'écran ; « ? » dans la barre d'initiative, « Quelqu’un » dans le journal ; Frapper (mode) sur une case : coup au hasard       |
| Se cacher                 | Barre d'actions « Se cacher » (abri ou pénombre nécessaire)                                                                           |
| Être furtif               | Barre d'actions « Être furtif », puis clic sur une case à la moitié de sa Vitesse                                                     |
| Chercher                  | Barre d'actions « Chercher », puis clic sur une case en vue (15 ft autour)                                                            |
| Escalader                 | Barre d'actions « Escalader », puis clic sur une case en surbrillance (au-delà d'une palissade, d'un mur, d'une fenêtre, d'un rebord) |
| Commencer caché           | Hors combat, fiche (C) : activité « Éviter d’être remarqué »                                                                          |
| Lumière en combat         | Onglet « Sorts » : Lumière, puis clic sur une case (sur un allié : l'orbe le suit)                                                    |
| Lumière hors combat       | C : fiche du magicien → « Lancer Lumière sur soi »                                                                                    |
| Lanterne                  | Tenue en main, elle éclaire autour du porteur ; I : sac → « Ranger » ou « Prendre en main »                                           |

### Manœuvres (lot 9)

| Action                                   | Commande                                                                                                              |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Croc-en-jambe, Saisir, Pousser, Désarmer | Onglet « Manœuvres », puis la manœuvre, puis clic sur un ennemi au contact ; le survol donne les chances              |
| Feinter                                  | Même menu (Sora seulement : il faut être entraîné en Duperie)                                                         |
| Ramasser son arme                        | Après un Désarmer critique, l'arme est au sol (🗡) : se placer sur sa case ou à côté, bouton « Ramasser … » (1 action) |
| S'échapper                               | Empoigné ou entravé : bouton « S’échapper » (déjà présent)                                                            |

### Retarder et points d'héroïsme (lot 9)

| Action                  | Commande                                                                                                                                  |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Retarder                | Au début du tour, bouton « Retarder », puis clic sur la créature après laquelle jouer (carte ou barre d'initiative)                       |
| Points d'héroïsme       | ★ sur les cartes des héros et dans la fiche (C) ; 1 au départ, +1 par vague repoussée ou étape de quête franchie, 3 au plus               |
| Relancer un jet raté    | Fenêtre « Point d'héroïsme » après le jet : Oui (O) relance (on garde le second jet), Non (N) ; sans réponse : non                        |
| Ne plus être sollicité  | Fiche (C) : décocher « Proposer un point d'héroïsme après un jet raté »                                                                   |
| Rétablissement héroïque | Fenêtre quand un héros mourant le deviendrait davantage : tous ses points, il se stabilise à 0 PV (sans réponse : oui s'il allait mourir) |

### Armes (lot 9)

| Action                    | Commande                                                                                                                                             |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lancer une arme           | Dague, lance, gourdin en main : bouton « Lancer : … », puis clic sur la cible ; l'arme tombe près d'elle (🗡)                                         |
| Ramasser                  | Sur la case de l'arme ou juste à côté : bouton « Ramasser … » (1 action) ; sinon, récupérée en fin de combat                                         |
| Traits et groupe          | Fiche (C) : liste des attaques ; boutique de Brunehilde : nouvelles armes (lance, hache d'armes, cimeterre, fléau, marteau de guerre, pic, arc long) |
| Effet critique spécialisé | Infobulle d'une Frappe : « Sur un critique : … » quand le héros y a droit (niveau 5)                                                                 |

### Magie (lot 10)

| Action                  | Commande                                                                                                                                                                     |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tradition du lanceur    | Fiche (C) : « Sorts (arcanique / divine / occulte / primordiale) »                                                                                                           |
| Nouveaux sorts          | Onglet « Sorts » ; sur la carte, le survol d'une cible donne les chances ; un sort de contact peut viser le lanceur lui-même                                                 |
| Résistance aux énergies | Onglet « Sorts », le sort, puis « Résister : feu / froid / électricité / acide / son », puis clic sur l'allié (ou soi)                                                       |
| Sanctuaire              | Un ennemi qui veut attaquer la créature protégée fait d'abord un jet de Volonté ; un échec lui coûte l'action                                                                |
| Prêtre (Isaure)         | Prépare ses sorts dans toute la liste divine (fiche C, préparation hors combat)                                                                                              |
| Parchemins et baguettes | Survie : l'intendant vend les nouveaux sorts arcaniques (rangs 1 à 3) ; un parchemin d'une autre tradition est refusé                                                        |
| Invisibilité            | Onglet « Sorts », puis clic sur l'allié (ou soi) : il est à demi effacé ; une action hostile le rend visible                                                                 |
| Ténèbres                | Onglet « Sorts » (3 actions), puis clic sur une case à 120 ft : globe noir ; sans vision dans le noir, on n'y voit rien                                                      |
| Dissipation de la magie | Onglet « Sorts », puis clic sur un allié (effet hostile), un ennemi (son effet bénéfique, ou sa convocation) ou une zone                                                     |
| Contresort              | Don du magicien de survie : fenêtre quand un ennemi lance un sort préparé ; fiche (C) : « Contresort automatique »                                                           |
| Graver une rune         | Hors combat, sac (I) : glisser la rune sur l’arme ou sur l’armure ; la fiche (C) montre les runes                                                                            |
| Potions et élixirs      | Onglet « Objets » ou sac (I) ; invisibilité, vision dans le noir et antidote se boivent en combat                                                                            |
| Objets portés           | Ils agissent depuis le sac ; fiche (C) : « Objets portés » ; en combat, boutons « Activer le bracelet », « Toucher guérisseur », « Masque terrifiant » (une fois par combat) |
| Bracelets de déviation  | Fenêtre de réaction quand une flèche vous touche tout juste ; fiche (C) : « Bracelets de déviation automatiques »                                                            |
| Butin                   | Campagne : coffre d'Aldric et butin des gobelins ; survie : un consommable par vague dans le sac, et le coffre du chef (rune ou objet porté) après une élite                 |

### Cartes de survie

| Règle                      | Détail                                                                                                                                                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fiche d'une carte          | `packages/shared/src/maps/survivalMaps.ts` : zone défendue, cœur, gardes, pièges, ponts ; les vagues, l'intendant et l'IA la lisent                                                                                                                                       |
| Brume (hypothèse)          | Au-delà de 30 ft, tout est masqué                                                                                                                                                                                                                                         |
| En ruine (hypothèse)       | Un ouvrage sur trois manque au départ (jamais le cœur)                                                                                                                                                                                                                    |
| Construction (hypothèse)   | 12 pièces au départ, +4 par vague repoussée, 24 ouvrages au plus. Barricade 1, palissade 2, brasero 1, chausse-trappes 1 ; reprendre un ouvrage rend ses pièces. Pas à moins de 6 cases d'une arrivée, ni en fermant tout chemin vers le cœur ; réparé après chaque vague |
| Ravin (hypothèse)          | Repoussé dans le vide : Réflexes DD 20 pour se rattraper ; raté : chute de 60 ft, 30 dégâts, puis à terre sur la berge. Les créatures volantes ne tombent pas                                                                                                             |
| Couper un pont (hypothèse) | Interagir, 2 actions, à deux cases du pont ou moins, du côté défendu ; la case « Couper un pont » de la barre dit qui tombera ; jamais le dernier ; retendu après la vague                                                                                                |
| Sortie des défenseurs      | Après 20 rounds, les gardes ouvrent la porte et vont à l'ennemi : une vague ne peut plus s'éterniser (toutes les cartes, fortin compris)                                                                                                                                  |
| Simuler                    | `npm run sim -- --carte ponts --brume --ruine --seeds 1`                                                                                                                                                                                                                  |

### Héros (survie)

Huit héros prétirés (Vesper, Grisk, Ost, la Couturière, Décompte, Ismérie, Cendre, le Locataire), chacun avec un pouvoir hors règles et son prix. Vesper est ouverte dès le départ ; le boss de la vague 5 ouvre Grisk ; ensuite une victoire en ouvre un autre, et la dernière rend le magicien personnalisé.

| Élément                                                                              | Où                                                                               |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Fiches, textes, cartes, serments, ouverture                                          | `packages/shared/src/survival/heroes.ts`, `heroes2.ts`, `heroes3.ts`             |
| Pouvoirs en combat (retour, ombre, serments, Frappe de représailles)                 | `packages/shared/src/combat/heroPowers.ts`                                       |
| Fil de la Couturière, main de dés de Décompte (`d20For`)                             | `packages/shared/src/combat/heroPowers2.ts`                                      |
| Cœur porté par Cendre, âmes du Locataire                                             | `packages/shared/src/combat/heroPowers3.ts`                                      |
| Prédictions et lois d'Ismérie                                                        | `packages/shared/src/survival/omens.ts`, `laws.ts`                               |
| Ce que le héros a en cours pendant la vague                                          | `packages/client/src/ui/heroStrip.ts`                                            |
| Entre deux vagues (serment à choisir, réparation d'Ost, sorts à remplacer, question) | `packages/shared/src/survival/heroRun.ts`                                        |
| Trois événements par héros                                                           | `packages/shared/src/survival/heroEvents.ts`, `heroEvents2.ts`, `heroEvents3.ts` |
| Écran de choix                                                                       | `packages/client/src/ui/heroPick.ts`                                             |
| Ce qui est ouvert                                                                    | Navigateur (`ui/unlocks.ts`) et compte (`/api/heros`, table `hero_answers`)      |

Hypothèses : le harnois d'Ost ajoute toujours +3 aux Réflexes (Rempart ne vaut dans les règles que contre des dégâts) ; sa Frappe de représailles ne répond qu'aux Frappes, pas aux sorts ; les sorts d'école de Vesper ne s'oublient jamais ; la Frappe stratégique de Décompte vaut pour sa première Frappe du tour, sans l'action Concevoir un stratagème ; ses dés ne servent ni à l'initiative, ni aux tests nus, ni aux événements ; la Couturière n'a pas de familier ni de maléfice, et Ismérie n'a pas de malédiction d'oracle : leur pouvoir en tient lieu. Le cœur que porte Cendre reste dans l'état de la partie, sur une carte à part (`CARRIED_MAP`) : il garde ses PV mais n'est plus une cible, et sa Solidité ne compte plus. Les trois âmes du Locataire partagent les PV du corps (8 par niveau, armure légère) quelle que soit leur classe ; aux événements, il répond avec la meilleure des trois. Les portraits et figurines sont empruntés à d'autres personnages en attendant les leurs.

Mesures au fortin, joué par l'ordinateur (48 runs par case, danger moyen ; `--heros vesper|grisk|ost|couturiere|decompte|ismerie|cendre|locataire[:a|:b]`) : Vesper 2 %, Grisk 17 %, Ost 10 % de victoires en mode normal ; en Challenger, Grisk 0 % et Ost 2 %. La Couturière 10 %, Décompte 17 %, Ismérie 8 % en mode normal ; 0 % pour les trois en Challenger. Cendre 46 %, le Locataire 17 % en mode normal ; 0 % pour les deux en Challenger. Cendre est trop forte en mode normal, où le cœur se répare tout seul entre les vagues : laissé ainsi, ce mode doit être masqué. Les variantes et les autres cartes n'ont pas été mesurées.

### Menaces et pactes (survie, étape A)

Inventions du jeu, sans règle de Pathfinder ; données dans `packages/shared/src/survival/threats.ts`.

| Règle        | Détail                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Menaces      | 11 thèmes, selon le numéro de la vague ; trois thèmes différents proposés, jamais deux fois de suite le même                                                        |
| Danger       | Faible : 80 % du budget d'XP, pas de prime, moitié moins d'or. Moyen : 100 %, petite prime. Élevé : 130 %, grosse prime (80 po, deux recrues ou un objet permanent) |
| Vagues fixes | La 1re (éclaireurs gobelins) et la 10e (le chef de guerre)                                                                                                          |
| Pactes       | 11 malus, cumulables ; le gain grossit avec le malus ; on peut refuser les trois                                                                                    |
| Simuler      | `npm run sim -- --danger 3` ; `--pactes` accepte toujours le premier pacte                                                                                          |

### Mode Challenger

| Sujet       | Où                                                                                                                                                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Règles      | `packages/shared/src/survival/challenger.ts` (résumé en tête), `isChallenger` dans `relics.ts`                                                                                                                                             |
| Soins       | `heal` (`combat/core.ts`) ne laisse passer que `kind: 'potion'` pour un défenseur ; `careHpPerGold` (`shop.ts`)                                                                                                                            |
| Réparations | Intention `mendWork` : le cœur, 1 PV par pièce (bouton enfoncé : en continu) ; les ouvrages, 20 PV par pièce ; un ouvrage construit puis détruit se repaie en entier ; démonter un ouvrage abîmé rend moins de pièces                      |
| Rôles       | `shareRoles` (`survival/run.ts`) : moitié de briseurs (au cœur dès le round 1), moitié de chasseurs (le héros sous 60 % de ses PV, sinon le magicien) ; boss, tireurs et lanceurs de sorts chassent ; cœur : +25 % de PV (`HEART_TOUGHER`) |
| Boss        | +50 % de PV par renfort en vie ; première zone rouge annoncée dès le round 1, puis tous les trois rounds                                                                                                                                   |
| Renforts    | Arrivent au niveau 3 ; un niveau de plus se paie (intention `trainCompanion` : 30 po pour le 4, 40 po pour le 5…) ou se gagne (récompense « Entraînement »), jamais au-dessus du magicien                                                  |
| Se souvenir | Jet secret ; échec critique : une fausse faiblesse, démentie quand on l'essaie (`lore.wrong`)                                                                                                                                              |
| Écarté      | Isaure, gants du guérisseur, reliques Crâne affamé et Pierre de garde ; le défi du jour se joue en Challenger, palier 1                                                                                                                    |
| Classement  | `/api/scores?challenger=1` ; `hero.challenger` dans la table des scores                                                                                                                                                                    |
| Simuler     | `npm run sim -- --challenger`                                                                                                                                                                                                              |

### Rogue Riders (lots 1 à 8)

Mode à part, ouvert depuis l'accueil (ou `?route=midi`) : un convoi de wagons tiré par Grand-Mère, poursuivi par les Cavaliers du Zénith. Une partie suit trois cartes vers l'ouest, une par acte, sept étapes chacune, avec un boss au bout, en règles Challenger, avec un classement à part. Premier mode de l'accueil ; la survie reste en dessous. Essais : `?route=midi&etape=2` joue les trois poursuites du lot 2 d'affilée, sans carte, à partir de la deuxième. La partie reste dans le navigateur (`localStorage`, clé `jeuIso.route`).

| Fichier (`packages/shared/src/road/`) | Rôle                                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------- |
| `layout.ts`                           | Géométrie : wagons, chars, bandes, positions ; `roadIndex` compose la carte du moment |
| `vehicles.ts`                         | Déplacer un véhicule avec ce qu'il porte                                              |
| `pursuit.ts`                          | Les renforts, les manœuvres annoncées, l'arche, le pont, la fin                       |
| `drive.ts`, `board.ts`                | Les ordres à Grand-Mère et leur aperçu, les grappins, les effets pour ceux à bord     |
| `falls.ts`                            | Tomber, se rattraper, perdre un char ou un wagon                                      |
| `fuse.ts`                             | Les Mèches et leurs témoins                                                           |
| `setup.ts`                            | Équipage, offre de Monseigneur Midi, bilan                                            |
| `ai.ts`, `hop.ts`                     | Aborder, se jeter d'un bord à l'autre                                                 |

Lot 2 :

| Fichier                           | Rôle                                                                                     |
| --------------------------------- | ---------------------------------------------------------------------------------------- |
| `data/wagons.ts`                  | Les huit wagons : prix, PV, rôle, point faible, deux améliorations exclusives ; les vœux |
| `road/stages.ts`                  | Les trois poursuites : chars, arches, ponts, sermons, butin                              |
| `road/convoy.ts`                  | Ranger, atteler, améliorer, décrocher, piéger ; Forge, Citerne, Cage en combat           |
| `road/halt.ts`, `ui/haltPanel.ts` | La halte : achats, réparations, soins, recrues, pilotes, formation, vœux                 |
| `road/mood.ts`                    | L'humeur de Grand-Mère : têtue, nerveuse, affamée, tendre                                |

- **Convoi** : six wagons au plus. `road.slots` fixe au départ les places des chars à côté de chacun. Un wagon brisé (0 PV) perd son effet ; en queue, il se décroche au bout d'un round.
- **Décrocher** : 1 action à l'attelage ; ce wagon et tout ce qui suit restent derrière au début du round suivant, chars accrochés compris. Piégé (1 action et 1 braise de plus), il explose : 6d6 de feu aux chars qui le longent ou le suivent, Réflexes DD 18.
- **Monnaies** (depuis le lot B, plus bas) : l'or paie les gens, les soins, les armes et les cartes ; les pièces, les wagons, leurs améliorations et leurs réparations ; la braise, les étapes, le galop et la nourriture de Grand-Mère.
- **Humeurs** : têtue après deux ordres ratés de suite (refuse le dernier un round, Solidité +5) ; nerveuse après 8 PV perdus en un round (ordres DD +2, frein et galop doublés) ; affamée sans braise (tenir droit n'aide plus) ; tendre si on la nourrit à la halte (un ordre raté devient réussi).
- **Monseigneur Midi** se présente avant la deuxième poursuite. Payé, il laisse passer jusqu'à la halte suivante, sans butin, et revient demander deux wagons avant la troisième.

Lot 3 :

| Fichier                                 | Rôle                                                                   |
| --------------------------------------- | ---------------------------------------------------------------------- |
| `road/journey.ts`, `ui/journeyPanel.ts` | La carte : lieux, rumeurs, prix d'une étape, s'attarder                |
| `road/night.ts`                         | Le combat de nuit : le noir qui avance, les Éteints qui montent à bord |

- **Carte** (`road.trip`) : sept étapes, deux ou trois lieux chacune, tirés au départ. Depuis le lot C, un lieu ne montre que des indices (plus bas). Sans `trip` (`createRoadState(world, { stage })`), on retrouve l'enchaînement du lot 2, gardé pour les tests.
- **Prix d'une étape** : 1 braise (2 à partir de cinq wagons) et 1 cran d'avance ; changer de voie, 1 cran de plus ; chaque braise manquante, 1 cran. On part avec 9 crans et 4 braise.
- **S'attarder** : 1 cran pour rendre 10 PV à chacun (20 dans un abri), 15 PV à chaque wagon (30 avec la Forge), ou fouiller un os ou une épave (2 braise ou 3 pièces, deux fois).
- **Marchand** : seulement aux lieux marqués ; améliorer un wagon demande un marchand ou une Forge.
- **La nuit** (0 cran) : laisser le dernier wagon (3 crans), ou tenir 8 rounds (4 crans). Le noir est une zone de Ténèbres qui part de la queue et gagne 3 cases par round (4 si Grand-Mère est affamée ou emballée, 1 de plus tant qu'un Porteur de noir est debout) ; dedans, 1d6 de froid par round. Un galop lui reprend 5 cases ; louvoyer décroche deux Éteints.
- **Niveaux** : un tous les trois combats (depuis le lot 7 ; et au moins 4 à l'acte II, 5 à l'acte III), jusqu'à 6, pour le héros et ses recrues. Lanciers d'élite à partir du niveau 5, Cavaliers à partir du niveau 6.

Lot 4 :

| Fichier                              | Rôle                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------- |
| `data/scenes.ts`, `data/siteFoes.ts` | Les sept rencontres à l'arrêt : but, choix, vagues ; Compagnie, Ferrailleurs, Dételés |
| `road/ground.ts`                     | Le terrain autour du convoi garé, centré sur lui quelle que soit sa longueur          |
| `road/scene.ts`, `road/siteAi.ts`    | Déroulement, travail à la main, vols, sabotage, départ ; décisions des ennemis        |
| `ui/approachPanel.ts`                | Avant de se battre : ce qui se passe, les choix et leurs effets, les ouvrages         |

- **À l'arrêt** (`road.scene`) : `roadIndex` remplace le vide par du sol (hauteur 0) ; les wagons restent des planchers à 10 ft, avec un marchepied de chaque côté des wagons ouverts. Pas de rênes ni de décrochage. Tomber d'un wagon : 10 ft, 5 dégâts, à terre.
- **Cinq buts** : tenir (gué, veillée), travailler à la main (éboulis, treuil : Athlétisme DD 16, 2 actions), vaincre (essieu), ramener des gens (wagon couché), prendre et repartir (campement). `rollAway` fait repartir le convoi ; qui n'est pas à bord est perdu.
- **Métiers des ennemis** (`job`) : le Détrousseur prend 2 pièces et s'enfuit par le bord (abattu, il les rend) ; le Démonteur abîme un wagon (2d8 + 3) ; les gardes d'un campement attendent l'alerte.
- **Réputation** (`road.rep`, de −3 à 3 par faction) : fâchée, une faction vient avec un ou deux ennemis de plus ; amie, elle laisse passer.

Lot 5 :

| Fichier                                    | Rôle                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------ |
| `data/foot.ts`, `maps/footMaps.ts`         | Quatre petites cartes dessinées en lettres, cinq endroits chacune, leurs choix |
| `road/walk.ts`, `ui/walkPanel.ts`          | Descendre, tenter, se battre sur place, remonter                               |
| `data/passengers.ts`, `road/passengers.ts` | Huit passagers : un service, une condition, et ce qui les fait partir          |

- **À pied** (`road.walk`, étape `walk`) : toute l'équipe change de carte (`pied-…`), sauf les gardes et le pilote. Un endroit se tente à 10 ft, une seule fois ; certains prennent un cran. Après avoir changé une carte, lancer `npm run maps`.
- **Combats à pied** : les ennemis surgissent autour de l'endroit ; ils ne comptent pas pour la montée de niveau.
- **Passagers** : une place, deux avec un Dortoir. `gripe(ctx, raison)` fait descendre ceux dont on vient de rompre la condition.

Lot 6 :

| Fichier                                | Rôle                                                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `data/roadEvents.ts`                   | Les événements en chemin : sept histoires qui se suivent (`tale`, `flag`), et des rencontres isolées          |
| `road/encounters.ts`                   | Tirer un événement, tenter un choix, faire venir des alliés                                                   |
| `road/fx.ts`                           | Les effets, communs aux événements et aux endroits à pied : les appliquer (`applyFx`) et les dire (`fxLines`) |
| `ui/eventPanel.ts`, `ui/optionCard.ts` | La fenêtre d'événement, les pages « Factions » et « Journal » de la halte ; un choix, partout le même         |

- **Aventures** (`road.event`, étape `event`) : depuis le lot C, elles attendent sur place, dans certains lieux, et plus en chemin (plus bas). Jamais deux fois le même ; la suite d'une histoire commencée revient bien plus souvent (`weightOf`). `createRoadState(world, { calm: true })` les supprime, pour les tests.
- **Écrire un événement** : au moins deux choix, dont un toujours possible sans rien payer ; un choix à jet a toujours un `ko`. `needs` réserve un événement ou un choix à un drapeau, un passager, un wagon ou une réputation.
- **Factions** : cinq, avec les Éteints. Leurs effets sont écrits dans `FACTIONS` (`data/scenes.ts`) et appliqués là où ils jouent : prix (`wagonPrice`, `recruitFuel`, `repairHp`), nuit (`climbers`), poursuites (`road.extra`), offre de Midi, vols. Changer l'un demande de changer l'autre.
- **Alliés** (`aidFor`, `callAid`) : à +2, une faction envoie du monde dans un combat de danger 2 ou plus, une fois par acte, jamais contre les siens. Ils repartent ensuite (`helper`).

- **Véhicules** : des morceaux de carte posés sur du vide. `worldFor` recompose la carte `route` d'après `state.road.vehicles` ; tout le reste (déplacement, vue, abri, zones) fonctionne sans le savoir. Le convoi est fixe à l'écran, la route défile dessous (`packages/client/src/render/roadView.ts`).
- **Au début de chaque round** : les véhicules condamnés partent, puis l'arche, les manœuvres annoncées, le pont, les renforts, et l'annonce des manœuvres suivantes.
- **Pilote** : le Cocher, un allié (créature 2, 32 PV, Nature +8, sans arme à distance), ouvre chaque round. La partie s'arrête (`awaitsOrder`) tant que le joueur n'a pas choisi ce qu'il tente ; l'ordinateur joue le reste de son tour. S'il tombe, l'autre garde court aux rênes et attend des ordres à son tour, moins habile. Un héros au siège peut encore donner un ordre si le pilote a seulement tenu droit. Simulations : `pilotChoice` choisit.
- **Recruter un pilote** (`data/roadPilots.ts`) : avant le départ (`roadPilot`) ou à une halte, contre de la braise. Au départ, le Cocher est gratuit, et changer d'avis rend la braise.

| Pilote         | Braise | Talent                                                                   | Revers                          |
| -------------- | ------ | ------------------------------------------------------------------------ | ------------------------------- |
| Cocher aguerri | 2      | Nature +11, 45 PV, CA 18                                                 |                                 |
| Rixe           | 1      | Embardée : DD −4, 6d8 au lieu de 4d8                                     | Tenir droit : rien aux attaques |
| Vieux Sillon   | 1      | Tenir droit : +1 à la CA aussi ; pas d'emballement sur un échec critique | Galop et embardée : DD +4       |
| Murmure        | 1      | Frein et galop : DD −4, galop sans braise                                | 18 PV                           |
| Anguille       | 1      | Louvoyer : DD −4, sauts au DD 22 ; répéter un ordre ne coûte rien        | Freiner : DD +4                 |

- **Ordres** : jet de Nature DD 18 (Athlétisme ou Intimidation DD 20, choix du jeu), sauf pour tenir droit ; DD +5 pour le même ordre deux rounds de suite ; échec critique : Grand-Mère s'emballe. `orderForecast` donne l'aperçu affiché dans la fenêtre et sur la route.

| Ordre                  | Actions     | Effet jusqu'à la fin du round (inventions du jeu)                                                                                                                                      |
| ---------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tenir droit            | 1           | Sur le convoi : +1 aux attaques des nôtres, +2 aux Réflexes contre secousses, arche et explosions                                                                                      |
| Louvoyer               | 1           | Sauter entre un char et le convoi demande Acrobaties ou Athlétisme DD 18, sinon on se rattrape au bord ou on tombe (d'après Embarquer, GM Core p. 212, où le DD est la CA du véhicule) |
| Freiner                | 1           | Les chars libres filent d'une position vers l'avant, et font là ce qu'ils avaient annoncé                                                                                              |
| Lancer au galop        | 2, 1 braise | L'inverse, vers l'arrière ; −2 aux attaques de tous                                                                                                                                    |
| Embardée (nord ou sud) | 2           | 4d8 aux chars collés de ce côté, grappins arrachés, Réflexes pour tous ; −2 aux attaques de tous                                                                                       |

- **Personne aux rênes** pendant un round : Grand-Mère s'emballe, −4 aux attaques de tous (GM Core p. 212, véhicule sans conducteur). Aucun malus à l'allure normale (le livre dit −2, décision de Rémi).
- **Chute** : Réflexes DD 20 pour se retenir ; sinon un point d'héroïsme ramène un héros ou une recrue à l'arrière, à terre ; sinon il manque le reste du combat. Un garde est perdu, un ennemi éliminé.
- **Mèches** : elles s'allument en annonçant leur zone, sautent et explosent à leur tour suivant (3d6 de feu, 10 ft, Réflexes DD 18), seulement si l'un des leurs les voit à 60 ft, ni effrayé, ni aveuglé, ni ébloui (le Crieur : aussi loin qu'il voit). Sans témoin, elles hésitent et perdent leur tour.
- **Ennemis** : `data/roadFoes.ts`, d'après les tables de création de créatures (GM Core p. 112-126).
- **Pas encore là** : Cendre (elle porte son propre cœur), les images peintes (figurines empruntées et teintées).

Lot 7 :

| Fichier                                        | Rôle                                                                                       |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `road/acts.ts`                                 | Fin d'un acte : trophée, entracte, acte suivant, les fins                                  |
| `data/convoys.ts`, `road/foeConvoy.ts`         | Les convois ennemis (`car`) : modules, prise d'un fourgon, reddition, convoi perdu         |
| `road/memory.ts`                               | Ce dont Midi se souvient au Miroir, et ce que cela change                                  |
| `road/worn.ts`                                 | Affaibli : relever ceux qui sont tombés, les remettre d'aplomb                             |
| `data/roadHeroes.ts`                           | Le passé des dix héros sur la Route, leurs vingt événements, les trophées et les cinq fins |
| `survival/heroes4.ts`, `combat/heroPowers4.ts` | Tropiqueur et Treize                                                                       |

- **Actes** (`trip.act`, `ACTS` dans `road/journey.ts`) : Les Salines (boss : la Douane roulante), Le Miroir (Monseigneur Midi), Les Côtes (le convoi d'avant). Au Miroir, la troisième étape est toujours Midi. Le décor change de couleurs avec l'acte.
- **Convoi ennemi** : des fourgons attelés au sud, à la hauteur des nôtres. Chacun porte un module qui aide tout l'équipage. Plus un ennemi debout à bord et l'un des nôtres dessus : il est pris, et son module s'éteint. Le chef vaincu, les autres se rendent.
- **Convoi d'avant** : `ghostFrom(s)` résume une défaite (héros, recrues, wagons) ; le client la garde dans `localStorage` (`jeuIso.convoiPerdu`) et la passe à `createRoadState(world, { ghost })`. Sans défaite, c'est `LEGEND`, le convoi perdu de la Postillonne.
- **Fin d'acte** : boss vaincu, un trophée au choix ; seulement passé (le temps, ou Midi payé), pas de trophée. Puis l'entracte : tout le monde retrouve ses PV, 30 PV par wagon, 35 à Grand-Mère, un marchand, 9 crans.
- **Affaibli** (`worn`) : tomber à 0 PV ne supprime plus un Rider, il perd un cinquième de ses PV maximum, trois fois au plus, et −1 à tout par chute, sans limite (voir « Demandes du 28/12/2026 (12 h 49) »). Seule la défaite du boss de l'acte l'efface. Un garde meurt toujours pour de bon.
- **Tropiqueur** (Sourdine jusqu'au 31/12/2026) : l'intention `ignite`. **Garance** : `horn` (`survival/heroes5.ts`, `combat/heroPowers5.ts`). **Treize** : un ordre à Grand-Mère en plus du pilote, pour 1 action (`drive`, voir `wordCost`), et la moitié des blessures de la bête (`shareWithTreize`). **Cendre** porte un éclat (`survival.emberId`) distinct de Grand-Mère.

Lot 8 :

| Fichier                             | Rôle                                                                          |
| ----------------------------------- | ----------------------------------------------------------------------------- |
| `road/guns.ts`, `ui/placePanel.ts`  | Chacun se place avant l'abordage ; les chars à mangonneau pendant le combat   |
| `road/gear.ts`                      | Tremplin et harpon à filin, montés sur un wagon                               |
| `road/buggy.ts`                     | La Guêpe, votre char : la lâcher, la conduire, percuter, la hisser            |
| `data/beasts.ts`, `road/beasts.ts`  | Trois créatures à libérer, une par acte, puis à appeler une fois par combat   |
| `data/elites.ts`                    | Quatre capitaines d'élite, marqués d'une couronne sur la carte, et leur prise |
| `data/degrees.ts`                   | Cinq degrés : la règle, le chapitre, ce que dit Midi                          |
| `data/starts.ts`, `ui/roadStart.ts` | Cinq convois de départ, et le choix du degré avant la partie                  |
| `road/score.ts`                     | Le résultat envoyé au classement, ses bornes, et comment on compare           |
| `server/migrations/005_route.sql`   | Table `jeu_iso.road_scores` ; routes `GET` et `POST /api/route`               |

- **Salve** (`road.step === 'salvo'`) : seulement dans une partie avec carte, et si quelqu'un a de quoi tirer. Chaque baliste tire une fois (conducteur, pont, caisse, mangonneau), puis les mangonneaux encore en état répondent là où ils l'ont annoncé. `createRoadState(world, { calm: true })` la supprime aussi, pour les tests.
- **Mangonneau** : annonce sa zone de 3 cases sur 3 au début d'un round, tire au suivant, puis recharge un round. 3d6 de feu, Réflexes DD 18 (4d6 et DD 20 à partir du niveau 5), et autant au wagon. Sans servant, il ne tire pas.
- **Tremplin** (2 pièces) et **harpon** (3 pièces) : un équipement par wagon, chez un marchand ou avec une Forge.
- **Guêpe** (5 pièces, 40 PV, trois places) : `road.buggy` à la halte, un véhicule `guepe` en combat. Le conducteur paie ses manœuvres en actions, avec sa meilleure compétence entre Acrobaties, Athlétisme et Nature. `chariotsOf` l'exclut : c'est un des nôtres (`onOurs`).
- **Racket** : à un lieu Marchand, Intimidation DD 20. Il ne vend plus rien ensuite, et les wagons coûtent plus cher ailleurs.
- **Degrés** : chaque règle s'ajoute aux précédentes. Finir une Route au degré N ouvre le degré N + 1. Côté client, `ui/unlocks.ts` garde ce qui est ouvert (`jeuIso.heros`) et le complète avec les résultats du serveur.
- **Classement** : une Route menée au bout d'abord, au degré le plus haut, puis le plus loin, puis les chars détruits. Une graine ne compte qu'une fois par joueur.

### Carte de route (survie)

Données et règles pures : `packages/shared/src/survival/region.ts` ; sorties : `outing.ts` ; effets des lieux : `places.ts` ; fenêtre : `packages/client/src/ui/regionPanel.ts` ; fond : `tools/assets/region.py`. Inventé pour le jeu, d'après l'exploration de Renowned Explorers.

| Règle      | Détail                                                                                                                                                                  |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Région     | 30 lieux en trois cercles et trois contrées de 10 ; une neuve toutes les 10 vagues (provisions et clés gardées)                                                         |
| Sortie     | Obligatoire avant chaque vague, à partir de la 2e ; un lieu, et un second si l'on a de quoi ; le dernier visité décide de la vague                                      |
| Provisions | 2 au départ, +1 par vague, 6 au plus ; premier pas gratuit, puis 1 par lieu déjà visité ou brûlé traversé ; second lieu : 2 par pas ; il reste toujours une destination |
| Brume      | Vu : les voisins des lieux visités ; rumeur, toujours vraie : leurs voisins ; fragments et incendies se voient de loin                                                  |
| Incendies  | Annoncés une vague à l'avance ; 1 lieu à la fin des vagues 2 à 4, 2 ensuite ; un fragment n'est menacé qu'à partir de la 6e                                             |
| Boss       | Celui de la contrée du dernier lieu visité                                                                                                                              |
| Pactes     | Aux autels seulement (un par contrée), avec le droit de refuser                                                                                                         |
| Trésor     | Un fragment par contrée ; les trois donnent l'un des six trésors légendaires, hors du maximum de reliques                                                               |
| Challenger | Pas de danger faible, pas de vrai repos au campement                                                                                                                    |

### Événements et reliques (survie, étape B)

Données : `packages/shared/src/survival/events.ts`, `events2.ts`, `scars.ts` et `relics.ts`. Inventions du jeu, sauf les DD (GM Core) et les états (Player Core). Le principe des événements vient de Renowned Explorers.

| Règle          | Détail                                                                                                                                                                                                                                                                                                                                                                      |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Événements     | Après les vagues 1, 3, 5, 7 et 9 ; jamais deux fois le même tant qu'il en reste ; le dernier choix est toujours gratuit et sans jet, mais il peut laisser une trace                                                                                                                                                                                                         |
| Jets           | Compétence, sauvegarde ou Perception d'un héros au choix (le magicien ou un renfort en vie) contre le DD du niveau du magicien : 18, 19, 20 aux niveaux 3, 4, 5 ; −2 (facile), +2 (difficile) ou +5 ; compétence non entraînée : l'attribut seul ; raté, celui qui a tenté peut dépenser 1 point d'héroïsme pour relancer, et le second jet compte, même pire (Player Core) |
| Degrés         | Un critique (10 de plus ou de moins, 20 ou 1 naturel) n'est distingué que si le choix a un dénouement à part ; la roue ne montre que les dénouements qui existent                                                                                                                                                                                                           |
| Conséquences   | Immédiates (or, pièces, garde, relique…), pour la prochaine vague, ou traces de plusieurs vagues                                                                                                                                                                                                                                                                            |
| Traces         | 15 séquelles et 8 élans (`scars.ts`), 3 vagues (1 pour « Épuisé »), sur le héros qui a tenté (le magicien sans jet) ou sur la défense ; reprises au début de chaque vague ; la même repart pour 3 vagues. Une séquelle se soigne entre deux vagues (15 à 35 po, ou 4 à 6 pièces) ; celles d'un héros non au palier où l'infirmerie est fermée                               |
| Suites         | `next` : l'événement annoncé passe avant le hasard, à la prochaine sortie                                                                                                                                                                                                                                                                                                   |
| Reliques       | 4 au plus ; une fois sur deux, la prime d'une menace de danger élevé ou le gain d'un pacte lourd ; certains événements ; au maximum, 80 po à la place                                                                                                                                                                                                                       |
| PV temporaires | Ne se cumulent pas : on garde les plus nombreux (Player Core)                                                                                                                                                                                                                                                                                                               |

### Boss (survie, étape C)

Données : `packages/shared/src/data/bosses.ts` ; règles : `packages/shared/src/combat/bosses.ts`. Profils dérivés du Monster Core et ajustés à la main (créations du jeu) ; réglage provisoire.

| Règle     | Détail                                                                                                                                                                                                                        |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vague 5   | Grotgar, roi gobelin ; la Mère des toiles ; le Fossoyeur                                                                                                                                                                      |
| Vague 10  | Le chef de guerre ; Karnoth, gargouille ancienne ; Vashara, l'archimage d'os                                                                                                                                                  |
| Zone      | Rayon de 10 ft sur le groupe le plus serré, annoncée aux rounds 2, 5, 8…, frappée au début du round suivant ; Réflexes, sauvegarde de base ; ne touche ni le cœur, ni les ouvrages, ni les ennemis ; annulée si le boss tombe |
| Phase     | Une seule fois, sous la moitié des PV, avant le tour suivant                                                                                                                                                                  |
| Fossoyeur | Pas de zone ; un round sur deux, il relève un ennemi tombé à la moitié de ses PV, une fois chacun                                                                                                                             |
| Gardes    | Menés par l'ordinateur, ils sortent de la zone avec leur dernière action                                                                                                                                                      |
| Relique   | Boss de la vague 5 : une relique à choisir parmi trois ; aussi une prime de danger moyen sur cinq                                                                                                                             |

### Engins de siège (survie, étape D)

Règles : `packages/shared/src/combat/siege.ts`. Chiffres simplifiés pour une seule case : hypothèses du jeu.

| Engin     | Détail                                                                                                                                                                                                                                                                                |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quand     | Dès la vague 3, pour les ennemis organisés (gobelins, kobolds, squelettes, orques) : 25 %, 50 % ou 70 % des menaces selon le danger, deux engins parfois au danger élevé ; annoncés dans l'Intendance ; ils remplacent une partie des ennemis. Le chef de guerre a toujours un bélier |
| Bélier    | 45 PV, Solidité 5, 20 ft ; une charge par tour contre une porte, une palissade ou une barricade (+12, 2d10 + 10) ; ignore les défenseurs et le cœur                                                                                                                                   |
| Échelles  | Deux par vague, s'il y a une palissade ; dresser : 1 action ; monter : sans jet ; renverser : Interagir, 1 action, et qui grimpe tombe                                                                                                                                                |
| Catapulte | 40 PV, immobile, jamais dans la crypte ; zone rouge aux rounds pairs, rocher au round suivant : 3d6, Réflexes DD 18, ennemis compris, double contre les ouvrages ; sans effet sur le cœur ni sous un toit                                                                             |
| Abandon   | Plus aucun ennemi pour les servir : les engins sont abandonnés, la vague est repoussée                                                                                                                                                                                                |
| Baliste   | 5 pièces, deux au plus, au sol ou sur un toit ; tir : 2 actions, 120 ft, 8 + niveau du servant, 3d8 + 4 perforants, critique doublé et cible repoussée de 10 ft ; recharger : 1 action ; un garde proche vient la servir                                                              |

### Niveaux 6 à 10

| Sujet    | Où                                                                                                                                                                                                                                                 |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Montées  | `LEVEL_UPS` (`survival/shop.ts`) : vagues 12, 15, 18, 21, 24. Le cœur gagne 60 PV à chaque niveau après le 5e (invention, `HEART_PER_LEVEL`)                                                                                                       |
| Magicien | Emplacements 3 par rang (2 au rang nouveau) plus le programme ; expert en sorts au 7, en Vigueur au 9 ; Intelligence +5 au 10. Dons : magicien aux niveaux pairs, général au 7, ascendance au 9 (Player Core)                                      |
| Renforts | `levels` de `data/pregens.ts`, fixés : maîtrises, spécialisation martiale, sauvegardes où une réussite devient critique, Résistance furieuse (Bram 9), Avantage du terrain (Lyra 9), Frappe débilitante (Sora 9 : toujours affaiblie)              |
| Ennemis  | `data/giants.ts`, Monster Core (géant des collines : ancien Bestiary). Une seule case, allonge de 5 ft. Troll : régénération 20 coupée un tour par le feu ou l'électricité ; tombé à 0 PV sans cela, il reste une fois à 1 PV, à terre (hypothèse) |
| Boss     | 15 : Morgash (chef ogre), Skarn (wyverne) ; 20 : Vorgul (seigneur troll), Hrimgar (jarl du givre) ; 25 : Surtha (géante de feu) ; ensuite, un de ceux des vagues 20 et 25                                                                          |
| Simuler  | `npm run sim -- --sansfin` ; `--depuis 17` part après la 17e vague. L'ordinateur, qui joue mal ses renforts, perd vers la vague 15 en partant de la 11e ; `VOIR=1` écrit chaque round                                                              |
| Images   | Peintes avec Gemini (29/12/2026)                                                                                                                                                                                                                   |

### Sorts de rangs 2 à 5 (24/12/2026)

| Sujet        | Où                                                                                                                                                                                                                                                                |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rang 2       | Brume (tout y est masqué, dans les deux sens), Flamme flottante, Poigne acide, Toile                                                                                                                                                                              |
| Rang 3       | Mur d'épines, Lien terrestre (seulement contre qui vole), Paralysie                                                                                                                                                                                               |
| Rang 4       | Mur de feu, Tempête d'armes, Confusion, Vol, Translocation, Résilience de la montagne                                                                                                                                                                             |
| Rang 5       | Mur de pierre, Blizzard hurlant (2 actions : cône ; 3 : explosion à 500 ft), Nuage toxique, Pointe d'empalement, Invocation d'esprits                                                                                                                             |
| Moteur       | `combat/spells24.ts` (effets), `combat/zones.ts` (zones qui durent : entrée, début et fin de tour, Maintenir), `spellForm` de `data/spells.ts` (sorts qui changent de forme selon les actions)                                                                    |
| Murs         | 60 ft (12 cases), en travers de la visée ; touche R pour le tourner. Un mur de feu ou d'épines blesse une fois par déplacement, et au début du tour. Le Mur de pierre pose un ouvrage par case (50 PV, Solidité 14) et disparaît à la fin de la vague (hypothèse) |
| Maintenir    | Flamme flottante et Invocation d'esprits glissent vers l'ennemi le plus proche (hypothèse : la règle laisse choisir la case)                                                                                                                                      |
| Absents      | Bannissement : aucun ennemi ne vient d'un autre plan. Invocation d'esprits le remplace                                                                                                                                                                            |
| Convocations | Huit créatures de plus (niveaux 2 à 5) dans `data/bestiary.ts` ; le menu montre les neuf plus fortes. Le grizzly vient de l'ancien Bestiary                                                                                                                       |
| Guérison     | S'intensifie maintenant avec le rang (1d8 et +8 par rang, Player Core) : elle restait à un seul dé                                                                                                                                                                |
| Images       | Peintes avec Gemini (29/12/2026), sauf le décor de `decor_provisoire.py`                                                                                                                                                                                          |

### Dons ajoutés (24/12/2026)

| Qui             | Dons                                                                                                                                                                                                                                                                                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Magicien        | Frappes ensorcelées (4), Arrivée explosive (6, action libre), Sort d'école avancé (8), Conservation du lien (8), Increvable (don général : mort à mourant 5)                                                                                                                                                                                   |
| Écoles          | Sort avancé, 2e point de focalisation : bataille, Absorption d'énergie (réaction : 15, puis 20 au niveau 9) ; frontières, Spirale d'horreurs (à maintenir) ; formes changeantes, Forme changeante (+20 ft, griffes ou vision dans le noir)                                                                                                     |
| Renforts, fixés | Kael 8 : Blocage rapide ; Lyra 8 : Combat à l'aveugle ; Bram 6 : Tranchant ; Sora 6 et 8 : En bande, Coup de poignard opportun ; Isaure 6 : Guérison partagée ; Elio 6 et 10 : Chant funeste, Incantation accélérée ; Ysolde 10 : Incantation accélérée                                                                                        |
| Où              | `combat/feats24.ts` ; dons du magicien dans `FEATS` (`survival/hero.ts`), renforts dans `levels` (`data/pregens.ts`)                                                                                                                                                                                                                           |
| Hypothèses      | Frappes ensorcelées s'activent seules après le premier sort du tour. Guérison partagée va au plus atteint à portée. Une aura de peur effraie au lancement, puis au début du tour de l'ennemi. Forme changeante : pas d'odorat ni de Vitesse d'escalade. Isaure reçoit au niveau 6 un don de niveau 2, pour ne rien changer à la partie normale |

### Mode sans fin, défi du jour, difficulté (survie, étape E)

| Règle              | Détail                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deuxième moitié    | Après la 10e vague, on peut continuer : la victoire reste acquise. Vagues 11 à 20 : 7 % de budget (cumulés) et 3 PV temporaires de plus par vague, boss aux vagues 15 et 20 ; la 20e repoussée est un triomphe. Ensuite, mode sans fin : 10 % par vague. Voir « Test joueur 2 »                                                                                                 |
| Défi du jour       | `packages/shared/src/survival/daily.ts` : carte, réglages et pacte tirés de la date (heure de Paris) ; mêmes menaces, boss, événements et ennemis pour tous ; les jets de combat diffèrent. Essais illimités, le meilleur de chaque joueur au classement du jour (`/api/scores?defi=1`) ; les runs comptent aussi au tableau général. Essai hors ligne : `?survie=essai&defi=1` |
| 20 parties au plus | Au-delà, la plus ancienne run de survie perdue est supprimée ; son score reste                                                                                                                                                                                                                                                                                                  |
| Difficulté         | `pressure` de chaque carte (`survivalMaps.ts`) multiplie le budget d'XP : rien à la 1re vague, tout à partir de la 7e. Réglé pour 4 à 8 % de victoires de l'ordinateur en danger moyen ; remesuré le 23/12/2026 avec la moitié des PV rendue : fortin 7 % (240 runs), village 5 % (144), ponts 5 % (120), crypte 6 % (144)                                                      |
| Combats sans fin   | Une créature assommée s'enjambe ; après 20 rounds, chacun marche vers l'adversaire le plus proche ; après 30 rounds (survie), portes, palissades et barricades perdent 10 PV par round                                                                                                                                                                                          |
| Simuler            | `npm run sim -- --carte ponts --seeds 14` ; `--pression 1.8` essaie un autre réglage                                                                                                                                                                                                                                                                                            |

### Renforts du mode survie, barde et ensorceleur (lot 11)

| Action                       | Commande                                                                                                                                                                                                                                                              |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engager un renfort           | Intendance, « Boutique », rubrique Renforts : Kael, Lyra, Bram, Sora, Isaure, Elio (barde), Ysolde (ensorceleuse), Maëlys (archère), Torvald (lanceur), Aldis (championne), Aubin (moine), Orme (druide), Zélie (alchimiste), Valère (bretteur), 80 po ; deux au plus |
| Renfort en récompense        | Après les vagues 5 et 8, la récompense « Renfort » propose un de ces personnages (sinon des gardes)                                                                                                                                                                   |
| Jouer un renfort             | Comme un héros : clic sur son pion ou son portrait ; il agit à son tour d'initiative                                                                                                                                                                                  |
| Sorts spontanés              | Onglet « Sorts » : le rang se choisit dans le petit menu ; la fiche (C) montre les emplacements libres par rang et le répertoire (★ = sort emblématique)                                                                                                              |
| Hymne de courage (Elio)      | « Hymne de courage ◆ » : +1 aux attaques, aux dégâts et contre la terreur des alliés à 60 ft ; « … · persistante » : Composition persistante                                                                                                                          |
| Contre-représentation (Elio) | Fenêtre de réaction quand un allié à 60 ft résiste à un effet auditif ou visuel ; fiche (C) : « Contre-représentation automatique »                                                                                                                                   |
| Volée de griffes (Ysolde)    | Onglet « Sorts », « Volée de griffes ◆◆ », clic sur deux ennemis à 10 ft l'un de l'autre (ou deux fois le même)                                                                                                                                                       |

### Sauvegardes (lot 6)

| Action                       | Commande                                                                                 |
| ---------------------------- | ---------------------------------------------------------------------------------------- |
| Nouvelle partie solo         | Accueil : « Partie solo » (compte nécessaire) ; « Essai sans sauvegarde » reste possible |
| Reprendre une partie solo    | « Mes parties » : ligne marquée « Solo », bouton « Reprendre » (ou son lien)             |
| Sauvegarde courante          | Automatique : solo 1,5 s après chaque changement ; en ligne sur le serveur               |
| Créer un point de sauvegarde | Bouton « Sauvegardes » (en bas à gauche), un nom, « Créer un point »                     |
| Revenir à un point           | « Recharger » puis confirmer : toute la partie revient à ce moment (tous les joueurs)    |
| Supprimer un point           | « Supprimer » puis confirmer                                                             |

Une partie accueille 6 joueurs au plus. Chacun ne sélectionne et ne fait agir que ses héros et les héros libres ; pendant le tour d'un héros pris par un autre, la barre affiche « Tour de Kael — joué par Alice ». La sélection est propre à chaque joueur. Les messages en bleu disent ce que font les autres (« Alice prend Lyra », « Bob déclenche le combat ! »). Si la connexion coupe, le jeu se reconnecte seul et le serveur garde la place du joueur pendant une minute.

Après le test joueur du 27 décembre 2026, lot A :

| Fichier                                     | Rôle                                                                                    |
| ------------------------------------------- | --------------------------------------------------------------------------------------- |
| `road/fate.ts`                              | Jets hors combat : la roue, et la relance contre un point d'héroïsme (`roadFate`)       |
| `client/src/ui/fatePanel.ts`                | La roue sur la Route, devant toutes les autres fenêtres                                 |
| `client/src/ui/pause.ts`                    | Menu ou roue ouverts : aucune touche ne passe, et la partie attend                      |
| `client/src/ui/letters.ts`, `ui/refusal.ts` | G, B, X, H pour les actions de la Route ; la raison d'un clic refusé, près de la souris |
| `client/src/ui/roadHelp.ts`                 | L'aide de la Route, en six dessins                                                      |

- **Un jet hors combat** passe toujours par `castFate(ctx, qui, compétence, DD, titre, reprise)`. Il rend le jet, ou `null` s'il est raté et qu'un point d'héroïsme peut le relancer ; la suite est alors dans `road.fate.then`, que `fateIntent` (road/setup.ts) reprend. `road.thrown` dit à l'écran quel jet montrer.
- **Ordres** : `road.given` garde tous ceux du round et du précédent. Freiner et galoper comptent pour le même tour (`isRepeat`).
- **Les dialogues des haltes** ont été retirés ; ils se retrouvent dans l'historique, au commit `58d27bc` (`data/voices.ts`, `road/voices.ts`, `DEGREE_VOICES`).
- **Équipages** : `WorldScene.gliding` retient les pions pendant qu'un char glisse ; la suite de la file attend la fin de la glissade.
- Tests : `rogueRoad9.test.ts`.

Après le test joueur, lot B : l'or, les récompenses, les cartes, les objets.

| Fichier                                          | Rôle                                                                                    |
| ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `data/roadCards.ts`                              | Trente cartes : famille, rareté, marques (chute, feu, ordre, baliste)                   |
| `data/roadFinds.ts`                              | Douze objets uniques, pris aux élites et aux boss                                       |
| `road/prizes.ts`                                 | L'or, le tirage des cartes et des objets, la récompense parmi trois, l'étal du marchand |
| `road/owned.ts`                                  | `hasCard`, `hasFind` : lus là où l'effet agit                                           |
| `client/src/ui/prizePanel.ts`, `ui/roadGoods.ts` | La fenêtre des trois récompenses ; images et fiches                                     |
| `client/src/ui/lastCrew.ts`                      | « Repartir avec les mêmes »                                                             |

- **Trois monnaies** : `s.money` (pièces d'or, en cuivre), `survival.works.points` (pièces), `road.fuel` (braise). `moveGold(ctx, po)` gagne ou dépense de l'or ; `asked` applique le tampon de la Douane et la réputation de bandit.
- **Récompense** : `offerPrize` remplit `road.prize` après un combat gagné. Tant qu'elle attend, toute intention de la Route est refusée, sauf `roadPrize`.
- **Marchand** : `stockShop` tire trois cartes et une douzaine d'articles du catalogue de la survie (`SHOP`), limités par l'acte (`TIER`) et à ce qui sert à quelqu'un.
- **Ajouter une carte** : une ligne dans `ROAD_CARDS`, son identifiant dans `RoadCardId`, une icône dans `ui/roadGoods.ts`, puis `hasCard(s, 'id')` là où elle agit.
- **Effets d'un choix** (`FootFx`) : `gold`, `card` (rareté au moins égale), `thing` (un objet ou une arme), `find` (un objet unique), en plus des anciens.
- Tests : `rogueRoad10.test.ts`.

Après le test joueur, lot C : la carte à indices et les aventures pas à pas.

| Fichier                                        | Rôle                                                                                                |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `data/lands.ts`                                | Huit paysages, onze indices, les traces, la phrase de chaque lieu                                   |
| `road/signs.ts`                                | Ce que l'on sait d'un lieu (`foresee`), toujours vrai depuis le 01/01/2027, et son nom (`trueName`) |
| `data/adventures/{tales,singles,heroes}.ts`    | Les 70 aventures : paysages, image, arrivée, approche, suite                                        |
| `road/encounters.ts`                           | Le déroulement : `momentOf` (ce que l'on lit et peut faire), `stepOn`, `momentDc`                   |
| `client/src/ui/eventPanel.ts`, `ui/landArt.ts` | Factions et journal ; huit paysages et vingt sujets peints (`images/paysages`, `images/sujets`)     |

- **Une aventure** : `beats` (une ligne par clic), `before` (comment s'y prendre), le cœur (`text` et `options` de `data/roadEvents.ts`, plus `more`), puis `after`, seulement depuis les choix de `from` (`id`, `id+` réussi, `id-` raté, `*`). Huit clics au plus.
- **Effets propres aux aventures** : `ease` change le DD du cœur, `mark` ouvre un choix de `more` par `needs.mark` ; `cost.lead` se paie en crans.
- **Avant un choix**, l'écran donne les chances et le prix exacts ; gains et risques passent par `hintsOf`, sans chiffre. Trophées, prises d'élite et fins gardent leurs effets exacts.
- **Signes** : deux ou trois par lieu, toujours vrais, et le danger exact (`truthOf`). Plus de faux indice ni de jet pour observer l'horizon depuis le 01/01/2027. Rien n'est chiffré avant d'y être.
- **Écrire une aventure** : l'événement dans `data/roadEvents.ts`, son approche dans `data/adventures`, au moins un paysage. `rogueRoad11.test.ts` vérifie le reste.

Après le test joueur, lot D : la mise en scène.

- **Tout se clique sur la route** (`ui/worldTags.ts`) : une couche HTML suit la caméra et porte des étiquettes posées sur le décor. Elle sert au placement (`ui/placePanel.ts`), à la Guêpe et aux ordres de Treize (`ui/waspPanel.ts`, `steerChoices`), aux lieux à pied (`ui/walkPanel.ts`) et aux wagons à la halte (`haltTags`).
- **Ce qui se passe se voit** : `salvoShot` et `potShot` (le trait et le pot volent avant leurs dégâts), `roadSight` (l'arche et le pont arrivent), `vehicleLost.wreck` (une épave, au ralenti), `fell.away` (enfui ou emporté, et non tombé). Dessins dans `render/roadShow.ts` ; la caméra y va puis revient (`goSee`, `lookBack` dans `WorldScene`).
- **Rideaux** (`ui/curtain.ts`) : la phrase d'un chef avant le combat (`speech`), « Passés ! » après (`road.won`, écrit par `road/won.ts`), la fin et le début d'un acte. Entrée ou un clic les ferme.
- **À pied** : dix endroits par carte (`data/foot.ts` et `data/footMore.ts`), cinq places tirées à la descente (`walk.places`). On ne voit que ce que l'on a repéré à 30 ft (`walk.found`) ; il reste toujours un passager possible.
- **Halte** : quatre onglets, le lieu, le convoi, l'équipe, le journal.
- **Couleurs** : sur la Route, chaque recrue reçoit une couleur loin de celle du héros (`colorCrew` dans `config.ts`), en cadre de son portrait partout.
- **Mots** : les héros, les sorts et les objets viennent de la survie. `ui/words.ts` remplace « vague » et « cœur » par les mots de la Route, dans les panneaux (`h`) comme sur la carte (`setText`). Ailleurs, rien ne change.
- Tests : `rogueRoad12.test.ts`.

Retours de Rémi du 28/12/2026.

- **Grand-Mère à la place du cœur** : la cible (`survival.heartId`) est la bête elle-même, dessinée par `render/roadView.ts` ; `characterView.ts` n'ajoute que sa barre de PV et sa zone de clic. Il n'y a plus de cristal. L'éclat que porte Cendre reste à elle.
- **Le pilote la chevauche** (`mountPilot`) : il a sa propre carte, `BEASTBACK`, copie de la route. Il joue son tour, mais aucune règle ne l'atteint, puisque tout filtre sur la carte. Son endurance compte dans celle de Grand-Mère (`pilotHide`, `road.hide`).
- **Engins** (`combat/siege.ts`, `combat/flamer.ts`) : un tir par engin et par round (`firedRound`), aussi en survie. Le lance-flammes est un équipement de wagon (4 pièces) : cône de 25 ft, 3d6 ou 4d6 de feu, Réflexes DD 18 ou 20, comme les pots ennemis.
- **Bond** (`leapTargets`) : toute case à portée, en biais compris, et plus seulement les huit directions.
- **Armes de base** (`BASIC_ARMS` dans `road/prizes.ts`) : chez tout marchand, ou faites à la halte pour 2 pièces (1 avec une Forge, qu'il faut pour les arcs composites). Lyra, Treize, Bram, Tropiqueur et Valère partent avec un arc court composite.
- **Entrée en combat** (`ui/assault.ts`, `openFight` dans `WorldScene`) : au placement (événement `inSight`), à l'arrivée d'une vague, ou au premier round. La musique de combat commence là.
- **Douane** : Pavois à 17 de CA au lieu de 19, un de moins à bord, 10 rounds au lieu de 11, renfort au round 8 et moins fourni.
- Tests : `rogueRoad13.test.ts`.

### Demandes du 28/12/2026 (10 h 55), étape 1 : réglages

- **Engins** : tirer à la baliste ou au lance-flammes coûte 1 action ; recharger en demande 3 (`RELOAD_ACTIONS`, `winding`), à plusieurs ou sur plusieurs tours. « Treuil à cliquet » ramène la recharge à 1. Vaut aussi en survie.
- **Parchemins puissants** (`MIGHTY_SCROLLS`) : boule de feu et convocations de rang 3 à 5. Chez le marchand, un ou deux rangs au-dessus de l'équipe ; parmi les récompenses, un rang. Un parchemin se lance au rang qui y est écrit, sans limite de niveau (Player Core) : il suffit que le sort soit dans la liste du lanceur.
- **Baguettes** : seulement des convocations et des sorts de dégâts. Terreur, Arme runique, Flou, Rapidité, Lenteur, Vol et Mur de pierre ont disparu ; Convocation d'animal (rang 4), de mort-vivant (rang 3) et Éclair les remplacent.
- **À l'arrêt** (`road/scene.ts`) : tous les ennemis sont des chasseurs. Voleurs et casseurs de wagons gardent leur tâche.
- Tests : `rogueRoad14.test.ts`.

### Demandes du 28/12/2026 (10 h 55), étape 2 : le convoi

- **Départ** (`data/starts.ts`, `ui/roadStart.ts`) : on choisit trois wagons parmi les cinq communs (Plateau, Dortoir, Tour, Serre, Citerne). Les cinq convois tout faits du lot 8 ont disparu. L'écran « Avant de partir » a un atelier : 8 pièces à dépenser en améliorations, armes de wagon, barbelés et ouvrages (`PACKING` dans `road/halt.ts`).
- **Raretés** (`WagonDef.rarity`) : Forge, Chapelle noire et Bélier sont peu communs, Cage et Catapulte sont rares. On ne part jamais avec ; un marchand propose un commun quatre fois plus souvent qu'un rare.
- **Déblocages** (`UNLOCKS`) : la Cage après la Douane, la Chapelle noire après Midi, la Guêpe à acheter dès le départ après une Route finie. Le navigateur envoie ce qui est encore fermé (`road.locked`).
- **Catapulte** (`combat/catapult.ts`) : 2 actions, une fois par combat, de 20 à 150 ft. 6d6 de feu (8d6 au niveau 5) dans un rayon de 10 ft, Réflexes de base DD 18 ou 20, alliés compris. Une munition coûte 10 po, quatre au plus.
- **Bélier** (`road/drive.ts`) : l'embardée a un DD plus bas de 2 et 2 dés de plus ; le galop, un DD plus haut de 2.
- **Barbelés** (`road/spikes.ts`) : 2 pièces par wagon. Qui saute par-dessus, dans un sens ou dans l'autre, prend 2d6 perforants (Réflexes de base DD 17). Tremplin, filin et planches passent. L'ennemi les évite s'il peut.
- **Étagère à projectiles** (ouvrage `shelf`, 4 pièces) : fronde, arbalète chargée, javelot et feu grégeois pour les héros et recrues à côté d'elle, sans prise en main, sans rechargement, mains pleines ou non. `worldFor` donne la place des étagères (`World.shelves`), que lit `attacksOf`.
- Tests : `rogueRoad15.test.ts`.

### Demandes du 28/12/2026 (10 h 55), étape 3 : à cheval

- **Cavaliers du Zénith** (`road/riders.ts`) : un cavalier est un tout petit char (`cheval`, deux cases) qui se faufile entre les autres. Sa manœuvre s'annonce un round d'avance : une charge le long du convoi, deux places au plus, et un coup de lance (un dé de plus) à l'un de ceux qui se tiennent sur les deux rangées du bord. Ensuite, à son tour, il saute à bord. Un char collé au convoi fait rempart.
- **Le cheval** est une créature (`mount`) : on le vise comme son cavalier, mais il n'a pas de tour et ne retient pas le combat. Embardée, choc ou explosion : c'est lui qui prend. Abattu, son cavalier fait Réflexes DD 17 : il se reçoit à bord ou sur un char voisin, sinon la route le prend.
- **Sidecar** : un pilote qui charge de même, deux fois avant de sauter, et un archer qui tire. Le pilote tombé, l'archer prend le guidon.
- **Où** : la Meute, les Salines, les Faucheurs, le Cortège, la Route de Midi et le Miroir, à la place d'un char léger (`road/stages.ts`).
- **Garance** (`data/pregensMonte.ts`, `road/steed.ts`) : championne à cheval, recrue de la Route seulement. Elle saute en selle (1 action), galope jusqu'à trois places, se glisse entre les chars ; après un galop, son prochain coup de lance du tour a +1 et un dé de plus. Son cheval Tocsin n'a pas de tour ; abattu, il manque le reste du combat et revient à la halte. L'ordinateur ne le monte pas.
- **Choix du jeu** : Tocsin est monté dès le niveau 3 (dans le Player Core 2, un poulain ne porte un humain qu'au niveau 6) ; portées, DD et dé de charge sont simplifiés.
- Images (30/12/2026) : chevaux, sidecar, Guêpe, Grand-Mère, engins, roues, sol et décor de la Route, découpés par `tools/assets/route.py` et posés par `render/roadArt.ts` et `render/roadView.ts`. Depuis le 01/01/2027, `RoadSprites.flank` pose aussi les flancs (`flanks` dans `route.py`, une image par longueur), tranche par tranche pour qu'un char voisin passe devant ou derrière ; éperons et barbelés viennent de `sources/janvier/objets.png`. Le code ne dessine plus que les planchers (tuiles), la route, l'arche et le pont.
- Tests : `rogueRoad16.test.ts`.

### Demandes du 01/01/2027, lot 1

- **Qui est ouvert** (`data/roadCast.ts`, `road/progress.ts`) : Tropiqueur seul, puis Garance, puis un Capitaine et un Rider par victoire à l'acte III, à condition de gagner avec le dernier Capitaine ouvert et au degré le plus haut ouvert. Saison 2 : seules comptent les parties qui portent `season: 2` ; le classement garde les anciennes. Le navigateur envoie les Riders ouverts (`roadSetup.riders`), à bord comme chez les marchands.
- **Équipe mixte** (`unmixed`, `crewWith`) : jamais trois du même genre au départ. L'écran grise, sans rien dire ; le moteur refuse.
- **Tropiqueur** (`survival/heroes4.ts`) : voir « 01/01/2027, 18 h 55 ». **Garance** (`heroes5.ts`) garde sa fiche de recrue ; son cheval suit `creature.rider`. **Lucien** (`data/pregensLucien.ts`) remplace Sora sur la Route.
- **Départ** : deux onglets, le Capitaine, puis les wagons (et le degré dès qu'il y en a un). Plus de choix de cocher avant de partir.
- **Marchand** : `BASIC_RUNES` toujours en vente ; `sellable` et `sellGood` pour la revente. Ni ce que l'on tient, ni les armes de base (on les fabrique pour deux pièces).
- **Pages** : `ui/rulesPage.ts`, `ui/profilePage.ts`, `ui/pages.css`, `credits()` dans `ui/soundPanel.ts`.
- Tests : `rogueRoad18.test.ts`.

### Demandes du 01/01/2027, lot 2

| Fichier (`client/src/ui`)        | Rôle                                                                                                                                     |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `talk.ts`, `talk.css`            | La fenêtre de dialogue (`TalkBox`) : `show(scene)` pour une histoire, `fight`, `blow` et `roll` pour un combat ; taille gardée par usage |
| `talkScenes.ts`                  | Ce qu'elle dit à chaque moment : `eventScene`, `walkScene`, `approachScene`, `offerScene`, `nightScene`, `prizeScene`, `speechScene`     |
| `concepts.ts`, `conceptIcons.ts` | Une icône par notion ; `conceptOf` la trouve d'après une ligne d'effet                                                                   |
| `dice20.ts`, `diceGate.ts`       | Le d20, un vrai solide projeté sur une toile ; quels jets le font rouler, et combien de temps (`DICE_MS`)                                |
| `fightLines.ts`                  | Les coups, un par ligne                                                                                                                  |
| `fateWheel.ts`, `wheelOrder.ts`  | La roue : numéros dans le désordre, languette fixe                                                                                       |

- **Avant un choix** : compétence, chances et prix ; ce qui est en jeu en icônes, réussi et raté confondus, jamais le sens ni la quantité.
- **Le dé ne se trahit pas** : les règles ont tout décidé quand il part. `holdDice` fige la barre du bas, la route et les réactions jusqu'à ce qu'il se pose (`dice-free`).
- **Expérience** (`shared/src/road/xp.ts`) : `road.xp`, commune ; 200 à 450 par combat, 10 à 70 par tentative. Valeurs du jeu, réglées pour garder un niveau tous les trois combats.
- **Images** : `tools/assets/talk.py` découpe le fond, la face du dé et la roue depuis `sources/janvier`.

### Demandes du 01/01/2027, lot 3

- **Placement** : l'étape `salvo` s'ouvre avant toute poursuite, avec ou sans baliste. L'intention `move` y marche, à bord seulement ; `placeCells` montre les cases.
- **Tour** : `ui/turnBanner.ts`, `render/turnHalo.ts`, et `nod` dans `WorldScene` (la caméra s'approche puis revient). Un temps d'arrêt seulement pour les personnages du joueur.
- **Dernier coup** : `lastBlow` regarde la file d'événements ; `startFinale` ralentit et s'approche. Les vaincus que les règles ont déjà retirés restent connus de la scène jusqu'à la fin (`departed`).
- **Zoom** : `wheelZoom` ; `closer` est gardé d'un recadrage à l'autre.
- **Voix** : une ligne de `audio/lines.json` par fichier de `public/voix` ; `barkOf` pour les cris, `voiceFor` pour les dialogues. Voix : voir « 01/01/2027, 18 h 55 ».
- **Musiques** : ambiances `palabre`, `noir` et `coeur` (`audio/tracks.ts`, choisies par `moodOf`).

### Demandes du 01/01/2027, lot 4 : les Riders parlent

- **Texte** (`shared/src/data/riderTales.ts`) : par Rider, trois scènes ; par scène, des nœuds (des phrases, des réponses). `bond` : ce qu'il en pense ; `heart` : un pas vers une romance, proposé seulement entre un homme et une femme (`courtable`) ; `quest` : le lieu se marque sur la carte ; `fx` : les mêmes effets qu'une aventure.
- **Moteur** (`road/confidences.ts`) : `riderCalls` tourne après chaque intention à une halte ; `sceneDue` dit qui attend. `placeQuest` change un lieu encore accessible en poursuite (`mortemain`, `Stop.quest`) ; manqué, il revient à l'acte suivant.
- **Suites** : `ysolde-lit`, `ysolde-amie` et `ysolde-coeur` agissent au début des combats (`playCards`).
- **Un Rider de plus** : ses scènes dans un fichier comme `riderLucien.ts`, et son nom dans `RiderId` et `RIDER_TALES`.
- Tests : `rogueRoad20.test.ts` (tous les chemins finissent ; romance homme-femme seulement).

### Demandes du 01/01/2027, 18 h 55

- **Tropiqueur** (`survival/heroes4.ts`, `combat/heroPowers4.ts`) est un guerrier : Frappe réactive, Charge soudaine, maîtrise des armes. `greatLeap` : il saute à 30 ft (2 actions au-delà de 15 ft, 1 avec Saut rapide), par-dessus les têtes, d'un wagon à un char. `shoveArmed` : il pousse les deux mains prises. `prowess` : il démoralise. Plus de Rage ; il ne se relève plus seul. Il garde son moulinet.
- **Lucien, « l'Escamoteur »** : épée courte et arbalète de poing ensemble. `combat/twin.ts` : Lame et carreau (2 actions, une Frappe de chaque, dégâts réunis) et rechargement d'un tour de main. Histoire dans `data/riderLucien.ts` : trois scènes, une invitée (`guest`), la poursuite facultative `troupe`. Ce qu'il vole, il ne le vole que dans les dialogues.
- **Garance à pied ou à cheval** (`road/saddle.ts`) : hors des poursuites aussi, sur la terre seulement. En selle : Vitesse 40 ft, bonus de lance après 20 ft ; un coup critique la désarçonne. `CharacterView.saddle` peint Tocsin sous elle.
- **Salve retirée** : il ne reste que le placement. L'étape garde le nom `salvo` pour les parties en cours. La carte « Seconde salve » donne à chaque baliste un second tir au premier round.
- **Voix** : enregistrées dans Google AI Studio (Gemini 3.8 Flash TTS), une bande par groupe de personnages (`tools/assets/sources/voix`, `bandes.json`). `python3 tools/assets/voix.py` coupe aux silences, reconnaît les phrases et écrit `public/voix`. `converse` dit à la suite toutes les répliques d'une scène.
- Tests : `rogueRoad21.test.ts`.

### Demandes du 01/01/2027, 20 h 19

- **Traverser** (`combat/tumble.ts`, intention `tumble`) : Marcher en passant par la case d'un ennemi, terrain difficile ; Acrobaties contre son DD de Réflexes, raté on s'arrête devant lui. Proposé seulement quand il n'y a pas de détour aussi court.
- **Repositionner** (`combat/maneuvers.ts`) : on clique sur la cible, puis sur la case, à portée ; jamais dans le vide ni sur un piège. Une main libre, ou déjà tenir la cible. Sur un échec critique, c'est elle qui vous déplace.
- **Dons** (`survival/paths.ts`, `combat/pathPowers.ts`) : Tropiqueur et Garance seulement. Aux niveaux 4 et 6, un don de compétence et un don d'archétype ; un seul archétype par Capitaine. Tropiqueur : barbare, cogneur, acrobate. Garance : barbare, cavalière, maréchale. `HeroSpec.paths` les garde ; `pathChoices` dit ce qui est offert, `levelUp` refuse sans choix.
- **Histoires** : `data/riderMaelys.ts`, `riderOrme.ts`, `riderValere.ts`, `riderZelie.ts`, écrites avec les aides de `taleTools.ts`. `friendOnly` : Zélie est une amie, jamais une romance. `face` : le portrait de l'invité quand c'est lui qui parle.
- **Suites** (`data/riderGifts.ts`, `road/gifts.ts`) : ce que chaque fin donne au début des combats. Poursuites `manque`, `chene`, `montalbe`, `grumeau` ; ennemis dans `data/questFoes.ts`.
- **Voix** : quatre bandes de plus. `coupes.json` borne à la main les répliques trop courtes pour l'alignement ; `~` devant un nom dans `bandes.json` : refaite depuis sur une autre bande.
- **Images** : sources `figurines-gracies`, `figurines-montalbe`, `figurines-chene-grumeau` et `portraits-quetes-1` et `-2` dans `tools/assets/sources/janvier`. Les dons empruntent des icônes existantes.
- Tests : `rogueRoad22.test.ts`.

### Demandes du 02/01/2027, lot 1 : le rapport de Tropiqueur

- **Soins** : en Challenger, un sort ou un geste qui ne fait que soigner est refusé sur l'équipe avant d'être payé (`healBarred`, `combat/core.ts`) ; le grimoire le dit.
- **Placement** : avant l'abordage, toute case libre du convoi se prend d'un clic, même derrière un ouvrage.
- **Ce que l'écran dit** : une poussée annonce « tombe sur la route, éliminé » ; un test nu raté s'écrit dans la fenêtre du bas ; l'écran de victoire compte les rounds et crédite la baliste à qui tire ; la montée de niveau compte la rune de l'arme.
- **Le Wagon couché** : les Ferrailleurs ne s'en prennent aux rescapés qu'au round 4. Sans un seul survivant, la fin le dit et les Dételés s'en souviennent.
- **Serre** : ses plantes abritent sans masquer.
- **Touches fixes** : E le moulinet, R se relever, V la baliste. Les actions du moment gardent leur ordre.
- **Lisibilité** : les étiquettes et les états des pions grossissent quand la vue s'éloigne ; rien ne se surligne en jouant à la souris.
- Tests : `rogueRoad24.test.ts`.

### Demandes du 02/01/2027, lot 2 : les combats

- **Premier char** (`hookFirst`, `road/pursuit.ts`) : accroché à un wagon avant l'abordage ; on se place en le voyant.
- **Route vide** : la poursuite est gagnée, sauf si un chef annoncé doit encore venir (`LATE_CHIEF`) ; il arrive alors au round suivant. Au-delà du danger 1, les renforts arrivent un round plus tôt.
- **Ceux qui craquent** (`road/morale.ts`) : à la moitié hors de combat, aux trois quarts, et quand un chef tombe, Volonté DD 15 (+2 par malheur, +1 par niveau au-dessus de 3). Humains : fuir ou se rendre ; animaux : fuir ; morts-vivants, plantes, gelées, Mèches, Crieur, chefs : rien. Sur son char, le fuyard fait demi-tour avec lui ; à pied, il disparaît au bord de la carte.
- **Sort de ceux qui se rendent** (`roadMercy`) : achever (−2, et cette faction ne se rend plus), laisser partir (+1), racketter (de l'or, −1), capturer (une place, deux de plus dans la Cage ; rançon ou garde à la halte).
- **Conducteur tué** : char accroché, il tient tant que son équipage se bat ; sinon il part de travers (Réflexes DD 17, à terre ou sur la route) et s'en va à la fin du round suivant. Un avertissement nomme ceux des vôtres qui sont dessus.
- **PV** : conducteur 32, Cavalier 17, Lancier 26, Mèche 19, Cracheur 37.
- **Chute d'un boss** : au ralenti (`bossFalls`). On tombe aussi du bord extérieur des chars du large.
- **« Tenir droit »** deux rounds de suite ne donne plus de bonus aux attaques.
- **La Guêpe** est retirée ; une Route finie ouvre le Bélier parmi les wagons de départ. `road/buggy.ts` reste pour mener Tocsin.
- Tests : `rogueRoad25.test.ts`.

### Demandes du 02/01/2027, lots 3 et 4 : la fourche, les étals, les Riders un par un

- **Un acte** (`drawTrip`, `road/journey.ts`) : trois fourches de deux pistes, puis le boss (`LEGS = 4`). Une piste (`Stop`) porte son combat, parfois un lieu en chemin (`way` : aventure, carte à pied, créature, os, épave, autel) et deux étals (`stalls`). Elle coûte 1 cran, 2 avec un lieu. Départ : 7 crans. Une route commencée avant garde son ancienne carte, et tous les étals chez ses marchands.
- **En chemin** (`trip.onWay`) : l'aventure d'abord, puis le combat ; on ne s'arrête que s'il y a quelque chose à y faire.
- **Étals** (`road/stalls.ts`) : marchand (or), soigneur (or), atelier (ferraille), entraîneur (une carte offerte, les suivantes en or), mercenaires (or). Trois offres chacun ; les renouveler se paie dans la même monnaie, un peu plus cher à chaque fois, jamais en crans. `AT` dit à quel étal se fait chaque affaire ; la Forge permet de réparer et de fabriquer partout.
- **Cadeau** : toujours là, à la place des récompenses de combat ; une fois sur trois, un second cadeau remplace un étal, et la carte le montre. Passé sans se battre, il est maigre. Un combat gagné à pied en ajoute un à la halte suivante (`road.spoils`). On ne repart pas sans l'avoir pris.
- **Soins en bouteille** (`data/cures.ts`, `road.cures`) : une réserve commune (`poolCures` y verse ce qui traîne dans les sacs), une somme fixe par fiole (la moyenne de ses dés). Un clic par personne à la halte ; 2 actions en combat. La Serre donne 2 décoctions après chaque combat (4 avec le Carré de simples).
- **Chutes** : seul un soigneur les efface, une par une (15 po, plus cher à chaque acte). Le boss vaincu ne les efface plus.
- **Mercenaires** : porte-bouclier, hallebardier, archer, cochers, et une leçon par Rider (`data/drills.ts`, lue par `profileOf`). Deux hommes d'armes à bord, un de plus avec le Dortoir, un autre avec les Couchettes.
- **Riders** (`road/crew.ts`) : un parmi trois au départ, puis un à chacune des deux haltes suivantes, sans payer. Le premier propose un bonus parmi trois, dans son thème (`data/riderStart.ts`). Tant que l'équipe n'est pas au complet, les groupes ennemis comptent un ou deux hommes de moins (`thinned`).
- **« Plus tard. »** : toute discussion avec un Rider se ferme en une réplique ; il revient à l'acte suivant.
- **La nuit** prend le wagon le plus solide, plus le dernier attelé.
- Écrans : `ui/journeyPanel.ts` (la fourche), `ui/stallPanels.ts` (les étals), `ui/haltPanel.ts` (la halte).
- Tests : `rogueRoad26.test.ts`.

### Demandes du 02/01/2027, lot 5 : la vitesse, « Se rapprocher », la traque

- **Vitesse** (`road/speed.ts`, `road.speed`) : cinq allures, de « au pas » à « à tombeau ouvert » ; on part à la troisième. Galoper monte d'un cran, freiner en descend d'un. Par cran au-dessus ou au-dessous : ±2 aux DD de la route (sauts, secousses, bord, arche, filin, tremplin) et ±1 dé aux chocs (embardée, heurt, arche, collision), pour tout le monde. Le bandeau la montre.
- **« Nerveuse » n'existe plus** : Grand-Mère blessée (8 PV ou plus dans le round) prend peur et accélère d'un cran. « Tendre » reste.
- **« Se rapprocher » au nord ou au sud** (1 action) : le convoi se colle à un char du large, pour l'aborder. Si ce char venait aussi, c'est la collision : 3d8 au char et au wagon (à bonne allure), et chute possible de part et d'autre. L'aperçu l'annonce.
- **La traque** (`road/hunt.ts`, `Pursuit.hunt`) : La Recette (actes I et II) et Le Reliquaire (actes II et III). La proie a 3 ou 4 longueurs d'avance ; grand train, on en gagne une par round, à tombeau ouvert deux, et une de mieux sans escorte sur la route. À zéro, elle roule au large, à hauteur. Gagné quand son conducteur est hors de combat avec un des nôtres à bord : cadeau riche. Si elle verse, ou si les rounds s'écoulent, elle est perdue : on passe quand même, avec un petit cadeau. La fourche dit « C'est vous qui chassez ». Jamais une élite, pas de char accroché au départ.
- **Roues** plus grandes, à l'avant et à l'arrière des wagons et des chars (`render/roadView.ts`).
- L'écran « Passés ! » ne montre plus toujours le même convoi : la proie prise, un wagon perdu, un char laissé derrière, des armures (`leftBehind`, `ui/curtain.ts`).
- Tests : `rogueRoad27.test.ts`.

### Demandes du 02/01/2027, lot 6 : les dernières peintures

- **Grand décor** : six repères par acte (butte, arche, tour de guet ; piliers de sel, barque, carcasse ; côtes et crâne du dieu, stèles, lanternes). `LANDMARKS`, `render/roadGround.ts` : un toutes les huit cases, au nord et au sud tour à tour, jamais par-dessus la piste. Aussi autour des cartes à pied.
- **Sols** : argile, sable, sel, cendre, galets et piste peints ; l'acte III a sa cendre (`tools/assets/sol_route.py`).
- **Lieux de dialogue** : chaque conversation de Rider a le sien (`ui/riderBacks.ts`), chaque étal de la halte aussi (`haltScene`, `ui/haltPanel.ts`).
- Refaire les images : `python3 tools/assets/grands_decors.py`, puis `sol_route.py`. Sources : `tools/assets/sources/grands`.

### Demandes du 28/12/2026 (12 h 49) : Rogue Riders

- **Noms** : le mode s'appelle Rogue Riders ; le héros y est le Capitaine, les recrues sont les Riders. Seuls les textes changent : `road/`, `?route=midi`, la clé `jeuIso.route`, la table du classement et les tests `rogueRoad*` gardent leur nom. La survie garde « héros » et « renforts ».
- **Chutes** (`falls`, `data/wornOut.ts`) : −1 à la CA, aux attaques, aux DD, aux sauvegardes, à la Perception et aux compétences par chute à 0 PV, sans limite, en plus des PV maximum. `profileOf` abaisse le profil entier, donc tout ce qui passe par `templateOf` suit (jets, ordinateur, fiches, événements) ; `showFalls` montre le malus à part dans le détail d'un jet. Les dégâts ne changent pas. Le Capitaine y est soumis comme les Riders (13 h 13) ; relevé puis retombé dans le même combat, il compte deux chutes (`fell`). Une chute sur deux seulement avec la carte « On ne laisse personne ». Un pouvoir qui relève aussitôt (Vesper, Larme de phénix) n'est pas une chute.
- **Remise d'aplomb** : seulement quand le boss de l'acte est vaincu ; le payer ou le passer n'efface plus rien.
- **Vue figée** (13 h 13) : la molette ne fait rien. Sur la Route, `frameRoad` choisit le zoom (0,4 à 1,25) pour que tout le convoi tienne, et recadre quand il s'allonge ou que la fenêtre change ; Espace y ramène. Partout ailleurs, `FIXED_ZOOM` (1). On déplace la vue au clavier, au clic droit glissé, ou (15 h 49) en poussant la souris contre un bord : 10 px, après 0,15 s, sans dépasser la carte ni agir derrière une fenêtre plein écran ; réglage `edge`.
- **Lance-flammes** (13 h 13) : DD de Réflexes 15 + niveau de l'équipe.
- Tests : `rogueRoad17.test.ts`.

### Page d'accueil (28/12/2026)

- **Images** : cadre, médaillon et titre peints par Rémi avec Gemini (`tools/assets/sources/accueil-*.jpg`), assemblés par `python3 tools/assets/accueil.py` : la scène entre dans l'anneau, la corne passe devant, le titre perd son fond magenta.
- **Capitaine et Riders** (`ui/menuFrame.ts`, `ui/menu.css`) : les deux écrans d'avant le départ occupent toute la fenêtre, sur un fond peint, dans le même cadre que l'accueil, avec un bandeau et un emblème. Le Capitaine montre la rangée des héros, la fiche, puis les wagons et le degré ; on peut revenir à l'accueil. L'équipe tient en deux pages : « Vos Riders » (recrues et pilote), puis « L'atelier », à côté du convoi. Un nouvel écran s'habille avec `paintPanel` (le fond) et `paintedHead` (l'emblème et le titre) ; les douze emblèmes sont prêts. Images : `python3 tools/assets/menus.py`, depuis `tools/assets/sources/menu-*.jpg` et `fond-*.jpg`.
- **Autres écrans peints** (28/12/2026, soir) : la carte de la Route (posée sur la peau ; la nuit déborde sur tout le tableau), le marchand (plein écran sous son onglet, le reste de la halte à côté du convoi), les trois récompenses, la victoire et la défaite, et la cabine pour les pages de l'accueil (classement, compte, réglages, survie, nouvelle route). `paintPanel(el, 'cote')` donne le cadre seul, en petit : halte, atelier, approche, marche à pied, menu Échap. `preloadScenes` charge les fonds dès le départ.
- **Dernières fenêtres** (28/12/2026, 22 h 56) : aventures, « Passés ! » et lever d'acte, nuit, Monseigneur Midi, roue, montée de niveau et sac prennent aussi le cadre aux os. Les petites (ordres, placement, fiche, journal, réactions) ont une poutre de fer sans os (`fer.webp`), posée par `.sur-route` : la survie garde l'ancien cadre de bois et de laiton.
- **Boutons** (`lobby/title.ts`, `title.css`) : le jeu écrit le texte sur les six plaques vides, en pourcentages de l'image. Nouvelle route (demande avant d'effacer une route en cours), Continuer (éteint sans route), Classement, Survie, Réglages, Compte.
- **Serveur** : l'accueil s'affiche tout de suite ; seuls Classement, Survie et Compte attendent sa réponse. La Route se joue hors ligne.
- **Écrans** : l'image garde ses proportions, la même floue autour ; sur un écran en hauteur, titre, médaillon et boutons s'empilent.
- Les réglages communs au menu de la partie sont dans `ui/settingRows.ts`.

## Structure du dépôt

```
jeu-iso/
├─ packages/
│  ├─ shared/        logique pure, sans Phaser (réutilisée telle quelle par le futur serveur)
│  │  ├─ src/grid/          types, projection, index des cases, voisinage, lecture/écriture .tmj
│  │  ├─ src/pathfinding/   A* (états case + parité des diagonales), Dijkstra de référence, tas
│  │  ├─ src/rules/         déplacement PF2e, dés à graine, degrés de réussite, géométrie, zones (cône, explosion)
│  │  ├─ src/combat/        core (attaques, sauvegardes, dégâts, soins), turns, actions, spells (Lancer un sort), summons, traps
│  │  ├─ src/survival/      mode survie : vagues (budget d'XP) et déroulement d'une run
│  │  ├─ src/ai/            enemyAi.ts : IA simple des ennemis
│  │  ├─ src/data/          armes, armures, bouclier, sorts, personnages prétirés, bestiaire, fortin (ouvrages, gardes)
│  │  ├─ src/state/         GameState, Intent, applyIntent, formation de groupe, état initial
│  │  ├─ src/inventory/     armes en main, sacs, actions d'inventaire, butin des groupes vaincus
│  │  ├─ src/dialogue/      moteur de conversation (inkjs) et fonctions du jeu appelées par ink
│  │  ├─ src/story/         drapeaux et quêtes (avancement automatique)
│  │  ├─ src/content/       habitants, coffres, butins, quêtes ; story.gen.ts (dialogues compilés)
│  │  ├─ src/maps/          description en code des cartes (deux cartes de test, le fortin)
│  │  ├─ ink/               dialogues en ink : main.ink, aldric.ink, mira.ink, brunehilde.ink
│  │  └─ test/              tests Vitest
│  ├─ client/        Phaser 3 + Vite : affiche l'état et envoie des intentions
│  │  ├─ src/lobby/         écrans d'accueil (comptes, parties, administration)
│  │  ├─ src/net/           appels au serveur, connexion à la salle, cadre « Partie ABCD » en jeu
│  │  ├─ src/session.ts     état courant : appliqué sur place (seul) ou envoyé au serveur (en ligne)
│  │  ├─ src/scenes/        BootScene, WorldScene (monde), UIScene (portraits), CombatHud (combat)
│  │  ├─ src/ui/            panneaux HTML : conversation et boutique, sac, fouille, journal des quêtes
│  │  ├─ src/render/        textures, blocs, pions, silhouettes, chemin, portée, zones, textes flottants, debug
│  │  ├─ src/audio/         musique, bruitages, choix du bruit de chaque événement
│  │  ├─ src/input/         caméra, raccourcis clavier
│  │  └─ public/maps/       exterieur, interieur, fortin, village, ponts, crypte, escalier (.tmj) et images de tuiles pour Tiled
│  └─ server/        Node + Express + Colyseus : comptes, parties, salle de jeu autoritaire
│     ├─ src/index.ts       démarrage (un seul port : jeu, API et WebSocket)
│     ├─ src/http.ts        routes /api (comptes, parties, administration) et fichiers du jeu
│     ├─ src/partieRoom.ts  salle Colyseus « partie » : intentions, prise des héros, IA, sauvegarde
│     ├─ src/game.ts        règles de la partie à plusieurs, sans réseau (qui peut faire agir qui)
│     ├─ src/accounts.ts    comptes repris d'Epic Table (scrypt, sessions, limites anti-essais)
│     ├─ src/store.ts       stockage : Postgres (schéma jeu_iso) ou mémoire
│     ├─ migrations/        SQL appliqué au démarrage, une seule fois par fichier
│     └─ test/              comptes (mémoire et vrai Postgres via PGlite), partie, bout en bout à 2 joueurs
└─ tools/
   ├─ gen-test-maps.ts      génère les cartes de test
   └─ compile-ink.ts        compile les dialogues ink (npm run dialogues)
```

Principe : le client n'applique jamais lui-même une règle ni ne lance un dé. En ligne, il vérifie une intention avec `applyIntent` (pour afficher tout de suite un refus) puis l'envoie au serveur, seul à faire avancer l'état. Il envoie une intention à `applyIntent(state, intent, world)` (paquet `shared`), qui la valide et renvoie le nouvel état. `world` contient les cartes indexées, qui ne font pas partie de l'état. Le `GameState` est entièrement sérialisable en JSON, y compris l'état du générateur de dés : même état + mêmes intentions = même résultat, octet pour octet.

## Règles de déplacement (Pathfinder 2e Remaster, Player Core)

| Règle                  | Valeur                                                              |
| ---------------------- | ------------------------------------------------------------------- |
| Case                   | 5 ft (1,5 m)                                                        |
| Directions             | 8                                                                   |
| Diagonales             | La 1re compte 5 ft, la 2e 10 ft, puis alternance sur tout le trajet |
| Terrain difficile      | +5 ft par case entrée                                               |
| Terrain très difficile | +10 ft par case entrée (sans majoration en diagonale)               |
| Vitesse par défaut     | 25 ft                                                               |
| Actions Marcher        | ceil(coût / vitesse) ; hors combat, aucune limite de distance       |
| Alliés                 | Leurs cases se traversent, mais on ne peut pas y finir              |

Référence : chapitre « Movement » du Player Core, consultable sur Archives of Nethys (2e.aonprd.com).

## Règles de combat codées (Pathfinder 2e Remaster)

| Règle                     | Ce que fait le jeu                                                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Initiative                | Perception, ou Discrétion pour qui Évite d'être remarqué ; à égalité, les ennemis jouent d'abord                              |
| Actions                   | 3 actions et 1 réaction par tour                                                                                              |
| Degrés de réussite        | ±10 = critique ; 20 naturel monte d'un degré, 1 naturel descend d'un degré                                                    |
| Attaques multiples        | −5 / −10 ; arme agile −4 / −8 ; les réactions ne comptent pas                                                                 |
| Portée                    | −2 par facteur de portée au-delà du 1er, 6 facteurs au maximum                                                                |
| Critique                  | Dégâts doublés (précision comprise) ; dé mortel ajouté ensuite                                                                |
| Pris au dépourvu          | −2 CA ; tenaille = allié sur la case exactement opposée, au contact                                                           |
| Abri                      | Inférieur +1, standard +2, supérieur +4 (Se mettre à l'abri) ; ne se cumule pas avec un bouclier levé                         |
| Hauteur                   | 1 niveau = 5 ft ; corps à corps seulement à 1 niveau d'écart au plus                                                          |
| Effrayé                   | Malus de statut à tout, −1 à la fin de chaque tour de la créature                                                             |
| Démoraliser               | Intimidation contre Volonté, 30 ft ; critique effrayé 2, réussite effrayé 1 ; immunité ensuite                                |
| Mourant                   | 0 PV : mourant 1 (2 sur un critique) + blessé ; jet de récupération DC 10 + mourant ; mort à mourant 4                        |
| Kael (guerrier)           | Frappe réactive, Blocage au bouclier (solidité 5, bouclier brisé à 10 PV)                                                     |
| Lyra (rôdeuse)            | Chasser une proie (ignore le 2e facteur de portée), Précision +1d8 au 1er coup par round                                      |
| Bram (barbare)            | Rage : +3 PV temporaires, +3 dégâts au corps à corps (instinct de la furie ; +1 agile), pas de concentration ; Quick-Tempered |
| Sora (roublarde, voleuse) | Attaque sournoise 1d6 contre une cible prise au dépourvu ; Dextérité aux dégâts avec une arme de finesse                      |
| Gobelin guerrier          | Niveau −1, CA 16, 6 PV, coupe-chien et arc court, réaction Pas de côté gobelin                                                |

Références : Player Core (combat, états, guerrier, rôdeur, roublard), Player Core 2 (barbare), Monster Core (gobelin guerrier), consultables sur Archives of Nethys (2e.aonprd.com).

### Ajouts du lot 2b

| Règle                | Ce que fait le jeu                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Lancer un sort       | Actions du sort ; emplacement, point de focalisation ou tour de magie ; manipulation à l'allonge = Frappe réactive  |
| Attaque de sort      | +7 (entraîné + clé) contre la CA ; compte pour les attaques multiples ; double sur un critique                      |
| DD des sorts         | 17 ; sauvegarde basique : critique 0, réussite moitié, échec entier, échec critique double ; dégâts lancés une fois |
| Incapacité (Sommeil) | Une créature de niveau supérieur à 2 × rang du sort améliore son résultat d'un cran                                 |
| Zones                | Cône de 15 ft, explosion de 5 ft (4 cases autour d'un coin), émanation ; alliés touchés aussi                       |
| Abri contre une zone | Abri standard +2 (supérieur +4) aux Réflexes ; l'abri inférieur ne compte pas                                       |
| À terre              | Pris au dépourvu, −2 aux attaques ; Se relever (1 action, déclenche Frappe réactive) avant tout déplacement         |
| Endormi              | Inconscient avec des PV : −4 CA, Perception et Réflexes, pris au dépourvu ; réveillé par dégâts, soins, un allié    |
| Mourant soigné       | Revient à lui avec ses PV, blessé +1, reste à terre                                                                 |
| Bond                 | 1 action : 10 ft en ligne droite (15 ft si Vitesse ≥ 30) ; jamais plus haut (3 ft < 1 niveau)                       |
| Chute                | Au-delà de 5 ft : dégâts = moitié de la hauteur, et à terre                                                         |
| Abri aux coins       | Une ligne qui frôle le coin d'un mur : abri standard ; le coin d'une créature : abri inférieur                      |
| Dégâts persistants   | En fin de tour, puis jet plat DD 15 pour qu'ils cessent                                                             |

| Personnage | Dons et capacités codés au lot 2b                                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kael       | Charge soudaine (Sudden Charge) ; Ambition naturelle → Bouclier réactif (Reactive Shield)                                                                                                   |
| Lyra       | Tir du chasseur (Hunted Shot) ; Elfe agile (Nimble Elf, 35 ft) ; Médecine de guerre (Battle Medicine)                                                                                       |
| Bram       | Instinct de la furie (Rage +3) → Charge soudaine ; Ténacité naine (Dwarven Doughtiness, effrayé −2)                                                                                         |
| Sora       | Attaque surprise ; Esquive agile (Nimble Dodge) ; Chance halfeline (Halfling Luck) ; Chute féline (Cat Fall)                                                                                |
| Isaure     | Clerc cloîtrée, 18 PV, CA 15 : Lance divine, Bouclier, Stabilisation ; Bénédiction, Guérison (+4 par la source divine) ; Bénédiction du guérisseur ; Mains guérisseuses (d10)               |
| Fenn       | Magicien, 12 PV, CA 15, 35 ft : Arc électrique, Explosion caustique, Projectile télékinésique, Bouclier ; Sommeil, Graisse, Souffle de feu, Projectile magique ; Trait de force ; objet lié |

La fiche (C) liste tous les dons : « • » codé, « ○ » sans effet en combat (raison indiquée).

## Ajouter une carte Tiled

1. Dans Tiled, créez une carte **isométrique**, tuiles de **64 × 32 px**, format des calques **CSV**, taille finie.
2. Ajoutez une propriété de carte `id` (texte), par exemple `taverne`.
3. Créez les calques suivants (noms exacts) :

| Calque        | Type   | Contenu                                                                             |
| ------------- | ------ | ----------------------------------------------------------------------------------- |
| `sol`         | Tuiles | Une tuile = une case existe à cet endroit                                           |
| `hauteur`     | Tuiles | Tuile portant une propriété entière `z` (0 à 7)                                     |
| `bloque`      | Tuiles | Toute tuile présente = case non praticable                                          |
| `terrain`     | Tuiles | Propriété `terrain` : `difficult` ou `greaterDifficult`                             |
| `escaliers`   | Tuiles | Toute tuile présente = escalier (autorise un changement de hauteur de 1)            |
| `pont`        | Tuiles | Cases de couche 1 (au-dessus du sol), propriété `z` de la tuile                     |
| `transitions` | Objets | Rectangles avec les propriétés `id`, `targetMap`, `targetSpawn`                     |
| `spawns`      | Objets | Points nommés (`depart`, `porte_entree`…)                                           |
| `ennemis`     | Objets | Points au nom unique, propriétés `modele` (ex. `goblin-warrior`) et `groupe`        |
| `ouvertures`  | Tuiles | Sur une case bloquée : propriété `ouverture` = `meurtriere` ou `fenetre`            |
| `lumieres`    | Objets | Points (braseros, torches) ; propriété entière `vive` = rayon de lumière vive en ft |

Propriété de carte facultative `lumiere` : `vive` (par défaut), `faible` ou `noir` (nuit).

4. **Incorporez les jeux de tuiles** à la carte (dans Tiled : jeu de tuiles → « Incorporer dans la carte »). Les jeux de tuiles externes ne sont pas lus.
5. Exportez au format JSON (`.tmj`) dans `packages/client/public/maps/`.
6. Ajoutez l'id de la carte dans `MAP_FILES` et son nom dans `MAP_LABELS` (`packages/client/src/config.ts`).

Les ennemis d'un même `groupe` entrent en combat ensemble quand on clique sur l'un d'eux.

Le plus simple est de partir d'une carte existante : ouvrez `exterieur.tmj` dans Tiled, les images de `maps/tuiles/` affichent hauteurs et marqueurs. Si une carte ne respecte pas la convention, le jeu affiche au chargement un message qui explique le problème.

Attention : les deux cartes de test sont générées par `npm run maps` à partir de `packages/shared/src/maps/testMaps.ts`. Une modification faite dans Tiled sur ces deux fichiers serait écrasée à la prochaine génération ; enregistrez plutôt une nouvelle carte.

## Écrire un dialogue (ink)

Les dialogues sont dans `packages/shared/ink`, un fichier par habitant, inclus par `main.ink`. On peut les écrire avec [Inky](https://github.com/inkle/inky/releases), l'éditeur gratuit d'Inkle. Chaque habitant a un nœud du même nom que son identifiant (`=== aldric ===`). Après une modification, `npm run dialogues` recompile `packages/shared/src/content/story.gen.ts` ; un test vérifie que ce fichier est à jour.

Fonctions du jeu utilisables dans ink :

| Fonction                          | Effet                                                                                                                                                             |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `etape(quete)`                    | Étape en cours de la quête, ou `""` si elle n'a pas commencé                                                                                                      |
| `quete(quete, etape)`             | Démarre la quête ou la fait avancer (texte du journal dans `content/quests.ts`)                                                                                   |
| `quete_reussie` / `quete_echouee` | Termine la quête à cette étape                                                                                                                                    |
| `drapeau(nom)` / `marquer(nom)`   | Lit ou pose un fait (le jeu pose `vaincu:<groupe>` et `objet:<objet de quête>`)                                                                                   |
| `a_objet(objet)`                  | Nombre d'exemplaires dans les sacs du groupe                                                                                                                      |
| `donner_objet` / `retirer_objet`  | Donne au héros qui parle, ou retire (de son sac d'abord, puis de ceux des autres)                                                                                 |
| `donner_or(po)`                   | Ajoute des pièces d'or à la bourse commune                                                                                                                        |
| `jet(competence, DD)`             | Jet du héros qui parle (`diplomatie`, `duperie`, `intimidation`, `perception`, `medecine`) ; renvoie `echec-critique`, `echec`, `reussite` ou `reussite-critique` |
| `heros()`                         | Nom du héros qui parle                                                                                                                                            |
| `boutique()`                      | Ouvre le commerce (marchands)                                                                                                                                     |

Une ligne suivie de `# narration` s'affiche comme un récit. Les variables ink (`VAR`) et le nombre de visites sont gardés dans l'état de la partie : un habitant se souvient d'une conversation à l'autre.

Pour ajouter un habitant : son profil dans `packages/shared/src/content/npcs.ts`, sa position dans `src/maps/testMaps.ts` (`addNpc`, puis `npm run maps`), son nœud dans un nouveau fichier `.ink` inclus par `main.ink`, puis `npm run dialogues`.

## Hypothèses retenues au lot 1

| Hypothèse                   | Valeur retenue                                                               | À revoir au lot |
| --------------------------- | ---------------------------------------------------------------------------- | --------------- |
| Hauteur d'un niveau z       | 5 ft depuis le lot 2 (16 px à l'écran)                                       | —               |
| Coût d'un escalier          | Terrain normal                                                               | —               |
| Sens des escaliers          | Aucun : une marche se prend par n'importe quel côté                          | —               |
| Diagonale qui coupe un coin | Interdite si l'une des deux cases longées n'est pas reliée (mur ou dénivelé) | —               |
| Cases des alliés            | Traversables, pas de fin de trajet dessus ; cases ennemies infranchissables  | —               |
| Formation de groupe         | Cases libres classées par coût de chemin depuis la cible                     | 5               |
| Transition                  | Emmène les 4 personnages ; le déclencheur sur le spawn, les autres autour    | 4               |
| Signature d'applyIntent     | `applyIntent(state, intent, world)` : les cartes ne sont pas dans l'état     | 3               |
| Heuristique de l'A*         | `5 × (max + floor((min + p) / 2))`, p = parité : cohérente, donc optimale    | —               |
| Sélection dans le GameState | Une seule sélection partagée                                                 | 4               |
| Version du moteur           | Phaser 3.90.0, jamais Phaser 4                                               | —               |

## Hypothèses retenues au lot 2

| Hypothèse                 | Valeur retenue                                                                                                | À revoir au lot |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------- |
| Sorts                     | Aucun (combat sans magie)                                                                                     | Fait au 2b      |
| Ennemis à 0 PV            | Morts immédiatement, pas d'état mourant                                                                       | —               |
| Après une victoire        | Les survivants récupèrent tous leurs PV, perdent mourant/blessé ; le bouclier est réparé ; un mort reste mort | Soins           |
| Défaite                   | Tous les personnages hors de combat ; bouton « Recommencer la rencontre »                                     | —               |
| Ligne de vue et abri      | Mur, haie, meuble ou relief traversé par la ligne entre centres ; une créature = abri inférieur               | Vrais volumes   |
| Se mettre à l'abri        | Seulement en touchant un mur, une haie, un meuble ou un relief                                                | —               |
| Immunité à Démoraliser    | Pour tout le combat (la règle dit 10 minutes)                                                                 | —               |
| Frappe réactive / Blocage | Automatiques, désactivables dans la fiche ; pas de question au joueur                                         | 3 (réseau)      |
| IA                        | Cible la plus blessée, prend en tenaille, ne frappe pas sous 10 % de chances de toucher                       | 4               |
| Démarrage du combat       | Clic sur un ennemi : tout son groupe et tout le groupe de joueurs entrent en combat                           | —               |
| Retour arrière            | Aucun : une action jouée est définitive                                                                       | —               |

## Hypothèses retenues au lot 2b

| Hypothèse                          | Valeur retenue                                                                                              | À revoir au lot |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------- |
| Rencontre                          | 12 gobelins guerriers en un seul groupe : 240 XP pour 6 personnages, le plafond d'une rencontre extrême     | —               |
| Divinité d'Isaure                  | Inventée (aucun nom du décor de Paizo) ; arme : masse d'armes                                               | —               |
| Réveil d'un dormeur                | Test de Perception contre le bruit du combat, DD 10, au début de son tour                                   | —               |
| Graisse                            | Carré de 2 × 2 cases ; entrer dedans en marchant : jet, un échec fait tomber et arrête le déplacement       | —               |
| Projectile magique                 | Tous les projectiles sur la même cible                                                                      | 4               |
| Arc électrique                     | 2e cible choisie au clic ; ennemis seulement                                                                | —               |
| Cône                               | Cases dont le centre est à portée et à moins de 45° de la direction (7 cases dans l'axe, 6 en diagonale)    | —               |
| Explosion de 5 ft                  | Désignée par sa case nord ; portée mesurée jusqu'à la plus proche des 4 cases                               | —               |
| Bond                               | Ni saut en hauteur ni saut en longueur (tests d'Athlétisme) ; pas de Bond hors combat                       | 4               |
| Ramper, Se mettre à l'abri à terre | Non codés                                                                                                   | 4               |
| Chance halfeline                   | Une fois par partie (la règle : une fois par jour)                                                          | —               |
| Médecine de guerre                 | Trousse de soins supposée ; immunité jusqu'au prochain « Recommencer »                                      | 5               |
| Après une victoire                 | Les points de focalisation reviennent ; les emplacements de sorts restent dépensés                          | 5 (repos)       |
| Préparer les sorts                 | Hors combat, tant qu'aucun emplacement n'a servi                                                            | 5 (repos)       |
| Dons de compétence hors combat     | Affichés dans la fiche, sans effet (« ○ »)                                                                  | —               |
| Ennemis lanceurs de sorts          | Aucun : seuls les personnages lancent des sorts                                                             | 4               |
| IA du groupe (tests seulement)     | Soigne sous 50 % de PV, bénit si 3 alliés à portée, zone sur 2 ou 3 ennemis sans allié, sinon tour de magie | —               |

## Hypothèses retenues au lot 3

| Sujet                        | Choix                                                                                                        |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Autorité                     | Le serveur applique toutes les intentions et lance tous les dés ; le client ne fait que vérifier et afficher |
| Synchronisation              | État complet (JSON) envoyé à chaque changement, avec les événements à animer ; pas de schéma Colyseus        |
| Héros libres                 | Jouables par tout joueur connecté ; un héros pris ne l'est que par son joueur                                |
| Joueur absent                | Ses héros restent à lui ; un autre peut les prendre tant qu'il est hors ligne                                |
| Coupure de connexion         | Place gardée 60 s, reconnexion automatique, état complet renvoyé                                             |
| Réactions                    | Demandées en direct depuis le lot 6 (voir plus bas) ; la case de la fiche donne la réponse par défaut        |
| Recommencer la rencontre     | Pour toute la partie, par n'importe quel joueur                                                              |
| Sauvegarde                   | 1,5 s après chaque changement et à la fermeture de la salle ; partie supprimée après 30 jours sans jeu       |
| Comptes et parties sans base | Gardés en mémoire (perdus au redémarrage) ; l'accueil le signale                                             |
| Frapper un allié             | Mêmes règles qu'une Frappe contre un ennemi ; jamais soi-même                                                |
| Frapper dans le vide         | 1 action, compte pour les attaques multiples, aucun jet ; à l'allonge ou dans 6 facteurs de portée           |

## Hypothèses retenues au lot 5

| Sujet                     | Choix                                                                                                                             |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Bibliothèque de dialogues | inkjs 2.4.0 (validée pour ce lot) ; le jeu ne charge que son moteur, le compilateur ne sert qu'à `npm run dialogues`              |
| Mains                     | Deux mains ; le bouclier de Kael, sanglé, en occupe une ; un arc se tient d'une main mais il en faut deux pour tirer              |
| Changer d'arme            | Interagir (1 action en combat, gratuit hors combat) ; ce qui gêne est rangé dans le même geste                                    |
| Ennemis                   | Gardent toutes les attaques de leur profil, sans règle des mains (IA inchangée)                                                   |
| Potions                   | 2 actions en combat (la sortir puis l'activer), sur soi ou un allié au contact ; mains non vérifiées                              |
| Donner un objet           | 1 action en combat, à un allié conscient au contact ; gratuit hors combat, sur la même carte                                      |
| Armure et bouclier        | Portés : ne s'enlèvent, ne se donnent ni ne se vendent au lot 5                                                                   |
| Encombrement, munitions   | Non suivis                                                                                                                        |
| Bourse                    | Commune au groupe, 15 po au départ ; prix du Player Core ; revente à moitié prix ; objets de quête invendables en boutique        |
| Butin                     | Un seul tas par groupe vaincu, sur la case d'un ennemi tombé au plus près du centre de la mêlée ; fouille hors combat, au contact |
| Habitants                 | Immobiles ; leur case est infranchissable ; on ne peut ni les attaquer ni les viser                                               |
| Conversation              | Une seule à la fois dans la partie, hors combat, au contact ; celui qui parle ne bouge plus ; elle se ferme s'il change de carte  |
| Multijoueur               | Seul le joueur qui a lancé la conversation choisit les répliques et commerce (s'il part, les autres prennent la main)             |
| Jets de dialogue          | d20 + compétence du héros qui parle, avec les dés de la partie ; non entraîné : attribut seul                                     |
| Parties d'avant le lot 5  | Mises à niveau au chargement (sacs de départ, habitants, coffres, quêtes vides)                                                   |

## Hypothèses retenues au lot 6

| Sujet                         | Choix                                                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Partie solo                   | Jouée dans le navigateur (IA comprise), état complet envoyé au serveur 1,5 s après chaque changement et en quittant l'onglet ; compte requis      |
| Sauvegardes concurrentes      | Chaque état porte un numéro croissant ; une sauvegarde plus ancienne arrivée en retard est ignorée                                                |
| Partie solo et serveur        | Le serveur vérifie la forme de l'état (carte connue, créatures) mais ne rejoue pas les règles : c'est la partie du joueur                         |
| Points de sauvegarde          | 20 gardés par partie (les plus anciens s'effacent) ; effacés avec la partie ; pas pendant une réaction en attente                                 |
| Recharger un point (en ligne) | Possible par tout joueur de la partie, après confirmation ; les héros pris et les joueurs restent ceux du moment ; message à tous                 |
| Réactions concernées          | Celles des héros : Frappe réactive, Blocage au bouclier (et sort Bouclier), Esquive agile ; les réactions des ennemis restent automatiques        |
| Question posée                | Toujours, même si la case de la fiche est décochée (elle donne alors « non » par défaut) ; le sort Bouclier n’est demandé que s’il change l’issue |
| Délai                         | 10 s ; en solo le navigateur applique la réponse par défaut, en ligne le serveur (10,8 s, marge réseau)                                           |
| Qui répond (en ligne)         | Le joueur du héros ; héros libre : le premier qui répond ; héros d'un joueur absent : réponse par défaut aussitôt                                 |
| Pendant l'attente             | Toute autre action est refusée, l'IA ennemie attend ; l'action est rejouée depuis son début avec la réponse (mêmes dés)                           |
| Esquive agile                 | La question dit si elle change la CA : elle ne se cumule pas avec un abri ou un bouclier (bonus de circonstance)                                  |

## Hypothèses retenues au lot 7 (étape 1)

| Sujet                     | Choix                                                                                                                                                                                                                   |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sources                   | Player Core (classe de magicien, sorts, traits summon, summoned, minion) et Monster Core / Monster Core 2 (créatures), relevés sur Archives of Nethys                                                                   |
| Fenn niveau 3             | 27 PV (Robustesse), CA 17, sorts +9 / DD 19 ; 3 emplacements de rang 1 et 2 de rang 2, plus un du programme par rang ; tours de magie au rang 2                                                                         |
| Créatures au choix        | Animal : rat géant, vipère (−1) ; loup, araignée chasseresse (1). Mort-vivant : squelette garde, zombi titubant (−1) ; zombi pestiféré (1), squelette de loup (0). Élémentaire : diablotins d'air, de terre, de feu (1) |
| Sbire                     | Agit pendant le tour du lanceur, juste après la convocation puis après chaque Maintenir ; le tour du lanceur est suspendu et repris ensuite ; aucune réaction                                                           |
| Durée                     | Maintenir une fois par round ; sans cela, la créature disparaît à la fin du tour du lanceur ; 1 minute au plus ; 4 sbires au plus ; disparition à 0 PV et à la fin du combat                                            |
| Renversement / Empoignade | Version Monster Core : 1 action juste après une Frappe réussie, Croc-en-jambe ou Saisir (Athlétisme), sans malus d'attaques multiples                                                                                   |
| Empoigné                  | Immobilisé et pris au dépourvu jusqu'à la fin du tour suivant du lanceur (ou de l'ennemi qui empoigne), ou si celui qui empoigne s'éloigne                                                                              |
| Venins                    | Règle des afflictions : jet de Vigueur au coup, puis à la fin de chaque tour de la victime ; maladroit réduit CA et Réflexes                                                                                            |
| Non codé                  | Maladies (sur des jours), sorts innés des diablotins, vol, fouissement, escalade, Glissement de la vipère, Ruée du squelette de loup, Ample ; allonge 0 de la vipère traitée comme le contact                           |

## Hypothèses retenues au lot 7 (étape 2)

| Sujet             | Choix                                                                                                                                                                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sources           | GM Core (budget d'XP des rencontres, matériaux et Solidité), Player Core (objets, chausse-trappes), Monster Core (kobolds, orques, ajustement d'élite), NPC Core (garde), relevés sur Archives of Nethys                                       |
| Budget des vagues | XP par ennemi selon son niveau face à celui de Fenn (−4 : 10 … +4 : 160) ; budgets de 40 à 160, soit de « triviale » à « extrême » pour 4 personnages, car Fenn a ses gardes, ses convocations et sa palissade ; réglage revu à l'étape 4      |
| Composition       | Tirée au hasard (dés de la partie) dans la réserve de la vague jusqu'à épuiser le budget, 14 ennemis au plus ; arrivée par 1 à 3 bords tirés au hasard                                                                                         |
| Chef de guerre    | Commandant orque (créature 2) avec l'ajustement d'élite : créature 3, 47 PV, CA 21, massue +12 (1d10+6), Cri de guerre ; deux orques vétérans en garde                                                                                         |
| Ouvrages          | Palissade : structure en bois (Solidité 10, 40 PV) ; porte : bois (5, 20) ; barricade : bois mince (3, 12) ; cœur : choix de jeu (5, 60). CA 10 (les règles n'en donnent pas aux objets). Immunités des objets ; pas de tenaille, pas de sorts |
| Palissade         | Bloque le passage de tous ; ne bloque pas la vue ; donne un abri standard (+2) aux tirs qui la traversent ; on peut s'y mettre à l'abri                                                                                                        |
| IA de siège       | Le cœur d'abord, puis les défenseurs ; un ouvrage n'est frappé que si aucun autre chemin n'existe ; pas de tir sur les ouvrages. Les gardes restent dans la cour : ils tirent sur ce qui est dehors, frappent ce qui entre                     |
| Gardes            | Meurent à 0 PV (personnages non joueurs ordinaires) ; un garde mort le reste jusqu'à l'étape 3 (recrutement) ; matraque non létale : l'ennemi est assommé, il ne compte plus                                                                   |
| Défaite           | Cœur détruit, Fenn mort, ou plus aucun défenseur debout. Fenn à terre ne fait pas perdre tant que les gardes tiennent                                                                                                                          |
| Après une vague   | PV, emplacements de sorts et focalisation récupérés ; ouvrages reconstruits et chausse-trappes reposées (provisoire : ce seront des choix à l'étape 3) ; gardes et défenseurs restés dehors ramenés dans la cour                               |
| Chausse-trappes   | DD 14 d'Acrobaties en entrant dans la case : sinon 1d4 perforants et 1 saignement persistant (−5 ft) ; usées dès qu'elles ont blessé ; elles valent pour tous ; l'IA ne les évite pas                                                          |
| Armes à recharger | Arbalète, fronde : recharger (Interagir, manipulation) fait partie du tir suivant, qui coûte alors 2 actions                                                                                                                                   |
| Non codé          | Détaler (kobold guerrier), Construire un piège (kobold éclaireur), traits d'armes désarmement, poussée, élan, revers et propulsion                                                                                                             |

## Hypothèses retenues au lot 7 (étape 3)

| Sujet                 | Choix                                                                                                                                                                                                                                                                                                                                                                                         |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sources               | Player Core (magicien, ascendances, dons, sorts, états), GM Core (prix des parchemins, baguettes et runes), relevés sur Archives of Nethys                                                                                                                                                                                                                                                    |
| Caractéristiques      | Une répartition type par ascendance (Intelligence +4) ; au niveau 5, primes fixes en Dextérité, Constitution, Sagesse et Intelligence (partielle à +4)                                                                                                                                                                                                                                        |
| Livre de sorts        | Il contient tous les sorts arcaniques codés jusqu'au rang permis : les règles donnent plus de sorts (5 + 2 par niveau) que le jeu n'en code ; le choix porte sur les sorts préparés                                                                                                                                                                                                           |
| Tours de magie        | 5 préparés (7 avec Extension de tours de magie), plus celui du programme ; plafonnés au nombre de tours codés                                                                                                                                                                                                                                                                                 |
| Programmes d'école    | Seuls les sorts codés du programme sont proposés ; les autres sont listés comme non codés sur l'écran de création                                                                                                                                                                                                                                                                             |
| Dons proposés         | Seulement des dons codés : elfe (Elfe agile, Magie d'un autre monde), humain (Ambition naturelle, Formation générale), gobelin (Brûle-le !, armes gobelines), orc (Férocité orque, armes orques, Férocité éternelle au niveau 5) ; magicien (Allonge, Élargissement, Extension de tours de magie, Focalisation liée) ; généraux (Robustesse, Pied léger, Initiative incroyable, Perspicacité) |
| « Une fois par jour » | Une vague tient lieu de journée (pour les sorts et les pouvoirs ; depuis décembre 2026, les PV ne reviennent qu’à moitié) : baguettes, Férocité orque, objet lié et emplacements reviennent ; Armure mystique dure jusqu'à la fin de la vague                                                                                                                                                 |
| Montée de niveau      | Fixée : niveau 4 après la vague 3, niveau 5 après la vague 7, puis 6 à 10 en mode sans fin ; les vagues gardent leur budget d'XP, calculé sur le nouveau niveau                                                                                                                                                                                                                               |
| Or et prix            | 15 po au départ, 10 po + 5 po × vague après chaque vague ; prix du GM Core ; les gardes ne se vendent pas : récompenses, événements, primes et pactes (un garde y vaut 10 po) ; 6 gardes et 16 pièges au plus                                                                                                                                                                                 |
| Récompenses           | Une par catégorie, tirée au hasard selon la vague (rangs 2 à partir de la vague 3, rangs 3 à partir de la vague 6) ; une bourse remplace un renfort ou un objet permanent quand il n'y en a plus                                                                                                                                                                                              |
| Fortin                | Réparation gratuite et automatique après chaque vague ; les chausse-trappes ne reviennent plus : on les achète et on les pose                                                                                                                                                                                                                                                                 |
| États                 | Affaibli, nauséeux, lent, immobilisé, malus de Vitesse, bonus de statut « fortifié » ; un même effet relancé remplace l'ancien ; fin au début du tour du lanceur une fois la durée écoulée, ou à la fin de la vague                                                                                                                                                                           |
| IA                    | Les ennemis vomissent (nauséeux 2, ou lents tant qu'ils sont nauséeux) et s'échappent d'une liane ; l'IA des magiciens n'utilise pas encore les nouveaux sorts                                                                                                                                                                                                                                |
| Non codé              | Fuite de Terreur, cibles supplémentaires de Terreur intensifiée, surcharge des baguettes, déchiffrer un parchemin, Liane entravante intensifiée au rang 4 n'est jamais atteinte                                                                                                                                                                                                               |

## Hypothèses retenues au lot 7 (étape 4)

| Sujet                   | Choix                                                                                                                                                                                                                                                                                                                                           |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Classement              | Victoire d'abord, puis vague atteinte, puis XP ; ex æquo au même rang ; une ligne par run, gardée même si la run est supprimée                                                                                                                                                                                                                  |
| Qui entre au tableau    | Toute run terminée (victoire ou défaite) sur un compte ; pas les runs d'essai sans compte. Une run terminée ne peut plus être modifiée                                                                                                                                                                                                          |
| Vérification            | La run se joue dans le navigateur : le serveur ne la rejoue pas, il vérifie seulement que les chiffres sont plausibles (vague 1 à 10, victoire seulement à la 10e, ennemis et XP bornés)                                                                                                                                                        |
| Taille des vagues       | Budget d'XP calculé au niveau 3 (celui du magicien au départ) : les vagues ne grossissent plus quand il monte de niveau                                                                                                                                                                                                                         |
| Ennemis d'élite         | Ajustement d'élite du Monster Core (niveau +1, +2 partout, +2 aux dégâts, PV +10) : kobold éclaireur et zombi pestiféré (vague 8), orques et loups (vagues 9 et 10) ; deux orques vétérans d'élite gardent le chef                                                                                                                              |
| Budgets                 | 40, 60, 80, 120, 150, 150, 115, 210, 150, 130 : réglés par simulation ; ils ne croissent pas toujours, car à XP égale les orques pèsent bien plus que gobelins et morts-vivants contre le fortin                                                                                                                                                |
| Simulation de référence | 96 runs (12 magiciens × 8 graines) : 28 % de victoires ; la défaite devient plus probable vague après vague (≈ 7 % aux vagues 5 et 6, 10 à 12 % aux vagues 7 et 8, 24 % à la 9e, 46 % au chef) ; aucune défaite aux vagues 1 à 4                                                                                                                |
| Joueur simulé           | L'IA du jeu : elle reste dans la cour, lance ses sorts sur l'ennemi le plus fort ou la meilleure zone, prend des gardes et des chausse-trappes. Elle ne convoque pas, n'utilise ni métamagie, ni parchemins, ni potions : un joueur humain fait mieux, surtout avec l'école Frontière (16 % de victoires simulées), qui vit de ses convocations |

## Hypothèses retenues au lot 8 (étape 1)

| Sujet                 | Choix                                                                                                                                                                                                                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hauteurs              | Un niveau de hauteur = 5 ft ; les yeux d'une créature de taille moyenne sont à 5 ft au-dessus de son sol ; un mur cache ce qui est derrière s'il dépasse la ligne de vue                                                                                                               |
| Abri par le décor     | Obstacle qui coupe la ligne à moins de 5 ft de sa hauteur : abri standard (+2) ; meurtrière : abri important (+4) ; fenêtre : abri standard ; un angle de mur frôlé : abri standard. On voit par-dessus ce qui est à son contact (parapet, muret)                                      |
| Palissade et porte    | Hautes de 15 ft : elles coupent la vue et les tirs (avant, elles donnaient un abri) ; barricade 5 ft ; cœur du fortin 5 ft                                                                                                                                                             |
| Lumière (Player Core) | Une source éclaire en lumière vive jusqu'à son rayon, en lumière faible jusqu'au double. Torche et brasero : 20 ft (le rayon du brasero est une hypothèse, celui d'une torche) ; lanterne à capote : 30 ft (règle du Player Core) ; sort Lumière : 20 ft, 60 ft au rang 4              |
| Nuit au fortin        | Le fortin de la survie est dans le noir : 4 braseros dans la cour, la lanterne du magicien ; le reste dépend des sens                                                                                                                                                                  |
| Sens                  | Lumière faible : créature masquée (test nu DD 5) sauf vision nocturne ; noir : invisible sauf vision dans le noir (en noir et blanc). Elfes : vision nocturne ; nains, gobelins, orcs, kobolds, morts-vivants : vision dans le noir ; rats, loups, vipères : vision nocturne et odorat |
| Sort Lumière          | Ajouté aux tours de magie arcaniques ; 4 orbes au plus par lanceur (le plus ancien disparaît) ; dure jusqu'aux préparatifs quotidiens (en survie : la fin de la vague) ; hors combat, il se lance sans compter les actions                                                             |
| Ce que voit le joueur | Le personnage actif ; pendant le tour d'un ennemi : le dernier de vos personnages à avoir joué ; hors combat : le personnage sélectionné. Vos alliés restent toujours affichés                                                                                                         |
| Mémoire du terrain    | Gardée par carte dans le navigateur (partie sauvegardée) ; pour une partie sans sauvegarde, le temps de la séance                                                                                                                                                                      |
| Étape 1 seulement     | L'affichage suit la vue ; les murs coupent la ligne d'effet et donnent l'abri. La détection (masqué, caché, non détecté) vient de l'étape 2                                                                                                                                            |

## Hypothèses retenues au lot 8 (étape 2)

| Sujet                    | Choix                                                                                                                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| États de détection       | Observé, masqué (test nu DD 5), caché (case connue, test nu DD 11, il vous prend au dépourvu), non détecté (on ne peut pas le viser, il vous prend au dépourvu), inaperçu (non détecté, en plus)      |
| Ouïe                     | Une créature qu'on ne voit pas est entendue, donc cachée, jusqu'à 60 ft (hypothèse) ; au-delà, non détectée. Hors combat, on n'affiche que ce qu'on voit                                              |
| Alliés et ouvrages       | Un camp sait toujours où sont ses membres ; palissade, porte, barricade et cœur sont connus de tous                                                                                                   |
| Test nu raté             | L'action est perdue (elle compte pour les attaques multiples) ; un sort de zone n'en demande pas                                                                                                      |
| Frapper au hasard        | Mode « Frapper » sur une case : si une créature non détectée s'y trouve, test nu DD 11 puis attaque, en secret (le journal dit seulement si l'on a touché quelque chose). Sinon, coup dans le vide    |
| Se heurter               | Un déplacement qui passe par la case d'une créature non détectée s'arrête juste avant ; on sait alors où elle est (cachée)                                                                            |
| Se cacher                | 1 action ; face à chaque adversaire qui ne vous voit qu'à travers un abri (standard ou important), dans la pénombre ou pas du tout : Discrétion contre son DD de Perception ; réussite : caché        |
| Être furtif              | 1 action, moitié de la Vitesse ; abri de la case d'arrivée seulement (+2 ou +4, hypothèse). Réussite : non détecté ; échec : caché ; échec critique : repéré (caché si l'adversaire est dans le noir) |
| Chercher                 | 1 action ; explosion de 15 ft autour d'une case en vue (le cône de 30 ft n'est pas proposé) ; Perception contre le DD de Discrétion                                                                   |
| Rester caché             | Toute action autre que Se cacher, Être furtif, Faire un pas ou Chercher révèle ; une Frappe garde d'abord la cible prise au dépourvu. Perdre son abri face à un adversaire qui vous voit révèle aussi |
| Éviter d'être remarqué   | Initiative en Discrétion : face à chaque ennemi dont on bat le DD de Perception, et qui ne vous voit pas sans obstacle, on commence inaperçu                                                          |
| Jets secrets             | Les jets de Discrétion et de Chercher du groupe sont montrés (le MJ les ferait en secret) ; le journal ne nomme pas les adversaires hors de vue                                                       |
| IA                       | Les ennemis ne visent que ce qu'ils détectent (vue ou ouïe), avec les mêmes tests nus ; sans personne à portée d'oreille, ils Cherchent autour d'eux. Ils ne se cachent pas eux-mêmes                 |
| Discrétion non entraînée | Modificateur de Dextérité                                                                                                                                                                             |

## Hypothèses retenues au lot 8 (étape 3)

| Sujet              | Choix                                                                                                                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Carte              | 36 × 36, la nuit. Sol à 5 ft ; fossé en anneau, pont devant la porte (est), passerelle devant la poterne (ouest) ; palissade de 15 ft ; chemin de ronde 10 ft au-dessus de la cour ; 4 tours de pierre ; donjon au centre             |
| Fossé              | Eau peu profonde : terrain très difficile, berges en pente (on y patauge ; la nage n'est pas codée)                                                                                                                                   |
| Chemin de ronde    | On voit et on tire par-dessus la palissade (abri standard), et on y est vu du dehors. Au-dessus de la porte, de la poterne et des brèches, il passe sur un tablier : on circule dessous                                               |
| Tours              | Murs de 25 ft percés de meurtrières (abri important, infranchissables) ; plate-forme à 15 ft reliée au chemin de ronde                                                                                                                |
| Donjon             | Murs de 20 ft, porte à l'est, trois fenêtres larges (abri standard ; on peut les franchir en escaladant, DD 10) ; le cœur du fortin au rez-de-chaussée ; toit-terrasse à 15 ft par un escalier                                        |
| Dehors             | Butte de 20 ft au nord (on y voit une partie de la cour) ; tour en ruine au sud-est ; sous-bois (feuillage) ; rochers ; boue                                                                                                          |
| Feuillage          | Une créature dans un sous-bois, ou vue à travers (sous 10 ft de haut), est masquée ; le sous-bois est un terrain difficile                                                                                                            |
| Lumière            | Braseros dans la cour et au bout du pont, torches en haut de la palissade (20 ft) : le pied du mur est éclairé, le reste est dans le noir                                                                                             |
| Escalader          | Player Core p. 234 : 1 action, Athlétisme ; 5 ft par réussite (10 sur une critique), rien sur un échec, chute sur un échec critique (moitié de la hauteur en dégâts, à terre). Pris au dépourvu pendant l'escalade                    |
| DD d'escalade      | DD simples du GM Core selon la paroi (hypothèses) : palissade de rondins 15 (« entraîné »), mur de pierre 20 (« expert »), fenêtre 10, rebord de 10 ft ou plus 15                                                                     |
| Pendant l'escalade | La créature reste sur sa case jusqu'en haut ; une autre action l'interrompt (elle redescend sans dommage). Mains libres : on considère que l'arme est rangée le temps de grimper                                                      |
| Qui escalade       | Les animaux sans Vitesse d'escalade, non ; l'araignée chasseresse grimpe sans test (Vitesse d'escalade de 25 ft). L'IA grimpe si elle a au moins 45 % de chances par action et qu'aucun ouvrage à sa portée ne tombera en deux rounds |
| IA et ouvrages     | Pour forcer le passage, l'IA frappe d'abord ce que ses coups entament (la Solidité 10 de la palissade arrête les petites armes) : barricades, porte, poterne                                                                          |

## Hypothèses retenues au lot 8 (étape 4)

| Sujet                   | Choix                                                                                                                                                                                                    |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Budgets des vagues      | 40, 50, 60, 90, 110, 110, 80, 120, 100, 90 (au lieu de 40 à 210) : la nuit, le fossé et le cœur au fond du donjon changent la défense                                                                    |
| Chef de guerre          | Accompagné de deux orques vétérans ordinaires (au lieu de deux d'élite)                                                                                                                                  |
| Cœur du fortin          | 80 PV (au lieu de 60, choix de jeu) : on l'atteint désormais par la porte ou les fenêtres du donjon                                                                                                      |
| Défenseurs (IA)         | Gardes (et magicien simulé) montent au créneau face à l'ennemi, et redescendent dès qu'un ennemi entre dans l'enceinte                                                                                   |
| Simulation de référence | 48 runs (12 magiciens × 4 graines) : 38 % de victoires ; aucune défaite avant la vague 5 ; la plupart des défaites aux vagues 9 et 10. L'IA ne lance pas Lumière, ne se cache pas : un joueur fait mieux |

## Hypothèses retenues au lot 9 (étape 1)

Règles relevées : Croc-en-jambe, Saisir, Pousser, Désarmer (Player Core p. 234-236), Feinter (p. 239), états empoigné et entravé (p. 444-447).

| Sujet                      | Choix                                                                                                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tailles                    | Aucune règle de taille (toutes les créatures du jeu sont Petites ou Moyennes) : on peut toujours tenter la manœuvre                                                                                    |
| Athlétisme des héros       | Kael et Bram sont entraînés (+7 au niveau 1, croît avec le niveau) ; les autres utilisent leur Force                                                                                                   |
| Désarmer                   | Réservé aux créatures entraînées en Athlétisme (règle) ; un monstre est entraîné s'il a une valeur d'Athlétisme                                                                                        |
| Arme utilisée              | Une arme avec le trait de la manœuvre (masse, massue : Pousser ; rapière, coup-de-poing : Désarmer) ; sinon une main libre. Les runes ne s'ajoutent pas                                                |
| Malus d'attaques multiples | Les manœuvres comptent comme une attaque (trait attaque) ; Feinter non. À terre ne donne pas de malus au test (ce n'est pas un jet d'attaque)                                                          |
| Saisir, échec critique     | Celui qui tente tombe à terre (la cible choisirait entre le saisir et le faire tomber : on retient la chute)                                                                                           |
| Prise                      | Cesse si celui qui tient bouge, s'éloigne, ou à la fin de son prochain tour ; entravé : plus de Frappe ni de sort à composante gestuelle                                                               |
| Pousser                    | Celui qui pousse suit toujours la cible, de la même distance, sans provoquer de réaction ; une cible bloquée par un mur ou une créature s'arrête devant                                                |
| Arme lâchée                | Reste au sol sur la case de son porteur ; récupérée automatiquement à la fin du combat (objets non perdus)                                                                                             |
| Mains                      | Lâcher une main d'une arme à deux mains est une action libre ; la reprendre, Interagir (1 action, gratuit hors combat). Kael (épée et bouclier sanglé) n'a pas de main libre : il doit ranger son épée |
| IA ennemie                 | Les ennemis ne tentent pas encore de manœuvres d'eux-mêmes (hors capacités déjà codées : Renversement, Empoignade)                                                                                     |

## Hypothèses retenues au lot 9 (étape 2)

Règles relevées : Retarder (Player Core p. 416), points d'héroïsme (p. 413).

| Sujet                    | Choix                                                                                                                                                                                                                                                                        |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Retour d'un tour retardé | On choisit en retardant après quelle créature revenir (à la table, on le décide au fil des tours). Sa place d'initiative change pour la suite du combat                                                                                                                      |
| Créature attendue morte  | Si elle ne finit plus de tour, le héros reprend sa place habituelle au round suivant, ses actions du tour retardé perdues (règle du round entier)                                                                                                                            |
| Effets en retardant      | Les effets de fin de tour ont lieu tout de suite (dégâts persistants, effrayé qui baisse, durées qui finissent) ; plus de réaction jusqu'au retour                                                                                                                           |
| Gagner des points        | 1 au départ, +1 par vague repoussée (survie) ou par étape de quête franchie (campagne), 3 au plus ; une partie sauvegardée avant le lot 9 compte 1 point par héros                                                                                                           |
| Qui en a                 | Les héros joués (prétirés, magicien de la survie) ; pas les gardes, ni les créatures convoquées                                                                                                                                                                              |
| Relance                  | Proposée après un jet raté du héros : Frappe, attaque de sort, sauvegarde, compétence (manœuvres, Démoraliser, S'échapper…). Pas sur un jet déjà relancé par Chance halfeline (deux effets de fortune), ni sur les tests de Discrétion, de récupération, d'initiative ou nus |
| Rétablissement héroïque  | Proposé seulement quand l'état mourant d'un héros déjà mourant augmenterait (pas au début de son tour) ; sans réponse : oui s'il allait mourir, non sinon                                                                                                                    |
| IA et simulation         | L'IA ne retarde jamais ; dans la simulation, le magicien n'utilise ses points que pour ne pas mourir                                                                                                                                                                         |

## Hypothèses retenues au lot 9 (étape 3)

Règles relevées : traits d'armes (Player Core p. 282-283), groupes et effets critiques spécialisés (p. 283), étourdi (p. 445), maladroit (p. 443). Accès aux effets critiques : guerrier (Maîtrise martiale, niveau 5), barbare (Brutalité, niveau 5), rôdeur (Expertise martiale du rôdeur, niveau 5), roublard (Astuces martiales, niveau 5).

| Sujet                   | Choix                                                                                                                                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Polyvalente             | Le jeu choisit le type de dégâts le plus efficace contre la cible (résistances, faiblesses, immunités) ; à égalité, le type de base                                                                                |
| À deux mains (bâton)    | Le dé d8 s'applique dès que l'autre main est libre, sans action pour changer de prise                                                                                                                              |
| Lancer                  | Dextérité à l'attaque, Force aux dégâts ; l'arme tombe sur la case de la cible ; elle se ramasse depuis sa case ou une case voisine (1 action), sinon en fin de combat                                             |
| Allonge                 | Pas d'arme d'hast : l'allonge de 10 ft n'est pas gérée                                                                                                                                                             |
| Effets critiques, accès | Kael : groupe épée ; Bram : en rage ; Lyra : contre sa proie ; Sora : cible au dépourvu, arme agile ou de finesse. Les héros de la campagne sont niveau 1 : ces effets serviront aux renforts de niveau 5 (lot 11) |
| DD de classe            | 10 + attribut clé + niveau + 2 (qualifié) ; Kael et Bram : Force, Lyra et Sora : Dextérité                                                                                                                         |
| Hache                   | La première créature ennemie voisine de la cible, à l'allonge de l'attaquant, dont la CA de base est sous le résultat de l'attaque                                                                                 |
| Arc                     | « Contre une paroi » : une case voisine infranchissable (mur, rebord) ; la flèche se retire avec S'échapper (DD 10) au lieu d'Interagir + Athlétisme                                                               |
| Saignements             | Pas de cumul : on garde le saignement le plus fort                                                                                                                                                                 |
| Étourdi                 | Codé dès cette étape (fronde) : ne peut pas agir ; au début de son tour, perd autant d'actions (le ralenti compte dedans)                                                                                          |

## Hypothèses retenues au lot 9 (étape 4)

Règles relevées : états du Player Core (p. 442-447) : aveuglé, ébloui, assourdi, fatigué, drainé, condamné, confus, fasciné, accéléré (étourdi : étape 3). Les sorts et monstres qui les infligent arrivent aux lots 10 et 12 : cette étape code les règles des états, testées seules.

| Sujet                     | Choix                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aveuglé                   | Ne voit rien : les créatures entendues (30 ft) sont cachées (test nu DD 11), les autres non détectées ; −4 de statut en Perception. Le terrain ne devient pas difficile (non géré)                                                                                                                                                                       |
| Ébloui                    | Tout ce qu'il voit lui est masqué (test nu DD 5) ; aveuglé l'emporte                                                                                                                                                                                                                                                                                     |
| Assourdi                  | N'entend plus : une créature hors de vue lui est non détectée ; −2 de statut à l'initiative                                                                                                                                                                                                                                                              |
| Fatigué, drainé, condamné | Fatigué : −1 à la CA et aux sauvegardes ; drainé N : −N en Vigueur, PV max − N × niveau ; condamné N : mort à mourant 4 − N. En survie, le repos entre deux vagues ôte fatigué et baisse drainé et condamné de 1 ; la campagne n'ayant pas de repos, ils cessent avec le combat                                                                          |
| Confus                    | Ses actions partent seules : Frappe contre une créature au hasard (au contact d'abord, alliés compris), lui-même s'il n'a personne (touché d'office, sans critique) ; il ne se déplace pas pour aller frapper. Pris au dépourvu, ni réaction ni Retarder ; test nu DD 11 pour en sortir à chaque dégât d'attaque ou de sort (pas les dégâts persistants) |
| Fasciné                   | −2 de statut en Perception et en compétences ; interdit Démoraliser, Chercher, Chasser une proie, les sorts et Maintenir, sauf s'ils ne visent que sa source ; une action hostile ciblée contre lui ou un allié y met fin (pas une zone sans cible)                                                                                                      |
| Accéléré                  | Une action de plus au début du tour, utilisable seulement pour Frapper ou Marcher (comme Rapidité)                                                                                                                                                                                                                                                       |
| Simulation de référence   | Après le lot 9 : 48 runs → 60 % de victoires (38 % au lot 8, mêmes budgets). Le magicien simulé ne dépense ses points d'héroïsme que pour ne pas mourir ; les défaites restent surtout aux vagues 9 et 10 (cœur détruit : 14, plus personne pour défendre : 5)                                                                                           |

## Hypothèses retenues au lot 10 (étape 1)

Règles relevées : Player Core (Remaster), chapitre 7 (sorts) et p. 299 (traditions). Les quatre listes (arcanique, divine, occulte, primordiale) sont celles du livre pour les sorts codés ; 20 sorts nouveaux des rangs 0 à 3 : Hébétement, Fouet de vitalité, Ignition, Morsure du froid, Assistance divine, Injonction, Affaiblissement, Couleurs étourdissantes, Coup de tonnerre, Sanctuaire, Apaisement, Frappe assurée, Arme runique, Flou, Explosion sonore, Résistance aux énergies, Rapidité, Cécité, Éclair, Héroïsme.

| Sujet                   | Choix                                                                                                                                                                                           |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Listes                  | Le prêtre prépare dans toute la liste divine (comme dans les règles) ; le magicien de survie a tous les sorts arcaniques codés dans son grimoire ; l'ensorceleur et le barde viennent au lot 11 |
| Une fois par combat     | Assistance divine, Frappe assurée et Cécité rendent la cible immunisée « 1 heure » ou « 10 minutes » : ici, jusqu'à la fin du combat                                                            |
| Assistance divine       | +1 de statut au prochain jet d'attaque, de sauvegarde ou de compétence (pas la Perception) avant le début du prochain tour du lanceur ; ne se cumule pas avec Héroïsme (le plus fort)           |
| Injonction              | Seul l'ordre « À terre ! » est codé : sur un échec, la cible se jette à terre au début de son tour (1 action) ; sur un échec critique, elle y passe tout son tour. Pas de réaction d'ici là     |
| Sanctuaire              | Vaut contre toute action d'attaque visant la créature (Frappe, manœuvre, attaque de sort) ; il cesse dès que la créature protégée vise un ennemi ou lance un sort offensif                      |
| Couleurs étourdissantes | « Étourdi pendant 1 round » (échec critique) : la créature perd ses 3 prochaines actions ; aveuglé pendant 1 minute                                                                             |
| Cécité                  | Échec critique : aveuglé de façon permanente → jusqu'à la fin du combat (les sorts de guérison de la cécité ne sont pas codés)                                                                  |
| Coup de tonnerre        | La pénalité aux créatures en armure de métal n'est pas codée                                                                                                                                    |
| Apaisement              | Le bonus de +2 contre les effets mentaux n'est pas codé (seuls les soins)                                                                                                                       |
| Arme runique            | +1 d'objet à l'attaque et un dé de dégâts de plus (frappe), sans effet si l'arme a déjà mieux                                                                                                   |
| Résistance aux énergies | Résistance 5 à l'énergie choisie (10 minutes) ; le rang 4 et plus n'est pas codé                                                                                                                |
| Parchemins et baguettes | Survie : 12 parchemins et 3 baguettes de sorts arcaniques ajoutés chez l'intendant (prix du GM Core) ; les autres traditions viendront avec les renforts du lot 11                              |

## Hypothèses retenues au lot 10 (étape 2)

Règles relevées : Player Core : Invisibilité (p. 339), Voir l'invisible (p. 355), Vision dans le noir et Ténèbres (p. 322), Dissipation de la magie (p. 325), contre-action (p. 431), Contresort (p. 186).

| Sujet                   | Choix                                                                                                                                                                                                                                                                                                           |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Invisibilité            | Non détectée de tous ; ceux qui la voyaient au moment du sort la savent cachée (précision de Paizo). Chercher la rend cachée ; elle reste cachée jusqu'à ce qu'elle soit furtive. Une action hostile (Frappe, manœuvre, sort offensif) y met fin après coup ; au rang 4 : 1 minute, sans fin à l'action hostile |
| Voir l'invisible        | Les créatures invisibles sont masquées (test nu DD 5) pour le lanceur                                                                                                                                                                                                                                           |
| Vision dans le noir     | Sur soi au rang 2, sur un allié au contact à partir du rang 3 ; comme tous les effets, elle cesse à la fin du combat                                                                                                                                                                                            |
| Ténèbres                | Les cases de l'explosion sont dans le noir, lumières comprises ; sans vision dans le noir, on n'y voit rien et on ne voit pas au travers (ligne de vue coupée). Les créatures avec vision dans le noir voient normalement (gobelins, kobolds, Bram)                                                             |
| Contre-action           | d20 + modificateur d'attaque de sort (statuts compris) contre le DD du sort visé ; rang du sort contre rang de l'effet : réussite critique +3, réussite +1, échec : rang inférieur, échec critique : rien                                                                                                       |
| Dissipation de la magie | « 1 effet de sort » choisi par le jeu : sur un allié, l'effet hostile de plus haut rang ; sur un ennemi, son effet bénéfique (sinon sa convocation) ; sur une case vide, des Ténèbres (sinon une Graisse). Refusée s'il n'y a rien                                                                              |
| Contresort              | Don de magicien de niveau 1 proposé au magicien de survie (Fenn ne l'a pas). Il faut voir le lanceur et avoir sa réaction ; le jeu dépense l'emplacement de plus haut rang. Aucun ennemi ne lance de sort avant le lot 12                                                                                       |
| Rang des effets         | Tout effet posé par un sort garde le rang de lancement et le DD du lanceur (pour la contre-action)                                                                                                                                                                                                              |

## Hypothèses retenues au lot 10 (étape 3)

Règles relevées : GM Core (runes p. 224-239, potions et élixirs), Player Core 2 (élixir de vie p. 288). Prix du jeu (choix du lot 10) : le prix officiel jusqu'au niveau d'objet 4, le quart au-delà (rune enflammée : 500 po → 125 po).

| Sujet              | Choix                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gravure            | Instantanée, hors combat, sans jet d'Artisanat ; la rune est consommée. Une rune de puissance plus forte remplace l'ancienne (pas de remboursement). Les runes restent sur l'arme du personnage (par type d'arme)                                                                                                                                                                                                                                             |
| Runes de propriété | Autant que la valeur de la rune de puissance ; la rune de frappe ne compte pas. Sanglante : arme de corps à corps perforante ou tranchante seulement                                                                                                                                                                                                                                                                                                          |
| Effets codés       | Enflammée, glaciale, électrique, tonnerre, corrosive : +1d6 de leur énergie (doublé sur un critique) ; critiques : feu persistant 1d10, ralenti 1 (Vigueur DD 24), arc à deux ennemis à 10 ft (même montant), assourdi (Vigueur DD 24 ; échec critique : jusqu'à la fin du combat). Effroyable : effrayé 1. Vitalisante : 1d6 vitalité persistante contre un mort-vivant, affaibli 1 sur un critique. Les dégâts de la corrosive à l'armure ne sont pas codés |
| Armure             | Puissance : CA ; résilience : +1 d'objet aux sauvegardes ; ombre : +1 en Discrétion ; glissante : +1 en Acrobaties pour S'échapper ; résistance aux énergies : 5 (une rune par énergie). La restriction « armure légère ou intermédiaire » de la rune d'ombre n'est pas vérifiée                                                                                                                                                                              |
| Survie             | Les runes remplacent « rune d'arme +1 » et « habits d'explorateur +1 » chez l'intendant (les anciennes restent valables dans les parties en cours) ; la rune d'armure +1 coûte désormais 40 po au lieu de 160 (prix du jeu)                                                                                                                                                                                                                                   |
| Potions, élixirs   | Potion de soins modérée, potion d'invisibilité (sort de rang 2), élixirs de vie mineur et inférieur (+1 d'objet contre les poisons), élixir de vision dans le noir, antidote inférieur (+2). Comme les effets de sorts, leurs effets cessent à la fin du combat ; ceux qui ne soignent pas se boivent donc en combat                                                                                                                                          |
| Bonus d'objet      | Ils ne se cumulent pas : contre un poison, on garde le meilleur de la rune de résilience et de l'élixir                                                                                                                                                                                                                                                                                                                                                       |

## Hypothèses retenues au lot 10 (étape 4)

Règles relevées : GM Core, objets portés (p. 285-293) : bracelets de déviation des projectiles, bottes de bond, bracelet de vitesse (Bracelet of Dashing), gants du guérisseur, ceinture de levage, masque de démon.

| Sujet                   | Choix                                                                                                                                                                                                                                                                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Port                    | Un objet porté agit dès qu'il est dans le sac (investi d'office, sans la limite de 10 objets investis) ; deux exemplaires ne se cumulent pas                                                                                                                                                                                                      |
| Une fois par jour       | Devient « une fois par combat » (comme les baguettes : une fois par vague en survie)                                                                                                                                                                                                                                                              |
| Bonus d'objet           | Ils ne se cumulent pas entre eux : bracelet de vitesse et rune glissante pour S'échapper, le meilleur des deux                                                                                                                                                                                                                                    |
| Bottes de bond          | +5 ft de Vitesse pendant les combats ; les bonus aux sauts (Bond, sauts en hauteur et en longueur) ne sont pas codés                                                                                                                                                                                                                              |
| Gants du guérisseur     | +1 en Médecine (Médecine de guerre) ; Toucher guérisseur sur un allié vivant au contact, pas sur soi (« adjacent »)                                                                                                                                                                                                                               |
| Masque de démon         | Terreur de rang 1, DD 20, sur une créature à 30 ft en ligne d'effet ; sans effet sur une créature sans esprit                                                                                                                                                                                                                                     |
| Butin en survie         | Après chaque vague, un consommable tiré au sort selon la vague (potion, élixir, antidote) ; après une vague avec une élite, une rune ou un objet porté de niveau au plus celui du magicien + 1, qu'il n'a pas déjà                                                                                                                                |
| Butin en campagne       | Coffre d'Aldric : rune de puissance d'arme +1, gants du guérisseur, élixirs de vie ; butin des gobelins : bracelets de déviation, antidote, élixir de vision dans le noir                                                                                                                                                                         |
| Simulation de référence | Après le lot 10 : 48 runs → 52 % de victoires (60 % au lot 9). Le joueur simulé achète et grave la rune d'armure +1 (40 po) au lieu des habits +1 (160 po), et grave les runes reçues ; il n'active pas les objets portés. L'écart reste dans le bruit d'une série de 48 runs (environ ±7 points) ; la difficulté des vagues n'a pas été modifiée |

## Hypothèses retenues au lot 11 (étapes 1 et 2)

Règles relevées : Player Core (barde p. 94-101, Hymne de courage p. 370, Contre-représentation p. 370, Composition persistante p. 371 ; progression du guerrier, du rôdeur, du roublard et du prêtre ; DD par niveau p. 503), Player Core 2 (ensorceleur p. 144-151, lignage draconique p. 150, Volée de griffes p. 263, Puissance ensorcelée ; barbare p. 72-75, Pas furieux).

| Sujet                       | Choix                                                                                                                                                                                                                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Où jouer barde, ensorceleur | Mode survie seulement, comme renforts ; la campagne garde ses six prétirés                                                                                                                                                                                                                                          |
| Muse et lignage             | Fixés : barde maître de musique (Composition persistante, Apaisement), ensorceleur draconique arcanique (dons du sang : Bouclier, Terreur, Invisibilité, Rapidité)                                                                                                                                                  |
| Renforts                    | Les cinq prétirés (sauf le magicien, déjà le héros) et les deux nouveaux ; 80 po pour la run (prix du jeu) ; deux au plus en plus des gardes ; joués par le joueur ; au niveau du magicien (3 à 5), montent avec lui                                                                                                |
| Récompense                  | Après les vagues 2, 5 et 8, la récompense « Renfort » est un personnage tiré au sort parmi ceux qui peuvent venir (sinon des gardes, comme avant)                                                                                                                                                                   |
| Chute et mort               | À terre à la fin de la vague (mourant ou inconscient) : il se relève à 1 PV (les autres récupèrent la moitié des PV perdus) ; mort : perdu pour la run, il ne peut pas être réengagé                                                                                                                                |
| Progression                 | Capacités de classe aux niveaux 3 et 5 (maîtrises, Pas furieux, attaque sournoise 2d6, source divine au rang le plus haut, emplacements), primes d'attributs du niveau 5 ; un don général au niveau 3 (Robustesse le plus souvent)                                                                                  |
| Dons fixés                  | Seuls des dons déjà codés : Allonge de sort (barde 2, ensorceleur par Ambition naturelle), Élargissement de sort (ensorceleur 2) ; les autres dons de classe et de compétence des niveaux 2 et 4 ne sont pas modélisés                                                                                              |
| Maîtrise du guerrier        | Maître dans toutes ses armes au niveau 5 (les règles : un groupe, ici les épées : Kael n'a qu'une épée longue)                                                                                                                                                                                                      |
| Lancement spontané          | Un emplacement lance n'importe quel sort du répertoire de son rang ; un sort emblématique (niveau 3 : un par rang) se lance aussi dans un emplacement plus haut, intensifié                                                                                                                                         |
| Compositions                | Une par tour ; un nouvel Hymne remplace le précédent ; l'Hymne touche les alliés dans l'émanation au moment du lancement (gardes et convocations compris)                                                                                                                                                           |
| Composition persistante     | DD standard du niveau de l'allié le plus haut dans la zone (barde compris) ; l'échec critique compte comme un échec (1 round, point gardé)                                                                                                                                                                          |
| Contre-représentation       | Réaction et 1 point de focalisation, décidées avant le jet ; le test de Représentation sert à tous les alliés à 60 ft du barde pour le même effet (Injonction : auditif ; Couleurs étourdissantes : visuel)                                                                                                         |
| Puissance ensorcelée        | Bonus de statut = rang aux dégâts d'un sort lancé depuis un emplacement (une fois par cible) ; sans cumul avec l'Hymne ou Brûle-le ! (le plus fort) ; les sorts de soins de l'ensorceleur ne sont pas dans son répertoire                                                                                           |
| Magie du sang               | Peau écailleuse : +1 de statut à la CA pendant 1 round, pour l'allié visé par le sort de lignage, sinon pour l'ensorceleur ; déclenchée par Terreur, Invisibilité, Rapidité (emplacement) et Volée de griffes                                                                                                       |
| Volée de griffes            | Une seule cible permise ; les deux attaques comptent toujours pour deux dans le malus d'attaques multiples                                                                                                                                                                                                          |
| Bonus de statut             | Bénédiction, Cri de guerre, Hymne, Héroïsme, fortifié, Assistance divine : le plus fort compte (avant : le premier de la liste)                                                                                                                                                                                     |
| Simulation de référence     | Après le lot 11, 48 runs : 92 % de victoires quand le joueur simulé engage deux renforts dès qu'il a 80 po (prêtre, puis guerrier…) et prend les renforts en récompense ; 58 % sans aucun renfort (`npm run sim -- --sans-renforts`, 52 % au lot 10 : dans le bruit). La difficulté des vagues n'a pas été modifiée |

## Refonte du HUD (avant le lot 12)

| Sujet           | Choix                                                                                                                                                          |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Visée           | Dès qu'une action attend sa cible, la barre devient un bandeau d'une ligne (sort, rang, zone, DD) ; curseur en croix ; Échap ou clic droit sans glisser annule |
| Barre d'actions | Hauteur fixe, façon BG3 : onglets (Actions, Déplacement, Sorts, Manœuvres, Objets), deux rangées de boutons au plus, pages au-delà (touche 0)                  |
| Sorts           | Un bouton par sort ; rang, nombre d'actions, créature ou énergie dans un petit menu au-dessus (seulement s'il y a un choix) ; détails dans l'infobulle         |
| Onglet retenu   | Par personnage : un lanceur de sorts retrouve l'onglet Sorts à son tour suivant                                                                                |
| Journal         | Masqué (J) ; les jets flottent lentement au-dessus des pions (environ 2 s), avec leur nature, empilés quand ils se suivent                                     |
| Écran           | Aide masquée en combat (H) ; initiative compacte tout en haut ; bandeau de la survie sur une ligne ; la caméra centre au-dessus des barres                     |

## Hypothèses retenues au lot 12

Règles relevées : Monster Core (chauve-souris géante p. 40, diablotin d'air p. 146, gargouille p. 155, gobelins pyro, chantre de guerre et commando p. 175, harpie p. 193, aura p. 360), Monster Core 2 (araignée ogre p. 302), Book of the Dead (mage squelette p. 148), GM Core (porte simple en bois : Solidité 5, 20 PV).

| Sujet                 | Choix                                                                                                                                                                                                                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vol simplifié         | Un volant se déplace toujours en volant (sa Vitesse est sa Vitesse de vol) et se pose à la fin de chaque déplacement, sur une case praticable et libre ; jamais en l'air entre deux tours, donc ni attaque d'en haut ni chute                                                          |
| Ce qu'un volant passe | La palissade, la porte du fortin, les barricades, les fossés et le terrain difficile ; pas un mur plus haut que 15 ft au-dessus de sa case (tours, donjon), ni un toit (sous un toit, on vole à hauteur du sol) ; graisse et chausse-trappes : seulement sur la case où il se pose     |
| Qui vole              | Chauve-souris géante, gargouille, harpie (vagues de survie) et diablotin d'air convoqué (40 ft) ; le diablotin de terre (15 ft de vol) reste un marcheur                                                                                                                               |
| Taille                | Toutes les créatures tiennent une case (araignée ogre Très Grande comprise) ; l'allonge 10 ft de la hache-cheval du commando compte pour 5 ft                                                                                                                                          |
| Porte du donjon       | Ouverte au départ de la run ; les deux camps l'ouvrent et la ferment (Interagir, 1 action, manipulation : Frappe réactive possible ; libre hors combat) ; il faut des mains (un animal ne l'ouvre pas) ; on ne la ferme pas sur quelqu'un dans l'embrasure                             |
| Porte fermée          | Arrête le passage, la vue et les tirs ; on peut la briser (Solidité 5, 20 PV) : l'IA qui a des mains l'ouvre, une bête la brise, et seulement s'il n'y a aucun autre chemin ; réparée après la vague ; elle garde son état d'une vague à l'autre                                       |
| Battement d'ailes     | Réaction de la chauve-souris quand un ennemi adjacent lui inflige des dégâts au corps à corps : Frappe d'aile contre lui, puis contre un autre ennemi adjacent                                                                                                                         |
| Puanteur (harpie)     | Testée au début du tour de chaque ennemi de la harpie à 30 ft (pas en entrant dans l'aura) ; réussite : immunisé 1 minute ; échec : nauséeux 1 ; échec critique : nauséeux 1 et ralenti 1 tant qu'il reste nauséeux                                                                    |
| Vents affamés         | 2 actions, 20 ft, cible vue ; échec à la Vigueur (DD 21) : attirée sur la case libre au contact la plus proche d'elle ; puis Frappe de mâchoire si elle est au contact ; la maladie de la harpie (1d4 heures) n'a pas d'effet en combat                                                |
| Chant gobelin         | 1 action, deux ennemis à 30 ft ; Représentation contre leur DD de Volonté ; réussite : −1 de statut en Volonté et Perception 1 round (1 minute sur un critique) ; échec critique : immunisé 1 heure ; un assourdi n'est pas affecté                                                    |
| Lanceurs ennemis      | Pyro et chantre : spontanés ; mage squelette : sorts innés comptés comme des emplacements préparés ; seuls les sorts déjà dans le jeu sont repris (Projectile magique devient Barrage de force, Mains brûlantes Souffle de feu, Produire une flamme Allumage, Rayon de givre Engelure) |
| Mage squelette        | Pas de version remaster : profil du Book of the Dead (légal ORC/OGL), Perception +11 supposée ; immunités et résistances de mort-vivant squelette                                                                                                                                      |
| Échos et vue          | Écholocalisation de la chauve-souris comptée comme vision dans le noir                                                                                                                                                                                                                 |
| Lanceur sans sort     | Un lanceur ennemi qui n'a plus de sort utile et qui a une arme de corps à corps va au contact (avant : il attendait)                                                                                                                                                                   |

**Équilibrage du lot 12** (simulation : `npm run sim -- --seeds 4`, 48 runs, le joueur simulé engage deux renforts dès qu'il a 80 po et ferme la porte du donjon avant chaque vague) :

| Vague | Nom                            | Budget (avant) | Ennemis                                                           |
| ----- | ------------------------------ | -------------- | ----------------------------------------------------------------- |
| 1     | Éclaireurs gobelins            | 50 (40)        | gobelins                                                          |
| 2     | Bande gobeline                 | 70 (50)        | gobelins, commandos, pyros, chantres de guerre                    |
| 3     | Meute et nuée                  | 80 (60)        | loups, chauves-souris géantes                                     |
| 4     | Kobolds et chauves-souris      | 100 (90)       | kobolds, chauves-souris géantes                                   |
| 5     | Morts-vivants                  | 120 (110)      | squelettes, zombis                                                |
| 6     | Toiles et ailes                | 60 (110)       | araignée ogre faible (créature 4)                                 |
| 7     | Orques et gargouilles          | 80 (80)        | orques, gargouilles, chantres de guerre                           |
| 8     | Kobolds, morts-vivants et mage | 140 (120)      | mage squelette, kobolds, zombis, pyros                            |
| 9     | Horde orque et harpie          | 130 (100)      | harpie, orques, loups (élites compris)                            |
| 10    | Le chef de guerre              | 140 (90)       | chef de guerre, deux vétérans, orques, loups d'élite, gargouilles |

Résultat : **38 % de victoires** (38 % pour chaque école ; de 17 % pour les elfes à 50 % pour les gobelins) ; défaites surtout aux vagues 3-4 (volants contre le cœur), 6 (araignée ogre) et 7 (gargouilles). Sans aucun renfort (`--sans-renforts`) : 0 % (58 % au lot 11). Les budgets des vagues 6 et 7 baissent en XP mais ces vagues sont bien plus dures qu'avant (l'araignée ogre seule tuait une run sur deux à 80 XP). Ajustement faible (Monster Core p. 6) codé pour l'araignée ogre de la vague 6 (niveau 4, venin et toile DD 20).

## Habillage (étapes 1 à 6)

Figurines, portraits et textures peints avec Gemini (images marquées par Google comme générées par IA), puis découpés par `tools/assets/decoupe.py` (opencv et numpy) vers `packages/client/public/images`.

| Sujet     | Choix                                                                                                                                                                                                                                         |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Figurines | Une image par créature, animée en code (respiration, pas, élan, recul, chute), en miroir selon la direction ; sans image, l'ancien pion s'affiche                                                                                             |
| Camp      | Anneau au sol : rouge pour les ennemis, couleur du personnage pour les héros                                                                                                                                                                  |
| Portraits | Barre des héros, barre d'initiative, fiche, conversations, création du magicien                                                                                                                                                               |
| Magicien  | Figurine et portrait selon l'ascendance (elfe, humain, gobelin, orc)                                                                                                                                                                          |
| Boss      | Figurine et portrait propres à chacun, en 448 px pour rester nets                                                                                                                                                                             |
| Élites    | Les versions d'élite ou faibles ont l'image du profil de base                                                                                                                                                                                 |
| Terrain   | Huit textures raccordables, peintes case par case dans de grandes planches (`render/art.ts`) ; les règles, les hauteurs et le brouillard ne changent pas                                                                                      |
| Ouvrages  | Palissade, porte, barricades et porte du donjon peintes, intactes, abîmées (à la moitié des PV) ou détruites ; un pion caché derrière garde sa silhouette                                                                                     |
| Décor     | Arbres, rochers, caisses et puits remplacent les blocs isolés, fougères sur les fourrés (`render/scenery.ts`) : dessin seulement, hauteur, couverture et vue ne changent pas                                                                  |
| Objets    | Coffres, caisses, sacs de butin, torches, lanternes, chausse-trappes, engins de siège ; fenêtres et meurtrières dessinées sur les murs. Objets du sac : `images/objets/<id>.webp`                                                             |
| Scènes    | Une illustration par événement de la survie, une pour la victoire, une pour la défaite (`images/evenements`)                                                                                                                                  |
| Sorts     | `render/spellFx.ts` : incantation, trajet, impact ; l'image et la couleur viennent du type de dégâts, la forme du ciblage, avec quelques exceptions par sort. Les dégâts s'affichent à l'impact. Rien n'est montré d'une créature hors de vue |
| Écran     | Léger tremblement sur les gros sorts et les coups critiques, coupé si le système demande moins d'animations                                                                                                                                   |
| Coups     | Sang, os ou bois selon la cible, flèche au-delà de 15 ft, fumée quand un ouvrage tombe                                                                                                                                                        |
| Interface | Cadres de bois et de laiton, parchemin pour les conversations, les quêtes et la fiche : `render/skin.ts` (Phaser) et `ui/skin.css` (HTML) ; cadre et parchemin dessinés par `tools/assets/interface.py`                                       |
| Actions   | Tuiles façon BG3 : icône, touche, coût en losanges, nombre restant, nom ; détails au survol                                                                                                                                                   |
| Icônes    | `images/icones/<nom>.webp` : sorts, actions, reliques, pactes, ouvrages, cartes, lieux ; toutes peintes. `packages/client/test/images.test.ts` signale un sort, un objet, une créature ou un événement sans image                             |
| Polices   | Cinzel (titres) et Alegreya Sans modifiée (« Texte Jeu »), licence SIL OFL, dans `public/polices`                                                                                                                                             |

### Son (étape 6)

Musique « discrète entre les vagues, épique en combat » (choix de Rémi). Tout est sous licence CC0, sauf les deux musiques des menus (CC BY 4.0, auteurs à citer) ; auteurs dans le jeu, Menu → Crédits.

| Sujet        | Choix                                                                                                                                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Moteur       | `audio/engine.ts` : bruitages décodés en mémoire, musique lue au fil de l'eau, fondus entre ambiances ; la musique calme reprend où elle en était. Rien ne joue avant le premier clic (règle des navigateurs), ni quand l'onglet est caché |
| Quel bruit   | `audio/cues.ts` : arme et matière touchée, mort selon la créature, pas selon le sol, cri de chaque boss, actions de l'Intendance ; `render/spellFx.ts` : incantation, trajet et impact selon le type de magie                              |
| Musiques     | `audio/tracks.ts` : cinq calmes, six de combat, trois de boss, une victoire, une défaite, tirées au hasard. Pour en retirer une : l'enlever de `TRACKS` et de `PLAYLISTS`, et supprimer son fichier                                        |
| Réglages     | Menu → Réglages : volumes, écoute, musiques à écarter ; M coupe le son                                                                                                                                                                     |
| Fabrication  | `python3 tools/assets/sons.py SOURCES` : 135 bruitages montés couche par couche et 16 musiques coupées et mises au même niveau ; les collections à cloner sont listées en tête du fichier                                                  |
| Nouveau sort | Il prend le son de son type de dégâts, comme son effet                                                                                                                                                                                     |

## Corrections après le test joueur (décembre 2026)

Rapport : 35 points relevés en jouant à la souris sur les trois ponts. Rémi en a gardé 32 ; écartés : Tenir la position (25), Préparer une action (29), écran de défaite détaillé (34).

| Sujet                         | Choix                                                                                                                                                                                                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Récupération                  | Une vague repoussée rend la moitié des PV perdus (arrondie au supérieur) aux héros et aux gardes. Emplacements de sorts, baguettes et pouvoirs « une fois par jour » reviennent comme avant ; cœur et ouvrages sont réparés                                                                       |
| Montée de niveau              | Ajoute les PV gagnés, sans soigner le reste                                                                                                                                                                                                                                                       |
| Infirmerie (hypothèse)        | 1 po pour 5 PV, un blessé ou tous à la fois                                                                                                                                                                                                                                                       |
| Récompenses (hypothèse)       | Trois lots de même valeur en boutique : 25 po + 5 po par vague ; 80 po après les vagues 2, 5 et 8, si un renfort est proposé. Un lot trop maigre est complété en or. Une rune n’est proposée que si elle peut se graver tout de suite                                                             |
| Relique de boss               | À choisir parmi trois ; 80 po si le magicien en porte déjà quatre                                                                                                                                                                                                                                 |
| Gardes                        | 10 po partout (boutique et événements)                                                                                                                                                                                                                                                            |
| Se souvenir                   | Recall Knowledge, Player Core p. 231 ; DD selon le niveau, GM Core p. 52 ; après un échec, ce héros ne retente pas, GM Core p. 54. Hypothèses : une seule question (résistances, faiblesses, immunités), jet montré, savoir partagé par le groupe jusqu’à la fin de la partie, DD +2 pour un boss |
| Huile bouillante (hypothèse)  | Chaudron : 3 pièces, trois au plus ; une fois par vague, 2 actions : 4 cases à 15 ft, 4d6 feu, Réflexes DD 18 ; un garde voisin s’en sert seul                                                                                                                                                    |
| Herse                         | 4 pièces, sur une porte extérieure ; elle tombe quand la porte cède. Solidité 10, 40 PV (GM Core p. 252, structure en bois) ; porte et herse reviennent après la vague                                                                                                                            |
| Réparer (hypothèse)           | 2 actions et 2 pièces : 15 PV rendus au cœur ou à un ouvrage voisin. Dans la règle, réparer prend 10 minutes                                                                                                                                                                                      |
| Pièces de construction        | Le surplus se vend 1 po la pièce                                                                                                                                                                                                                                                                  |
| Fosse à pieux (invention)     | 3 pièces ; une fois par vague : autant de d6 perforants que le niveau du magicien, Réflexes de base au DD du niveau (GM Core p. 52), à terre sur un échec                                                                                                                                         |
| Baril incendiaire (invention) | 2 pièces, 8 PV ; détruit, il explose à 10 ft : autant de d6 de feu que le niveau, Réflexes de base ; amis, ennemis, ouvrages, et les autres barils en chaîne                                                                                                                                      |
| Étendard (invention)          | 4 pièces, 20 PV ; les défenseurs à 15 ft ont +1 de statut à l'attaque                                                                                                                                                                                                                             |
| Améliorer (invention)         | Cœur : 6 pièces, +20 PV, cinq fois ; ferrer un ouvrage : 2 pièces, +20 PV et Solidité +3                                                                                                                                                                                                          |
| Côtés d’arrivée               | Tirés dès la fin de la vague précédente et montrés par des flèches (`survival/sides.ts`)                                                                                                                                                                                                          |
| Vue de la garnison            | En survie, héros et gardes partagent ce qu’ils voient ; les règles de détection restent propres à chacun                                                                                                                                                                                          |
| Ennemis sans mort lente       | Morts-vivants et engins sont détruits à 0 PV, même par une arme non létale                                                                                                                                                                                                                        |
| Point d’héroïsme, réactions   | Pas de compte à rebours en solo ; 10 secondes en ligne                                                                                                                                                                                                                                            |
| Vitesse                       | V : ×1, ×2, ×4 pour les tours des autres ; F : passer jusqu’au tour de son héros                                                                                                                                                                                                                  |
| Sac                           | `ui/bagPanel.ts`, à la façon de Baldur's Gate 2 : figurine, emplacements, grille, détail ; tout se glisse.                                                                                                                                                                                        |

## Corrections après le test au village (24 décembre 2026)

Rapport : 35 points relevés en jouant une run Challenger entière à la souris. Rémi en a refusé un (le récapitulatif au début de son tour, 18) et a fait supprimer l'entraînement des gardes (28). Tout ce qui suit est une invention du jeu, sauf mention.

| Sujet                     | Choix                                                                                                                                                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Boss                      | La seconde phase part au coup qui passe la moitié des PV ; un boss ne meurt pas avant elle (il reste à 1 PV). Karnoth : 100 PV (65), budget 140 (80), une gargouille d'escorte                                                        |
| Visée                     | Portée dessinée au sol (au-delà du 1er facteur d'une arme : en jaune), distance et portée dans les refus, ennemis à portée depuis la case survolée, zone d'un sort ramenée à la case possible la plus proche (deux cases au plus)     |
| Marcher + Frapper         | Clic sur un ennemi hors d'allonge : trajet et chances, second clic pour confirmer ; si l'on est arrêté en chemin, la Frappe ne part pas                                                                                               |
| Barre d'actions           | 1 Frapper, 2 et 3 les actions de la classe, 4 Démoraliser, 5 Se souvenir, 6 Chercher, 7 Se mettre à l'abri, 8 Retarder ; le reste sous « En ce moment »                                                                               |
| Fin du tour               | Avec deux actions ou plus en réserve, il faut appuyer deux fois en 4 secondes                                                                                                                                                         |
| Métamagie                 | Se défait et rend l'action tant que rien n'a suivi                                                                                                                                                                                    |
| Trajets ennemis           | `survival/routes.ts` : plus court chemin de chaque arrivée annoncée jusqu'au cœur ; portes ouvertes, puis portes extérieures et barricades forcées, puis palissades. C'est une prévision : un ennemi peut s'arrêter pour un défenseur |
| Gardes                    | Postés à la souris dans l'enceinte ; ils y reviennent après chaque vague. Une recrue prend un poste libre, sinon arrive près du magicien                                                                                              |
| Ennemis qui traînent      | Dès le 3e round, sans défenseur à 30 ft, un ennemi marche sur le cœur                                                                                                                                                                 |
| Pièges                    | Fosse et baril à 15 ft d'une arrivée (30 ft pour le reste). Bilan après la vague : dégâts et morts des fosses, chausse-trappes, barils, huile et balistes                                                                             |
| Vague « Toiles et ailes » | Budget relevé de 65 à 90 à la vague 7                                                                                                                                                                                                 |
| Infirmerie, Challenger    | 1 po rend 1 PV à un héros, 3 à un garde                                                                                                                                                                                               |
| Gains des pactes          | Valeur égale à poids égal : 25, 45 ou 80 po pour huit vagues à venir, moins quand il en reste moins (`pactWorth`)                                                                                                                     |
| Renfort mort              | Ses objets (hors équipement de départ) et ses runes reviennent au magicien                                                                                                                                                            |
| Boutique                  | « Sert à… » ; une rune par héros à qui elle sert ; prix en pièces d'or entières dès 1 po                                                                                                                                              |
| Grimoire                  | `ui/grimoire.ts`, deux pages : glisser, ou cliquer le sort puis l'emplacement                                                                                                                                                         |

### Mode Challenger : paliers

Le palier 1 est ouvert à tous ; gagner à un palier ouvre le suivant, qui garde les règles des précédents (`survival/tiers.ts`). Le plus haut palier gagné est gardé dans le navigateur et relu sur le compte (`/api/palier`). Au classement, à résultat égal, le plus haut palier passe devant.

| Palier | Règle ajoutée                                           |
| ------ | ------------------------------------------------------- |
| 1      | Règles du mode                                          |
| 2      | 15 % d'ennemis en plus                                  |
| 3      | Un quart d'or en moins à chaque vague                   |
| 4      | +1 à l'attaque des ennemis                              |
| 5      | Un pacte tiré au hasard au départ, sans gain            |
| 6      | Un seul renfort à la fois                               |
| 7      | Plus d'infirmerie                                       |
| 8      | Le boss agit deux fois de plus par round, au lieu d'une |

À tous les paliers : un cinquième d'ennemis de plus ; pas de menace de danger faible ; les ennemis visent la cible que leurs coups entament le plus (le magicien compte double), prennent en tenaille plutôt que de tenter une troisième attaque, et s'écartent les uns des autres ; à la fin du tour d'un héros, le boss prend une action (Marcher, Faire un pas ou Frapper, sans malus d'attaques multiples).

Mesures du 26 décembre 2026, après le test joueur 2 (ordinateur, danger moyen, mode normal) : fortin 8 % (144 runs), village 6 % (144), ponts 8 % (168, pression portée de 2,1 à 2,28), crypte 6 % (144, pression portée de 2,25 à 2,42) ; crypte en Challenger 0 % (72). Deuxième moitié seule, au fortin, avec une équipe de départ sommaire : 0 triomphe sur 60, arrêt à la vague 11 ou 12 en moyenne.

Avant lui : mesures du 25 décembre 2026, avec la carte de route (ordinateur, danger moyen, mode normal) : fortin 5 %, crypte 8 %, ponts 4 % (96 runs chacun), village 6 % (144 runs, pression ramenée de 1,75 à 1,65) ; crypte en Challenger 0 % (36 runs). L'ordinateur ne visite qu'un lieu par sortie.

Avant elle : mesures du 25 décembre 2026, avec les nouveaux événements (ordinateur, danger moyen, mode normal) : fortin 8 %, crypte 4 %, village 4 % (96 runs chacun), ponts 6 % (144 runs, pression ramenée de 2,25 à 2,1) ; crypte en Challenger 0 % (36 runs).

Avant eux : mesures (ordinateur, danger moyen, mode normal) : fortin 3 % (96 runs), village 4 % (96), crypte 4 % (96), ponts 3 % (192, pression 2,25 ; à 1,9 et 2,2, l'ordinateur y gagnait 12 à 13 % : les budgets avancent par paliers). Mode Challenger, palier 1, village : 1 victoire sur 192. Sur 96 runs, l'écart dû au hasard est d'environ ±4 points.

### Test joueur 2 (village, 26 décembre 2026)

Rapport de 40 points ; Rémi a refusé le 14 (textes empilés). Inventions du jeu, sauf mention d'une page du GM Core.

| Sujet             | Détail                                                                                                                                                                                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Visée             | Portée peinte avec la ligne d'effet, points dorés sur les cases d'où la cible devient visible, second clic demandé avant de toucher un allié, touches gardées pendant les animations                                                                                                       |
| Gardes            | Ne marchent plus sur nos pièges ; ordres Tenir, Baliste, Charger ; avertissement avant un gain qui dépasse le maximum de la garnison (`guardWarning`)                                                                                                                                      |
| Cartes de vague   | `survival/cards.ts` : trois cartes tirées parmi sept familles (sort, don, ouvrage, contrat, relique mineure, recrues, objet) et trois raretés ; relance à 10 po, puis le double                                                                                                            |
| Boutique          | `ui/shopPanel.ts` : étal de six articles tiré à chaque vague, un à −40 %, relance payante ; soins et renforts toujours en vente                                                                                                                                                            |
| Reliques          | Au maximum, on peut en rendre une pour en prendre une autre ; dix nouvelles changent une règle                                                                                                                                                                                             |
| Pactes de pouvoir | Cinq (`POWER_PACTS`) : un vrai pouvoir contre un vrai prix                                                                                                                                                                                                                                 |
| Malédictions      | `survival/second.ts` : dès la vague 11, une à prendre parmi trois après chaque vague ; elles se cumulent et multiplient l'XP des ennemis abattus ensuite (10 à 20 % chacune)                                                                                                               |
| Classement        | Après une victoire, au score (XP multipliée) ; une défaite, à la vague atteinte puis à l'XP                                                                                                                                                                                                |
| Pièce de maître   | Dès la deuxième moitié, un article cher par vague, que l'on peut mettre de côté : objet, relique, troisième renfort ou l'un des cinq ouvrages uniques                                                                                                                                      |
| Objets chers      | GM Core : baguettes de rang 3 à 5 (p. 282), sandales ailées (p. 297), bottes de bond supérieures (p. 286), runes de frappe et de résilience supérieures (p. 236 et 226), potion de soins supérieure (p. 259). Prix du jeu : le quart du prix officiel, le dixième dès le niveau d'objet 13 |
| Sac               | Maj + glisser donne toute la pile (hors combat) ; « Répartir les potions » (`inventory/share.ts`)                                                                                                                                                                                          |
| Barre d'actions   | Sorts dépensés grisés, losanges de coût partout, l'Hymne rejoue la dernière version d'un clic (Maj + clic : choisir)                                                                                                                                                                       |
| Convocation       | Une carte par créature : portrait, quatre chiffres, vitesse, capacités (`ui/summonPicker.ts`)                                                                                                                                                                                              |

Images peintes avec Gemini les 29 et 30/12/2026 (icônes, pièces de maître, 21 créatures, portraits de boss).

## Mise en ligne sur Render (service web)

Le serveur distribue lui-même le jeu : une seule adresse pour jouer seul ou en ligne.

1. **Base de données** (facultative mais conseillée) : dans Neon, copiez la chaîne de connexion « pooled ». La même base qu'Epic Table convient : les tables du jeu vivent dans leur propre schéma `jeu_iso`.
2. Dans Render : **New → Web Service**, choisissez ce dépôt (ou **New → Blueprint**, qui lit `render.yaml`), puis :

| Réglage       | Valeur                                    |
| ------------- | ----------------------------------------- |
| Language      | Node                                      |
| Build Command | `npm install && npm run build`            |
| Start Command | `npm start`                               |
| Health Check  | `/health`                                 |
| Instance Type | Free                                      |
| Environment   | `DATABASE_URL` = la chaîne Neon (secrète) |

La version de Node est fixée par le fichier `.node-version`. Ne mettez jamais `DATABASE_URL` dans le dépôt : seulement dans l'onglet « Environment » de Render.

Le service gratuit s'endort après 15 minutes sans visite et met environ une minute à se réveiller ; l'écran d'accueil le signale pendant l'attente. Les parties sont sauvegardées en base : rien n'est perdu au réveil.

En local : `npm run dev:server` dans un terminal, `npm run dev` dans un autre, puis http://localhost:5173. Pour garder les comptes entre deux redémarrages, mettez `DATABASE_URL=…` dans un fichier `.env.local` à la racine (ignoré par git).

## Licence des règles (ORC)

Ce projet utilise des règles de jeu de Pathfinder Second Edition Remaster, publiées par Paizo sous licence ORC.

**ORC Notice** — This product is licensed under the ORC License to be held in the Library of Congress and available online at various locations including paizo.com/orclicense, azoralaw.com/orclicense, and others. All warranties are disclaimed as set forth therein.

**Attribution** — This product is based on the following Licensed Material:

- Pathfinder Player Core © 2023 Paizo Inc., Designed by Logan Bonner, Jason Bulmahn, Stephen Radney-MacFarland, and Mark Seifter.
- Pathfinder Player Core 2 © 2024 Paizo Inc.
- Pathfinder Monster Core © 2024 Paizo Inc.

Pour Player Core 2 et Monster Core, recopiez la liste complète des auteurs depuis la section « ORC Notice » de chaque livre avant toute diffusion publique : elle n'a pas été reproduite ici.

**Reserved Material** — Reserved Material elements in this product include the names of the characters, places and the project itself.

**Expressly Designated Licensed Material** — This product contains no Expressly Designated Licensed Material.

La licence ORC ne couvre pas les marques de Paizo (dont « Pathfinder »). Ce projet n'est ni affilié à Paizo ni approuvé par Paizo. Avant toute diffusion publique, vérifiez les conditions de la licence ORC et la politique de marques de Paizo.
