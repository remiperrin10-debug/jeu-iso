/**
 * Rogue Riders : l'histoire de Zélie (réponses de Rémi, 01/01/2027, 20 h 30). Alchimiste qui parle sans
 * respirer, note tout et teste ses produits sur l'équipe. Son atelier a explosé, avec du monde dedans ;
 * ce qu'elle y cuisait a survécu, et l'appelle maman. Une amitié, et rien d'autre (choix de Claude).
 */
import type { RiderTale } from './riderTales.ts';
import { node, say, sees, says, they } from './taleTools.ts';

export const ZELIE_TALE: RiderTale = {
  name: 'Zélie',
  guest: 'La veuve Coste',
  face: 'veuve',
  steps: ['carnet', 'grumeau', 'essai'],
  night: { friend: 'amie', heart: 'amie' },
  friendOnly: true,
  quest: {
    name: 'Le petit incident',
    text: 'Quelque chose a grandi dans la cuve de Zélie, et la cuve n’est plus là. Cela l’appelle. Rien n’oblige à y aller.',
    pursuit: 'grumeau',
  },
  scenes: {
    // --------------------------------------------------------------------------------------------
    carnet: {
      name: 'Un petit incident',
      nodes: {
        debut: node(
          [
            sees(
              'Zélie a un carnet sous le nez, des lunettes sur les yeux, et une fiole qui fume à la main. Elle tourne autour de vous, deux fois.',
            ),
            says(
              'Ah Capitaine parfait ne bougez pas vous avez mal quelque part non très bien alors buvez ça et dites-moi si vos oreilles chauffent !',
            ),
          ],
          [
            say('boire', '(Boire.)', 'boire', { bond: 1 }),
            say('quoi', 'Qu’est-ce que c’est ?', 'quoi'),
            say('donne', 'Donne. Rien ne peut m’arriver.', 'boire', {
              bond: 1,
              kit: 'tropiqueur',
            }),
            say('non', 'Non.', 'non'),
          ],
        ),
        boire: node(
          [
            sees(
              'Vos oreilles ne chauffent pas. Vos sourcils, si. Elle note l’heure et la couleur, et soupire d’aise.',
            ),
            says(
              'Les sourcils ! J’avais parié sur les oreilles, c’est beaucoup mieux, personne n’utilise ses sourcils, vous les sentez encore ? Non ? Ils sont là, ils sont là, je vérifiais.',
            ),
          ],
          [say('carnet', 'Tu notes tout, dans ce carnet ?', 'carnet')],
        ),
        quoi: node(
          [
            says(
              'Un fortifiant, ou un décapant, l’étiquette est tombée, mais en moyenne vous résistez à tout, j’ai fait une courbe !',
            ),
            sees(
              'Elle vous montre la courbe. Ce sont vos blessures depuis le départ, à l’heure près. Il y a des couleurs.',
            ),
          ],
          [say('carnet', 'Tu notes tout, dans ce carnet ?', 'carnet')],
        ),
        non: node(
          [
            says(
              'C’est noté : refuse la science un soir sur deux, aucun problème, je compense avec une moyenne !',
            ),
          ],
          [say('carnet', 'Qu’est-ce que tu notes d’autre ?', 'carnet')],
        ),
        carnet: node(
          [
            says(
              'Tout ! Les doses, les vents, qui ronfle, et combien de fois on m’a dit « pas maintenant, Zélie » : quarante-sept ! J’avais raison quarante-quatre fois, et les trois autres, c’était un détail d’échelle.',
            ),
          ],
          [
            say('page', 'Et cette page arrachée ?', 'page'),
            say('echelle', 'Un détail d’échelle ?', 'incident'),
            say('feuilleter', '(Tendre la main vers le carnet.)', 'page'),
          ],
        ),
        page: node(
          [
            sees('Elle referme le carnet. Doucement. Ce n’est pas un geste à elle.'),
            says('Ah ça. C’est rien. C’est un petit incident.'),
          ],
          [say('incident', 'Quel genre d’incident ?', 'incident')],
        ),
        incident: node(
          [
            says(
              'Mon atelier, à Sainte-Poudre, troisième étage, la vue était formidable, et puis il n’y a plus eu d’étage, et puis plus de vue, c’est tout, on reconstruit, vous voulez goûter autre chose ?',
            ),
          ],
          [
            say('gens', 'Il y avait du monde ?', 'gens'),
            say('arrive', 'Cela arrive aux meilleurs.', 'arrive'),
          ],
        ),
        arrive: node(
          [
            says('Voilà ! C’est ce que je dis ! C’est exactement ce que je dis.'),
            sees('Elle le dit encore une fois, sans le son.'),
          ],
          [say('gens', 'Zélie. Il y avait du monde ?', 'gens')],
        ),
        gens: node(
          [
            sees(
              'Pour la première fois depuis le départ, il y a un silence autour de Zélie. Elle respire. On dirait que cela lui fait mal.',
            ),
            says('Neuf. C’était la journée portes ouvertes.'),
            says(
              'On a dit que c’était une fuite de gaz, et les gens m’ont apporté des gâteaux. À moi. Des gâteaux. Et j’ai dit merci.',
            ),
          ],
          [
            say('faute', 'C’était ta faute ?', 'faute'),
            say('rien', '(Ne rien dire.)', 'faute', { bond: 1 }),
          ],
        ),
        faute: node(
          [
            says(
              'J’avais mis quelque chose à cuire. Une petite vie. Juste pour voir. J’ai noté « laisser reposer », et je suis allée chercher les biscuits.',
            ),
            says('Et ça a survécu, Capitaine. C’est dehors. Ça grandit. Ça m’appelle.'),
          ],
          [say('comment', 'Ça t’appelle comment ?', 'maman')],
        ),
        maman: node(
          [
            says('Maman.'),
            sees(
              'Un bruit monte de la plaine, très loin, très grave, un peu mouillé. Deux syllabes.',
            ),
            says(
              'Il s’appelle Grumeau, enfin c’était écrit sur la cuve, c’était une remarque, pas un prénom. Je vous ai marqué l’endroit. J’ai des mesures, j’ai pas de plan, c’est rare !',
            ),
          ],
          [
            say('irons', 'On ira le voir. Avec toi.', undefined, { bond: 1, quest: true }),
            say('verrons', 'Si la route le permet.', undefined, { quest: true }),
          ],
        ),
      },
    },
    // --------------------------------------------------------------------------------------------
    grumeau: {
      name: 'Maman',
      nodes: {
        debut: node(
          [
            sees(
              'Grumeau s’est effondré en une grande flaque tiède. Il en sort des choses : une enseigne, neuf chapeaux, une assiette à biscuits. Il a tout gardé. Il les pousse vers Zélie, une par une.',
            ),
            says('Oh. Oh non. Il les a rangés par taille.'),
            sees(
              'Au bord du camp, des gens attendent. Ils suivaient la chose depuis Sainte-Poudre. Une femme en noir s’avance.',
            ),
            they(
              'Mademoiselle Zélie ! Vous l’avez eu ! Après ce que cette fuite de gaz vous a pris, à vous aussi…',
            ),
          ],
          [
            say('regarder', '(Regarder Zélie.)', 'regard'),
            say('lui', 'Et lui, qu’est-ce qu’on en fait ?', 'lui'),
          ],
        ),
        lui: node(
          [
            says(
              'Il est tout petit, maintenant, il tient dans un bocal, je l’ai mesuré, il a froid.',
            ),
            sees('Au fond du bocal, quelque chose de la taille d’une prune fait « ma ».'),
          ],
          [say('regarder', '(Regarder la femme en noir.)', 'regard')],
        ),
        regard: node(
          [
            says(
              'Capitaine, elle m’avait fait une tarte. Aux mirabelles. Son mari était au deuxième rang, il posait des questions formidables.',
            ),
            says(
              'Si je lui dis, elle va me détester, et si je lui dis pas, elle va me refaire une tarte. Je sais pas laquelle des deux je supporte. Qu’est-ce que je note ?',
            ),
          ],
          [
            say('verite', 'La vérité. Je reste à côté de toi.', 'verite', { bond: 1 }),
            say('accident', 'Laisse-leur l’accident. Ils ont assez perdu.', 'accident', {
              fx: {
                text: 'Ils vous remercient, les mains pleines. La tarte est aux mirabelles. Zélie n’en prend pas.',
                gold: 20,
                card: 2,
                flag: 'zelie-secret',
              },
            }),
            say('moi', 'Je vais le lui dire, moi.', 'moi'),
          ],
        ),
        moi: node(
          [
            sees('Vous ouvrez la bouche. Une petite main brûlée se pose sur votre bras.'),
            says('Non. C’est mon carnet.'),
          ],
          [say('verite', '(Lui laisser la place.)', 'verite', { bond: 1 })],
        ),
        verite: node(
          [
            says(
              'Ce n’était pas le gaz, madame. C’était moi. J’ai laissé quelque chose sur le feu. Il y avait neuf personnes. Je connais leurs noms. Je suis désolée.',
            ),
            sees(
              'Elle a parlé lentement. Avec des points. La veuve ne dit rien pendant longtemps. Puis elle ramasse un chapeau, l’essuie, et s’assied par terre, à côté de Zélie.',
            ),
            they('Racontez-moi sa dernière question.'),
          ],
          [
            say('laisser', '(Les laisser.)', undefined, {
              fx: {
                text: 'Elles parlent jusqu’au soir. Il n’y a pas de pardon, ou pas tout de suite. Il y a une recette de tarte, dans le carnet, d’une autre écriture.',
                heroPoint: true,
                flag: 'zelie-verite',
              },
            }),
          ],
        ),
        accident: node(
          [
            says('Oui. Le gaz. Quelle saleté, le gaz.'),
            sees(
              'La veuve l’embrasse. Zélie sourit très fort, tout le temps que cela dure. Le soir, elle note quelque chose, et cette fois, elle n’arrache pas la page.',
            ),
          ],
          [say('fin', 'En route.')],
        ),
      },
    },
    // --------------------------------------------------------------------------------------------
    essai: {
      name: 'L’essai numéro quarante-huit',
      nodes: {
        amie: node(
          [
            sees(
              'Boum. Puis : « Tout va bien ! » Puis Zélie, noire de la tête aux pieds, sauf le sourire.',
            ),
            says(
              'Capitaine venez voir venez voir venez voir, c’est la plus belle chose que j’aie faite, et personne n’est blessé, j’ai vérifié deux fois, je vérifie toujours deux fois maintenant !',
            ),
          ],
          [
            say('montre', 'Montre.', 'bombe'),
            say('reculer', '(Reculer de dix pas.)', 'dix', { bond: 1 }),
          ],
        ),
        dix: node(
          [says('Bien ! Très bien ! Vous apprenez ! Dix pas, c’est parfait, onze, c’est vexant !')],
          [say('montre', 'Montre, maintenant.', 'bombe')],
        ),
        bombe: node(
          [
            sees(
              'C’est une bombe ronde, astiquée, avec un petit ruban. Dans son bocal, Grumeau fait « ma », avec fierté.',
            ),
            says(
              'Elle est à vous. Enfin, elle est vous. J’ai étudié votre courbe, vos cris, votre façon d’entrer dans une pièce, et j’ai tout mis dedans !',
            ),
          ],
          [
            say('nom', 'Elle a un nom ?', 'nom'),
            say('ressemble', 'Moi, je ressemble à ça ?', 'nom'),
          ],
        ),
        nom: node(
          [
            says('La {capitaine} !'),
            says(
              'Beaucoup de bruit, beaucoup de fumée, tout le monde se retourne, et quand la poussière retombe, on s’aperçoit qu’elle a tenu la porte à tous les autres !',
            ),
            sees('Elle reprend son souffle. Elle avait oublié de le faire depuis le début.'),
            says(
              'On m’a dit « pas maintenant, Zélie » quarante-sept fois. Vous, vous n’avez jamais fini la phrase. J’ai noté ça aussi. À part.',
            ),
          ],
          [
            say('fin', '(Allumer la mèche, tous les deux.)', undefined, {
              bond: 1,
              fx: {
                text: 'Elle monte très haut, elle fait un bruit terrible, et elle ne casse rien. C’était le but. Il en reste une caisse.',
                flag: 'zelie-amie',
                heroPoint: true,
              },
            }),
            say('magnifique', 'Elle est magnifique. C’est normal.', undefined, {
              bond: 1,
              kit: 'tropiqueur',
              fx: {
                text: 'Elle monte très haut, elle fait un bruit terrible, et elle ne casse rien. Vous saluez quand même. Il en reste une caisse.',
                flag: 'zelie-amie',
                heroPoint: true,
              },
            }),
          ],
        ),
      },
    },
  },
};
