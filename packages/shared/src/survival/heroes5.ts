/**
 * Rogue Riders : Garance, la cavalière, devient Capitaine (demande de Rémi, 01/01/2027). Même fiche que
 * la recrue d'avant (data/pregensMonte.ts) ; son cheval vit dans road/steed.ts, sa charge dans
 * combat/heroPowers5.ts.
 */
import { MOUNTED_SPECS } from '../data/pregensMonte.ts';
import type { KitDef } from './heroes.ts';
import { plainSpec } from './kitTools.ts';

const RIDER = MOUNTED_SPECS.find((x) => x.id === 'garance');
if (!RIDER) throw new Error('Fiche de Garance introuvable');

export const GARANCE: KitDef = {
  id: 'garance',
  name: 'Garance',
  title: 'la Dernière Lance',
  role: 'Humaine, championne à cheval',
  color: '#5a9fe0',
  story:
    'Trois cents lances gardaient un pont. Le pont est tombé, puis l’ordre. Elle avait la consigne de passer la dernière, et il ne reste plus personne devant. Elle a gardé le cheval, le cor, et l’habitude de tenir la porte.',
  power:
    'Une fois par combat, pour 1 action, elle sonne la charge : elle et tous les vôtres à 60 ft ont +1 aux attaques et aux dégâts pendant deux rounds. En poursuite, elle saute sur Tocsin, son cheval, et galope entre les chars, lance baissée.',
  price: 'Quand Tocsin est à terre, le cœur n’y est plus : pas de charge avant la prochaine halte.',
  relic: {
    name: 'Cor fêlé',
    effect: 'Au premier round, sonner la charge ne coûte pas d’action.',
  },
  question:
    'Un pont, un vrai, tout neuf. Tout le convoi s’est arrêté devant et se retourne vers elle. « Capitaine ? Dans quel ordre ? »',
  variants: [
    {
      id: 'a',
      answer: 'Moi d’abord. Suivez-moi.',
      name: 'Garance, première lance',
      effect: 'La charge donne +2 au lieu de +1, mais seulement à ceux qui sont à 15 ft d’elle.',
    },
    {
      id: 'b',
      answer: 'Vous d’abord. Comme toujours.',
      name: 'Garance, arrière-garde',
      effect: 'La charge donne aussi 8 PV temporaires, mais ne vaut plus rien pour elle.',
    },
  ],
  traits: [
    { id: 'sangle', name: 'Sangle neuve', effect: '+10 PV au maximum.', rarity: 1 },
    { id: 'foulees', name: 'Longues foulées', effect: 'Tocsin va une place plus loin.', rarity: 1 },
    { id: 'caparacon', name: 'Caparaçon', effect: 'Tocsin a 15 PV de plus.', rarity: 1 },
    { id: 'poumons', name: 'Du souffle', effect: 'La charge dure un round de plus.', rarity: 1 },
    { id: 'plastron', name: 'Plastron de parade', effect: '+1 à la CA.', rarity: 2 },
    {
      id: 'fer-froid',
      name: 'Lance baissée',
      effect: 'Après un galop, son coup de lance fait un dé de dégâts de plus.',
      rarity: 2,
    },
    {
      id: 'exemple',
      name: 'L’exemple',
      effect: 'La charge donne aussi 5 PV temporaires à chacun.',
      rarity: 2,
    },
    {
      id: 'second-appel',
      name: 'Second appel',
      effect: 'Elle peut sonner la charge deux fois par combat.',
      rarity: 3,
    },
  ],
  art: 'garance',
  spec: plainSpec('Garance', '#5a9fe0', 'garance'),
  fighter: { ...RIDER, id: 'magicien-survie' },
};
