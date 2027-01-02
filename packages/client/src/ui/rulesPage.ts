/**
 * Les règles essentielles de Pathfinder 2e (Remaster), telles que le jeu les applique : consultables à
 * l'accueil et dans le menu du jeu. Résumées avec nos mots ; ce qui vient du jeu est dit comme tel.
 */
import { h } from './dom.ts';

type Line = readonly [string, string];
interface Chapter {
  id: string;
  name: string;
  intro?: string;
  lines: readonly Line[];
}

const CHAPTERS: readonly Chapter[] = [
  {
    id: 'des',
    name: 'Les jets',
    intro:
      'Tout se joue de la même façon : un d20, plus un bonus, contre un nombre à atteindre, le DD.',
    lines: [
      [
        'Quatre résultats',
        'Atteindre le DD : réussite. Le dépasser de 10 : réussite critique. Rester en dessous : échec. Le manquer de 10 : échec critique.',
      ],
      [
        '20 et 1 naturels',
        'Un 20 sur le dé améliore le résultat d’un cran, un 1 l’abaisse d’un cran.',
      ],
      [
        'Bonus et malus',
        'Il en existe trois types : circonstance, statut, objet. Deux bonus du même type ne s’ajoutent pas, seul le meilleur compte. Même chose pour les malus.',
      ],
      [
        'Maîtrise',
        'Formé +2, expert +4, maître +6, légendaire +8 ; on y ajoute son niveau. Sans formation : rien.',
      ],
      [
        'Point d’héroïsme',
        'Il permet de relancer un jet raté ; on garde le second résultat. Trois au plus par personnage.',
      ],
    ],
  },
  {
    id: 'tour',
    name: 'Le tour',
    intro: 'Un round dure six secondes. Chacun y joue un tour, dans l’ordre d’initiative.',
    lines: [
      [
        'Trois actions ◆◆◆',
        'Marcher, frapper, lancer un sort, lever son bouclier… dans l’ordre voulu, plusieurs fois si l’on veut.',
      ],
      [
        'Une réaction',
        'Une par round, hors de son tour, quand quelque chose la déclenche : bloquer au bouclier, frapper qui passe.',
      ],
      [
        'Initiative',
        'Un jet de Perception en début de combat, ou de Discrétion si l’on s’avançait caché.',
      ],
      [
        'Se déplacer',
        'Marcher fait avancer de sa Vitesse. Une case vaut 5 ft ; une diagonale sur deux en vaut 10. Terrain difficile : 5 ft de plus par case.',
      ],
      ['Faire un pas', 'Une action pour 5 ft, sans déclencher de réaction.'],
      ['Retarder', 'Finir son tour tout de suite, et le reprendre après la créature choisie.'],
    ],
  },
  {
    id: 'attaque',
    name: 'Attaquer',
    lines: [
      [
        'Toucher',
        'd20 + bonus d’attaque contre la classe d’armure (CA). Réussite critique : dégâts doublés.',
      ],
      [
        'Attaques multiples',
        'La deuxième attaque du tour subit −5, les suivantes −10. Avec une arme agile : −4 et −8.',
      ],
      [
        'Au dépourvu',
        '−2 à la CA. C’est l’état d’une cible prise en tenaille, à terre, agrippée, ou qui ne vous voit pas.',
      ],
      [
        'Tenaille',
        'Deux alliés au contact, de part et d’autre d’un ennemi : il est au dépourvu face à eux.',
      ],
      [
        'Abri',
        'Léger : +1 à la CA. Normal : +2. Important : +4. Il compte aussi pour les Réflexes contre une zone.',
      ],
      [
        'Portée',
        'Au-delà de la première portée d’une arme à distance : −2 par portée de plus, six au maximum.',
      ],
      [
        'Masqué, caché',
        'Une cible masquée demande d’abord un test nu DD 5 ; cachée, DD 11. Raté, l’action est perdue.',
      ],
      [
        'Résistance, faiblesse',
        'La résistance retire des dégâts de ce type, la faiblesse en ajoute. « Se souvenir » les révèle.',
      ],
      [
        'Manœuvres',
        'Agripper, Pousser, Repositionner, Renverser, Désarmer : Athlétisme contre la Vigueur ou les Réflexes. Elles comptent comme des attaques.',
      ],
      [
        'Repositionner',
        'Vous choisissez la case où mettre l’ennemi, à portée de bras ; jamais dans le vide.',
      ],
      [
        'Traverser',
        'Marcher en passant par la case d’un ennemi, avec un jet d’Acrobaties contre ses Réflexes. Raté, vous vous arrêtez devant lui.',
      ],
    ],
  },
  {
    id: 'defense',
    name: 'Se défendre',
    lines: [
      [
        'Sauvegardes',
        'Vigueur pour le corps, Réflexes pour l’esquive, Volonté pour l’esprit. La cible jette le dé contre le DD du sort ou de l’effet.',
      ],
      [
        'Sauvegarde de base',
        'Réussite critique : aucun dégât. Réussite : la moitié. Échec : tout. Échec critique : le double.',
      ],
      [
        'Lever le bouclier ◆',
        '+2 à la CA jusqu’à votre prochain tour. Bloquer, en réaction, retire au coup la Solidité du bouclier ; le reste vous blesse, vous et lui.',
      ],
      [
        'PV temporaires',
        'Ils partent avant les vrais et ne s’additionnent pas : on garde le plus grand nombre.',
      ],
      [
        'Dégâts persistants',
        'Feu, poison, saignement : à la fin de chacun de vos tours, puis un test nu DD 15 pour que cela cesse.',
      ],
    ],
  },
  {
    id: 'etats',
    name: 'Les états',
    intro: 'Un nombre après l’état en donne la force.',
    lines: [
      [
        'Effrayé',
        'Ce nombre en malus à tous les jets et DD. Il baisse de 1 à la fin de chaque tour.',
      ],
      [
        'Nauséeux',
        'Même malus, qui reste tant que l’on n’a pas repris son souffle (1 action, Vigueur).',
      ],
      [
        'Affaibli, maladroit, stupéfié',
        'Malus à ce qui dépend de la Force, de la Dextérité, ou de l’esprit et des sorts.',
      ],
      ['Ralenti, étourdi', 'Des actions en moins.'],
      ['Agrippé, entravé', 'Plus de déplacement, et au dépourvu. Entravé, presque plus rien.'],
      ['À terre', 'Au dépourvu, et −2 aux attaques. Se relever coûte 1 action.'],
      ['Aveuglé', 'Tout le monde est caché pour vous, et tout terrain est difficile.'],
    ],
  },
  {
    id: 'magie',
    name: 'La magie',
    lines: [
      [
        'Lancer un sort',
        'De 1 à 3 actions selon le sort. Un sort d’attaque compte pour le malus d’attaques multiples.',
      ],
      [
        'Emplacements',
        'Chaque sort de rang 1 ou plus en dépense un. Les tours de magie sont gratuits, et grandissent avec vous.',
      ],
      [
        'Intensifier',
        'Lancé avec un emplacement de rang plus élevé, un sort devient souvent plus fort.',
      ],
      ['Sorts de focalisation', 'Ils coûtent un point de focalisation, et non un emplacement.'],
      ['Maintenir', 'Certains sorts durent tant que l’on y consacre 1 action par tour.'],
      [
        'Baguettes et parchemins',
        'Un parchemin sert une fois, une baguette une fois par jour ; dans ce jeu, une fois par combat.',
      ],
    ],
  },
  {
    id: 'route',
    name: 'Sur la Route',
    intro: 'Ce que Rogue Riders ajoute ou change.',
    lines: [
      [
        '0 PV',
        'Personne n’est perdu. Le Capitaine est inconscient et stable : ni jet, ni point d’héroïsme à dépenser, et un soin le relève. Un Rider est hors de combat jusqu’à la halte. Chaque chute coûte 20 % de PV maximum et −1 à tout, jusqu’à ce qu’un soigneur s’en occupe. Les gardes, eux, meurent.',
      ],
      [
        'Gagner une poursuite',
        'Tenir le nombre de rounds affiché, avec Grand-Mère debout et le Capitaine à bord.',
      ],
      [
        'Tomber du convoi',
        'Un point d’héroïsme pour se rattraper, si l’on est conscient ; sinon, on manque le reste du combat.',
      ],
      [
        'Soins',
        'Une réserve commune de fioles : chacune rend toujours la même somme. À la halte, un clic par personne ; en combat, 2 actions, et rien d’autre ne soigne. Le soigneur en vend, la Serre en donne.',
      ],
      [
        'Niveaux',
        '1000 points d’expérience par niveau, communs à l’équipe. Les combats en donnent le plus ; les rencontres aussi, même ratées.',
      ],
      [
        'Runes',
        'Puissance : +1 pour toucher, ou à la CA. Frappe : un dé de dégâts de plus. Résilience : +1 aux sauvegardes. Tout marchand en vend.',
      ],
    ],
  },
];

/** La page : des onglets et le chapitre choisi ; elle se redessine toute seule. */
export function rulesPage(): HTMLElement {
  const box = h('div', { class: 'rules' });
  let now = CHAPTERS[0];
  const draw = (): void => {
    if (!now) return;
    box.replaceChildren(
      h(
        'div',
        { class: 'rules-tabs' },
        ...CHAPTERS.map((c) =>
          h(
            'button',
            {
              type: 'button',
              class: `rr-tab${c === now ? ' on' : ''}`,
              onclick: () => {
                now = c;
                draw();
              },
            },
            c.name,
          ),
        ),
      ),
      ...(now.intro ? [h('p', { class: 'rules-intro' }, now.intro)] : []),
      h('dl', {}, ...now.lines.flatMap(([name, text]) => [h('dt', {}, name), h('dd', {}, text)])),
    );
  };
  draw();
  return box;
}
