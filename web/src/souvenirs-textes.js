// Textes du carnet de souvenirs. Tout se corrige ici, sans toucher au reste du jeu.
// Regle : rester discret. Aucun nom, aucune dedicace ; "elle" suffit.
export const SOUVENIRS = [
  { id: 'chapeau', titre: 'Le chapeau', texte: 'Son chapeau de paille. Elle ne sortait presque jamais sans.' },
  { id: 'cafe', titre: 'Le café', texte: 'Chaque matin, la grègue, la petite tasse blanche. Le café bien noir.' },
  { id: 'feu', titre: 'Le feu de bois', texte: 'Elle cuisinait au feu de bois. Un carry poulet, un rôti de porc. Ça prenait le temps qu’il fallait.' },
  { id: 'grains', titre: 'Les grains', texte: 'Des lentilles de Cilaos ou des grains rouges. Il y en avait toujours assez pour tout le monde.' },
  { id: 'mercredi', titre: 'Le mercredi', texte: 'Le mercredi, c’était des pâtes au beurre, pour nous, ses petits-enfants.' },
  { id: 'chaises', titre: 'Les chaises', texte: 'Elle a élevé ses cinq enfants dans l’amour. La maison était petite, on y tenait tous. La famille, c’est important.' },
  { id: 'jouets', titre: 'Les petits-enfants', texte: 'Elle nous aimait avant tout le reste.' },
  { id: 'terre', titre: 'La terre', texte: 'Elle travaillait souvent la terre, toujours à faire quelque chose. Sa petite pelle au manche de bois.' },
  { id: 'chapelet', titre: 'Le chapelet', texte: 'Elle priait tous les jours, son chapelet entre les doigts. Elle nous a appris qu’il faut pardonner.' },
  { id: 'chats', titre: 'Les chats', texte: 'Il y avait toujours des chats chez elle. Tu en es un.' },
];
export const FIN = 'Merci d’avoir joué, et d’avoir découvert Hell-Bourg.';

// ---- Visite guidee (bouton « Suivre la visite ») : memes phrases que le carnet, plus ces quelques lignes ----
export const FIN_VISITE = 'Merci d’avoir regardé, et d’avoir découvert Hell-Bourg.';
export const LIEUX_VISITE = {
  place: 'Place de la fontaine',
  case: 'La petite case',
  eglise: 'Église Saint-Henri',
  cimetiere: 'Cimetière paysager',
  titre: 'Les souvenirs',
  intro: 'Dix souvenirs sont posés dans le village. Les voici, un par un.',
  banc: 'Un banc, face au cirque. Une rose pour chaque souvenir.',
};

// ---- Generique de fin (jeu et visite) : le remerciement, puis ces lignes, puis les boutons ----
export const GENERIQUE = {
  note: 'Hell-Bourg est mon village de cœur. J’y ai passé une partie de mon enfance, et je m’y retrouve encore.',
  valeur: 'Elle nous a appris à aimer et à donner.',
  hommage: 'En hommage à notre mamie.',
  role: 'Conception et réalisation',
  auteur: 'Aymeric Dijoux',
};
const ech = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
export const generique = (merci) => `<div class="gen"><div class="g1"><p class="gm">${ech(merci)}</p><p class="gn">${ech(GENERIQUE.note)}</p></div><div class="g2"><p class="gv">${ech(GENERIQUE.valeur)}</p><p class="gh">${ech(GENERIQUE.hommage)}</p><p class="ga"><small>${ech(GENERIQUE.role)}</small>${ech(GENERIQUE.auteur)}</p></div></div>`;
