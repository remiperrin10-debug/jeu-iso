/**
 * Ce que l'accueil montre (demande de Rémi, 26/12/2026) : seulement la survie en Challenger. La
 * campagne, les parties à plusieurs et la survie sans Challenger existent toujours, mais ne se
 * proposent plus. Ajouter « ?tout=1 » à l'adresse les fait revenir.
 */
export const FULL_MENU = new URLSearchParams(window.location.search).has('tout');
