#!/usr/bin/env python3
"""Prépare les « mots voisins » de la recherche du guide (src/guide-voisins.json).

Pour chaque mot du guide, on cherche dans des vecteurs de mots français les mots courants les
plus proches par le sens ; la recherche saura ainsi qu'une question contenant « supprimer » peut
concerner un article qui parle d'« effacer ». Le calcul se fait une fois, ici ; l'atelier n'embarque
que le résultat (quelques centaines de Ko), pas les vecteurs.

  pip install numpy msgpack spacy wordfreq
  # vecteurs : modèle spaCy fr_core_news_lg (licence LGPL-LR), à décompresser quelque part
  node scripts/guide-vocabulary.mjs > vocabulaire.json
  python scripts/build_guide_neighbours.py vocabulaire.json <dossier>/fr_core_news_lg-3.8.0/vocab

À relancer quand le texte du guide change beaucoup.
"""
import json
import os
import sys
import unicodedata

import msgpack
import numpy as np
from spacy.strings import hash_string
from wordfreq import top_n_list

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VOCABULARY, VECTORS = sys.argv[1], sys.argv[2]
COMMON_WORDS = 70000   # mots français courants parmi lesquels chercher des voisins
PER_GUIDE_WORD = 22    # voisins retenus pour chaque mot du guide
PER_QUERY_WORD = 6     # mots du guide retenus pour chaque mot tapé
MIN_SIMILARITY = 0.5


def strip_accents(word):
    return "".join(c for c in unicodedata.normalize("NFD", word) if unicodedata.category(c) != "Mn")


vectors = np.load(os.path.join(VECTORS, "vectors"), mmap_mode="r")
with open(os.path.join(VECTORS, "key2row"), "rb") as handle:
    key_to_row = msgpack.unpackb(handle.read(), strict_map_key=False)

rows = {}
for word in top_n_list("fr", COMMON_WORDS):
    if not word.isalpha() or not 3 <= len(word) <= 22:
        continue
    row = key_to_row.get(hash_string(word))
    key = strip_accents(word.lower())
    if row is not None and key not in rows:
        rows[key] = row
common = list(rows)
matrix = np.asarray(vectors[[rows[word] for word in common]], dtype=np.float32)
matrix /= np.linalg.norm(matrix, axis=1, keepdims=True).clip(1e-6)
position = {word: i for i, word in enumerate(common)}

guide_words = [word for word in json.load(open(VOCABULARY, encoding="utf-8")) if word in position]
neighbours = {}
for word in guide_words:
    similarity = matrix @ matrix[position[word]]
    for i in np.argsort(-similarity)[1 : PER_GUIDE_WORD + 1]:
        if similarity[i] < MIN_SIMILARITY:
            break
        other = common[i]
        if other == word or other[:5] == word[:5]:  # les variantes d'un même mot sont gérées par la racine
            continue
        neighbours.setdefault(other, []).append([word, int(round(float(similarity[i]) * 100))])

for other in neighbours:
    neighbours[other] = sorted(neighbours[other], key=lambda pair: -pair[1])[:PER_QUERY_WORD]

output = {
    "source": "Voisinages calculés à partir des vecteurs de mots du modèle spaCy fr_core_news_lg 3.8 (Explosion, licence LGPL-LR).",
    "voisins": dict(sorted(neighbours.items())),
}
target = os.path.join(ROOT, "src", "guide-voisins.json")
with open(target, "w", encoding="utf-8") as handle:
    json.dump(output, handle, ensure_ascii=False, separators=(",", ":"))
print(f"{len(guide_words)} mots du guide, {len(neighbours)} mots voisins -> {target} ({os.path.getsize(target) // 1024} Ko)")
