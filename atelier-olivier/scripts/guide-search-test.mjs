// Vérifie que la recherche du guide retrouve le bon article pour des questions en langage courant.
//   node scripts/guide-search-test.mjs
import { readFile } from 'node:fs/promises';
import { search, setNeighbours } from '../src/guide-search.js';

setNeighbours(JSON.parse(await readFile(new URL('../src/guide-voisins.json', import.meta.url), 'utf8')));

// [question, article(s) attendu(s) parmi les trois premiers résultats]
const CASES = [
  ['ma photo est trop foncée', ['lumiere']],
  ['le ciel est tout cramé', ['lumiere']],
  ['visage dans l’obscurité à contre jour', ['lumiere', 'retouches-locales']],
  ['image jaunâtre', ['couleur']],
  ['rendre les couleurs plus éclatantes', ['couleur']],
  ['c’est flou comment rendre net', ['nettete', 'definition']],
  ['beaucoup de grain sur une photo prise le soir', ['nettete']],
  ['je veux rogner les côtés', ['recadrer-photo']],
  ['couper un morceau de l’image', ['recadrer-photo']],
  ['l’horizon est de travers', ['redresser']],
  ['ma photo est couchée sur le côté', ['pivoter']],
  ['faire une photo carrée', ['formats-cadre']],
  ['comment défaire ma dernière modification', ['annuler-retablir']],
  ['je me suis trompé', ['annuler-retablir']],
  ['voir à quoi ressemblait la photo au départ', ['voir-original', 'comparer']],
  ['bouger l’image quand je peins', ['deplacer-photo']],
  ['grossir un détail à l’écran', ['zoomer']],
  ['détourer une personne', ['lasso']],
  ['changer seulement l’arrière plan', ['inverser']],
  ['mes curseurs se sont remis à zéro', ['gel-reglages', 'reinitialiser']],
  ['la limite de la retouche est trop visible', ['contour-progressif']],
  ['colorier une vieille photo de famille', ['colorisation-auto', 'coloriser-main']],
  ['mettre les yeux en bleu', ['coloriser-main']],
  ['j’ai dépassé en peignant', ['gomme', 'pinceau-zone']],
  ['prendre la même couleur que le ciel', ['couleur-pinceau']],
  ['trait plus épais', ['taille-pinceau']],
  ['augmenter la résolution pour un tirage', ['definition']],
  ['photo pixelisée reçue par téléphone', ['definition']],
  ['le calcul n’en finit pas', ['duree-calcul', 'lenteur']],
  ['sauvegarder mon travail', ['enregistrer-photo']],
  ['où se trouve le fichier après', ['enregistrer-photo']],
  ['envoyer la photo par courriel', ['qualite-taille']],
  ['le fichier pèse trop lourd', ['qualite-taille']],
  ['faire un document pdf', ['pdf']],
  ['quel type de fichier pour l’imprimeur', ['formats-enregistrement', 'qualite-taille']],
  ['photo de mon iphone ne s’ouvre pas', ['formats-lus']],
  ['mon scanneur n’est pas reconnu', ['scanner-wia']],
  ['numériser une diapo', ['scanner-twain']],
  ['le programme rame', ['lenteur']],
  ['on me demande de mettre à jour le pilote graphique', ['compatibilite']],
  ['est-ce que mes photos partent sur internet', ['confidentialite']],
  ['effet vieillot', ['effets', 'noir-blanc', 'liste-filtres']],
  ['noir et blanc sauf une fleur', ['filtre-zone', 'inverser', 'filtres-pinceau']],
  ['touches du clavier utiles', ['raccourcis-clavier']],
  ['réduire la fenetre du logiciel', ['fenetre']],
  ['recardrer', ['recadrer-photo']],
  ['enregistré en jpg', ['formats-enregistrement', 'enregistrer-photo']],
  ['supprimer le filtre', ['appliquer-filtre']],
  ['assombrir les coins', ['effets']],
  ['désinstaller', ['installation']],
  ['sélectionner tout le ciel en un clic', ['baguette']],
  ['régler la sensibilité de la sélection', ['baguette']],
  ['faire un dégradé de couleur dans le fond', ['degrade']],
  ['mettre un ciel bleu progressif', ['degrade', 'baguette']],
];

let failures = 0;
for (const [query, expected] of CASES) {
  const found = search(query).map((result) => result.article.id);
  const rank = found.findIndex((id) => expected.includes(id));
  const ok = rank >= 0 && rank < 3;
  if (!ok) failures += 1;
  if (!ok || process.argv.includes('--tout')) console.log(`${ok ? '  ok ' : 'ÉCHEC'}  « ${query} » -> ${found.slice(0, 4).join(', ') || '(rien)'}${ok ? '' : `   (attendu : ${expected.join(' ou ')})`}`);
}
const first = CASES.filter(([query, expected]) => expected.includes((search(query)[0] || { article: {} }).article.id)).length;
console.log(`${CASES.length - failures} / ${CASES.length} questions trouvent le bon article dans les 3 premiers résultats (${first} en première position).`);
process.exit(failures ? 1 : 0);
