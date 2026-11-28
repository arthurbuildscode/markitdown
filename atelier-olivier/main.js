// L'Atelier d'Olivier — processus principal Electron.
const { app, BrowserWindow, ipcMain, dialog, protocol, shell, Menu, screen } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const fsp = require('fs/promises');

const APP_TITLE = "L'Atelier d'Olivier";
const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'jfif', 'png', 'webp', 'gif', 'bmp', 'tif', 'tiff', 'avif', 'heic', 'heif', 'ico', 'svg'];
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.onnx': 'application/octet-stream',
  '.webm': 'video/webm',
};

const DIST_DIR = path.join(__dirname, 'dist');
const MODELS_DIR = app.isPackaged ? path.join(process.resourcesPath, 'models') : path.join(__dirname, 'models');

let mainWindow = null;
let hasUnsavedChanges = false;
const approvedSavePaths = new Set();

// --- Mode d'affichage -----------------------------------------------------------------------
// Par défaut l'atelier dessine avec la carte graphique. Si celle-ci (ou son pilote) ne convient
// pas — carte ancienne, pilote trop vieux, bureau à distance... — l'interface le signale et
// l'atelier redémarre tout seul en « mode de compatibilité » : le dessin est alors calculé par
// le processeur (SwiftShader), un peu plus lentement mais sur n'importe quel ordinateur.
const renderModePath = () => path.join(app.getPath('userData'), 'affichage.json');
const SIMULATED_GPU_FAILURE = process.argv.includes('--simuler-panne-graphique'); // pour les tests

function readRenderMode() {
  try {
    return JSON.parse(fs.readFileSync(renderModePath(), 'utf8')).mode === 'logiciel' ? 'logiciel' : 'materiel';
  } catch {
    return 'materiel';
  }
}

function writeRenderMode(mode, reason = '') {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(renderModePath(), JSON.stringify({ mode, raison: String(reason).slice(0, 2000), date: new Date().toISOString() }));
    return true;
  } catch {
    return false;
  }
}

const renderMode = readRenderMode();
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
if (renderMode === 'logiciel') {
  app.commandLine.appendSwitch('use-gl', 'angle');
  app.commandLine.appendSwitch('use-angle', 'swiftshader');
}

function restartWithRenderMode(mode, reason) {
  if (!writeRenderMode(mode, reason)) return false;
  hasUnsavedChanges = false;
  app.relaunch();
  app.exit(0);
  return true;
}

// Un schéma « app:// » sécurisé permet l'isolation d'origine (COOP/COEP),
// indispensable au calcul multi-cœur des modèles IA (WebAssembly threads).
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

function resolveAppUrl(requestUrl) {
  const url = new URL(requestUrl);
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/' || pathname === '') pathname = '/index.html';
  const isModel = pathname.startsWith('/models/');
  const root = isModel ? MODELS_DIR : DIST_DIR;
  const relative = isModel ? pathname.slice('/models/'.length) : pathname.slice(1);
  const file = path.normalize(path.join(root, relative));
  if (file !== root && !file.startsWith(root + path.sep)) return null;
  return file;
}

function registerAppProtocol() {
  protocol.handle('app', async (request) => {
    const file = resolveAppUrl(request.url);
    if (!file) return new Response('Interdit', { status: 403 });
    try {
      const data = await fsp.readFile(file);
      const headers = {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'Cache-Control': 'no-cache',
        'Accept-Ranges': 'bytes',
      };
      // Les vidéos du guide sont lues par morceaux (retour au début, boucle) : requêtes « Range ».
      const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
      if (range && (range[1] || range[2])) {
        const size = data.length;
        const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
        const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
        if (start >= size || start > end) return new Response('', { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
        return new Response(data.subarray(start, end + 1), {
          status: 206,
          headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) },
        });
      }
      return new Response(data, { headers });
    } catch {
      return new Response('Introuvable', { status: 404 });
    }
  });
}

function isImagePath(candidate) {
  if (!candidate || candidate.startsWith('-')) return false;
  const ext = path.extname(candidate).slice(1).toLowerCase();
  return IMAGE_EXTENSIONS.includes(ext) && fs.existsSync(candidate);
}

function findImageArgument(argv) {
  return argv.slice(1).find(isImagePath) || null;
}

async function readImageFile(filePath) {
  const data = await fsp.readFile(filePath);
  return { path: filePath, name: path.basename(filePath), data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) };
}

// --- Taille et position de la fenêtre, mémorisées d'une session à l'autre -------------------
const windowStatePath = () => path.join(app.getPath('userData'), 'fenetre.json');

function loadWindowState() {
  const area = screen.getPrimaryDisplay().workArea;
  // Par défaut : une fenêtre confortable mais pas plein écran, centrée, que l'on peut réduire.
  const fallback = {
    width: Math.min(1440, Math.round(area.width * 0.86)),
    height: Math.min(920, Math.round(area.height * 0.88)),
    maximized: false,
  };
  try {
    const saved = JSON.parse(fs.readFileSync(windowStatePath(), 'utf8'));
    const { x, y, width, height } = saved;
    if (![x, y, width, height].every(Number.isFinite)) return fallback;
    // On ne restaure la position que si la fenêtre reste visible sur un écran branché.
    const visible = screen.getAllDisplays().some((display) => {
      const a = display.workArea;
      return x + width > a.x + 80 && x < a.x + a.width - 80 && y >= a.y - 10 && y < a.y + a.height - 80;
    });
    return visible ? { x, y, width, height, maximized: Boolean(saved.maximized) } : { ...fallback, maximized: Boolean(saved.maximized) };
  } catch {
    return fallback;
  }
}

function saveWindowState() {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMinimized()) return;
  try {
    fs.writeFileSync(windowStatePath(), JSON.stringify({ ...mainWindow.getNormalBounds(), maximized: mainWindow.isMaximized() }));
  } catch {
    /* sans gravité : la fenêtre reprendra sa taille par défaut */
  }
}

// --- Numérisation (scanner) -------------------------------------------------------------------
// TWAIN : petit programme 32 bits fourni avec l'atelier (native/twain-scan.c), qui ouvre le
// pilote du scanner. WIA : fenêtre de numérisation standard de Windows, pilotée par PowerShell.
const WIA_SCRIPT = `
$ErrorActionPreference = 'Stop'
try { $dialog = New-Object -ComObject WIA.CommonDialog } catch { exit 3 }
try {
  $image = $dialog.ShowAcquireImage(1, 0, 131072, '{B96B3CAB-0728-11D3-9D7B-0000F81EF32E}', $false, $true, $false)
} catch {
  if ("$($_.Exception.Message) $($_.Exception.InnerException.Message)" -match '80210015') { exit 4 }
  exit 5
}
if ($null -eq $image) { exit 2 }
try { $image.SaveFile($env:ATELIER_SCAN_OUT) } catch { exit 6 }
exit 0
`;

function runAndWait(command, args, env) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { env: { ...process.env, ...env }, stdio: 'ignore' });
    child.on('error', () => resolve(-1));
    child.on('exit', (code) => resolve(code === null ? -1 : code));
  });
}

async function acquireFromScanner(kind) {
  if (process.platform !== 'win32') return { status: 'unsupported' };
  const output = path.join(app.getPath('temp'), `atelier-numerisation-${Date.now()}.bmp`);
  try {
    let code;
    if (kind === 'twain') {
      const helper = path.join(app.isPackaged ? process.resourcesPath : __dirname, 'bin', 'twain-scan.exe');
      code = fs.existsSync(helper) ? await runAndWait(helper, [output]) : 3;
    } else {
      const encoded = Buffer.from(WIA_SCRIPT, 'utf16le').toString('base64');
      code = await runAndWait(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-STA', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
        { ATELIER_SCAN_OUT: output },
      );
    }
    if (code === 0 && fs.existsSync(output)) {
      const data = await fsp.readFile(output);
      return { status: 'ok', data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) };
    }
    if (code === 2) return { status: 'cancelled' };
    if (code === 3 || code === -1) return { status: 'unavailable' };
    if (code === 4) return { status: 'no-device' };
    return { status: 'error', code };
  } finally {
    fsp.rm(output, { force: true }).catch(() => {});
  }
}

function createWindow() {
  const saved = loadWindowState();
  mainWindow = new BrowserWindow({
    x: saved.x,
    y: saved.y,
    width: saved.width,
    height: saved.height,
    minWidth: 720,
    minHeight: 480,
    show: false,
    title: APP_TITLE,
    backgroundColor: '#14170f',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  const reveal = () => {
    if (!mainWindow || mainWindow.isVisible()) return;
    if (saved.maximized) mainWindow.maximize();
    mainWindow.show();
  };
  mainWindow.once('ready-to-show', reveal);
  // Garde-fou : la fenêtre s'affiche quoi qu'il arrive, même si le premier rendu tarde.
  setTimeout(reveal, 4000);

  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault());
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('close', (event) => {
    saveWindowState();
    if (!hasUnsavedChanges) return;
    const choice = dialog.showMessageBoxSync(mainWindow, {
      type: 'question',
      title: APP_TITLE,
      message: 'Quitter sans enregistrer ?',
      detail: "Les retouches de la photo en cours n'ont pas été enregistrées.",
      buttons: ['Rester dans l’atelier', 'Quitter sans enregistrer'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (choice === 0) event.preventDefault();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL('app://atelier/index.html');
}

function registerIpc() {
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    initialFile: findImageArgument(process.argv),
    platform: process.platform,
    renderMode,
    simulatedGpuFailure: SIMULATED_GPU_FAILURE && renderMode !== 'logiciel',
  }));

  // L'interface n'a pas pu utiliser la carte graphique : on repart en mode de compatibilité.
  ipcMain.handle('display:use-software', (_event, reason) => renderMode !== 'logiciel' && restartWithRenderMode('logiciel', reason));
  ipcMain.handle('display:use-hardware', () => renderMode === 'logiciel' && restartWithRenderMode('materiel'));

  ipcMain.handle('dialog:open', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Ouvrir une photo',
      properties: ['openFile'],
      filters: [
        { name: 'Images', extensions: IMAGE_EXTENSIONS },
        { name: 'Tous les fichiers', extensions: ['*'] },
      ],
    });
    if (result.canceled || !result.filePaths.length) return null;
    return readImageFile(result.filePaths[0]);
  });

  ipcMain.handle('file:read', async (_event, filePath) => {
    if (!isImagePath(filePath)) return null;
    return readImageFile(filePath);
  });

  ipcMain.handle('dialog:save', async (_event, options) => {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Enregistrer la photo',
      defaultPath: options.defaultPath,
      filters: options.filters,
      properties: ['showOverwriteConfirmation'],
    });
    if (result.canceled || !result.filePath) return null;
    let filePath = result.filePath;
    if (options.extension && !path.extname(filePath)) filePath += '.' + options.extension;
    approvedSavePaths.add(filePath);
    return filePath;
  });

  ipcMain.handle('file:write', async (_event, filePath, data) => {
    if (!approvedSavePaths.has(filePath)) throw new Error('Emplacement non autorisé');
    await fsp.writeFile(filePath, Buffer.from(data.buffer, data.byteOffset, data.byteLength));
    return true;
  });

  ipcMain.handle('shell:show', (_event, filePath) => {
    if (approvedSavePaths.has(filePath)) shell.showItemInFolder(filePath);
  });

  ipcMain.on('app:dirty', (_event, dirty) => {
    hasUnsavedChanges = Boolean(dirty);
  });

  ipcMain.handle('app:default-dir', () => app.getPath('pictures'));

  ipcMain.handle('scan:acquire', (_event, kind) => acquireFromScanner(kind === 'wia' ? 'wia' : 'twain'));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    const file = findImageArgument(argv);
    if (file) mainWindow.webContents.send('open-path', file);
  });

  app.setAppUserModelId('fr.denise.atelier-olivier');

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    registerAppProtocol();
    registerIpc();
    createWindow();
  });

  app.on('window-all-closed', () => app.quit());
}
