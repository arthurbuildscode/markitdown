// Écrit la liste des mots du guide (un JSON sur la sortie standard), pour préparer les mots voisins :
//   node scripts/guide-vocabulary.mjs > vocabulaire.json
import { guideVocabulary } from '../src/guide-search.js';

process.stdout.write(JSON.stringify(guideVocabulary()));
