// Enregistre les vidéos du guide en pilotant l'atelier lui-même (image par image).
//
//   node scripts/record-guide.mjs            -> toutes les vidéos
//   node scripts/record-guide.mjs lasso points   -> seulement celles-ci
//
// Outils nécessaires : ffmpeg, et un affichage (sous Linux sans écran : xvfb-run -a -s "-screen 0 1200x800x24").
// Résultat : src/assets/guide/<nom>.webm et <nom>.jpg (image d'attente).
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(root, 'src/assets/guide');
const SAMPLES = path.join(root, 'scripts/guide-samples');
const WIDTH = 960;
const HEIGHT = 620;
const FPS = 20;
const TICK = 1000 / FPS;
const only = process.argv.slice(2);

// --- Lancement de l'atelier dans une fenêtre de taille fixe ---------------------------------
const userData = path.join(os.homedir(), '.config', 'Atelier Olivier');
await mkdir(userData, { recursive: true });
await writeFile(path.join(userData, 'fenetre.json'), JSON.stringify({ x: 0, y: 0, width: WIDTH, height: HEIGHT, maximized: false }));
const port = 9700 + Math.floor(Math.random() * 200);
const child = spawn(createRequire(import.meta.url)('electron'), [root, '--no-sandbox', '--force-device-scale-factor=1', `--remote-debugging-port=${port}`], { cwd: root, stdio: 'ignore' });
let browser = null;
for (let attempt = 0; attempt < 60 && !browser; attempt++) {
  await new Promise((resolve) => setTimeout(resolve, 1000));
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => null);
}
if (!browser) throw new Error("L'atelier n'a pas démarré");
const page = browser.contexts()[0].pages()[0];

// --- Pointeur et étiquettes dessinés dans la page (la capture ne montre pas le vrai pointeur) ---
const OVERLAY = () => {
  const style = document.createElement('style');
  style.textContent = `
    #__pointeur { position: fixed; left: 0; top: 0; z-index: 2147483647; pointer-events: none; will-change: transform; }
    #__pointeur svg { position: absolute; left: -3px; top: -2px; width: 22px; height: 22px; fill: #fff; stroke: #12150d; stroke-width: 1.4; filter: drop-shadow(0 1px 2px #0009); }
    #__pointeur .rond { position: absolute; left: -15px; top: -15px; width: 30px; height: 30px; border-radius: 50%; border: 2.5px solid #d3dc87; opacity: 0; transform: scale(0.5); transition: opacity .12s, transform .12s; }
    #__pointeur[data-bouton] .rond { opacity: 1; transform: scale(1); }
    #__pointeur[data-bouton="2"] .rond, #__pointeur[data-bouton="1"] .rond { border-color: #dcc170; }
    #__pointeur .mot { position: absolute; left: 22px; top: 20px; padding: 3px 9px; border-radius: 99px; background: #dcc170; color: #1b200f; font: 600 12px Inter, sans-serif; white-space: nowrap; display: none; }
    #__pointeur[data-mot] .mot { display: block; }
    #__etiquette { position: fixed; left: 50%; top: 74px; transform: translateX(-50%); z-index: 2147483646; pointer-events: none; padding: 8px 18px; border-radius: 99px;
      background: #12150df2; border: 1.5px solid #dcc170; color: #f1efdc; font: 600 14px Inter, sans-serif; white-space: nowrap; box-shadow: 0 10px 30px -10px #000; display: none; }
    #__etiquette.visible { display: block; }
    #__etiquette.bas { top: auto; bottom: 34px; }
  `;
  document.head.append(style);
  const pointer = document.createElement('div');
  pointer.id = '__pointeur';
  pointer.innerHTML = '<span class="rond"></span><svg viewBox="0 0 24 24"><path d="M5 3l13 9.500-6 1L15.500 21l-2.700 1.200L9.500 14.500 5 18.500z"/></svg><span class="mot"></span>';
  const label = document.createElement('div');
  label.id = '__etiquette';
  const host = () => document.querySelector('dialog[open]') || document.body;
  const place = () => {
    host().append(pointer, label);
  };
  place();
  new MutationObserver(place).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['open'] });
  const words = { 1: 'clic molette maintenu', 2: 'clic droit maintenu' };
  window.addEventListener('pointermove', (event) => (pointer.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`), true);
  window.addEventListener('pointerdown', (event) => {
    pointer.dataset.bouton = event.button;
    if (words[event.button]) {
      pointer.dataset.mot = '1';
      pointer.querySelector('.mot').textContent = words[event.button];
    }
  }, true);
  const release = () => {
    delete pointer.dataset.bouton;
    delete pointer.dataset.mot;
  };
  window.addEventListener('pointerup', release, true);
  window.addEventListener('mouseup', release, true);
  window.__etiquette = (text, low) => {
    label.textContent = text || '';
    label.classList.toggle('visible', Boolean(text));
    label.classList.toggle('bas', Boolean(low));
  };
  window.confirm = () => true;
};

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

class Clip {
  constructor(name) {
    this.name = name;
    this.frames = [];
    this.position = [WIDTH * 0.5, HEIGHT * 0.55];
    this.poster = null;
  }

  async shot(count = 1) {
    const frame = await page.screenshot({ type: 'jpeg', quality: 92 });
    for (let i = 0; i < count; i++) this.frames.push(frame);
  }

  /** Laisse passer du temps en continuant de filmer (les animations de l'interface restent visibles). */
  async wait(ms) {
    for (let i = 0; i < Math.max(1, Math.round(ms / TICK)); i++) await this.shot();
  }

  async move(x, y, ms = 450) {
    const [fromX, fromY] = this.position;
    const steps = Math.max(2, Math.round(ms / TICK));
    for (let i = 1; i <= steps; i++) {
      const t = ease(i / steps);
      await page.mouse.move(fromX + (x - fromX) * t, fromY + (y - fromY) * t);
      await this.shot();
    }
    this.position = [x, y];
  }

  async down(button = 'left') {
    await page.mouse.down({ button });
    await this.shot(3);
  }

  async up(button = 'left') {
    await page.mouse.up({ button });
    await this.shot(3);
  }

  async click(x, y, { ms = 450, after = 350, count = 1 } = {}) {
    await this.move(x, y, ms);
    for (let i = 0; i < count; i++) {
      await page.mouse.down({ clickCount: i + 1 });
      await this.shot(2);
      await page.mouse.up({ clickCount: i + 1 });
      await this.shot(1);
    }
    await this.wait(after);
  }

  async box(selector) {
    const locator = page.locator(selector).first();
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (!box) throw new Error(`Élément introuvable : ${selector}`);
    return { ...box, cx: box.x + box.width / 2, cy: box.y + box.height / 2 };
  }

  async clickOn(selector, options) {
    const box = await this.box(selector);
    await this.click(box.cx, box.cy, options);
  }

  async hover(selector, ms = 450) {
    const box = await this.box(selector);
    await this.move(box.cx, box.cy, ms);
  }

  /** Fait glisser le curseur « selector » jusqu'à la valeur demandée. */
  async slide(selector, value, ms = 900) {
    const box = await this.box(selector);
    const range = await page.locator(selector).first().evaluate((el) => ({ min: Number(el.min), max: Number(el.max), value: Number(el.value) }));
    const at = (v) => box.x + 8 + (box.width - 16) * ((v - range.min) / (range.max - range.min));
    await this.move(at(range.value), box.cy);
    await this.down();
    await this.move(at(value), box.cy, ms);
    await this.up();
  }

  /** Trace un chemin (points en coordonnées de la fenêtre) bouton enfoncé. */
  async drag(points, { button = 'left', ms = 300, approach = 450 } = {}) {
    await this.move(points[0][0], points[0][1], approach);
    await this.down(button);
    for (const [x, y] of points.slice(1)) await this.move(x, y, ms);
    await this.up(button);
  }

  /** Affiche une étiquette explicative (en bas de la fenêtre si « low »). */
  async label(text, low = false) {
    await page.evaluate(([value, bottom]) => window.__etiquette(value, bottom), [text || '', low]);
    await this.shot();
  }

  markPoster() {
    this.poster = this.frames[this.frames.length - 1];
  }

  async save() {
    await this.label('');
    const target = path.join(OUT, `${this.name}.webm`);
    await new Promise((resolve, reject) => {
      const ffmpeg = spawn('ffmpeg', [
        '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
        '-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '37', '-deadline', 'good', '-cpu-used', '2', '-row-mt', '1', '-pix_fmt', 'yuv420p', '-g', '120', target,
      ], { stdio: ['pipe', 'inherit', 'inherit'] });
      ffmpeg.on('error', reject);
      ffmpeg.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg a échoué (${code})`))));
      for (const frame of this.frames) ffmpeg.stdin.write(frame);
      ffmpeg.stdin.end();
    });
    await writeFile(path.join(OUT, `${this.name}.jpg`), this.poster || this.frames[Math.floor(this.frames.length * 0.6)]);
    console.log(`${this.name} : ${(this.frames.length / FPS).toFixed(1)} s, ${this.frames.length} images`);
  }
}

/** Repart d'un atelier tout neuf, avec ou sans photo ouverte. */
async function fresh(sample, tab) {
  await page.evaluate(() => {
    window.atelier.setDirty(false);
    localStorage.clear();
    localStorage.setItem('atelier-guide-signale', '1');
  });
  await page.reload();
  await page.waitForFunction(() => window.__atelier);
  await page.evaluate(OVERLAY);
  await page.mouse.move(WIDTH * 0.5, HEIGHT * 0.55);
  if (sample) await openSample(sample);
  if (tab) await page.evaluate((name) => window.__atelier.selectTab(name), tab);
  await page.waitForTimeout(500);
}

async function openSample(sample) {
  const bytes = await readFile(path.join(SAMPLES, sample));
  await page.evaluate(async ({ data, name }) => {
    await window.__atelier.openBytes(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), name, null);
  }, { data: bytes.toString('base64'), name: sample });
  await page.waitForTimeout(400);
}

/** Convertit des coordonnées de la photo en coordonnées de la fenêtre. */
async function onPhoto(points) {
  return page.evaluate((list) => {
    const { view, state } = window.__atelier;
    const box = document.querySelector('#stage').getBoundingClientRect();
    return list.map(([x, y]) => [
      box.left + box.width / 2 + view.panX + (x - state.base.width / 2) * view.zoom,
      box.top + box.height / 2 + view.panY + (y - state.base.height / 2) * view.zoom,
    ]);
  }, points);
}

const ring = (cx, cy, rx, ry, count = 28, turns = 1, start = 0) =>
  Array.from({ length: count + 1 }, (_, i) => {
    const t = start + (i / count) * Math.PI * 2 * turns;
    return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry];
  });

const busyDone = () => page.waitForFunction(() => !window.__atelier.state.busy, null, { timeout: 180000 });

// --- Les scènes ------------------------------------------------------------------------------
const SCENES = {
  async demarrer(clip) {
    await fresh(null);
    await clip.wait(500);
    await clip.hover('#btn-welcome-open', 700);
    await clip.label('Cliquez ici, ou glissez une photo dans la fenêtre');
    await clip.wait(1400);
    await clip.label('');
    await openSample('fusee.jpg');
    await clip.wait(900);
    await clip.clickOn('#btn-auto', { after: 1100 });
    clip.markPoster();
    await clip.hover('#btn-before', 600);
    await clip.label('Maintenir « Avant » : la photo d’origine');
    await clip.down();
    await clip.wait(1200);
    await clip.up();
    await clip.label('');
    await clip.wait(500);
    await clip.hover('#btn-save', 700);
    await clip.label('Enregistrer crée une nouvelle photo');
    await clip.wait(1300);
  },

  async deplacer(clip) {
    await fresh('astronaute.jpg', 'pinceau');
    const [[faceX, faceY]] = await onPhoto([[210, 150]]);
    await clip.move(faceX, faceY, 600);
    await clip.label('Molette : zoom là où se trouve le pointeur');
    for (let i = 0; i < 5; i++) {
      await page.mouse.wheel(0, -140);
      await clip.wait(260);
    }
    await clip.wait(500);
    await clip.label('Clic droit maintenu : déplacer la photo');
    await clip.drag([[faceX, faceY], [faceX - 170, faceY + 60], [faceX - 60, faceY + 150]], { button: 'right', ms: 800 });
    clip.markPoster();
    await clip.wait(300);
    await clip.label('Barre d’espace maintenue + bouton gauche');
    await page.keyboard.down('Space');
    await clip.drag([[faceX - 60, faceY + 150], [faceX + 120, faceY + 20], [faceX + 40, faceY - 70]], { ms: 800 });
    await page.keyboard.up('Space');
    await clip.wait(300);
    await clip.label('Flèches du clavier');
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown']) {
      await page.keyboard.press(key);
      await clip.wait(280);
    }
    await clip.label('Touche 0 : vue d’ensemble');
    await clip.wait(500);
    await page.keyboard.press('0');
    await clip.wait(1100);
  },

  async reglages(clip) {
    await fresh('fusee.jpg', 'reglages');
    const slider = (name) => `#slider-groups .slider:has(.slider-label:text-is("${name}")) input`;
    await clip.wait(400);
    await clip.clickOn('#btn-auto', { after: 1200 });
    await clip.slide(slider('Exposition'), 35, 1100);
    await clip.wait(300);
    await clip.slide(slider('Contraste'), 45, 1100);
    clip.markPoster();
    await clip.wait(400);
    await clip.label('Double-clic sur un curseur : retour à zéro');
    const box = await clip.box(slider('Contraste'));
    await clip.click(box.cx - 40, box.cy - 14, { count: 2, after: 1100 });
    await clip.label('');
    await clip.hover('#btn-reset', 700);
    await clip.label('Réinitialiser : tous les réglages à zéro');
    await clip.wait(500);
    await clip.clickOn('#btn-reset', { ms: 100, after: 1200 });
  },

  async filtres(clip) {
    await fresh('cafe.jpg', 'filtres');
    await clip.wait(500);
    for (const id of ['eclat', 'huile-olive', 'cinema']) await clip.clickOn(`#preset-grid [data-preset="${id}"]`, { after: 800 });
    clip.markPoster();
    await clip.clickOn('#btn-compare', { after: 500 });
    await clip.label('Comparer : avant à gauche, après à droite');
    const handle = await clip.box('#compare-handle');
    await clip.drag([[handle.cx, handle.cy], [handle.cx - 170, handle.cy], [handle.cx + 150, handle.cy], [handle.cx, handle.cy]], { ms: 800 });
    await clip.label('');
    await clip.clickOn('#btn-compare', { after: 300 });
    for (const id of ['nb', 'sepia']) await clip.clickOn(`#preset-grid [data-preset="${id}"]`, { after: 800 });
    await clip.clickOn('#preset-grid [data-preset="original"]', { after: 900 });
  },

  async recadrer(clip) {
    await fresh('fusee.jpg', 'cadre');
    await clip.wait(600);
    const corner = await clip.box('.crop-handle[data-handle="se"]');
    await clip.drag([[corner.cx, corner.cy], [corner.cx - 120, corner.cy - 50]], { ms: 900 });
    const left = await clip.box('.crop-handle[data-handle="w"]');
    await clip.drag([[left.cx, left.cy], [left.cx + 110, left.cy]], { ms: 800 });
    const frame = await clip.box('#crop-box');
    await clip.drag([[frame.cx, frame.cy], [frame.cx - 35, frame.cy + 22]], { ms: 700 });
    await clip.label('Redresser : remettre l’horizon droit');
    await clip.slide('#angle-slider input', 5, 1100);
    clip.markPoster();
    await clip.label('');
    await clip.wait(300);
    await clip.clickOn('#btn-crop-apply', { after: 1500 });
  },

  async lasso(clip) {
    await fresh('cafe.jpg', 'selection');
    await clip.clickOn('[data-tool="lasso"]', { after: 300 });
    const path = await onPhoto(ring(292, 178, 150, 168, 34, 1, -Math.PI / 2));
    await clip.label('Bouton gauche maintenu : faites le tour de la zone');
    await clip.drag(path, { ms: 110, approach: 700 });
    await clip.label('');
    await clip.wait(900);
    await clip.clickOn('[data-tab="filtres"]', { after: 500 });
    await clip.label('Le filtre ne touche que la zone sélectionnée');
    await clip.clickOn('#preset-grid [data-preset="cyanotype"]', { after: 1100 });
    clip.markPoster();
    await clip.clickOn('#preset-grid [data-preset="nb"]', { after: 1100 });
    await clip.label('');
    await clip.clickOn('#selection-chip button', { after: 1200 });
  },

  async points(clip) {
    await fresh('fusee.jpg', 'selection');
    await clip.clickOn('[data-tool="polygone"]', { after: 300 });
    const corners = await onPhoto([[303, 150], [320, 118], [338, 150], [343, 300], [352, 405], [290, 405], [298, 300]]);
    await clip.label('Un clic à chaque angle');
    for (const [x, y] of corners.slice(0, -1)) await clip.click(x, y, { ms: 420, after: 120 });
    await clip.label('Double-clic pour fermer le tracé');
    const [lastX, lastY] = corners[corners.length - 1];
    await clip.click(lastX, lastY, { ms: 420, count: 2, after: 900 });
    await clip.label('');
    await clip.slide('#feather-slider input', 18, 800);
    await clip.clickOn('#btn-select-invert', { after: 800 });
    await clip.clickOn('[data-tab="filtres"]', { after: 400 });
    await clip.label('Sélection inversée : tout sauf la fusée');
    await clip.clickOn('#preset-grid [data-preset="nb-intense"]', { after: 1500 });
    clip.markPoster();
    await clip.wait(600);
  },

  async pinceau(clip) {
    await fresh('chat-noir-et-blanc.jpg', 'pinceau');
    await clip.clickOn('[data-mode="coloriser"]', { after: 250 });
    await clip.clickOn('#brush-palette .swatch:nth-child(10)', { after: 250 });
    await clip.slide('#brush-sliders .slider:nth-child(1) input', 42, 700);
    await clip.label('Coloriser : la couleur se dépose, les détails restent');
    const eye = async (cx, cy, rx, ry) => clip.drag(await onPhoto([...ring(cx, cy, rx * 0.45, ry * 0.45, 10), ...ring(cx, cy, rx, ry, 16)]), { ms: 90, approach: 500 });
    await eye(167, 108, 20, 17);
    await eye(312, 144, 20, 17);
    await clip.label('');
    await clip.clickOn('#brush-palette .swatch:nth-child(3)', { after: 250 });
    await clip.drag(await onPhoto([[236, 232], [258, 226], [278, 236], [258, 250], [246, 240], [270, 240]]), { ms: 160 });
    clip.markPoster();
    await clip.wait(500);
    await clip.label('Ctrl + Z : annuler le dernier trait');
    await clip.wait(600);
    await page.keyboard.press('Control+z');
    await clip.wait(900);
    await page.keyboard.press('Control+y');
    await clip.label('Ctrl + Y : le rétablir');
    await clip.wait(1100);
  },

  async baguette(clip) {
    await fresh('fusee.jpg', 'selection');
    await clip.clickOn('[data-tool="baguette"]', { after: 400 });
    const [[skyX, skyY]] = await onPhoto([[90, 70]]);
    await clip.label('Baguette : un clic sur le ciel');
    await clip.click(skyX, skyY, { ms: 700, after: 1300 });
    await clip.label('Tolérance : la zone s’ajuste en direct');
    await clip.slide('#wand-tolerance input', 7, 900);
    await clip.wait(600);
    await clip.slide('#wand-tolerance input', 25, 900);
    await clip.wait(700);
    clip.markPoster();
    await clip.label('');
    await clip.clickOn('[data-tab="pinceau"]', { after: 400 });
    await clip.clickOn('[data-mode="degrade"]', { after: 400 });
    await clip.clickOn('#brush-palette .swatch:nth-child(15)', { after: 400 });
    await clip.label('Dégradé : faites glisser du départ à l’arrivée');
    await clip.drag(await onPhoto([[330, 20], [330, 200], [330, 390]]), { ms: 800, approach: 700 });
    await clip.wait(900);
    await clip.label('Seule la zone sélectionnée est remplie');
    await clip.wait(1700);
  },

  async 'pinceau-filtres'(clip) {
    await fresh('cafe.jpg', 'pinceau');
    await clip.slide('#brush-sliders .slider:nth-child(1) input', 62, 700);
    await clip.label('Les filtres de l’onglet Filtres, au pinceau');
    await clip.clickOn('[data-mode="filtre:nb"]', { after: 400 });
    await clip.drag(await onPhoto([[40, 40], [130, 150], [50, 250], [140, 360], [60, 380]]), { ms: 420, approach: 700 });
    await clip.drag(await onPhoto([[480, 30], [560, 130], [470, 230], [560, 340]]), { ms: 420 });
    clip.markPoster();
    await clip.label('');
    await clip.clickOn('[data-mode="gomme"]', { after: 300 });
    await clip.label('Gomme : la photo d’origine réapparaît');
    await clip.drag(await onPhoto([[30, 200], [150, 200]]), { ms: 700 });
    await clip.drag(await onPhoto([[470, 180], [580, 180]]), { ms: 700 });
    await clip.label('');
    await clip.wait(900);
  },

  async definition(clip) {
    await fresh('cafe-petit.jpg', 'magie');
    await clip.wait(700);
    await clip.label('Une petite photo de 300 × 200 pixels');
    await clip.wait(1300);
    await clip.label('');
    await clip.hover('[data-upscale="4"]', 600);
    await page.mouse.down();
    await clip.shot(2);
    await page.mouse.up();
    for (let i = 0; i < 400; i++) {
      await clip.shot();
      if (!(await page.evaluate(() => window.__atelier.state.busy))) break;
    }
    await clip.wait(600);
    await clip.label('Agrandie ×4 : les détails sont reconstruits');
    await clip.wait(1600);
    clip.markPoster();
    await clip.wait(600);
  },

  async colorisation(clip) {
    await fresh('astronaute-noir-et-blanc.jpg', 'magie');
    await clip.wait(900);
    await clip.hover('#btn-colorize', 600);
    await page.mouse.down();
    await clip.shot(2);
    await page.mouse.up();
    for (let i = 0; i < 400; i++) {
      await clip.shot();
      if (!(await page.evaluate(() => window.__atelier.state.busy))) break;
    }
    await clip.wait(1500);
    clip.markPoster();
    await clip.label('Ctrl + Z : revoir la photo d’avant');
    await clip.wait(500);
    await page.keyboard.press('Control+z');
    await clip.wait(1100);
    await clip.label('Ctrl + Y : retrouver les couleurs');
    await page.keyboard.press('Control+y');
    await clip.wait(1400);
  },

  async enregistrer(clip) {
    await fresh('cafe.jpg', 'filtres');
    await page.evaluate(() => window.__atelier.applyParams({ ...window.__atelier.DEFAULTS, ...window.__atelier.PRESETS.find((p) => p.id === 'eclat').params }, 'Filtre'));
    await clip.wait(500);
    await clip.clickOn('#btn-save', { after: 900 });
    await clip.clickOn('[data-format="pdf"]', { after: 900 });
    await clip.clickOn('[data-format="png"]', { after: 700 });
    await clip.clickOn('[data-format="jpeg"]', { after: 500 });
    await clip.slide('#quality-slider input', 80, 800);
    clip.markPoster();
    await clip.hover('#export-confirm', 600);
    await clip.label('Puis choisissez le dossier et le nom du fichier', true);
    await clip.wait(1500);
    await clip.label('');
    await clip.clickOn('#export-dialog button[value="cancel"]', { after: 500 });
  },
};

await mkdir(OUT, { recursive: true });
try {
  for (const [name, scene] of Object.entries(SCENES)) {
    if (only.length && !only.includes(name)) continue;
    const clip = new Clip(name);
    await scene(clip);
    await clip.save();
  }
} finally {
  await page.evaluate(() => window.atelier.setDirty(false)).catch(() => {});
  await browser.close().catch(() => {});
  child.kill();
  await rm(path.join(userData, 'fenetre.json'), { force: true });
}
