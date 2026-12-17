/**
 * Lot 5 : quêtes. Les dialogues ink les font avancer (quete, quete_reussie, quete_echouee) ;
 * certains faits les font avancer seuls (`auto`), par exemple la victoire contre un groupe.
 * Les drapeaux posés par le jeu : « vaincu:<groupe> », « objet:<objet> » (1re fois en main).
 */
export interface QuestDef {
  id: string;
  title: string;
  /** Personnage qui la confie. */
  giver: string;
  /** Texte du journal pour chaque étape. */
  stages: Readonly<Record<string, string>>;
  auto?: readonly { from: readonly string[]; flag: string; to: string }[];
  /** Étapes où il faut retourner voir celui qui l'a confiée (« ? » au-dessus de sa tête). */
  turnIn?: readonly string[];
}

/** Repère au-dessus d'un personnage : « ! » quête à proposer, « ? » quête à rendre. */
export function questMarker(
  quests: Readonly<Record<string, { stage: string }>>,
  npcId: string,
): '!' | '?' | null {
  let mark: '!' | '?' | null = null;
  for (const q of Object.values(QUESTS)) {
    if (q.giver !== npcId) continue;
    const st = quests[q.id];
    if (st && q.turnIn?.includes(st.stage)) return '?';
    if (!st) mark = '!';
  }
  return mark;
}

export const QUESTS: Readonly<Record<string, QuestDef>> = {
  gobelins: {
    id: 'gobelins',
    title: 'Les gobelins de la boue',
    giver: 'aldric',
    stages: {
      acceptee:
        'Aldric, le fermier de la maison, veut qu’on chasse la douzaine de gobelins qui campe près de la boue, au sud-ouest. Il promet 10 po.',
      'acceptee-negociee':
        'Aldric veut qu’on chasse les gobelins installés près de la boue, au sud-ouest. Après discussion, il promet 15 po.',
      'gobelins-vaincus': 'Les gobelins sont vaincus. Retourner voir Aldric dans sa maison.',
      terminee: 'Aldric a payé. Ses champs sont tranquilles.',
    },
    auto: [
      {
        from: ['acceptee', 'acceptee-negociee'],
        flag: 'vaincu:gobelins-boue',
        to: 'gobelins-vaincus',
      },
    ],
    turnIn: ['gobelins-vaincus'],
  },
  amulette: {
    id: 'amulette',
    title: 'L’amulette de Mira',
    giver: 'mira',
    stages: {
      acceptee:
        'Les gobelins ont volé l’amulette de la mère de Mira, un médaillon gravé d’une hirondelle. La retrouver.',
      trouvee: 'L’amulette de Mira était dans le butin des gobelins. La lui rendre.',
      rendue: 'Mira a retrouvé l’amulette de sa mère.',
      vendue: 'L’amulette a été vendue à Brunehilde. Mira ne la reverra pas.',
    },
    auto: [{ from: ['acceptee'], flag: 'objet:amulette-mira', to: 'trouvee' }],
    turnIn: ['trouvee'],
  },
  caisse: {
    id: 'caisse',
    title: 'La caisse de Brunehilde',
    giver: 'brunehilde',
    stages: {
      acceptee:
        'Des gobelins ont renversé le chariot de Brunehilde la marchande, au sud près de leur camp, et pris une caisse marquée d’un B.',
      trouvee: 'La caisse de Brunehilde est retrouvée. La lui rapporter.',
      terminee: 'Brunehilde a récupéré sa caisse et payé la récompense.',
    },
    auto: [{ from: ['acceptee'], flag: 'objet:marchandises-brunehilde', to: 'trouvee' }],
    turnIn: ['trouvee'],
  },
};
