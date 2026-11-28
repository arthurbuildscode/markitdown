// Outils « à la main » : sélection (lasso libre, lasso par points, rectangle, ellipse)
// et pinceau (peindre, coloriser, gomme, retouches locales et tous les filtres de l'onglet « Filtres »).
import { makeCanvas, context } from './codecs.js';
import { DEFAULTS, PRESETS } from './params.js';

const MASK_SIDE = 2048;

// Outils de peinture : propres au pinceau.
const PAINT_MODES = [
  { id: 'peindre', group: 'outil', name: 'Peindre', hint: 'couleur opaque', blend: 'source-over', usesColor: true },
  { id: 'coloriser', group: 'outil', name: 'Coloriser', hint: 'teinte, en gardant les détails', blend: 'color', usesColor: true },
  { id: 'gomme', group: 'outil', name: 'Gomme', hint: 'retrouve la photo d’origine', blend: 'source-over', source: 'reference' },
];

// Retouches locales : chacune correspond exactement à un curseur de l'onglet « Réglages ».
const RETOUCH_MODES = [
  { id: 'eclaircir', name: 'Éclaircir', hint: 'comme Exposition +30', params: { exposure: 0.3 } },
  { id: 'assombrir', name: 'Assombrir', hint: 'comme Exposition −30', params: { exposure: -0.3 } },
  { id: 'raviver', name: 'Raviver', hint: 'comme Vibrance +60', params: { vibrance: 0.6 } },
  { id: 'adoucir', name: 'Adoucir', hint: 'comme Netteté −100', params: { sharpen: -1 } },
].map((mode) => ({ ...mode, group: 'retouche', blend: 'source-over' }));

// Filtres : la liste, les noms et le rendu sont ceux de l'onglet « Filtres » (même source, même moteur).
const FILTER_MODES = PRESETS.filter((preset) => Object.keys(preset.params).length > 0).map((preset) => ({
  id: `filtre:${preset.id}`,
  group: 'filtre',
  preset: preset.id,
  name: preset.name,
  signature: Boolean(preset.signature),
  params: preset.params,
  blend: 'source-over',
}));

export const BRUSH_MODES = [...PAINT_MODES, ...RETOUCH_MODES, ...FILTER_MODES];

export const PALETTE = [
  '#f6d7c3', '#e8b796', '#c98a63', '#8d5a3b', '#b3423a', '#d9534f', '#e08a3c', '#e3c04b',
  '#f2e2a0', '#b7c267', '#7aa35a', '#55632d', '#a9cce3', '#6fa8dc', '#3f6f9f', '#7d5fa0',
  '#2b2118', '#6b4a2b', '#c9a15a', '#c2a878', '#ffffff', '#b8b8b8', '#808080', '#111111',
];

const SELECTION_TOOLS = ['lasso', 'polygone', 'rectangle', 'ellipse'];

/**
 * env : { state, view, stage, engine(), dpr(), toast, commit, freeze, requestDraw, afterPixels, isNeutral }
 */
export function createTools(env) {
  const { state, view, stage } = env;
  const $ = (selector) => document.querySelector(selector);

  const settings = {
    selectionTool: 'lasso',
    selectionMode: 'new',
    feather: 0,
    brushMode: 'coloriser',
    color: '#b3423a',
    size: 30,
    hardness: 60,
    opacity: 100,
    pipette: false,
  };
  try {
    Object.assign(settings, JSON.parse(localStorage.getItem('atelier-outils') || '{}'), { pipette: false });
    if (settings.brushMode === 'nb') settings.brushMode = 'filtre:nb'; // ancien nom (version 1.1)
  } catch {
    /* préférences illisibles : valeurs par défaut */
  }
  const persist = () => {
    try {
      localStorage.setItem('atelier-outils', JSON.stringify(settings));
    } catch {
      /* stockage indisponible */
    }
  };

  // -------------------------------------------------------------------------
  // Géométrie
  // -------------------------------------------------------------------------
  function toImage(event) {
    const box = stage.getBoundingClientRect();
    const ratio = env.dpr();
    const canvas = env.engine().canvas;
    const sx = (event.clientX - box.left) * ratio;
    const sy = (event.clientY - box.top) * ratio;
    return [
      (sx - canvas.width / 2 - view.panX) / view.zoom + state.base.width / 2,
      (sy - canvas.height / 2 - view.panY) / view.zoom + state.base.height / 2,
    ];
  }

  const clampPoint = ([x, y]) => [Math.min(state.base.width, Math.max(0, x)), Math.min(state.base.height, Math.max(0, y))];
  const screenUnit = () => env.dpr() / view.zoom; // taille d'un pixel écran, en pixels image
  const featherPixels = () => (settings.feather / 100) * Math.max(state.base.width, state.base.height) * 0.05;

  // -------------------------------------------------------------------------
  // Sélection
  // -------------------------------------------------------------------------
  function tracePath(ctx, points, scale) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x * scale, y * scale) : ctx.moveTo(x * scale, y * scale)));
    ctx.closePath();
  }

  /** Adoucit les bords du masque sans assombrir les bords de l'image. */
  function featherMask(hard, radius) {
    if (radius < 0.5) return hard;
    const pad = Math.ceil(radius * 3);
    const w = hard.width;
    const h = hard.height;
    const padded = makeCanvas(w + 2 * pad, h + 2 * pad);
    const pctx = context(padded);
    pctx.drawImage(hard, pad, pad);
    // Prolonge les bords pour que le flou ne « mange » pas la sélection en limite d'image.
    pctx.drawImage(hard, 0, 0, w, 1, pad, 0, w, pad);
    pctx.drawImage(hard, 0, h - 1, w, 1, pad, h + pad, w, pad);
    pctx.drawImage(hard, 0, 0, 1, h, 0, pad, pad, h);
    pctx.drawImage(hard, w - 1, 0, 1, h, w + pad, pad, pad, h);
    pctx.drawImage(hard, 0, 0, 1, 1, 0, 0, pad, pad);
    pctx.drawImage(hard, w - 1, 0, 1, 1, w + pad, 0, pad, pad);
    pctx.drawImage(hard, 0, h - 1, 1, 1, 0, h + pad, pad, pad);
    pctx.drawImage(hard, w - 1, h - 1, 1, 1, w + pad, h + pad, pad, pad);
    const out = makeCanvas(w, h);
    const octx = context(out);
    octx.filter = `blur(${radius}px)`;
    octx.drawImage(padded, -pad, -pad);
    return out;
  }

  function makeSelection(hard, outlines, inverted, feather) {
    const scale = hard.width / state.base.width;
    return {
      hard,
      outlines,
      inverted,
      feather,
      scale,
      mask: featherMask(hard, ((feather / 100) * Math.max(state.base.width, state.base.height) * 0.05) * scale),
      width: state.base.width,
      height: state.base.height,
    };
  }

  function combine(points, mode) {
    const previous = mode === 'new' ? null : state.selection;
    const scale = Math.min(1, MASK_SIDE / Math.max(state.base.width, state.base.height));
    const hard = makeCanvas(Math.max(1, Math.round(state.base.width * scale)), Math.max(1, Math.round(state.base.height * scale)));
    const ctx = context(hard);
    if (previous) ctx.drawImage(previous.hard, 0, 0, hard.width, hard.height);
    ctx.fillStyle = '#ffffff';
    ctx.globalCompositeOperation = mode === 'sub' ? 'destination-out' : 'source-over';
    tracePath(ctx, points, hard.width / state.base.width);
    ctx.fill();
    const outlines = previous ? [...previous.outlines, points] : [points];
    return makeSelection(hard, outlines, previous ? previous.inverted : false, settings.feather);
  }

  /** Remplace la sélection courante ; fige d'abord les réglages en cours sur l'ancienne zone. */
  async function replaceSelection(selection, label) {
    if (!selection && !state.selection) return;
    await env.freeze();
    setSelection(selection);
    env.commit(label);
  }

  /** Applique une sélection (sans toucher à l'historique). */
  function setSelection(selection) {
    state.selection = selection || null;
    env.engine().setMask(selection ? selection.mask : null);
    refreshSelectionUi();
    env.requestDraw();
  }

  async function invertSelection() {
    const current = state.selection;
    if (!current) return;
    const hard = makeCanvas(current.hard.width, current.hard.height);
    const ctx = context(hard);
    ctx.drawImage(current.hard, 0, 0);
    ctx.globalCompositeOperation = 'xor';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, hard.width, hard.height);
    await replaceSelection(makeSelection(hard, current.outlines, !current.inverted, current.feather), 'Sélection inversée');
  }

  /** Rectangle englobant de la zone sélectionnée, en pixels image (null si vide). */
  function selectionBounds() {
    const selection = state.selection;
    if (!selection) return null;
    const { width, height } = selection.hard;
    const data = context(selection.hard).getImageData(0, 0, width, height).data;
    let x0 = width;
    let y0 = height;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 127) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < x0 || y1 < y0) return null;
    const k = 1 / selection.scale;
    const x = Math.max(0, Math.floor(x0 * k));
    const y = Math.max(0, Math.floor(y0 * k));
    return {
      x,
      y,
      w: Math.min(state.base.width, Math.ceil((x1 + 1) * k)) - x,
      h: Math.min(state.base.height, Math.ceil((y1 + 1) * k)) - y,
    };
  }

  function setFeather(value, final) {
    settings.feather = value;
    persist();
    const current = state.selection;
    if (!current) return;
    // Le contour progressif se règle en direct, sans figer les réglages.
    const next = makeSelection(current.hard, current.outlines, current.inverted, value);
    state.selection = next;
    env.engine().setMask(next.mask);
    env.requestDraw();
    if (final) env.commit('Contour progressif');
  }

  // --- tracé en cours -------------------------------------------------------
  let drag = null; // lasso, rectangle, ellipse
  let polygon = null; // lasso par points : { points, mode, hover }

  const modeFor = (event) => (event.shiftKey ? 'add' : event.altKey ? 'sub' : settings.selectionMode);

  function shapePoints(tool, a, b) {
    if (tool === 'rectangle') return [a, [b[0], a[1]], b, [a[0], b[1]]];
    const cx = (a[0] + b[0]) / 2;
    const cy = (a[1] + b[1]) / 2;
    const rx = Math.abs(b[0] - a[0]) / 2;
    const ry = Math.abs(b[1] - a[1]) / 2;
    return Array.from({ length: 96 }, (_, i) => {
      const t = (i / 96) * Math.PI * 2;
      return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry];
    });
  }

  function bounds(points) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y] of points) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    return { w: x1 - x0, h: y1 - y0 };
  }

  async function finishShape(points, mode) {
    const size = bounds(points);
    const tiny = points.length < 3 || size.w < 3 * screenUnit() || size.h < 3 * screenUnit();
    if (tiny) {
      // Simple clic : on retire la sélection.
      if (mode === 'new') await replaceSelection(null, 'Désélection');
      return;
    }
    if (mode === 'sub' && !state.selection) return;
    await replaceSelection(combine(points, mode), mode === 'add' ? 'Zone ajoutée' : mode === 'sub' ? 'Zone retirée' : 'Sélection');
  }

  async function closePolygon() {
    const current = polygon;
    polygon = null;
    refreshLive();
    if (current && current.points.length >= 3) await finishShape(current.points, current.mode);
  }

  function selectionPointerDown(event) {
    const point = clampPoint(toImage(event));
    if (settings.selectionTool === 'polygone') {
      if (!polygon) {
        polygon = { points: [point], mode: modeFor(event), hover: point };
      } else {
        const [fx, fy] = polygon.points[0];
        const near = Math.hypot(point[0] - fx, point[1] - fy) < 10 * screenUnit();
        if (near && polygon.points.length >= 3) {
          closePolygon();
          return;
        }
        polygon.points.push(point);
      }
      refreshLive();
      return;
    }
    env.pointerTarget.setPointerCapture(event.pointerId);
    drag = { tool: settings.selectionTool, mode: modeFor(event), start: point, points: [point] };
  }

  function selectionPointerMove(event) {
    if (polygon) {
      polygon.hover = clampPoint(toImage(event));
      refreshLive();
      return;
    }
    if (!drag) return;
    const point = clampPoint(toImage(event));
    if (drag.tool === 'lasso') {
      const last = drag.points[drag.points.length - 1];
      if (Math.hypot(point[0] - last[0], point[1] - last[1]) >= 1.5 * screenUnit()) drag.points.push(point);
    } else {
      drag.points = shapePoints(drag.tool, drag.start, point);
    }
    refreshLive();
  }

  function selectionPointerUp() {
    if (!drag) return;
    const current = drag;
    drag = null;
    refreshLive();
    finishShape(current.points, current.mode);
  }

  // --- affichage du contour ---------------------------------------------------
  const pathData = (points, close = true) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') + (close ? 'Z' : '');

  function refreshLive() {
    const live = $('#lasso-live');
    const start = $('#lasso-start');
    let d = '';
    let first = null;
    if (drag) d = pathData(drag.points, drag.tool !== 'lasso');
    if (polygon) {
      d = pathData([...polygon.points, polygon.hover], false);
      first = polygon.points[0];
    }
    live.setAttribute('d', d);
    start.style.display = first ? '' : 'none';
    if (first) {
      start.setAttribute('cx', first[0]);
      start.setAttribute('cy', first[1]);
      start.setAttribute('r', 5 * screenUnit());
    }
  }

  function refreshSelectionUi() {
    const selection = state.selection;
    let d = '';
    if (selection) {
      d = selection.outlines.map((points) => pathData(points)).join('');
      if (selection.inverted) d += `M0 0H${selection.width}V${selection.height}H0Z`;
    }
    $('#selection-path').setAttribute('d', d);
    $('#selection-path-dark').setAttribute('d', d);
    $('#selection-chip').hidden = !selection;
    for (const id of ['#btn-select-invert', '#btn-select-none', '#btn-select-crop']) $(id).disabled = !selection;
    $('#btn-brush-fill span').textContent = selection ? 'Appliquer à toute la zone sélectionnée' : 'Appliquer à toute la photo';
  }

  /** Recale le calque de sélection sur la photo (appelé à chaque affichage). */
  function layout() {
    if (!state.base) return;
    const ratio = env.dpr();
    const canvas = env.engine().canvas;
    const k = view.zoom / ratio;
    const tx = (canvas.width / 2 + view.panX - (state.base.width / 2) * view.zoom) / ratio;
    const ty = (canvas.height / 2 + view.panY - (state.base.height / 2) * view.zoom) / ratio;
    $('#selection-g').setAttribute('transform', `matrix(${k} 0 0 ${k} ${tx} ${ty})`);
    $('#selection-layer').style.display = state.crop ? 'none' : '';
    if (polygon) $('#lasso-start').setAttribute('r', 5 * screenUnit());
    layoutCursor();
  }

  // -------------------------------------------------------------------------
  // Pinceau
  // -------------------------------------------------------------------------
  let stroke = null;
  let strokeCanvas = null;
  let scratch = null;
  let tip = null;
  let tipKey = '';
  let lastPointer = null;

  const brushMode = () => BRUSH_MODES.find((mode) => mode.id === settings.brushMode) || BRUSH_MODES[0];
  const brushDiameter = () => Math.max(1, Math.round((settings.size / 100) ** 2 * Math.max(state.base.width, state.base.height) * 0.25));

  function brushTip() {
    const key = `${settings.hardness}`;
    if (tip && tipKey === key) return tip;
    const size = 256;
    tip = makeCanvas(size, size);
    const ctx = context(tip);
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    const hard = Math.min(0.98, settings.hardness / 100);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(hard, 'rgba(255,255,255,1)');
    gradient.addColorStop(hard + (1 - hard) * 0.5, 'rgba(255,255,255,0.32)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    tipKey = key;
    return tip;
  }

  function ensureLayers() {
    const { width, height } = state.base;
    if (!strokeCanvas || strokeCanvas.width !== width || strokeCanvas.height !== height) {
      strokeCanvas = makeCanvas(width, height);
    }
    if (!scratch) scratch = makeCanvas(64, 64);
  }

  function beginStroke() {
    ensureLayers();
    const snapshot = state.base;
    const work = makeCanvas(snapshot.width, snapshot.height);
    context(work).drawImage(snapshot, 0, 0);
    state.base = work;
    env.engine().adoptImage(work);
    return {
      snapshot,
      work,
      mode: brushMode(),
      diameter: brushDiameter(),
      opacity: settings.opacity / 100,
      color: settings.color,
      carry: 0,
      last: null,
      touched: null,
    };
  }

  /** Recompose une zone : photo d'avant le trait + « peinture » limitée au trait et à la sélection. */
  function compose(current, rect) {
    const { x, y, w, h } = rect;
    const limit = env.engine().maxTile;
    if (current.mode.params && !current.filtered && (w > limit || h > limit)) {
      // Zone plus grande qu'une tuile du moteur : on la traite en deux moitiés.
      if (w >= h) {
        const half = Math.ceil(w / 2);
        compose(current, { x, y, w: half, h });
        compose(current, { x: x + half, y, w: w - half, h });
      } else {
        const half = Math.ceil(h / 2);
        compose(current, { x, y, w, h: half });
        compose(current, { x, y: y + half, w, h: h - half });
      }
      return;
    }
    if (scratch.width < w || scratch.height < h) {
      scratch.width = Math.max(scratch.width, w);
      scratch.height = Math.max(scratch.height, h);
    }
    const sctx = context(scratch);
    sctx.globalCompositeOperation = 'source-over';
    sctx.globalAlpha = 1;
    sctx.filter = 'none';
    sctx.clearRect(0, 0, w, h);
    const mode = current.mode;
    if (mode.source === 'reference') {
      sctx.drawImage(state.reference, x, y, w, h, 0, 0, w, h);
    } else if (mode.params) {
      // Filtre ou retouche : on dépose le rendu du moteur, identique à celui appliqué à toute la photo.
      if (current.filtered) {
        sctx.drawImage(current.filtered, x, y, w, h, 0, 0, w, h);
      } else {
        const pixels = env.engine().renderTile({ ...DEFAULTS, ...mode.params }, current.snapshot, x, y, w, h, { useMask: false });
        sctx.putImageData(new ImageData(pixels, w, h), 0, 0);
      }
    } else {
      sctx.fillStyle = mode.fill || current.color;
      sctx.fillRect(0, 0, w, h);
    }
    sctx.globalCompositeOperation = 'destination-in';
    sctx.drawImage(strokeCanvas, x, y, w, h, 0, 0, w, h);
    const selection = state.selection;
    if (selection) {
      const k = selection.scale;
      sctx.drawImage(selection.mask, x * k, y * k, w * k, h * k, 0, 0, w, h);
    }

    const wctx = context(current.work);
    wctx.globalCompositeOperation = 'source-over';
    wctx.globalAlpha = 1;
    wctx.clearRect(x, y, w, h);
    wctx.drawImage(current.snapshot, x, y, w, h, x, y, w, h);
    wctx.globalCompositeOperation = mode.blend;
    wctx.globalAlpha = current.opacity;
    wctx.drawImage(scratch, 0, 0, w, h, x, y, w, h);
    wctx.globalCompositeOperation = 'source-over';
    wctx.globalAlpha = 1;
  }

  function clipRect(x0, y0, x1, y1) {
    const x = Math.max(0, Math.floor(x0));
    const y = Math.max(0, Math.floor(y0));
    const w = Math.min(state.base.width, Math.ceil(x1)) - x;
    const h = Math.min(state.base.height, Math.ceil(y1)) - y;
    return w > 0 && h > 0 ? { x, y, w, h } : null;
  }

  function stampTo(current, point) {
    const d = current.diameter;
    const r = d / 2;
    const ctx = context(strokeCanvas);
    const brush = brushTip();
    const from = current.last || point;
    const distance = Math.hypot(point[0] - from[0], point[1] - from[1]);
    const step = Math.max(1, d * 0.14);
    if (!current.last) {
      ctx.drawImage(brush, point[0] - r, point[1] - r, d, d);
    } else {
      let travelled = step - current.carry;
      while (travelled <= distance) {
        const t = travelled / distance;
        ctx.drawImage(brush, from[0] + (point[0] - from[0]) * t - r, from[1] + (point[1] - from[1]) * t - r, d, d);
        travelled += step;
      }
      current.carry = distance - (travelled - step);
    }
    current.last = point;
    const pad = r + 2;
    const rect = clipRect(Math.min(from[0], point[0]) - pad, Math.min(from[1], point[1]) - pad, Math.max(from[0], point[0]) + pad, Math.max(from[1], point[1]) + pad);
    if (!rect) return;
    compose(current, rect);
    env.engine().updateRegion(rect.x, rect.y, rect.w, rect.h);
    const t = current.touched;
    current.touched = t
      ? { x0: Math.min(t.x0, rect.x), y0: Math.min(t.y0, rect.y), x1: Math.max(t.x1, rect.x + rect.w), y1: Math.max(t.y1, rect.y + rect.h) }
      : { x0: rect.x, y0: rect.y, x1: rect.x + rect.w, y1: rect.y + rect.h };
    env.requestDraw();
  }

  function endStroke() {
    const current = stroke;
    stroke = null;
    if (!current) return;
    if (current.touched) {
      const t = current.touched;
      context(strokeCanvas).clearRect(t.x0, t.y0, t.x1 - t.x0, t.y1 - t.y0);
      env.engine().refreshLow();
      env.commit(current.mode.group === 'filtre' ? `Filtre ${current.mode.name} au pinceau` : current.mode.name);
      env.afterPixels();
    } else {
      state.base = current.snapshot;
      env.engine().adoptImage(current.snapshot);
    }
    env.requestDraw();
  }

  function pickColor(event) {
    const [x, y] = toImage(event);
    if (x < 0 || y < 0 || x >= state.base.width || y >= state.base.height) return;
    const pixel = context(state.base).getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
    setColor('#' + [pixel[0], pixel[1], pixel[2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
    settings.pipette = false;
    refreshBrushUi();
  }

  async function ensurePaintable() {
    if (env.isNeutral(state.params)) return true;
    // On peint sur la photo telle qu'on la voit : les réglages en cours sont d'abord appliqués.
    await env.freeze();
    env.commit('Réglages appliqués');
    env.toast('Les réglages en cours ont été appliqués à la photo : vous pouvez peindre.');
    return false;
  }

  function brushPointerDown(event) {
    if (settings.pipette || event.altKey) {
      pickColor(event);
      return;
    }
    if (brushMode().source === 'reference' && (!state.reference || state.reference.width !== state.base.width || state.reference.height !== state.base.height)) {
      env.toast('La gomme n’est pas disponible pour cette photo.');
      return;
    }
    if (!env.isNeutral(state.params)) {
      ensurePaintable();
      return;
    }
    env.pointerTarget.setPointerCapture(event.pointerId);
    stroke = beginStroke();
    stampTo(stroke, toImage(event));
  }

  function brushPointerMove(event) {
    lastPointer = event;
    layoutCursor();
    if (!stroke) return;
    const events = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [];
    for (const sample of events.length ? events : [event]) stampTo(stroke, toImage(sample));
  }

  /** Applique l'effet du pinceau à toute la zone sélectionnée (ou à toute la photo). */
  async function fillWithBrush() {
    if (!state.base || state.busy || stroke) return;
    if (!(await ensurePaintable()) && !env.isNeutral(state.params)) return;
    const mode = brushMode();
    let filtered = null;
    if (mode.params) {
      // Le filtre est d'abord calculé sur toute la photo, exactement comme dans l'onglet « Filtres ».
      state.busy = true;
      try {
        filtered = await env.engine().renderFull({ ...DEFAULTS, ...mode.params }, undefined, { useMask: false });
      } finally {
        state.busy = false;
      }
    }
    const current = beginStroke();
    current.filtered = filtered;
    const { width, height } = state.base;
    const ctx = context(strokeCanvas);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    compose(current, { x: 0, y: 0, w: width, h: height });
    ctx.clearRect(0, 0, width, height);
    env.engine().setImage(current.work);
    env.commit(`${mode.group === 'filtre' ? `Filtre ${mode.name}` : mode.name} (${state.selection ? 'zone sélectionnée' : 'photo entière'})`);
    env.afterPixels();
    env.requestDraw();
  }

  function layoutCursor() {
    const cursor = $('#brush-cursor');
    const show = state.tab === 'pinceau' && state.base && lastPointer && !settings.pipette && !state.crop && !state.handTool && !state.spaceDown;
    cursor.hidden = !show;
    if (!show) return;
    const box = stage.getBoundingClientRect();
    const size = Math.max(4, (brushDiameter() * view.zoom) / env.dpr());
    cursor.style.width = `${size}px`;
    cursor.style.height = `${size}px`;
    cursor.style.left = `${lastPointer.clientX - box.left}px`;
    cursor.style.top = `${lastPointer.clientY - box.top}px`;
  }

  function setColor(color) {
    settings.color = color;
    persist();
    refreshBrushUi();
  }

  function refreshBrushUi() {
    const mode = brushMode();
    document.querySelectorAll('#pane-pinceau [data-mode]').forEach((button) => button.classList.toggle('active', button.dataset.mode === mode.id));
    document.querySelectorAll('#brush-palette .swatch').forEach((swatch) => swatch.classList.toggle('active', swatch.dataset.color === settings.color));
    $('#brush-color').value = settings.color;
    $('#brush-current').style.setProperty('--swatch', settings.color);
    $('#brush-color-block').classList.toggle('muted', !mode.usesColor);
    $('#btn-pipette').classList.toggle('active', settings.pipette);
    stage.classList.toggle('pipette', settings.pipette && state.tab === 'pinceau');
  }

  function refreshSelectionToolUi() {
    document.querySelectorAll('#selection-tools [data-tool]').forEach((button) => button.classList.toggle('active', button.dataset.tool === settings.selectionTool));
    document.querySelectorAll('#selection-modes .chip').forEach((chip) => chip.classList.toggle('active', chip.dataset.mode === settings.selectionMode));
    const hints = {
      lasso: 'Maintenez le bouton de la souris et entourez la zone.',
      polygone: 'Un clic par point ; double-clic (ou clic sur le premier point) pour fermer. Retour arrière efface le dernier point.',
      rectangle: 'Faites glisser d’un coin à l’autre.',
      ellipse: 'Faites glisser pour tracer l’ovale.',
    };
    $('#selection-hint').textContent = hints[settings.selectionTool];
  }

  // -------------------------------------------------------------------------
  // Construction de l'interface
  // -------------------------------------------------------------------------
  function build(createSlider) {
    document.querySelectorAll('#selection-tools [data-tool]').forEach((button) => {
      button.addEventListener('click', () => {
        if (!SELECTION_TOOLS.includes(button.dataset.tool)) return;
        settings.selectionTool = button.dataset.tool;
        polygon = null;
        refreshLive();
        persist();
        refreshSelectionToolUi();
      });
    });
    document.querySelectorAll('#selection-modes .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        settings.selectionMode = chip.dataset.mode;
        persist();
        refreshSelectionToolUi();
      });
    });
    createSlider($('#feather-slider'), {
      label: 'Contour progressif',
      min: 0,
      max: 100,
      value: settings.feather,
      onInput: (value) => setFeather(value, false),
      onChange: (value) => setFeather(value, true),
    });
    $('#btn-select-invert').addEventListener('click', invertSelection);
    $('#btn-select-none').addEventListener('click', () => replaceSelection(null, 'Désélection'));
    $('#selection-chip button').addEventListener('click', () => replaceSelection(null, 'Désélection'));
    $('#btn-select-all').addEventListener('click', () => {
      if (!state.base) return;
      const { width, height } = state.base;
      replaceSelection(combine([[0, 0], [width, 0], [width, height], [0, height]], 'new'), 'Tout sélectionner');
    });

    const chooseMode = (mode) => () => {
      settings.brushMode = mode.id;
      persist();
      refreshBrushUi();
    };
    for (const mode of BRUSH_MODES.filter((entry) => entry.group !== 'filtre')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mode';
      button.dataset.mode = mode.id;
      button.innerHTML = '<strong></strong><span></span>';
      button.querySelector('strong').textContent = mode.name;
      button.querySelector('span').textContent = mode.hint;
      button.title = `${mode.name} — ${mode.hint}`;
      button.addEventListener('click', chooseMode(mode));
      $(mode.group === 'outil' ? '#brush-tools' : '#brush-retouches').append(button);
    }
    // Mêmes vignettes que l'onglet « Filtres » : elles sont dessinées par la même routine.
    for (const mode of FILTER_MODES) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'brush-filter' + (mode.signature ? ' signature' : '');
      button.dataset.mode = mode.id;
      button.dataset.preset = mode.preset;
      button.title = `Peindre le filtre « ${mode.name} »`;
      button.innerHTML = '<canvas width="3" height="2"></canvas><span></span>';
      button.querySelector('span').textContent = mode.name;
      button.addEventListener('click', chooseMode(mode));
      $('#brush-filters').append(button);
    }
    const palette = $('#brush-palette');
    for (const color of PALETTE) {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'swatch small';
      swatch.dataset.color = color;
      swatch.title = color;
      swatch.style.setProperty('--swatch', color);
      swatch.addEventListener('click', () => setColor(color));
      palette.append(swatch);
    }
    $('#brush-color').addEventListener('input', (event) => setColor(event.target.value));
    $('#btn-pipette').addEventListener('click', () => {
      settings.pipette = !settings.pipette;
      refreshBrushUi();
      layoutCursor();
    });
    const brushSliders = $('#brush-sliders');
    for (const [key, label] of [['size', 'Taille'], ['hardness', 'Dureté du bord'], ['opacity', 'Opacité']]) {
      createSlider(brushSliders, {
        label,
        min: key === 'hardness' ? 0 : 1,
        max: 100,
        value: settings[key],
        defaultValue: { size: 30, hardness: 60, opacity: 100 }[key],
        onInput: (value) => {
          settings[key] = value;
          layoutCursor();
        },
        onChange: persist,
      });
    }
    $('#btn-brush-fill').addEventListener('click', fillWithBrush);

    stage.addEventListener('pointerleave', () => {
      lastPointer = null;
      layoutCursor();
    });
    refreshSelectionToolUi();
    refreshBrushUi();
    refreshSelectionUi();
  }

  // -------------------------------------------------------------------------
  // Aiguillage des événements (appelé par l'interface principale)
  // -------------------------------------------------------------------------
  const active = () => (state.tab === 'selection' || state.tab === 'pinceau') && state.base && !state.busy;

  return {
    settings,
    build,
    layout,
    setSelection,
    replaceSelection,
    selectionBounds,
    invertSelection,
    fillWithBrush,
    combine,
    isDrawing: () => Boolean(stroke || drag),
    pointerDown(event) {
      if (!active()) return false;
      if (state.tab === 'selection') selectionPointerDown(event);
      else brushPointerDown(event);
      return true;
    },
    pointerMove(event) {
      if (!active()) return;
      if (state.tab === 'selection') selectionPointerMove(event);
      else brushPointerMove(event);
    },
    pointerUp() {
      selectionPointerUp();
      endStroke();
    },
    doubleClick() {
      if (state.tab === 'selection' && polygon) {
        // Le double-clic a déjà ajouté deux fois le même point : on retire le doublon.
        polygon.points.pop();
        closePolygon();
        return true;
      }
      return state.tab === 'selection' || state.tab === 'pinceau';
    },
    keyDown(event) {
      if (state.tab === 'selection' && polygon) {
        if (event.key === 'Enter') return closePolygon(), true;
        if (event.key === 'Escape') return (polygon = null), refreshLive(), true;
        if (event.key === 'Backspace') {
          polygon.points.pop();
          if (!polygon.points.length) polygon = null;
          refreshLive();
          return true;
        }
      }
      return false;
    },
    tabChanged() {
      polygon = null;
      drag = null;
      refreshLive();
      refreshBrushUi();
      layoutCursor();
      if (state.tab === 'pinceau' && state.base && !env.isNeutral(state.params)) ensurePaintable();
    },
    reset() {
      polygon = null;
      drag = null;
      stroke = null;
      strokeCanvas = null;
      refreshLive();
      refreshSelectionUi();
    },
    refresh: refreshSelectionUi,
  };
}
