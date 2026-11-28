// Test de bout en bout : lance l'application, ouvre une image, applique des réglages,
// exporte dans tous les formats, puis essaie le recadrage et les deux fonctions IA.
//   npm test                       -> version de développement
//   ATELIER_EXE=chemin npm test    -> application empaquetée
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const packaged = process.env.ATELIER_EXE;
const executable = packaged || createRequire(import.meta.url)('electron');
const port = 9300 + Math.floor(Math.random() * 500);
const args = [...(packaged ? [] : [root]), ...(process.platform === 'linux' ? ['--no-sandbox'] : []), `--remote-debugging-port=${port}`];

// On lance l'application telle quelle et on s'y connecte par le port de débogage de Chromium.
const child = spawn(executable, args, { cwd: root, stdio: 'ignore' });
let browser = null;
for (let attempt = 0; attempt < 60 && !browser; attempt++) {
  await new Promise((resolve) => setTimeout(resolve, 1000));
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => null);
}
if (!browser) {
  child.kill();
  throw new Error("L'application n'a pas démarré");
}
const page = browser.contexts()[0].pages()[0];
const close = async () => {
  await browser.close();
  child.kill();
};
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
await page.waitForFunction(() => window.__atelier);

let failures = 0;
const check = (label, ok, detail = '') => {
  console.log(`${ok ? '  ok ' : 'ÉCHEC'}  ${label}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures += 1;
};

// 1. Ouverture d'une photo de synthèse (PNG 640 x 480 fabriqué dans la page).
await page.evaluate(async () => {
  window.confirm = () => true;
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, 480);
  sky.addColorStop(0, '#5b8fd0');
  sky.addColorStop(1, '#e8d6a0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 640, 480);
  ctx.fillStyle = '#5d6b2c';
  ctx.beginPath();
  ctx.ellipse(320, 420, 380, 120, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c0452c';
  ctx.fillRect(260, 250, 120, 110);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  await window.__atelier.openBytes(new Uint8Array(await blob.arrayBuffer()), 'essai.png', null);
});
const size = () => page.evaluate(() => [window.__atelier.state.base.width, window.__atelier.state.base.height].join('x'));
check('ouverture', (await size()) === '640x480', await size());
check('isolation multi-cœur', await page.evaluate(() => crossOriginIsolated));

// 2. Réglages puis export dans chaque format.
await page.evaluate(() =>
  window.__atelier.applyParams({ ...window.__atelier.DEFAULTS, contrast: 0.2, sharpen: 0.5, vibrance: 0.3, vignette: 0.3 }, 'test'),
);
const signatures = {
  jpeg: [0xff, 0xd8, 0xff],
  png: [0x89, 0x50, 0x4e, 0x47],
  webp: [0x52, 0x49, 0x46, 0x46],
  pdf: [0x25, 0x50, 0x44, 0x46],
  tiff: [0x4d, 0x4d, 0x00, 0x2a],
  bmp: [0x42, 0x4d],
  gif: [0x47, 0x49, 0x46, 0x38],
  avif: null,
};
for (const [format, signature] of Object.entries(signatures)) {
  const result = await page.evaluate(async (format) => {
    try {
      const bytes = await window.__atelier.produceFile({ format, pdfLayout: 'a4' });
      return { length: bytes.length, head: Array.from(bytes.subarray(0, 12)) };
    } catch (error) {
      return { error: String(error) };
    }
  }, format);
  const ok = !result.error && result.length > 500 &&
    (signature ? signature.every((byte, i) => result.head[i] === byte) : String.fromCharCode(...result.head.slice(4, 12)) === 'ftypavif');
  check(`export ${format}`, ok, result.error || `${result.length} octets`);
}

// 3. Rotation et recadrage.
await page.evaluate(() => window.__atelier.transformBase('right'));
check('rotation', (await size()) === '480x640', await size());
await page.evaluate(() => {
  window.__atelier.selectTab('cadre');
  window.__atelier.state.crop.rect = { cx: 0, cy: 0, w: 300, h: 200 };
  window.__atelier.bakeCrop();
});
check('recadrage', (await size()) === '300x200', await size());

// 4. Intelligence artificielle locale.
await page.evaluate(() => window.__atelier.runUpscale(2));
check('agrandissement ×2', (await size()) === '600x400', await size());
await page.evaluate(() => window.__atelier.runColorize());
check('colorisation', (await size()) === '600x400' && (await page.evaluate(() => window.__atelier.state.history.at(-1).label)) === 'Colorisation');

// 5. Sélection (lasso) et pinceau : l'effet reste dans la zone choisie.
const pixels = () =>
  page.evaluate(() => {
    const base = window.__atelier.state.base;
    const ctx = base.getContext('2d', { willReadFrequently: true });
    const at = (x) => Array.from(ctx.getImageData(x, 20, 1, 1).data.slice(0, 3));
    return { left: at(20), right: at(base.width - 20) };
  });
await page.evaluate(async () => {
  const atelier = window.__atelier;
  const tools = atelier.tools();
  const { width, height } = atelier.state.base;
  // Créer une sélection fige d'abord les réglages en cours dans la photo.
  await tools.replaceSelection(tools.combine([[0, 0], [width / 2, 0], [width / 2, height], [0, height]], 'new'), 'Sélection');
});
const before = await pixels();
await page.evaluate(async () => {
  const tools = window.__atelier.tools();
  Object.assign(tools.settings, { brushMode: 'peindre', color: '#ff0000', opacity: 100 });
  await tools.fillWithBrush();
});
const painted = await pixels();
check('pinceau limité à la sélection', painted.left[0] > 240 && painted.left[1] < 15 && painted.right.join() === before.right.join(), JSON.stringify(painted));
await page.evaluate(async () => {
  const atelier = window.__atelier;
  atelier.applyParams({ ...atelier.DEFAULTS, bw: true }, 'Noir et blanc');
  await atelier.freeze();
});
const frozen = await pixels();
check('réglages limités à la sélection', frozen.left[0] === frozen.left[1] && frozen.left[1] === frozen.left[2] && frozen.right.join() === before.right.join(), JSON.stringify(frozen));
await page.evaluate(() => window.__atelier.tools().replaceSelection(null, 'Désélection'));
check('désélection', await page.evaluate(() => window.__atelier.state.selection === null));
// 5 bis. Baguette magique et dégradé : la moitié gauche est unie, un clic doit la prendre en entier.
const wand = await page.evaluate(async () => {
  const atelier = window.__atelier;
  const tools = atelier.tools();
  const base = () => atelier.state.base;
  const at = (x, y) => Array.from(base().getContext('2d', { willReadFrequently: true }).getImageData(x, y, 1, 1).data.slice(0, 3));
  const right = at(base().width - 20, 200);
  Object.assign(tools.settings, { tolerance: 30, contiguous: true });
  await tools.wandClick([20, 20], 'new');
  const bounds = tools.selectionBounds();
  const raster = atelier.state.selection.raster;
  Object.assign(tools.settings, { brushMode: 'degrade', color: '#ff0000', gradientEnd: '#0000ff', gradientTransparent: false, gradientShape: 'lineaire', gradientKeep: false, opacity: 100 });
  await tools.applyGradient([0, 0], [0, base().height]);
  const result = { bounds, raster, width: base().width, height: base().height, top: at(20, 12), bottom: at(20, base().height - 12), rightBefore: right, rightAfter: at(base().width - 20, 200), label: atelier.state.history.at(-1).label };
  await tools.replaceSelection(null, 'Désélection');
  return result;
});
check('baguette magique : zone unie sélectionnée d’un clic', wand.raster && wand.bounds && wand.bounds.x <= 1 && wand.bounds.y <= 1 && Math.abs(wand.bounds.w - wand.width / 2) <= 4 && Math.abs(wand.bounds.h - wand.height) <= 2, JSON.stringify(wand.bounds));
check('dégradé limité à la zone', wand.top[0] > 220 && wand.top[2] < 40 && wand.bottom[2] > 220 && wand.bottom[0] < 40 && wand.rightAfter.join() === wand.rightBefore.join() && wand.label.startsWith('Dégradé'), JSON.stringify([wand.top, wand.bottom, wand.rightAfter]));

// 6. Cohérence : un filtre posé au pinceau donne exactement le rendu du même filtre sur toute la photo.
const coherence = await page.evaluate(async () => {
  const atelier = window.__atelier;
  const tools = atelier.tools();
  const filters = atelier.PRESETS.filter((preset) => Object.keys(preset.params).length > 0);
  const brushNames = Array.from(document.querySelectorAll('#brush-filters .brush-filter span')).map((el) => el.textContent);
  const tabNames = Array.from(document.querySelectorAll('#preset-grid .preset-name')).map((el) => el.textContent);
  atelier.applyParams({ ...atelier.DEFAULTS }, 'Point de départ');
  const start = atelier.state.index;
  const sample = () => {
    const base = atelier.state.base;
    const ctx = base.getContext('2d', { willReadFrequently: true });
    return [0.2, 0.5, 0.8].flatMap((f) => Array.from(ctx.getImageData(Math.floor(base.width * f), Math.floor(base.height * f), 1, 1).data.slice(0, 3)));
  };
  let worst = 0;
  for (const preset of filters) {
    atelier.applyParams({ ...atelier.DEFAULTS, ...preset.params }, 'Filtre');
    await atelier.freeze();
    const whole = sample();
    atelier.restore(start);
    Object.assign(tools.settings, { brushMode: `filtre:${preset.id}`, opacity: 100 });
    await tools.fillWithBrush();
    const brushed = sample();
    atelier.restore(start);
    worst = Math.max(worst, ...whole.map((value, i) => Math.abs(value - brushed[i])));
  }
  return { worst, count: filters.length, sameList: brushNames.join('|') === tabNames.slice(1).join('|'), brushNames: brushNames.length };
});
check('mêmes filtres au pinceau et dans l’onglet Filtres', coherence.sameList && coherence.brushNames === coherence.count, `${coherence.brushNames} filtres`);
check('rendu identique pinceau / photo entière', coherence.worst <= 1, `écart maximal ${coherence.worst} sur ${coherence.count} filtres`);

// Même vérification avec un vrai trait de souris (rendu par zones).
await page.evaluate(() => {
  const atelier = window.__atelier;
  atelier.selectTab('pinceau');
  Object.assign(atelier.tools().settings, { brushMode: 'filtre:sepia', opacity: 100, hardness: 100, size: 60 });
});
const reference = await page.evaluate(async () => {
  const atelier = window.__atelier;
  const start = atelier.state.index;
  const sepia = atelier.PRESETS.find((preset) => preset.id === 'sepia');
  atelier.applyParams({ ...atelier.DEFAULTS, ...sepia.params }, 'Filtre');
  await atelier.freeze();
  const base = atelier.state.base;
  const pixel = Array.from(base.getContext('2d', { willReadFrequently: true }).getImageData(base.width >> 1, base.height >> 1, 1, 1).data.slice(0, 3));
  atelier.restore(start);
  return pixel;
});
const stageBox = await page.locator('#view').boundingBox();
await page.mouse.move(stageBox.x + stageBox.width / 2 - 6, stageBox.y + stageBox.height / 2);
await page.mouse.down();
await page.mouse.move(stageBox.x + stageBox.width / 2 + 6, stageBox.y + stageBox.height / 2, { steps: 4 });
await page.mouse.up();
const stroked = await page.evaluate(() => {
  const base = window.__atelier.state.base;
  return Array.from(base.getContext('2d', { willReadFrequently: true }).getImageData(base.width >> 1, base.height >> 1, 1, 1).data.slice(0, 3));
});
check('trait de pinceau « Sépia » = filtre Sépia', stroked.every((value, i) => Math.abs(value - reference[i]) <= 1) && (await page.evaluate(() => window.__atelier.state.history.at(-1).label)).includes('Sépia'), `${stroked} / ${reference}`);

// 7. Déplacer la photo en mode pinceau : clic droit, clic molette, espace, flèches, molette.
const viewState = () => page.evaluate(() => ({ x: Math.round(window.__atelier.view.panX), y: Math.round(window.__atelier.view.panY), zoom: window.__atelier.view.zoom, steps: window.__atelier.state.history.length }));
const centerX = stageBox.x + stageBox.width / 2;
const centerY = stageBox.y + stageBox.height / 2;
const dragWith = async (button, dx, dy) => {
  await page.mouse.move(centerX, centerY);
  await page.mouse.down({ button });
  await page.mouse.move(centerX + dx, centerY + dy, { steps: 4 });
  await page.mouse.up({ button });
};
await page.keyboard.press('0');
const origin = await viewState();
await dragWith('right', 40, 20);
const afterRight = await viewState();
check('pinceau : clic droit + glisser déplace la photo', afterRight.x - origin.x === 40 && afterRight.y - origin.y === 20, JSON.stringify(afterRight));
await dragWith('middle', -30, 10);
const afterMiddle = await viewState();
check('pinceau : clic molette + glisser déplace la photo', afterMiddle.x - afterRight.x === -30 && afterMiddle.y - afterRight.y === 10);
await page.keyboard.down('Space');
await dragWith('left', 25, 25);
await page.keyboard.up('Space');
const afterSpace = await viewState();
check('pinceau : espace + glisser déplace la photo', afterSpace.x - afterMiddle.x === 25 && afterSpace.steps === origin.steps);
await dragWith('left', 8, 0);
const afterPaint = await viewState();
check('pinceau : le clic gauche peint sans déplacer', afterPaint.x === afterSpace.x && afterPaint.steps === origin.steps + 1);
await page.mouse.click(centerX, centerY, { button: 'right' });
await page.keyboard.press('ArrowLeft');
const afterArrow = await viewState();
check('flèches du clavier', afterArrow.x > afterPaint.x);
await page.mouse.move(centerX, centerY);
await page.mouse.wheel(0, -240);
await page.waitForTimeout(150);
check('pinceau : la molette zoome', (await viewState()).zoom > afterArrow.zoom);

// 8. Le guide : sommaire, chapitres, vidéos, recherche par le sens.
const guideReport = await page.evaluate(async () => {
  const guide = window.__atelier.guide();
  guide.open();
  const contents = {
    title: document.querySelector('#guide-content h2').textContent,
    chapters: document.querySelectorAll('#guide-content .guide-toc').length,
    articles: document.querySelectorAll('#guide-content .guide-toc-link').length,
  };
  const chapters = Array.from(document.querySelectorAll('#guide-chapters .guide-chapter:not(.home)')).map((button) => button.dataset.chapter);
  const problems = [];
  const files = new Set();
  let articles = 0;
  for (const chapter of chapters) {
    guide.open(chapter);
    if (!document.querySelector('#guide-content h2')) problems.push(`${chapter} : page vide`);
    articles += document.querySelectorAll('#guide-content .guide-article').length;
    for (const video of document.querySelectorAll('#guide-content video')) {
      const name = video.getAttribute('src');
      files.add(name);
      await new Promise((resolve) => {
        if (video.readyState >= 2) return resolve();
        video.addEventListener('loadeddata', resolve, { once: true });
        video.addEventListener('error', resolve, { once: true });
        setTimeout(resolve, 8000);
        video.load();
      });
      if (video.readyState < 2 || video.error) problems.push(`${name} illisible`);
      else if (!(video.duration > 3)) problems.push(`${name} trop courte`);
      const poster = await fetch(video.getAttribute('poster')).then((r) => r.ok).catch(() => false);
      if (!poster) problems.push(`${name} sans image d'attente`);
    }
  }
  // Lecture réelle d'une vidéo : le temps doit avancer.
  guide.open('selection');
  const first = document.querySelector('#guide-content video');
  await first.play().catch(() => {});
  await new Promise((resolve) => setTimeout(resolve, 900));
  const playing = first.currentTime > 0.2;
  guide.open('reglages');
  const byTab = document.querySelector('#guide-content h2').textContent;
  // Lien direct vers un article
  guide.open('pinceau/gomme');
  const scrolled = document.querySelector('#guide-content').scrollTop > 100 && document.querySelector('#article-gomme').classList.contains('found');
  guide.close();
  return { contents, chapters: chapters.length, articles, videos: files.size, problems, playing, byTab, scrolled, closed: !document.querySelector('#guide-dialog').open };
});
check('guide : sommaire', guideReport.contents.title === 'Sommaire' && guideReport.contents.chapters === guideReport.chapters && guideReport.contents.articles === guideReport.articles, `${guideReport.contents.chapters} chapitres, ${guideReport.contents.articles} articles`);
check('guide : chapitres et vidéos', guideReport.problems.length === 0 && guideReport.chapters === 14 && guideReport.videos === 13, `${guideReport.chapters} chapitres, ${guideReport.articles} articles, ${guideReport.videos} vidéos ${guideReport.problems.join(' ; ')}`);
check('guide : lecture d’une vidéo', guideReport.playing);
check('guide : ouverture depuis un onglet, lien vers un article, fermeture', guideReport.byTab === 'Réglages' && guideReport.scrolled && guideReport.closed, guideReport.byTab);

// Recherche : on tape une question avec ses mots, le bon article doit sortir en tête.
await page.keyboard.press('F1');
check('guide : touche F1', await page.evaluate(() => document.querySelector('#guide-dialog').open));
await page.waitForFunction(() => window.__atelier.guide().search('courriel').length > 0, null, { timeout: 10000 }).catch(() => {});
const questions = [
  ['ma photo est trop foncée', 'lumiere'],
  ['envoyer la photo par courriel', 'qualite-taille'],
  ['l’horizon est de travers', 'redresser'],
  ['recardrer', 'recadrer-photo'],
  ['bouger l’image quand je peins', 'deplacer-photo'],
];
for (const [question, expected] of questions) {
  await page.fill('#guide-search', question);
  await page.waitForTimeout(350);
  const top = await page.evaluate(() => (document.querySelector('#guide-content .guide-result') || { dataset: {} }).dataset.go || '');
  check(`recherche « ${question} »`, top.endsWith('/' + expected), top);
}
await page.keyboard.press('Enter');
check('recherche : Entrée ouvre le premier article', await page.evaluate(() => Boolean(document.querySelector('#article-deplacer-photo.found'))));
await page.fill('#guide-search', 'xyzzy');
await page.waitForTimeout(350);
check('recherche : question sans réponse', (await page.evaluate(() => document.querySelector('#guide-content h2').textContent)).startsWith('Aucun article'));
await page.evaluate(() => window.__atelier.guide().close());

if (process.platform !== 'win32') {
  // Sous Windows, cet appel ouvrirait la vraie fenêtre du scanner : on ne le teste qu'ailleurs.
  const scan = await page.evaluate(() => window.atelier.scan('twain'));
  check('numérisation indisponible hors Windows', scan.status === 'unsupported', scan.status);
}

check('aucune erreur dans la console', errors.length === 0, errors.join(' | '));
await page.evaluate(() => window.atelier.setDirty(false));
await close();
console.log(failures ? `\n${failures} vérification(s) en échec` : '\nTout fonctionne.');
process.exit(failures ? 1 : 0);
