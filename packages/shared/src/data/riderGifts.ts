/** Rogue Riders : ce que laissent les histoires des Riders (data/rider*.ts), une ligne par suite. */
import type { RiderId } from './riderTales.ts';

export interface Gift {
  rider: RiderId;
  /** `both` : lui et le Capitaine ; `team` : tous les vôtres ; `foes` : ce sont eux que cela vise. */
  who: 'rider' | 'captain' | 'both' | 'team' | 'foes';
  temp?: number;
  /** +1 aux attaques et aux dégâts pendant les deux premiers rounds. */
  spur?: string;
  text: string;
}

const SPUR = '+1 aux attaques et aux dégâts pendant les deux premiers rounds';
const TEMP = (n: number): string => `${n} PV temporaires au début de chaque combat`;

export const RIDER_GIFTS: Readonly<Record<string, Gift>> = {
  'ysolde-lit': { rider: 'ysolde', who: 'rider', temp: 12, text: `Ysolde : ${TEMP(12)}` },
  'ysolde-amie': {
    rider: 'ysolde',
    who: 'captain',
    temp: 12,
    text: `Votre Capitaine : ${TEMP(12)}`,
  },
  'ysolde-coeur': {
    rider: 'ysolde',
    who: 'both',
    temp: 8,
    text: `Votre Capitaine et Ysolde : ${TEMP(8)}`,
  },
  'lucien-boite': { rider: 'lucien', who: 'rider', temp: 12, text: `Lucien : ${TEMP(12)}` },
  'lucien-ami': { rider: 'lucien', who: 'rider', spur: 'Complices', text: `Lucien : ${SPUR}` },
  'lucien-coeur': {
    rider: 'lucien',
    who: 'both',
    spur: 'Complices',
    text: `Votre Capitaine et Lucien : ${SPUR}`,
  },
  'maelys-sentence': {
    rider: 'maelys',
    who: 'rider',
    spur: 'Quarante-deux',
    text: `Maëlys : ${SPUR}`,
  },
  'maelys-grace': {
    rider: 'maelys',
    who: 'foes',
    text: 'Au début de chaque combat, une flèche venue de très loin : 10 PV de moins à l’ennemi le plus solide',
  },
  'maelys-amie': {
    rider: 'maelys',
    who: 'captain',
    temp: 12,
    text: `Votre Capitaine : ${TEMP(12)}`,
  },
  'maelys-coeur': {
    rider: 'maelys',
    who: 'both',
    spur: 'Bien dormi',
    text: `Votre Capitaine et Maëlys : ${SPUR}`,
  },
  'orme-graine': { rider: 'orme', who: 'team', temp: 6, text: `Toute l’équipe : ${TEMP(6)}` },
  'orme-braise': { rider: 'orme', who: 'rider', spur: 'Bois d’orage', text: `Orme : ${SPUR}` },
  'orme-ami': {
    rider: 'orme',
    who: 'both',
    temp: 10,
    text: `Votre Capitaine et Orme : ${TEMP(10)}`,
  },
  'orme-coeur': {
    rider: 'orme',
    who: 'both',
    temp: 14,
    text: `Votre Capitaine et Orme : ${TEMP(14)}`,
  },
  'valere-legende': {
    rider: 'valere',
    who: 'foes',
    text: 'Au début de chaque combat, deux ennemis croient voir un revenant : effrayés 1',
  },
  'valere-vie': { rider: 'valere', who: 'rider', temp: 12, text: `Valère : ${TEMP(12)}` },
  'valere-ami': {
    rider: 'valere',
    who: 'rider',
    spur: 'Sans commentaire',
    text: `Valère : ${SPUR}`,
  },
  'valere-coeur': {
    rider: 'valere',
    who: 'both',
    spur: 'Au premier touché',
    text: `Votre Capitaine et Valère : ${SPUR}`,
  },
  'zelie-verite': { rider: 'zelie', who: 'rider', temp: 12, text: `Zélie : ${TEMP(12)}` },
  'zelie-secret': {
    rider: 'zelie',
    who: 'rider',
    spur: 'Ne pas y penser',
    text: `Zélie : ${SPUR}`,
  },
  'zelie-amie': {
    rider: 'zelie',
    who: 'foes',
    text: 'Au début de chaque combat, une bombe à votre nom : deux ennemis éblouis jusqu’au deuxième round',
  },
};
