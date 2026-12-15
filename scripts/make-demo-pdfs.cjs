/* Builds the demo PDFs with Chromium's print engine (run via `npm run demo:pdf`). */
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'resources', 'demo-src', 'papers');
const OUT = path.join(ROOT, 'resources', 'demo', 'files');

const PAPERS = [
  {
    id: 'mlip-electrolytes',
    shortTitle: 'AquaIP · Aqueous electrolytes',
    title: 'Machine-Learned Interatomic Potentials for Aqueous Electrolytes',
  },
  {
    id: 'pva-thermogalvanic',
    shortTitle: 'PVA/C4P thermogalvanic hydrogels',
    title: 'Thermogalvanic PVA/C4P Hydrogels',
  },
  {
    id: 'polymer-electrolyte',
    shortTitle: 'Learned CVs for ion hopping',
    title: 'Machine-Learned Collective Variables for Ion Hopping',
  },
  {
    id: 'deep-reading',
    shortTitle: '论文的三遍阅读法',
    title: '科研论文的三遍阅读法与可复用笔记系统',
  },
];

app.on('window-all-closed', () => {});

let sharedWin = null;

async function renderPdf(paper) {
  const htmlPath = path.join(SRC, paper.id, 'paper.html');
  const outDir = path.join(OUT, paper.id);
  await fsp.mkdir(outDir, { recursive: true });

  if (!sharedWin || sharedWin.isDestroyed()) {
    sharedWin = new BrowserWindow({
      width: 900,
      height: 1200,
      show: false,
      webPreferences: { sandbox: false, contextIsolation: true },
    });
  }
  const win = sharedWin;
  await win.loadFile(htmlPath);
  await win.webContents.executeJavaScript('document.fonts.ready.then(() => true)');
  await new Promise((r) => setTimeout(r, 600));

  const footer = `<div style="width:100%;font-size:8px;color:#8b909a;text-align:center;font-family:Georgia,serif;padding:0 0.5in;">—&nbsp; <span class="pageNumber"></span> &nbsp;/&nbsp; <span class="totalPages"></span> &nbsp;—</div>`;
  const pdf = await win.webContents.printToPDF({
    printBackground: true,
    pageSize: 'A4',
    margins: { top: 0.6, bottom: 0.65, left: 0.72, right: 0.72 },
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate: footer,
    preferCSSPageSize: false,
    generateTaggedPDF: true,
  });
  const pdfPath = path.join(outDir, 'paper.pdf');
  await fsp.writeFile(pdfPath, pdf);
  await fsp.copyFile(
    path.join(SRC, paper.id, 'summary.md'),
    path.join(outDir, 'summary.md')
  );
  console.log(`[demo] ${paper.id}: ${(pdf.length / 1024).toFixed(1)} KB`);
}

app.whenReady().then(async () => {
  try {
    fs.mkdirSync(OUT, { recursive: true });
    for (const paper of PAPERS) {
      // eslint-disable-next-line no-await-in-loop
      await renderPdf(paper);
    }
    if (sharedWin && !sharedWin.isDestroyed()) sharedWin.destroy();
    fs.writeFileSync(
      path.join(ROOT, 'resources', 'demo-src', 'papers.generated.json'),
      JSON.stringify(
        PAPERS.map((p) => ({ ...p, generatedAt: new Date().toISOString() })),
        null,
        2
      )
    );
    app.quit();
  } catch (err) {
    console.error(err);
    app.exit(1);
  }
});
