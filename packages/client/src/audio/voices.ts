/**
 * Les voix (demande de Rémi, 01/01/2027) : cris de bataille de l'équipe, et première phrase de ceux qui
 * parlent. Voix de synthèse Gemini (Google AI Studio), découpées par tools/assets/voix.py : une ligne de
 * lines.json par fichier (public/voix). Le texte, lui, s'affiche toujours.
 */
import lines from './lines.json' with { type: 'json' };

export type Bark = 'debut' | 'critique' | 'tue' | 'mal' | 'coeur';
export interface VoiceLine {
  id: string;
  cast: string;
  text: string;
}
export const VOICE_LINES: readonly VoiceLine[] = lines;

/** Ceux qui ont leurs propres cris ; les autres prennent ceux de leur genre. */
const OWN = new Set(VOICE_LINES.map((l) => l.cast));

/** Ce que crie `who` à ce moment : l'une de ses phrases. */
export function barkOf(who: string, gender: 'f' | 'm' | null, kind: Bark): VoiceLine | undefined {
  const cast = OWN.has(who) ? who : gender === 'f' ? 'femme' : 'homme';
  const list = VOICE_LINES.filter((l) => l.cast === cast && l.id.startsWith(`${cast}-${kind}-`));
  return list[Math.floor(Math.random() * list.length)];
}

const bare = (t: string): string => t.replace(/[«»\s]+/g, ' ').trim();
/** La voix qui commence ce texte, s'il y en a une. */
export function voiceFor(text: string): VoiceLine | undefined {
  const t = bare(text);
  return VOICE_LINES.find((l) => t.startsWith(bare(l.text)));
}
