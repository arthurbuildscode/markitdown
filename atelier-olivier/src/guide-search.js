// Recherche « par le sens » dans le guide, entièrement hors ligne.
//
// Une question est rapprochée des articles par quatre voies, de la plus sûre à la plus souple :
//   1. les mêmes mots, ramenés à leur racine (« recadrage » = « recadrer ») ;
//   2. un thésaurus du métier (« rogner », « couper », « découper » = recadrer) ;
//   3. les mots voisins dans la langue, précalculés à partir de vecteurs de mots français
//      (src/guide-voisins.json, produit par scripts/build_guide_neighbours.py) ;
//   4. la tolérance aux fautes de frappe.
// Chaque article est indexé avec son titre, son texte et les formulations probables de la
// question (« ask »), puis classé par une formule de type BM25.
import { CHAPTERS } from './guide-content.js';

const STOPWORDS = new Set(
  `a au aux avec ce ces cet cette dans de des du elle en et eux il ils je la le les leur lui ma mais me meme mes moi mon ne nos notre nous on ou par pas pour qu que qui sa se ses son sur ta te tes toi ton tu un une vos votre vous y ete etre est sont suis es sommes etes ai as avons avez ont avoir fait faire fais peut peux veux veut dois doit faut comment pourquoi quand quel quelle quels quelles est-ce quoi ca cela ceci tres trop plus moins bien tout tous toute toutes si alors donc car ni the of comme aussi encore deja ici la-bas chez vers sans sous entre apres avant pendant lors puis afin ainsi peu assez beaucoup quelque quelques chaque autre autres meme memes dont ou d l j n s c m t qu jusqu lorsqu puisqu photo photos image images atelier logiciel rendre mettre mets veux voudrais aimerais souhaite besoin possible pouvoir peut-on`.split(/\s+/),
);

// Thésaurus du métier : chaque ligne est une idée, exprimée de plusieurs façons.
const CONCEPTS = [
  'sombre fonce foncee obscur obscure penombre sousexpose sousexposee assombrir assombri obscurcir noirci',
  'clair claire lumineux lumineuse eclaircir eclairer illuminer surexpose surexposee brule crame luminosite exposition lumiere',
  'flou floue net nette nettete precis piquer bouge tremble accentuer details detail',
  'zoom zoomer dezoomer rapprocher approcher loupe grossir pres',
  'agrandir agrandissement resolution definition upscale pixelise pixelisee pixels qualite restaurer',
  'recadrer recadrage rogner couper decouper tailler cadrer cadrage cadre bords marges enlever',
  'pivoter tourner rotation basculer retourner renverser miroir couchee envers quart',
  'redresser pencher penche penchee incline inclinee travers horizon droit aligner',
  'annuler defaire revenir arriere retablir refaire erreur betise historique trompe tromper rate rater',
  'enregistrer sauvegarder sauver exporter export conserver garder ecrire sauvegarde',
  'ouvrir charger importer ouverture inserer',
  'scanner scan numeriser numerisation acquisition twain wia scanneur',
  'selection selectionner entourer detourer isoler lasso zone partie contour delimiter endroit localement',
  'fond arriereplan decor derriere arriere-plan',
  'peindre pinceau dessiner brosse trait crayon peinture gribouiller',
  'effacer gommer gomme supprimer enlever retirer oter',
  'couleur couleurs teinte coloris nuance ton chromatique',
  'coloriser colorisation colorier recolorer coloration coloriage',
  'monochrome gris grise desaturer desature sepia nb',
  'vif vive sature saturation vibrance eclatant terne fade pale delave raviver',
  'chaud froid jaune bleu temperature dominante jauni jaunie orange balance rechauffer refroidir',
  'bruit grain granuleux granuleuse parasites lisser',
  'contraste relief plat plate',
  'filtre filtres effet ambiance style preset look rendu',
  'mail email courriel envoyer message messagerie piece jointe',
  'imprimer impression tirage papier imprimante imprimeur',
  'lourd poids volumineux gros grosse compresser compression alleger reduire leger taille',
  'lent lente lenteur rame ramer saccade bloque fige plante long attendre temps',
  'raccourci raccourcis touche touches clavier combinaison',
  'souris clic molette bouton cliquer',
  'deplacer bouger defiler glisser naviguer promener main',
  'fenetre ecran affichage redimensionner',
  'comparer avant apres difference original origine depart',
  'visage portrait peau teint personne yeux sourire dents',
  'ciel nuages paysage mer',
  'ancien ancienne vieux vieille abime abimee jauni restaurer restauration reparer epoque',
  'installer installation desinstaller version mettre jour',
  'probleme souci erreur bug panne marche fonctionne',
  'pdf document feuille a4 page',
  'format formats extension type jpeg jpg png',
  'masquer cacher recouvrir dissimuler',
  'flouter adoucir estomper lisser attenuer',
  'vignettage vignette coins',
  'aide guide documentation notice tutoriel apprendre',
  'internet ligne cloud connexion reseau confidentialite prive privee',
  'curseur curseurs reglage reglages glissiere regler ajuster',
  'carte graphique pilote compatibilite',
  'baguette magique tolerance sensibilite automatique similaire uni unie',
  'degrade gradient progressif progressive nuancier',
];

const SUFFIXES = ['issements', 'issement', 'ements', 'ement', 'ations', 'ation', 'ateurs', 'ateur', 'atrices', 'atrice', 'ables', 'able', 'ibles', 'ible', 'euses', 'euse', 'eurs', 'eur', 'ives', 'ive', 'ifs', 'ages', 'age', 'ites', 'ite', 'ees', 'ee', 'es', 'er', 'ez', 'ir', 'is', 'it', 'ie', 'ant', 'ent', 'e', 's', 'x'];

export function normalize(text) {
  return String(text)
    .toLowerCase()
    .replace(/<[^>]+>/g, ' ')
    .replace(/œ/g, 'oe')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’'`]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function words(text) {
  return normalize(text)
    .split(' ')
    .filter((word) => word.length > 1 && !STOPWORDS.has(word));
}

export function stem(word) {
  if (word.length <= 4 || /^\d/.test(word)) return word;
  if (word.endsWith('aux') && word.length > 5) return word.slice(0, -3) + 'al';
  for (const suffix of SUFFIXES) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 4) return word.slice(0, -suffix.length);
  }
  return word;
}

// racine -> numéros des idées auxquelles elle appartient
const conceptsOf = new Map();
const conceptRoots = CONCEPTS.map((line) => line.split(' ').map((word) => stem(normalize(word))));
CONCEPTS.forEach((line, id) => {
  for (const word of line.split(' ')) {
    const key = stem(normalize(word));
    if (!conceptsOf.has(key)) conceptsOf.set(key, new Set());
    conceptsOf.get(key).add(id);
  }
});

function plainText(article) {
  const parts = [];
  if (article.text) parts.push(article.text);
  if (article.steps) parts.push(...article.steps);
  if (article.tips) for (const tip of article.tips) parts.push(tip.title, tip.text);
  if (article.table) for (const row of article.table) parts.push(row.join(' : '));
  if (article.keys) for (const [what, label, text] of article.keys) parts.push((what.keys || []).join(' '), label, text);
  if (article.video) parts.push(article.video.caption);
  if (article.note) parts.push(article.note);
  return parts.join(' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

const FIELD_WEIGHT = { title: 3, ask: 2.2, chapter: 0.8, text: 1 };

/** Construit l'index : une entrée par article. */
function buildIndex() {
  const entries = [];
  for (const chapter of CHAPTERS) {
    for (const article of chapter.articles) {
      const text = plainText(article);
      const fields = { title: article.title, ask: (article.ask || []).join(' . '), chapter: chapter.title, text };
      const weights = new Map(); // racine -> poids cumulé
      const concepts = new Map(); // idée -> poids cumulé
      let length = 0;
      for (const [field, content] of Object.entries(fields)) {
        for (const word of words(content)) {
          const root = stem(word);
          weights.set(root, (weights.get(root) || 0) + FIELD_WEIGHT[field]);
          length += 1;
          for (const id of conceptsOf.get(root) || []) concepts.set(id, Math.max(concepts.get(id) || 0, FIELD_WEIGHT[field]));
        }
      }
      entries.push({ chapter, article, text, weights, concepts, length });
    }
  }
  const frequency = new Map();
  for (const entry of entries) for (const root of entry.weights.keys()) frequency.set(root, (frequency.get(root) || 0) + 1);
  const conceptFrequency = new Map();
  for (const entry of entries) for (const id of entry.concepts.keys()) conceptFrequency.set(id, (conceptFrequency.get(id) || 0) + 1);
  const average = entries.reduce((sum, entry) => sum + entry.length, 0) / entries.length;
  const idf = (count) => Math.log(1 + (entries.length - count + 0.5) / (count + 0.5));
  return { entries, frequency, conceptFrequency, average, idf, vocabulary: Array.from(frequency.keys()) };
}

let index = null;
let neighbours = null; // mot tapé -> [[mot du guide, similarité sur 100], ...]

export function setNeighbours(data) {
  neighbours = data && data.voisins ? data.voisins : null;
}

/** Distance d'édition bornée (fautes de frappe). */
function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (current[j] < best) best = current[j];
    }
    if (best > max) return max + 1;
    previous = current;
  }
  return previous[b.length];
}

/** Pour un mot de la question : les racines du guide qu'il peut désigner, avec un degré de confiance. */
function expand(word) {
  const root = stem(word);
  const matches = new Map(); // racine -> confiance
  const add = (key, confidence) => {
    if (index.frequency.has(key) && confidence > (matches.get(key) || 0)) matches.set(key, confidence);
  };
  add(root, 1);
  add(word, 1);
  if (neighbours && neighbours[word]) {
    for (const [other, similarity] of neighbours[word]) {
      if (similarity >= 60) add(stem(other), 0.85 * (similarity / 100) ** 2);
    }
  }
  const conceptIds = Array.from(conceptsOf.get(root) || []);
  if (!matches.size && !conceptIds.length && word.length >= 5) {
    // Mot inconnu : faute de frappe probable.
    const max = word.length >= 8 ? 2 : 1;
    for (const candidate of index.vocabulary) {
      if (candidate.length < 4 || candidate[0] !== root[0]) continue;
      const distance = editDistance(root, candidate, max);
      if (distance <= max) add(candidate, distance === 1 ? 0.6 : 0.4);
    }
  }
  return { matches, conceptIds };
}

const K1 = 1.4;
const B = 0.5;

/** Renvoie les articles les plus pertinents pour une question en langage courant. */
export function search(query, limit = 7) {
  if (!index) index = buildIndex();
  const queryWords = Array.from(new Set(words(query)));
  if (!queryWords.length) return [];
  const expansions = queryWords.map(expand);

  const results = [];
  for (const entry of index.entries) {
    const saturate = (weight) => (weight * (K1 + 1)) / (weight + K1 * (1 - B + (B * entry.length) / index.average));
    let score = 0;
    let covered = 0;
    const hits = new Set();
    for (const { matches, conceptIds } of expansions) {
      let best = 0;
      for (const [root, confidence] of matches) {
        const weight = entry.weights.get(root);
        if (!weight) continue;
        const value = confidence * index.idf(index.frequency.get(root)) * saturate(weight);
        if (value > best) best = value;
        if (confidence >= 0.6) hits.add(root); // seuls les rapprochements sûrs sont surlignés
      }
      for (const id of conceptIds) {
        const weight = entry.concepts.get(id);
        if (!weight) continue;
        const value = 0.55 * index.idf(index.conceptFrequency.get(id)) * saturate(weight);
        if (value > best) best = value;
        for (const root of conceptRoots[id]) hits.add(root);
      }
      if (best > 0) covered += 1;
      score += best;
    }
    if (score <= 0) continue;
    // Un article qui répond à tous les mots de la question passe devant celui qui n'en couvre qu'un.
    score *= 0.45 + 0.55 * (covered / expansions.length);
    results.push({ chapter: entry.chapter, article: entry.article, text: entry.text, score, hits });
  }
  results.sort((a, b) => b.score - a.score);
  // En dessous d'un certain score, le rapprochement est trop vague pour être proposé.
  if (!results.length || results[0].score < 1) return [];
  const floor = results[0].score * 0.45;
  return results.filter((result) => result.score >= floor).slice(0, limit);
}

/** Extrait de l'article, avec les mots reconnus mis en évidence. */
export function excerpt(result, length = 170) {
  const text = result.text;
  const tokens = text.split(/(\s+)/);
  let start = 0;
  let position = 0;
  for (const token of tokens) {
    if (result.hits.has(stem(normalize(token)))) {
      start = Math.max(0, position - 50);
      break;
    }
    position += token.length;
  }
  if (start > 0) start = text.indexOf(' ', start) + 1;
  let piece = text.slice(start, start + length);
  if (start + length < text.length) piece = piece.slice(0, piece.lastIndexOf(' ')) + '…';
  const html = piece
    .split(/(\s+)/)
    .map((token) => {
      const safe = token.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      return result.hits.has(stem(normalize(token))) ? `<mark>${safe}</mark>` : safe;
    })
    .join('');
  return (start > 0 ? '…' : '') + html;
}

/** Mots du guide (pour la préparation des voisins par scripts/guide-vocabulary.mjs). */
export function guideVocabulary() {
  const all = new Set();
  for (const chapter of CHAPTERS) {
    for (const article of chapter.articles) {
      for (const word of words([chapter.title, article.title, (article.ask || []).join(' '), plainText(article)].join(' '))) {
        if (word.length >= 3 && !/\d/.test(word)) all.add(word);
      }
    }
  }
  for (const line of CONCEPTS) for (const word of line.split(' ')) all.add(normalize(word));
  return Array.from(all).sort();
}
