# L'Atelier d'Olivier

Logiciel de retouche photo pour Windows, simple et élégant, conçu pour Olivier DENISE.
Tout le traitement se fait sur l'ordinateur : aucune photo n'est envoyée sur Internet.

## Installation (Windows 10 ou 11, 64 bits)

1. Double-cliquer sur `Atelier-Olivier-Installation.exe`.
2. Windows affiche « Windows a protégé votre ordinateur » parce que le programme n'est pas
   signé par un éditeur commercial : cliquer sur **Informations complémentaires**, puis sur
   **Exécuter quand même**.
3. L'installation se fait toute seule (aucune question, pas besoin d'être administrateur),
   l'atelier s'ouvre et un raccourci « L'Atelier d'Olivier » apparaît sur le Bureau.

Si la carte graphique du PC est trop ancienne ou son pilote défaillant, l'atelier le détecte au
démarrage et redémarre tout seul en « mode de compatibilité » (affichage calculé par le
processeur, un peu plus lent). Le mode en cours est indiqué dans « À propos » (clic sur le logo).

Pour désinstaller : Paramètres Windows → Applications → « L'Atelier d'Olivier ».

## Ce que fait l'atelier

| Onglet | Fonctions |
| --- | --- |
| **Réglages** | Amélioration automatique en un clic · exposition, luminosité, contraste, hautes lumières, ombres, blancs, noirs · température, teinte, vibrance, saturation, nuance · netteté, clarté, réduction du bruit · vignettage, grain, fondu · noir et blanc (avec filtres rouge, jaune, vert, bleu) · virages sépia, olive, or, sélénium, cyanotype, cuivre · teinte séparée des ombres et des hautes lumières |
| **Filtres** | 13 ambiances prêtes à l'emploi, dont la signature « Huile d'olive » |
| **Recadrer** | Recadrage libre ou au format (carré, 4:3, 3:2, 16:9, A4), redressement de l'horizon, rotations et miroirs |
| **Sélection** | Lasso à main levée · lasso par points (un clic par point) · **baguette magique** (un clic sélectionne toute la zone de couleur proche, tolérance réglable en direct, zone d'un seul tenant ou toutes les zones de cette couleur) · rectangle · ovale · ajout / retrait de zones · contour progressif · inversion · recadrage sur la zone. Une fois une zone sélectionnée, les réglages, les filtres, le pinceau et la colorisation n'agissent que sur elle |
| **Pinceau** | Peindre · coloriser à la main (la couleur se dépose en gardant les détails) · gomme (retrouve la photo d'origine) · **dégradé de couleurs** (en ligne droite ou en cercle, vers une couleur ou vers le transparent, tracé à la souris dans la zone sélectionnée) · retouches locales (éclaircir, assombrir, raviver, adoucir, chacune équivalente à un curseur des Réglages) · les 12 filtres de l'onglet Filtres, au pinceau, avec un rendu strictement identique · palette de 24 couleurs, couleur sur mesure, pipette · taille, dureté et opacité · application à toute la zone sélectionnée |
| **Magie** | Amélioration de la définition par IA (restauration, agrandissement ×2 et ×4) · colorisation automatique des photos noir et blanc |

**Guide** (barre du haut, ou touche `F1`) : le mode d'emploi illustré de tout le logiciel, intégré
à l'atelier. Un **sommaire** (14 chapitres, 66 articles), 13 courtes vidéos de démonstration, des
pictogrammes animés pour les gestes de souris et de clavier, et une **recherche par le sens** : on
pose sa question avec ses mots (« ma photo est trop foncée », « envoyer par courriel »…) et le bon
article sort, même avec un synonyme ou une faute de frappe. Chaque onglet a aussi un lien
« Comment utiliser cet onglet ».

**Numériser** (barre du haut) : acquisition depuis un scanner, soit par son pilote **TWAIN**,
soit par la fenêtre de numérisation de Windows (WIA).

Formats lus : JPEG, PNG, WebP, GIF, BMP, TIFF, AVIF, HEIC/HEIF (iPhone), SVG, ICO.
Formats enregistrés : **JPEG, PNG, PDF, WebP, TIFF, AVIF, BMP, GIF**, avec choix de la qualité et de la taille.

Raccourcis : `Ctrl+O` ouvrir · `Ctrl+S` enregistrer · `Ctrl+Z` / `Ctrl+Y` annuler / rétablir ·
`Ctrl+D` désélectionner · `Espace` (maintenu) voir l'original, ou déplacer la photo dans les
onglets Sélection et Pinceau · clic droit maintenu ou flèches du clavier pour déplacer la
photo · molette pour zoomer · double-clic pour passer à 100 % ·
double-clic sur un curseur pour le remettre à zéro · `Alt` + clic avec le pinceau pour prélever
une couleur. On peut aussi glisser-déposer une photo
dans la fenêtre ou la coller depuis le presse-papiers.

## Pour les curieux : fabriquer l'installateur

Prérequis : Node.js 22+, Python 3.10+ (uniquement pour convertir les modèles IA, une fois).

```bash
npm install
pip install torch onnx onnxruntime numpy
python scripts/convert_models.py   # télécharge et convertit les deux modèles dans models/
npm start                          # lance l'atelier en développement
npm test                           # test de bout en bout (ouverture, exports, recadrage, IA, sélection, pinceau)
npm run dist                       # crée release/Atelier-Olivier-Installation.exe
```

Le programme TWAIN se recompile avec MinGW :
`i686-w64-mingw32-gcc -O2 -municode -mwindows -static -s -o bin/twain-scan.exe native/twain-scan.c`
(un exemplaire déjà compilé est fourni dans `bin/`).

Sous Windows `npm run dist` fonctionne tel quel ; sous Linux ou macOS il faut `wine` (utilisé
par electron-builder pour finaliser l'installateur).

Organisation du code :

- `main.js`, `preload.js` — fenêtre Electron, dialogues et accès aux fichiers ;
- `src/engine.js` — moteur de rendu WebGL2 (réglages en temps réel, export par tuiles) ;
- `src/params.js` — réglages, filtres et amélioration automatique ;
- `src/codecs.js`, `src/codec-worker.js` — lecture et écriture des formats d'image ;
- `src/tools.js` — sélection (lassos) et pinceau ;
- `src/guide.js`, `src/guide-content.js` — le guide intégré (interface et textes) ; ses vidéos
  (`src/assets/guide/`) sont réenregistrées par
  `xvfb-run -a -s "-screen 0 1200x800x24" node scripts/record-guide.mjs` (il faut `ffmpeg`) ;
- `src/guide-search.js` — la recherche du guide : racines des mots, thésaurus du métier, mots
  voisins (`src/guide-voisins.json`, recalculé par `scripts/build_guide_neighbours.py`), tolérance
  aux fautes de frappe ; `node scripts/guide-search-test.mjs` en mesure la qualité ;
- `src/ai.js`, `src/ai-worker.js` — super-résolution et colorisation (ONNX Runtime Web) ;
- `src/app.js`, `src/index.html`, `src/styles.css` — interface.

Les photos qui servent aux vidéos du guide (`scripts/guide-samples/`) viennent du jeu d'exemples
de scikit-image : portrait de l'astronaute Eileen Collins (NASA, domaine public), chat « Chelsea »,
tasse de café et fusée (CC0).

## Briques open source utilisées

| Composant | Rôle | Licence |
| --- | --- | --- |
| [Electron](https://www.electronjs.org/) | socle de l'application | MIT |
| [ONNX Runtime Web](https://onnxruntime.ai/) | exécution locale des modèles IA | MIT |
| [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) (`realesr-general-x4v3`) | amélioration de la définition | BSD-3-Clause |
| [Colorization](https://github.com/richzhang/colorization) (`siggraph17`, R. Zhang et al.) | colorisation automatique | BSD-2-Clause |
| [pdf-lib](https://pdf-lib.js.org/) | écriture des PDF | MIT |
| [UTIF](https://github.com/photopea/UTIF.js) | lecture et écriture TIFF | MIT |
| [gifenc](https://github.com/mattdesl/gifenc) | écriture GIF | MIT |
| [libheif-js](https://github.com/catdad-experiments/libheif-js) | lecture HEIC/HEIF | LGPL-3.0 |
| [jSquash AVIF](https://github.com/jamsinclair/jSquash) (libavif) | écriture AVIF | Apache-2.0 |
| Vecteurs de mots de [spaCy `fr_core_news_lg`](https://spacy.io/models/fr) | voisinages de mots pour la recherche du guide (seule la table dérivée `guide-voisins.json` est embarquée) | LGPL-LR |
| [Fraunces](https://github.com/undercasetype/Fraunces), [Inter](https://rsms.me/inter/) | typographies | SIL OFL 1.1 |
