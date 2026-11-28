// Le guide de l'atelier : mode d'emploi illustré, intégré à l'interface.
// Les vidéos (src/assets/guide/*.webm) sont enregistrées dans l'atelier lui-même par
// scripts/record-guide.mjs ; les pictogrammes de souris et de clavier sont dessinés ici.

const k = (...keys) => keys.map((key) => `<kbd>${key}</kbd>`).join('<span class="plus">+</span>');

export const CHAPTERS = [
  {
    id: 'demarrer',
    title: 'Premiers pas',
    lead: 'Ouvrir une photo, la retoucher, l’enregistrer : l’essentiel en une minute.',
    blocks: [
      { type: 'video', file: 'demarrer', caption: 'Ouvrir une photo, l’améliorer en un clic, comparer avec l’original.' },
      {
        type: 'steps',
        title: 'Le parcours habituel',
        items: [
          'Cliquez sur <strong>Ouvrir</strong> (ou glissez une photo dans la fenêtre). Avec un scanner, utilisez <strong>Numériser</strong>.',
          'Retouchez avec les six onglets de droite : <strong>Réglages, Filtres, Recadrer, Sélection, Pinceau, Magie</strong>.',
          'Un doute ? <strong>Annuler</strong> revient en arrière, autant de fois que nécessaire. <strong>Rétablir</strong> refait ce qui a été annulé.',
          'Cliquez sur <strong>Enregistrer…</strong> : l’atelier crée une <em>nouvelle</em> photo, votre original n’est jamais modifié.',
        ],
      },
      {
        type: 'tips',
        items: [
          { gesture: 'click', title: 'L’œil : voir l’original', text: `Maintenez le bouton <strong>Avant</strong> (l’œil) pour revoir la photo de départ. Relâchez pour retrouver vos retouches. Hors des onglets Sélection et Pinceau, la ${k('Espace')} fait la même chose.` },
          { gesture: 'left-drag', title: 'Comparer côte à côte', text: 'Le bouton <strong>Comparer</strong> coupe la photo en deux : avant à gauche, après à droite. Faites glisser la poignée centrale.' },
          { keys: [['Ctrl', 'Z']], title: 'Rien n’est définitif', text: `${k('Ctrl', 'Z')} annule la dernière action, ${k('Ctrl', 'Y')} la rétablit. Vous pouvez essayer sans crainte.` },
        ],
      },
    ],
  },
  {
    id: 'deplacer',
    title: 'Se déplacer et zoomer',
    lead: 'Approchez-vous d’un détail, puis promenez-vous dans la photo — y compris pendant que vous peignez ou tracez une sélection.',
    blocks: [
      { type: 'video', file: 'deplacer', caption: 'Dans l’onglet Pinceau : zoom à la molette, déplacement au clic droit, puis à la barre d’espace.' },
      {
        type: 'tips',
        items: [
          { gesture: 'wheel', title: 'Zoomer', text: 'Tournez la <strong>molette</strong> : le zoom se fait là où se trouve le pointeur. Sans molette, utilisez les deux loupes de la barre du haut.' },
          { gesture: 'left-drag', title: 'Déplacer (Réglages, Filtres, Magie)', text: 'Cliquez sur la photo avec le <strong>bouton gauche</strong> et faites glisser.' },
          { gesture: 'right-drag', title: 'Déplacer en Sélection ou Pinceau', text: 'Le bouton gauche y sert à tracer ou à peindre. Maintenez donc le <strong>bouton droit</strong> de la souris et faites glisser.' },
          { gesture: 'space-drag', title: '… ou avec la barre d’espace', text: `Maintenez la ${k('Espace')} enfoncée : le pointeur devient une main, et le bouton gauche déplace la photo au lieu de peindre.` },
          { keys: [['↑'], ['←', '↓', '→']], title: 'Au clavier', text: `Les <strong>flèches</strong> déplacent la photo par petits pas (plus grands avec ${k('Maj')}).` },
          { gesture: 'double-click', title: 'Taille réelle / vue d’ensemble', text: `Un <strong>double-clic</strong> sur la photo passe à 100 %, un second revient à la vue d’ensemble. Au clavier : ${k('1')} et ${k('0')}.` },
        ],
      },
    ],
  },
  {
    id: 'reglages',
    tab: 'reglages',
    title: 'Réglages',
    lead: 'Lumière, couleur, netteté : chaque curseur agit en direct sur la photo.',
    blocks: [
      { type: 'video', file: 'reglages', caption: 'Amélioration automatique, réglage d’un curseur, remise à zéro par double-clic.' },
      {
        type: 'steps',
        title: 'Bien commencer',
        items: [
          'Essayez d’abord <strong>Amélioration automatique</strong> : l’atelier équilibre lumière, contraste et netteté.',
          'Affinez ensuite : <strong>Exposition</strong> et <strong>Luminosité</strong> pour une photo trop sombre ou trop claire, <strong>Ombres</strong> pour déboucher les zones noires, <strong>Hautes lumières</strong> pour retrouver un ciel trop blanc.',
          '<strong>Température</strong> réchauffe ou refroidit les couleurs ; <strong>Vibrance</strong> les ravive sans exagérer les visages.',
          '<strong>Netteté</strong> accentue les contours, <strong>Clarté</strong> donne du relief, <strong>Réduction du bruit</strong> lisse le grain des photos prises dans la pénombre.',
        ],
      },
      {
        type: 'tips',
        items: [
          { gesture: 'double-click', title: 'Remettre un curseur à zéro', text: 'Double-cliquez sur un curseur : il revient à sa position neutre.' },
          { gesture: 'click', title: 'Tout remettre à zéro', text: 'La flèche ronde de la barre du haut (<strong>Réinitialiser</strong>) efface tous les réglages d’un coup.' },
          { gesture: 'click', title: 'Noir et blanc, sépia…', text: 'Plus bas dans l’onglet : <strong>Noir et blanc, virage</strong> (sépia, olive, cyanotype…) et <strong>Colorisation créative</strong> pour teinter les ombres et les lumières.' },
        ],
      },
      { type: 'note', text: 'Pour juger la netteté, zoomez à 100 % (double-clic sur la photo) : en vue d’ensemble, l’effet est peu visible.' },
    ],
  },
  {
    id: 'filtres',
    tab: 'filtres',
    title: 'Filtres',
    lead: 'Treize ambiances prêtes à l’emploi, en un clic.',
    blocks: [
      { type: 'video', file: 'filtres', caption: 'Essayer plusieurs filtres, puis revenir à « Original ».' },
      {
        type: 'steps',
        title: 'Comment faire',
        items: [
          'Chaque vignette montre <strong>votre photo</strong> avec le filtre : cliquez sur celle qui vous plaît.',
          '<strong>Original</strong> retire le filtre.',
          'Un filtre n’est qu’un ensemble de réglages : retournez dans l’onglet <strong>Réglages</strong> pour l’adoucir ou le renforcer.',
        ],
      },
      {
        type: 'tips',
        items: [
          { gesture: 'left-drag', title: 'Un filtre à un seul endroit', text: 'Tracez d’abord une zone dans l’onglet <strong>Sélection</strong> : le filtre ne s’appliquera qu’à elle. Ou déposez-le à la main avec l’onglet <strong>Pinceau</strong>, qui propose les mêmes filtres.' },
        ],
      },
    ],
  },
  {
    id: 'recadrer',
    tab: 'cadre',
    title: 'Recadrer et redresser',
    lead: 'Resserrer le cadre, redresser un horizon penché, pivoter une photo couchée.',
    blocks: [
      { type: 'video', file: 'recadrer', caption: 'Tirer les poignées, redresser, puis appliquer le cadre.' },
      {
        type: 'steps',
        title: 'Comment faire',
        items: [
          'Ouvrez l’onglet <strong>Recadrer</strong> : un cadre clair entoure la photo.',
          'Tirez les <strong>poignées</strong> blanches pour resserrer ; faites glisser l’intérieur du cadre pour le déplacer.',
          'Choisissez au besoin un <strong>format</strong> (carré, 4:3, 16:9, A4…) : le cadre garde alors ses proportions.',
          'Le curseur <strong>Redresser</strong> fait pivoter la photo pour remettre l’horizon droit.',
          'Cliquez sur <strong>Appliquer le cadre</strong>.',
        ],
      },
      {
        type: 'tips',
        items: [
          { gesture: 'click', title: 'Pivoter d’un quart de tour', text: 'Les boutons <strong>Gauche</strong> et <strong>Droite</strong> redressent une photo couchée ; <strong>Miroir</strong> et <strong>Renverser</strong> la retournent.' },
          { keys: [['Entrée'], ['Échap']], title: 'Au clavier', text: `${k('Entrée')} applique le cadre, ${k('Échap')} quitte le recadrage sans rien changer.` },
        ],
      },
    ],
  },
  {
    id: 'selection',
    tab: 'selection',
    title: 'Sélectionner une zone',
    lead: 'Entourez une partie de la photo : tout ce que vous ferez ensuite — réglages, filtres, pinceau, colorisation — ne touchera que cette zone.',
    blocks: [
      { type: 'video', file: 'lasso', caption: 'Lasso à main levée : entourer la tasse, puis lui appliquer un filtre.' },
      {
        type: 'steps',
        title: 'Le lasso à main levée',
        items: [
          'Onglet <strong>Sélection</strong>, outil <strong>Lasso</strong>.',
          'Maintenez le bouton gauche et <strong>faites le tour</strong> de la zone. Relâchez : le contour se ferme tout seul et se met à clignoter.',
          'Allez dans <strong>Réglages</strong> ou <strong>Filtres</strong> : seule la zone change.',
          'Terminé ? Cliquez sur <strong>Désélectionner</strong> (en bas de la photo).',
        ],
      },
      { type: 'video', file: 'points', caption: 'Lasso par points : un clic par angle, double-clic pour fermer, puis inversion de la sélection.' },
      {
        type: 'steps',
        title: 'Le lasso par points',
        items: [
          'Outil <strong>Par points</strong> : idéal pour les formes aux bords droits (bâtiment, cadre, fenêtre).',
          '<strong>Cliquez</strong> à chaque angle : l’atelier relie les points.',
          'Pour fermer : <strong>double-clic</strong>, ou clic sur le premier point (le petit rond).',
        ],
      },
      {
        type: 'tips',
        items: [
          { gesture: 'click', title: 'Ajouter ou retrancher', text: `Les pastilles <strong>s’ajoute</strong> et <strong>se retranche</strong> permettent de compléter ou de rogner une zone. Raccourcis : ${k('Maj')} pour ajouter, ${k('Alt')} pour retrancher.` },
          { gesture: 'left-drag', title: 'Un bord tout en douceur', text: 'Le curseur <strong>Contour progressif</strong> fond le bord de la zone dans le reste de la photo : la retouche ne se voit plus.' },
          { gesture: 'click', title: 'Inverser', text: '<strong>Inverser la sélection</strong> choisit « tout sauf la zone » : pratique pour assombrir ou passer en noir et blanc l’arrière-plan.' },
          { keys: [['Retour arrière'], ['Échap']], title: 'Corriger un tracé par points', text: `${k('Retour arrière')} efface le dernier point, ${k('Échap')} abandonne le tracé.` },
          { gesture: 'right-drag', title: 'Déplacer la photo pendant un tracé', text: `Clic droit maintenu, ou ${k('Espace')} maintenue. La molette zoome.` },
          { keys: [['Ctrl', 'D']], title: 'Désélectionner', text: `${k('Ctrl', 'D')}, ou un simple clic sur la photo avec le lasso.` },
        ],
      },
      { type: 'note', text: 'Quand vous changez de zone, les réglages en cours sont appliqués à la photo et les curseurs reviennent à zéro : c’est normal. Ctrl + Z revient en arrière.' },
    ],
  },
  {
    id: 'pinceau',
    tab: 'pinceau',
    title: 'Pinceau',
    lead: 'Peindre, colorier à la main ou déposer un filtre exactement où vous passez.',
    blocks: [
      { type: 'video', file: 'pinceau', caption: 'Coloriser à la main une photo noir et blanc : la couleur se dépose en gardant les détails.' },
      {
        type: 'steps',
        title: 'Coloriser à la main',
        items: [
          'Onglet <strong>Pinceau</strong>, effet <strong>Coloriser</strong>.',
          'Choisissez une <strong>couleur</strong> dans la palette (ou « Autre… » pour une couleur sur mesure).',
          'Réglez la <strong>Taille</strong> : le rond qui suit le pointeur montre la largeur du trait.',
          'Passez sur la photo en maintenant le bouton gauche. Chaque trait s’annule avec Ctrl + Z.',
        ],
      },
      { type: 'video', file: 'pinceau-filtres', caption: 'Déposer le filtre « Noir et blanc » au pinceau, puis retrouver la couleur avec la Gomme.' },
      {
        type: 'steps',
        title: 'Les effets du pinceau',
        items: [
          '<strong>Peindre</strong> recouvre d’une couleur opaque ; <strong>Coloriser</strong> teinte en gardant les détails ; <strong>Gomme</strong> fait réapparaître la photo d’origine.',
          '<strong>Retouches locales</strong> : Éclaircir, Assombrir, Raviver, Adoucir — l’équivalent d’un curseur des Réglages, mais seulement sous le pinceau.',
          '<strong>Filtres au pinceau</strong> : les mêmes que dans l’onglet Filtres, avec exactement le même rendu.',
        ],
      },
      {
        type: 'tips',
        items: [
          { gesture: 'left-drag', title: 'Doser l’effet', text: 'Baissez l’<strong>Opacité</strong> pour un effet léger, et repassez plusieurs fois pour le renforcer. Une <strong>Dureté</strong> faible donne un bord fondu.' },
          { keys: [['Alt']], gesture: 'click', title: 'Reprendre une couleur de la photo', text: `Bouton <strong>Pipette</strong>, ou ${k('Alt')} + clic sur la photo : le pinceau prend la couleur de cet endroit.` },
          { gesture: 'click', title: 'Ne pas déborder', text: 'Tracez d’abord une zone dans l’onglet <strong>Sélection</strong> : le pinceau s’arrête net à son bord.' },
          { gesture: 'click', title: 'Toute la zone d’un coup', text: 'Le bouton <strong>Appliquer à toute la zone sélectionnée</strong> étale l’effet sans avoir à peindre.' },
          { gesture: 'right-drag', title: 'Déplacer la photo', text: `Clic droit maintenu, ou ${k('Espace')} maintenue : le pinceau ne peint pas pendant ce temps. La molette zoome.` },
        ],
      },
      { type: 'note', text: 'Si des curseurs des Réglages sont en cours, l’atelier les applique à la photo avant de vous laisser peindre : vous peignez ainsi sur ce que vous voyez.' },
    ],
  },
  {
    id: 'magie',
    tab: 'magie',
    title: 'Magie',
    lead: 'Deux outils d’intelligence artificielle, calculés sur votre ordinateur : rien n’est envoyé sur Internet.',
    blocks: [
      { type: 'video', file: 'definition', caption: 'Agrandir une petite photo : les détails sont reconstruits, pas simplement étirés.' },
      {
        type: 'steps',
        title: 'Améliorer la définition',
        items: [
          '<strong>Restaurer</strong> garde la taille de la photo mais ravive les détails (scan terne, photo un peu floue, image très compressée).',
          '<strong>Agrandir ×2</strong> ou <strong>×4</strong> multiplie la taille : utile pour imprimer une petite photo.',
          'Une barre indique l’avancement et le temps restant. <strong>Annuler</strong> arrête le calcul.',
        ],
      },
      { type: 'video', file: 'colorisation', caption: 'Colorisation automatique d’une photo noir et blanc.' },
      {
        type: 'steps',
        title: 'Coloriser automatiquement',
        items: [
          'Ouvrez une photo noir et blanc et cliquez sur <strong>Coloriser la photo</strong>.',
          'Les couleurs sont plausibles, pas forcément exactes : ajustez <strong>Saturation</strong> et <strong>Température</strong> dans les Réglages.',
          'Corrigez un détail à la main avec le <strong>Pinceau</strong>, effet Coloriser.',
        ],
      },
      { type: 'note', text: 'Ces calculs sont lourds : quelques secondes pour une petite photo, plusieurs minutes pour une très grande. L’atelier vous prévient avant de lancer un long calcul.' },
    ],
  },
  {
    id: 'enregistrer',
    title: 'Enregistrer',
    lead: 'Choisissez le format, la qualité et la taille : l’atelier crée un nouveau fichier et laisse l’original intact.',
    blocks: [
      { type: 'video', file: 'enregistrer', caption: 'Choisir le format et la qualité avant d’indiquer l’emplacement.' },
      {
        type: 'table',
        title: 'Quel format choisir ?',
        rows: [
          ['JPEG', 'Le choix habituel pour une photo : léger, lisible partout. Qualité 90 % et plus pour l’impression.'],
          ['PNG', 'Aucune perte de qualité, fichier plus lourd. Pour une photo à retravailler plus tard.'],
          ['PDF', 'Un document prêt à imprimer ou à envoyer : page A4 avec la photo centrée, ou page à la taille de la photo.'],
          ['TIFF', 'Pour l’imprimeur ou l’archivage : qualité maximale, fichier très volumineux.'],
          ['WebP, AVIF', 'Formats récents, très légers, pour Internet.'],
          ['BMP, GIF', 'Formats anciens, à réserver aux logiciels qui les réclament.'],
        ],
      },
      {
        type: 'tips',
        items: [
          { gesture: 'click', title: 'Pour un e-mail', text: 'Dans <strong>Taille</strong>, choisissez « Petite, pour e-mail » : la photo s’envoie vite et reste belle à l’écran.' },
          { keys: [['Ctrl', 'S']], title: 'Raccourci', text: `${k('Ctrl', 'S')} ouvre directement la fenêtre d’enregistrement.` },
        ],
      },
    ],
  },
  {
    id: 'numeriser',
    title: 'Numériser',
    lead: 'Faire entrer une photo papier ou un document dans l’atelier avec votre scanner.',
    blocks: [
      {
        type: 'steps',
        title: 'Comment faire',
        items: [
          'Allumez le scanner et placez le document sur la vitre.',
          'Cliquez sur <strong>Numériser</strong> dans la barre du haut.',
          'Choisissez <strong>Pilote du scanner (TWAIN)</strong> : la fenêtre de votre scanner s’ouvre, avec ses réglages habituels.',
          'Lancez la numérisation dans cette fenêtre : l’image arrive dans l’atelier, prête à être retouchée.',
        ],
      },
      {
        type: 'tips',
        items: [
          { gesture: 'click', title: 'Le scanner n’apparaît pas ?', text: 'Recommencez en choisissant <strong>Numérisation Windows (WIA)</strong> : c’est une autre façon de parler au scanner, qui fonctionne avec la plupart des appareils récents.' },
          { gesture: 'click', title: 'Pour une belle photo', text: 'Dans la fenêtre du scanner, choisissez « couleur » et une résolution de <strong>300 ppp</strong> (600 pour une petite photo à agrandir).' },
          { gesture: 'left-drag', title: 'Ensuite', text: 'Onglet <strong>Recadrer</strong> pour retirer les bords blancs et redresser, puis <strong>Amélioration automatique</strong> pour raviver une photo ancienne.' },
        ],
      },
    ],
  },
  {
    id: 'raccourcis',
    title: 'Raccourcis',
    lead: 'Tous les gestes et touches utiles, sur une seule page.',
    blocks: [
      {
        type: 'keys',
        title: 'Souris',
        rows: [
          [{ gesture: 'wheel' }, 'Molette', 'Zoomer et dézoomer autour du pointeur'],
          [{ gesture: 'left-drag' }, 'Bouton gauche + glisser', 'Déplacer la photo — ou tracer / peindre dans Sélection et Pinceau'],
          [{ gesture: 'right-drag' }, 'Bouton droit + glisser', 'Déplacer la photo, dans tous les onglets'],
          [{ gesture: 'double-click' }, 'Double-clic sur la photo', 'Taille réelle (100 %) / vue d’ensemble'],
          [{ gesture: 'double-click' }, 'Double-clic sur un curseur', 'Remettre le curseur à zéro'],
        ],
      },
      {
        type: 'keys',
        title: 'Clavier',
        rows: [
          [{ keys: ['Ctrl', 'O'] }, '', 'Ouvrir une photo'],
          [{ keys: ['Ctrl', 'S'] }, '', 'Enregistrer'],
          [{ keys: ['Ctrl', 'Z'] }, '', 'Annuler'],
          [{ keys: ['Ctrl', 'Y'] }, '', 'Rétablir'],
          [{ keys: ['Ctrl', 'D'] }, '', 'Désélectionner'],
          [{ keys: ['Ctrl', 'V'] }, '', 'Coller une image copiée ailleurs'],
          [{ keys: ['Espace'] }, 'maintenue', 'Voir l’original — ou déplacer la photo dans Sélection et Pinceau'],
          [{ keys: ['←', '→'] }, '', 'Déplacer la photo (les quatre flèches)'],
          [{ keys: ['+'] }, '', 'Zoomer'],
          [{ keys: ['-'] }, '', 'Dézoomer'],
          [{ keys: ['0'] }, '', 'Vue d’ensemble'],
          [{ keys: ['1'] }, '', 'Taille réelle (100 %)'],
          [{ keys: ['Alt'] }, '+ clic, au pinceau', 'Prélever une couleur dans la photo'],
          [{ keys: ['Maj'] }, 'en traçant', 'Ajouter à la sélection'],
          [{ keys: ['Alt'] }, 'en traçant', 'Retrancher de la sélection'],
          [{ keys: ['F1'] }, '', 'Ouvrir ce guide'],
        ],
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Pictogrammes animés : une souris et des touches qui montrent le geste.
// ---------------------------------------------------------------------------
function mouse(kind) {
  return `<svg class="g-mouse" viewBox="0 0 44 64" aria-hidden="true">
    <rect class="g-body" x="5" y="3" width="34" height="58" rx="17"/>
    <path class="g-left" d="M22 4C12.600 4 6 10.600 6 20v6h16z"/>
    <path class="g-right" d="M22 4c9.400 0 16 6.600 16 16v6H22z"/>
    <path class="g-line" d="M22 4v22M6 26h32"/>
    <rect class="g-wheel" x="19.500" y="10" width="5" height="11" rx="2.500"/>
  </svg>${kind === 'wheel' ? '<span class="g-arrows"><i></i><i></i></span>' : ''}`;
}

export function gesture(kind) {
  if (!kind) return '';
  if (kind === 'space-drag') {
    return `<span class="gesture g-space-drag" aria-hidden="true"><span class="g-key wide">Espace</span>${mouse('left-drag')}</span>`;
  }
  return `<span class="gesture g-${kind}" aria-hidden="true">${mouse(kind)}</span>`;
}

function keycaps(groups) {
  return `<span class="gesture g-keys" aria-hidden="true">${groups.map((group) => `<span class="g-combo">${group.map((key) => `<span class="g-key">${key}</span>`).join('')}</span>`).join('')}</span>`;
}

function renderBlock(block) {
  switch (block.type) {
    case 'video':
      return `<figure class="guide-video" data-file="${block.file}">
        <div class="guide-screen">
          <video src="assets/guide/${block.file}.webm" poster="assets/guide/${block.file}.jpg" muted loop playsinline preload="metadata"></video>
          <button class="guide-play" type="button" aria-label="Lecture / pause"><svg viewBox="0 0 24 24"><path class="i-play" d="M8 5v14l11-7z"/><path class="i-pause" d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg></button>
          <div class="guide-progress"><span></span></div>
        </div>
        <figcaption>${block.caption}</figcaption>
      </figure>`;
    case 'steps':
      return `<section class="guide-steps"><h3>${block.title}</h3><ol>${block.items.map((item) => `<li>${item}</li>`).join('')}</ol></section>`;
    case 'tips':
      return `<section class="guide-tips">${block.items
        .map((tip) => `<div class="guide-tip">${tip.gesture ? gesture(tip.gesture) : keycaps(tip.keys)}<div><h4>${tip.title}</h4><p>${tip.text}</p></div></div>`)
        .join('')}</section>`;
    case 'table':
      return `<section class="guide-table"><h3>${block.title}</h3><dl>${block.rows.map(([term, text]) => `<div><dt>${term}</dt><dd>${text}</dd></div>`).join('')}</dl></section>`;
    case 'keys':
      return `<section class="guide-keys"><h3>${block.title}</h3>${block.rows
        .map(([what, label, text]) => `<div class="guide-key-row"><span class="guide-key-what">${what.gesture ? gesture(what.gesture) : keycaps([what.keys])}${label ? `<em>${label}</em>` : ''}</span><span>${text}</span></div>`)
        .join('')}</section>`;
    case 'note':
      return `<p class="guide-note">${block.text}</p>`;
    default:
      return '';
  }
}

/** Met en place le guide dans la page et renvoie { open(chapitre), close() }. */
export function setupGuide() {
  const dialog = document.querySelector('#guide-dialog');
  const nav = document.querySelector('#guide-chapters');
  const content = document.querySelector('#guide-content');
  let current = null;

  CHAPTERS.forEach((chapter, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'guide-chapter';
    button.dataset.chapter = chapter.id;
    button.innerHTML = `<span class="guide-number">${index + 1}</span><span>${chapter.title}</span>`;
    button.addEventListener('click', () => show(chapter.id));
    nav.append(button);
  });

  function wireVideo(figure) {
    const video = figure.querySelector('video');
    const bar = figure.querySelector('.guide-progress span');
    const toggle = () => (video.paused ? video.play().catch(() => {}) : video.pause());
    figure.querySelector('.guide-screen').addEventListener('click', toggle);
    video.addEventListener('timeupdate', () => {
      if (video.duration) bar.style.width = `${(video.currentTime / video.duration) * 100}%`;
    });
    for (const type of ['play', 'pause']) video.addEventListener(type, () => figure.classList.toggle('paused', video.paused));
    video.addEventListener('error', () => figure.classList.add('missing'));
    figure.classList.add('paused');
  }

  // Une vidéo ne joue que lorsqu'elle est visible : on n'en lit jamais deux à la fois.
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const video = entry.target.querySelector('video');
        if (entry.isIntersecting && entry.intersectionRatio > 0.6) {
          if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) video.play().catch(() => {});
        } else {
          video.pause();
        }
      }
    },
    { root: content, threshold: [0, 0.6, 1] },
  );

  function show(id) {
    const index = Math.max(0, CHAPTERS.findIndex((chapter) => chapter.id === id));
    const chapter = CHAPTERS[index];
    current = chapter.id;
    observer.disconnect();
    nav.querySelectorAll('.guide-chapter').forEach((button) => button.classList.toggle('active', button.dataset.chapter === chapter.id));
    const next = CHAPTERS[index + 1];
    content.innerHTML = `<header class="guide-head"><p class="guide-kicker">Chapitre ${index + 1} sur ${CHAPTERS.length}</p><h2>${chapter.title}</h2><p class="guide-lead">${chapter.lead}</p></header>
      ${chapter.blocks.map(renderBlock).join('')}
      <footer class="guide-foot">${next ? `<button class="ghost" type="button" data-next="${next.id}">Chapitre suivant : ${next.title} →</button>` : ''}</footer>`;
    content.scrollTop = 0;
    content.querySelectorAll('.guide-video').forEach((figure) => {
      wireVideo(figure);
      observer.observe(figure);
    });
    const more = content.querySelector('[data-next]');
    if (more) more.addEventListener('click', () => show(more.dataset.next));
  }

  dialog.addEventListener('close', () => {
    observer.disconnect();
    content.innerHTML = '';
  });
  document.querySelector('#guide-close').addEventListener('click', () => dialog.close());

  return {
    open(id) {
      const byTab = CHAPTERS.find((chapter) => chapter.tab === id);
      show(byTab ? byTab.id : id || current || CHAPTERS[0].id);
      if (!dialog.open) dialog.showModal();
      content.focus({ preventScroll: true });
    },
    close: () => dialog.open && dialog.close(),
    isOpen: () => dialog.open,
  };
}
