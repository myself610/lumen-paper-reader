const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  protocol,
  shell,
  Menu,
} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const crypto = require('node:crypto');

const APP_SCHEME = 'lumen';
const isDev = !!process.env.LUMEN_DEV_URL;

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const DATA_ROOT = process.env.LUMEN_DATA_DIR
  ? path.resolve(process.env.LUMEN_DATA_DIR)
  : path.join(app.getPath('userData'), 'library-data');
if (process.env.LUMEN_DATA_DIR) {
  // Isolated profile (localStorage, GPU cache) for automated tests and demos.
  app.setPath('userData', path.join(DATA_ROOT, 'profile'));
}
if (process.env.LUMEN_DATA_DIR) {
  // Isolated profile (localStorage, GPU cache) for automated tests and demos.
  app.setPath('userData', path.join(DATA_ROOT, 'profile'));
}
const LIBRARY_DIR = path.join(DATA_ROOT, 'library');
const FILES_DIR = path.join(LIBRARY_DIR, 'files');
const INDEX_FILE = path.join(LIBRARY_DIR, 'index.json');

let mainWindow = null;

/* ------------------------------------------------------------------ */
/* Small utilities                                                     */
/* ------------------------------------------------------------------ */

function id(prefix) {
  return `${prefix}_${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
}

async function ensureDir(dir) {
  await fsp.mkdir(dir, { recursive: true });
}

async function readJson(file, fallback) {
  try {
    const raw = await fsp.readFile(file, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function writeJsonAtomic(file, data) {
  await ensureDir(path.dirname(file));
  const tmp = `${file}.${process.pid}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
  await fsp.rename(tmp, file);
}

function assertInside(base, target) {
  const resolvedBase = path.resolve(base);
  const resolved = path.resolve(target);
  if (resolved !== resolvedBase && !resolved.startsWith(resolvedBase + path.sep)) {
    throw new Error('非法路径访问');
  }
  return resolved;
}

function paperFilePath(paper, key) {
  const rel = paper?.files?.[key]?.path;
  if (!rel) throw new Error('文件不存在');
  return assertInside(FILES_DIR, path.join(LIBRARY_DIR, rel));
}

function inferTitleFromMarkdown(text) {
  const lines = String(text || '').split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*#\s+(.+?)\s*#*\s*$/);
    if (m) return m[1].replace(/[*_`]/g, '').trim().slice(0, 140);
  }
  return '';
}

/* ------------------------------------------------------------------ */
/* Library store                                                       */
/* ------------------------------------------------------------------ */

let indexCache = null;

async function loadIndex() {
  if (indexCache) return indexCache;
  indexCache = await readJson(INDEX_FILE, null);
  if (!indexCache) {
    indexCache = { version: 1, categories: [], papers: [] };
    await writeJsonAtomic(INDEX_FILE, indexCache);
  }
  return indexCache;
}

async function saveIndex(index) {
  index.updatedAt = new Date().toISOString();
  indexCache = index;
  await writeJsonAtomic(INDEX_FILE, index);
}

async function seedIfNeeded() {
  await ensureDir(FILES_DIR);
  if (fs.existsSync(INDEX_FILE)) return;
  const demoRoot = app.isPackaged
    ? path.join(process.resourcesPath, 'demo')
    : path.join(__dirname, '..', 'resources', 'demo');
  const seedIndex = await readJson(path.join(demoRoot, 'library.seed.json'), null);
  if (!seedIndex) {
    await saveIndex({ version: 1, categories: [{ id: 'inbox', name: '未分组', color: '#8E8E93', createdAt: new Date().toISOString() }], papers: [] });
    return;
  }
  // Demo timestamps are stored relative to first launch so the seeded library
  // always feels freshly curated, no matter when the app is installed.
  const freshness = {
    'mlip-electrolytes': { openedMs: 12 * 60 * 1000, addedMs: 6 * 86400000 },
    'pva-thermogalvanic': { openedMs: 22 * 3600 * 1000, addedMs: 4 * 86400000 },
    'polymer-electrolyte': { openedMs: 36 * 3600 * 1000, addedMs: 2 * 86400000 },
    'deep-reading': { openedMs: 3 * 86400000, addedMs: 12 * 86400000 },
  };
  const now = Date.now();
  for (const paper of seedIndex.papers || []) {
    const srcDir = path.join(demoRoot, 'files', paper.id);
    const dstDir = path.join(FILES_DIR, paper.id);
    if (fs.existsSync(srcDir)) {
      await fsp.cp(srcDir, dstDir, { recursive: true });
    }
    const f = freshness[paper.id];
    if (f) {
      paper.lastOpenedAt = new Date(now - f.openedMs).toISOString();
      paper.updatedAt = paper.lastOpenedAt;
      paper.addedAt = new Date(now - f.addedMs).toISOString();
      if (paper.annotation) paper.annotation.updatedAt = new Date(now - f.openedMs - 8 * 60 * 1000).toISOString();
      (paper.highlights || []).forEach((h, i) => {
        h.createdAt = new Date(now - f.openedMs - (i + 1) * 5 * 60 * 1000).toISOString();
      });
    }
  }
  await saveIndex(seedIndex);
}

/* ------------------------------------------------------------------ */
/* IPC: library                                                        */
/* ------------------------------------------------------------------ */

ipcMain.handle('library:get', async () => {
  const index = await loadIndex();
  return { ...index, dataRoot: DATA_ROOT };
});

ipcMain.handle('library:update-paper', async (_e, paperId, patch) => {
  const index = await loadIndex();
  const paper = index.papers.find((p) => p.id === paperId);
  if (!paper) throw new Error('论文不存在');
  const safePatch = { ...patch };
  delete safePatch.id;
  delete safePatch.files;
  Object.assign(paper, safePatch, { updatedAt: new Date().toISOString() });
  await saveIndex(index);
  return paper;
});

ipcMain.handle('library:import-paper', async (_e, payload) => {
  const { mdPath, pdfPath, categoryId, title, authors, venue, year, tags } = payload || {};
  if (!mdPath || !pdfPath) throw new Error('请同时选择精读总结（.md）和论文原文（.pdf）');
  if (!/\.(md|markdown)$/i.test(mdPath)) throw new Error('精读总结必须是 Markdown（.md）文件');
  if (!/\.pdf$/i.test(pdfPath)) throw new Error('论文原文必须是 PDF 文件');
  const mdStat = await fsp.stat(mdPath).catch(() => null);
  const pdfStat = await fsp.stat(pdfPath).catch(() => null);
  if (!mdStat?.isFile()) throw new Error('找不到所选 Markdown 文件');
  if (!pdfStat?.isFile()) throw new Error('找不到所选 PDF 文件');

  const index = await loadIndex();
  const paperId = id('p');
  const dir = path.join(FILES_DIR, paperId);
  await ensureDir(dir);
  const mdName = 'summary.md';
  const pdfName = 'paper.pdf';
  await fsp.copyFile(mdPath, path.join(dir, mdName));
  await fsp.copyFile(pdfPath, path.join(dir, pdfName));

  const mdText = await fsp.readFile(path.join(dir, mdName), 'utf8').catch(() => '');
  const fallbackTitle = path.basename(mdPath).replace(/\.(md|markdown)$/i, '');
  const rawTitle = String(title || '').trim() || inferTitleFromMarkdown(mdText) || fallbackTitle;
  const category =
    index.categories.find((c) => c.id === categoryId) ||
    index.categories[0] || { id: 'inbox' };
  if (!index.categories.length) {
    index.categories.push({ id: 'inbox', name: '未分组', color: '#8E8E93', createdAt: new Date().toISOString() });
  }

  const now = new Date().toISOString();
  const paper = {
    id: paperId,
    title: rawTitle,
    authors: String(authors || '').trim(),
    venue: String(venue || '').trim(),
    year: String(year || '').trim(),
    categoryId: category.id,
    tags: Array.isArray(tags) ? tags.filter(Boolean).slice(0, 8) : [],
    status: 'unread',
    starred: false,
    priority: 'medium',
    addedAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    files: {
      summary: {
        path: `files/${paperId}/${mdName}`,
        name: path.basename(mdPath),
        size: mdStat.size,
      },
      pdf: {
        path: `files/${paperId}/${pdfName}`,
        name: path.basename(pdfPath),
        size: pdfStat.size,
      },
    },
    annotation: {
      usefulness: '',
      focus: '',
      notes: '',
      ideas: [],
      updatedAt: now,
    },
    highlights: [],
    progress: { pdfPage: 1, pdfZoom: 1, summaryScroll: 0 },
    isDemo: false,
  };
  index.papers.push(paper);
  await saveIndex(index);
  return paper;
});

ipcMain.handle('library:delete-paper', async (_e, paperId) => {
  const index = await loadIndex();
  const idx = index.papers.findIndex((p) => p.id === paperId);
  if (idx < 0) throw new Error('论文不存在');
  index.papers.splice(idx, 1);
  await saveIndex(index);
  const dir = assertInside(FILES_DIR, path.join(FILES_DIR, paperId));
  await fsp.rm(dir, { recursive: true, force: true });
  return { ok: true };
});

ipcMain.handle('library:create-category', async (_e, input) => {
  const name = String(input?.name || '').trim();
  if (!name) throw new Error('请输入分组名称');
  const index = await loadIndex();
  if (index.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    throw new Error('已存在同名分组');
  }
  const category = {
    id: id('c'),
    name: name.slice(0, 24),
    color: input?.color || '#5B7CFA',
    createdAt: new Date().toISOString(),
  };
  index.categories.push(category);
  await saveIndex(index);
  return category;
});

ipcMain.handle('library:update-category', async (_e, categoryId, patch) => {
  const index = await loadIndex();
  const category = index.categories.find((c) => c.id === categoryId);
  if (!category) throw new Error('分组不存在');
  if (patch.name !== undefined) {
    const name = String(patch.name).trim();
    if (!name) throw new Error('分组名称不能为空');
    if (index.categories.some((c) => c.id !== categoryId && c.name === name)) {
      throw new Error('已存在同名分组');
    }
    category.name = name.slice(0, 24);
  }
  if (patch.color) category.color = patch.color;
  await saveIndex(index);
  return category;
});

ipcMain.handle('library:delete-category', async (_e, categoryId) => {
  const index = await loadIndex();
  const category = index.categories.find((c) => c.id === categoryId);
  if (!category) throw new Error('分组不存在');
  if (category.id === 'inbox') throw new Error('默认分组不能删除');
  let inbox = index.categories.find((c) => c.id === 'inbox');
  if (!inbox) {
    inbox = { id: 'inbox', name: '未分组', color: '#8E8E93', createdAt: new Date().toISOString() };
    index.categories.unshift(inbox);
  }
  for (const p of index.papers) {
    if (p.categoryId === categoryId) p.categoryId = inbox.id;
  }
  index.categories = index.categories.filter((c) => c.id !== categoryId);
  await saveIndex(index);
  return { ok: true, movedTo: inbox.id };
});

/* ------------------------------------------------------------------ */
/* IPC: files                                                          */
/* ------------------------------------------------------------------ */

ipcMain.handle('file:read-summary', async (_e, paperId) => {
  const index = await loadIndex();
  const paper = index.papers.find((p) => p.id === paperId);
  if (!paper) throw new Error('论文不存在');
  const file = paperFilePath(paper, 'summary');
  return await fsp.readFile(file, 'utf8');
});

ipcMain.handle('file:read-pdf', async (_e, paperId) => {
  const index = await loadIndex();
  const paper = index.papers.find((p) => p.id === paperId);
  if (!paper) throw new Error('论文不存在');
  const file = paperFilePath(paper, 'pdf');
  const buf = await fsp.readFile(file);
  return buf;
});

ipcMain.handle('file:show-in-folder', async (_e, paperId, kind) => {
  if (kind !== 'summary' && kind !== 'pdf') throw new Error('不支持的文件类型');
  const index = await loadIndex();
  const paper = index.papers.find((p) => p.id === paperId);
  if (!paper) throw new Error('论文不存在');
  const file = paperFilePath(paper, kind);
  try {
    await fsp.access(file, fs.constants.F_OK);
  } catch {
    throw new Error(kind === 'summary' ? '精读总结文件不存在，可能已被移动或删除' : '论文原文 PDF 不存在，可能已被移动或删除');
  }
  shell.showItemInFolder(file);
  return { ok: true };
});

ipcMain.handle('dialog:pick-file', async (_e, kind) => {
  const isMd = kind === 'md';
  const result = await dialog.showOpenDialog(mainWindow, {
    title: isMd ? '选择 AI 精读总结（Markdown）' : '选择论文原文（PDF）',
    properties: ['openFile'],
    filters: isMd
      ? [{ name: 'Markdown 精读总结', extensions: ['md', 'markdown'] }]
      : [{ name: 'PDF 论文原文', extensions: ['pdf'] }],
  });
  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

ipcMain.handle('dialog:pick-any', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择论文文件',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: '精读总结 / 论文原文', extensions: ['md', 'markdown', 'pdf'] },
      { name: '所有文件', extensions: ['*'] },
    ],
  });
  if (result.canceled) return [];
  return result.filePaths;
});

ipcMain.handle('dialog:export-text', async (_e, { defaultName, content, kind }) => {
  const isMd = kind !== 'txt';
  const result = await dialog.showSaveDialog(mainWindow, {
    title: '导出',
    defaultPath: defaultName || 'lumen-export.md',
    filters: isMd
      ? [{ name: 'Markdown 文档', extensions: ['md'] }]
      : [{ name: '纯文本', extensions: ['txt'] }],
  });
  if (result.canceled || !result.filePath) return null;
  await fsp.writeFile(result.filePath, String(content || ''), 'utf8');
  return result.filePath;
});

ipcMain.handle('app:open-data-root', async () => {
  await ensureDir(DATA_ROOT);
  return shell.openPath(DATA_ROOT);
});

/* ------------------------------------------------------------------ */
/* Window & protocol                                                   */
/* ------------------------------------------------------------------ */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.map': 'application/json',
};

function registerAppProtocol() {
  protocol.handle(APP_SCHEME, async (request) => {
    try {
      const url = new URL(request.url);
      const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
      const distDir = path.join(__dirname, '..', 'dist');
      const target = path.resolve(distDir, rel);
      if (target !== distDir && !target.startsWith(distDir + path.sep)) {
        return new Response('Forbidden', { status: 403 });
      }
      const data = await fsp.readFile(target);
      const type = MIME[path.extname(target).toLowerCase()] || 'application/octet-stream';
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': type,
          'Cache-Control': 'no-cache',
          'Access-Control-Allow-Origin': '*',
        },
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 940,
    minWidth: 1180,
    minHeight: 760,
    frame: false,
    show: false,
    backgroundColor: '#F2F1EE',
    title: 'Lumen · 论文精读工作台',
    icon: app.isPackaged ? path.join(process.resourcesPath, 'icon.png') : path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  Menu.setApplicationMenu(null);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('maximize', () => mainWindow.webContents.send('window:maximized', true));
  mainWindow.on('unmaximize', () => mainWindow.webContents.send('window:maximized', false));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  if (isDev) {
    mainWindow.loadURL(process.env.LUMEN_DEV_URL);
  } else {
    mainWindow.loadURL(`${APP_SCHEME}://app/index.html`);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('window:minimize', () => mainWindow?.minimize());
ipcMain.handle('window:toggle-maximize', () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
  return mainWindow.isMaximized();
});
ipcMain.handle('window:is-maximized', () => !!mainWindow?.isMaximized());
ipcMain.handle('window:close', () => mainWindow?.close());

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    await ensureDir(DATA_ROOT);
    await seedIfNeeded();
    registerAppProtocol();
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
