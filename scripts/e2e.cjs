/* End-to-end visual + interaction smoke test for Lumen. Run: node scripts/e2e.cjs */
const { _electron: electron } = require('playwright-core');
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');

const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(ROOT, '.tmp', 'shots');
const STAMP = Date.now();
const DATA = path.join(ROOT, '.tmp', `data-e2e-${STAMP}`);
const MIGRATED = path.join(ROOT, '.tmp', `data-e2e-moved-${STAMP}`);

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, name) });
}

async function main() {
  await fsp.mkdir(SHOTS, { recursive: true });

  const env = { ...process.env, LUMEN_DATA_DIR: DATA, LUMEN_PICK_ROOT_FOR_TEST: MIGRATED };
  delete env.ELECTRON_RUN_AS_NODE;

  const packagedExe = process.env.LUMEN_E2E_EXE;
  const app = await electron.launch({
    executablePath: packagedExe || path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe'),
    args: packagedExe ? [] : [ROOT],
    cwd: ROOT,
    env,
    timeout: 60000,
  });

  const page = await app.firstWindow({ timeout: 30000 });
  const logs = [];
  page.on('console', (msg) => {
    if (['error', 'warning'].includes(msg.type())) {
      const text = msg.text();
      if (!text.includes('Electron Security Warning')) logs.push(`[${msg.type()}] ${text}`);
    }
  });
  page.on('pageerror', (err) => logs.push(`[pageerror] ${err.message}`));
  page.on('dialog', (d) => d.accept());

  await page.waitForSelector('.paper-sheet .md-body', { timeout: 30000 });
  await page.waitForTimeout(1500);

  /* ── 1. Summary view ───────────────────────────────────────────── */
  const s1 = await page.evaluate(() => ({
    title: document.querySelector('.paper-title')?.textContent || '',
    auto: document.querySelectorAll('.md-body mark.key-mark').length,
    explicit: document.querySelectorAll('.md-body mark.xl-mark').length,
    manual: document.querySelectorAll('.md-body mark.user-mark').length,
    rail: document.querySelectorAll('.hl-item').length,
    tabs: [...document.querySelectorAll('.seg-btn')].map((b) => b.textContent.trim()),
    overflowX: document.documentElement.scrollWidth - window.innerWidth,
    badMarks: [...document.querySelectorAll('.md-body mark.key-mark, .md-body mark.xl-mark')]
      .map((m) => m.textContent.trim())
      .filter((t) => /^[：:，,、；;]/.test(t)),
    pairedFiles: document.querySelectorAll('.paper-row.active .file-row').length,
    paperRows: document.querySelectorAll('.paper-row').length,
  }));
  check('默认打开示例论文的精读总结', s1.title.includes('Machine-Learned Interatomic Potentials'), s1.title.slice(0, 48));
  check('自动重点高亮已生成', s1.auto >= 6, `${s1.auto} 处自动 + ${s1.explicit} 处强调 + ${s1.manual} 处手动`);
  check('重点速览与标签页完整', s1.rail >= 10 && s1.tabs.length === 3 && s1.tabs.join('|').includes('原文 PDF'), s1.tabs.join(' / '));
  check('自动高亮不以标点开头', s1.badMarks.length === 0, JSON.stringify(s1.badMarks));
  check('侧边栏成对显示 MD + PDF 文件行', s1.pairedFiles === 2 && s1.paperRows === 4, `配对文件行 ${s1.pairedFiles}`);
  check('页面无横向溢出', s1.overflowX <= 0, `overflowX=${s1.overflowX}`);
  await shot(page, '01-summary.png');

  /* ── 1b. Sidebar file rows: reveal in folder ───────────────────── */
  await page.locator('.paper-row.active .file-row.summary').hover();
  await page.waitForTimeout(300);
  await shot(page, '01b-sidebar-folder.png');
  const folderInfo = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('.paper-row.active .file-folder-btn')];
    return {
      count: btns.length,
      titles: btns.map((b) => b.getAttribute('title')),
      opacity: btns.map((b) => getComputedStyle(b).opacity),
    };
  });
  await page.locator('.paper-row.active .file-row.summary').click({ button: 'right' });
  await page.waitForSelector('.file-menu');
  const fileMenuTxt = (await page.locator('.file-menu').innerText()).replace(/\s+/g, ' ');
  await shot(page, '01c-file-menu.png');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  const fileMenuClosed = (await page.locator('.file-menu').count()) === 0;
  check(
    '左侧文件行提供「打开所在文件夹」按钮与右键菜单',
    folderInfo.count === 2 &&
      folderInfo.titles.every((t) => /打开.*所在文件夹/.test(t || '')) &&
      folderInfo.opacity.some((o) => Number(o) > 0.9) &&
      fileMenuTxt.includes('打开文件所在文件夹') &&
      fileMenuClosed,
    JSON.stringify(folderInfo)
  );

  /* ── 2. Manual highlight from text selection ────────────────────── */
  await page.evaluate(() => {
    const phrase = '水系电解质模拟长期卡在一个两难里';
    const p = [...document.querySelectorAll('.md-body p')].find((el) => el.textContent.includes(phrase));
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const i = n.nodeValue.indexOf(phrase);
      if (i >= 0) {
        const r = document.createRange();
        r.setStart(n, i);
        r.setEnd(n, i + phrase.length);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(r);
        break;
      }
    }
    document.querySelector('.md-body').dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });
  await page.waitForSelector('.sel-pop', { timeout: 3000 });
  const popText = (await page.locator('.sel-pop').innerText()).replace(/\s+/g, ' ');
  await shot(page, '02-summary-selection.png');
  await page.locator('.sel-pop .hl-btn').click();
  await page.waitForTimeout(700);
  const s2 = await page.evaluate(() => ({
    manual: document.querySelectorAll('.md-body mark.user-mark').length,
    newMark: [...document.querySelectorAll('.md-body mark.user-mark')].some((m) =>
      m.textContent.includes('水系电解质模拟长期卡在一个两难里')
    ),
    rail: document.querySelectorAll('.hl-item').length,
    stats: document.querySelector('.sheet-stats')?.textContent.replace(/\s+/g, ' ') || '',
  }));
  check('划词弹层出现高亮 / 复制操作', popText.includes('高亮') && popText.includes('复制'), popText.slice(0, 40));
  check('手动高亮已写入正文并计入统计', s2.manual === 3 && s2.newMark && s2.rail === s1.rail && s2.stats.includes(`${s1.auto + s1.explicit + s1.manual + 1} 处重点`), `manual=${s2.manual}, rail=${s2.rail}, stats=${s2.stats}`);

  await page.locator('.switch-wrap').click();
  await page.waitForTimeout(250);
  const hidden = await page.evaluate(() => {
    const m = document.querySelector('.md-body mark.key-mark');
    return { cls: document.querySelector('.md-body')?.className, bg: m ? getComputedStyle(m).backgroundImage : '' };
  });
  check('「重点高亮」开关可隐藏自动高亮', hidden.cls.includes('hide-key-marks') && hidden.bg === 'none', hidden.cls);
  await page.locator('.switch-wrap').click();
  await page.waitForTimeout(250);

  await page.locator('.hl-item').nth(0).click();
  await page.waitForTimeout(900);
  await shot(page, '02-summary-jump.png');

  /* ── 3. PDF reader ─────────────────────────────────────────────── */
  await page.locator('.seg-btn', { hasText: '原文 PDF' }).click();
  await page.waitForSelector('.pdf-page-wrap canvas', { timeout: 20000 });
  await page.waitForTimeout(2600);
  const p1 = await page.evaluate(() => {
    const c = document.querySelector('.pdf-page-wrap canvas');
    const wrap = document.querySelector('.pdf-page-wrap').getBoundingClientRect();
    const layer = document.querySelector('.pdf-page-wrap .textLayer').getBoundingClientRect();
    return {
      canvas: [c.width, c.height],
      aligned: Math.abs(wrap.width - layer.width) < 2 && Math.abs(wrap.height - layer.height) < 3,
      spans: document.querySelectorAll('.pdf-page-wrap .textLayer span').length,
      thumbs: document.querySelectorAll('.pdf-thumb img').length,
      page: document.querySelector('.page-pill')?.textContent.replace(/\s+/g, ' '),
      zoom: document.querySelector('.zoom-label')?.textContent,
    };
  });
  check('PDF 首页渲染成功', p1.canvas[0] > 500 && p1.spans > 80, JSON.stringify(p1.canvas));
  check('文字层与页面精确对齐', p1.aligned, `spans=${p1.spans}`);
  check('6 页缩略图全部生成', p1.thumbs === 6, `thumbs=${p1.thumbs}`);
  const readPage = () =>
    page.evaluate(() => {
      const pill = document.querySelector('.page-pill');
      return `${pill?.querySelector('input')?.value || ''} ${(pill?.textContent || '').replace(/\s+/g, ' ').trim()}`;
    });
  const pageLabel0 = await readPage();
  check('页码与缩放比例显示', pageLabel0.includes('1 / 6') && /\d+%/.test(p1.zoom || ''), `${pageLabel0} @ ${p1.zoom}`);
  await shot(page, '03-pdf.png');

  await page.evaluate(() => {
    const spans = [...document.querySelectorAll('.pdf-page-wrap .textLayer span')];
    const start = spans.find((s) => s.textContent.includes('Machine-Learned Interatomic Potentials'));
    if (!start) return;
    const r = document.createRange();
    r.selectNodeContents(start);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    document.querySelector('.pdf-main').dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });
  await page.waitForTimeout(300);
  const selVisible = await page.locator('.sel-pop').count();
  let selTxt = '';
  if (selVisible) selTxt = (await page.locator('.sel-pop').innerText()).replace(/\s+/g, ' ');
  await shot(page, '03b-pdf-selection.png');
  check('PDF 划词后弹出复制操作', selVisible === 1 && selTxt.includes('复制原文'), selTxt);
  if (selVisible) {
    await page.locator('.sel-pop button').click();
    await page.waitForTimeout(450);
    const toastTxt = (await page.locator('.toast-layer').innerText().catch(() => '')).replace(/\s+/g, ' ');
    check('复制原文反馈正常', /复制|失败/.test(toastTxt), toastTxt.slice(0, 40));
  }

  await page.locator('.pdf-tool-btn[title="下一页"]').click();
  await page.waitForTimeout(700);
  const pageAfterNext = await readPage();
  await page.locator('.pdf-thumb').nth(2).click();
  await page.waitForTimeout(900);
  const pageAfterThumb = await readPage();
  const zoomBefore = await page.locator('.zoom-label').innerText();
  await page.locator('.pdf-tool-btn[title="放大"]').click();
  await page.waitForTimeout(700);
  const zoomAfter = await page.locator('.zoom-label').innerText();
  check('PDF 翻页与缩略图跳转', pageAfterNext.includes('2 / 6') && pageAfterThumb.includes('3 / 6'), `${pageAfterNext} → ${pageAfterThumb}`);
  check('PDF 缩放生效', zoomBefore !== zoomAfter, `${zoomBefore} → ${zoomAfter}`);
  await shot(page, '03c-pdf-page3.png');

  /* ── 4. Notes tab ──────────────────────────────────────────────── */
  await page.locator('.seg-btn', { hasText: '我的批注' }).click();
  await page.waitForSelector('.note-textarea');
  await page.waitForTimeout(500);
  const noteVal = await page.locator('.note-textarea').first().inputValue();
  check('阅读定位自动带入已有批注', noteVal.includes('GROMACS'), noteVal.slice(0, 30));
  await page.locator('.note-textarea').first().focus();
  await page.keyboard.press('End');
  await page.keyboard.type('【e2e】');
  await page.waitForTimeout(900);
  const saveTxt = await page.locator('.save-chip').innerText();
  check('批注自动保存提示', saveTxt.includes('已自动保存'), saveTxt);
  await shot(page, '04-notes.png');

  /* ── 5. Home, filters, search ──────────────────────────────────── */
  await page.locator('.nav-item', { hasText: '全部论文' }).click();
  await page.waitForSelector('.paper-card');
  await page.waitForTimeout(500);
  const homeCount = await page.locator('.paper-card:not(.paper-card-add)').count();
  await shot(page, '05-home.png');
  await page.locator('.nav-item', { hasText: '重点标记' }).click();
  await page.waitForTimeout(400);
  const starCount = await page.locator('.paper-card:not(.paper-card-add)').count();
  await page.locator('.nav-item', { hasText: '全部论文' }).click();
  await page.waitForTimeout(300);
  await page.keyboard.press('Control+K');
  await page.keyboard.type('热电');
  await page.waitForTimeout(400);
  const searchRows = await page.locator('.paper-row').count();
  await shot(page, '07-search.png');
  await page.locator('.search-clear').click();
  check('首页资料库总览', homeCount === 4, `cards=${homeCount}`);
  check('重点标记筛选', starCount === 2, `starred=${starCount}`);
  check('Ctrl+K 搜索与结果过滤', searchRows === 1, `rows=${searchRows}`);

  /* ── 6. Add paper modal ────────────────────────────────────────── */
  await page.locator('.add-paper-btn').click();
  await page.waitForSelector('.modal-panel');
  await page.waitForTimeout(400);
  const addDisabled = await page.locator('.modal-foot .btn-primary').isDisabled();
  await shot(page, '06-add-modal.png');
  check('添加论文弹窗（未选文件时禁用提交）', addDisabled === true);
  await page.locator('.modal-close').click();
  await page.waitForTimeout(250);

  /* ── 7. Category create / delete ───────────────────────────────── */
  await page.locator('.label-icon-btn[title="新建分组"]').click();
  await page.waitForSelector('#cat-name');
  await page.locator('#cat-name').fill('测试分组');
  await page.locator('.modal-foot .btn-primary').click();
  await page.waitForTimeout(700);
  const hasCat = await page.locator('.cat-name', { hasText: '测试分组' }).count();
  check('新建分组', hasCat === 1);
  if (hasCat) {
    const head = page.locator('.cat-head', { hasText: '测试分组' });
    await head.hover();
    await head.locator('.cat-action-btn[title="分组操作"]').click();
    await page.waitForSelector('.cat-menu');
    await page.locator('.cat-menu button.danger').click();
    await page.waitForSelector('.modal-panel');
    await page.locator('.modal-foot .btn-danger').click();
    await page.waitForTimeout(700);
    const gone = (await page.locator('.cat-name', { hasText: '测试分组' }).count()) === 0;
    check('删除空分组', gone);
  }

  /* ── 8. Import + delete a paper (same IPC the modal uses) ──────── */
  const demoDir = path.join(ROOT, 'resources', 'demo', 'files');
  const imported = await page.evaluate(
    async ({ md, pdf }) => {
      try {
        return await window.lumen.library.importPaper({
          categoryId: 'c-md',
          title: '导入测试论文：机器学习势的迁移性验证',
          authors: 'Test Author',
          venue: 'Lumen Test',
          year: '2026',
          tags: ['测试'],
          mdPath: md,
          pdfPath: pdf,
        });
      } catch (e) {
        return { error: String(e?.message || e) };
      }
    },
    {
      md: path.join(demoDir, 'polymer-electrolyte', 'summary.md'),
      pdf: path.join(demoDir, 'polymer-electrolyte', 'paper.pdf'),
    }
  );
  const importOk = imported && imported.id && !imported.error;
  check('导入新论文（MD + PDF 成对复制）', importOk, importOk ? imported.id : JSON.stringify(imported));
  if (importOk) {
    const copied =
      fs.existsSync(path.join(DATA, 'library', 'files', imported.id, 'summary.md')) &&
      fs.existsSync(path.join(DATA, 'library', 'files', imported.id, 'paper.pdf'));
    check('导入文件已复制到本地资料库', copied);
    await page.reload();
    await page.waitForSelector('.paper-row', { timeout: 20000 });
    await page.waitForTimeout(800);
    await page.keyboard.press('Control+K');
    await page.keyboard.type('导入测试论文');
    await page.waitForTimeout(400);
    await page.locator('.paper-row-main').first().click();
    await page.waitForSelector('.paper-sheet .md-body');
    await page.waitForTimeout(900);
    const importedTitle = await page.locator('.paper-title').innerText();
    const importedBody = await page.locator('.md-body').innerText();
    check('导入后重新打开，总结可正常阅读', importedTitle.includes('导入测试论文') && importedBody.length > 100, importedTitle);
    await shot(page, '08-imported-paper.png');
    await page.locator('.icon-btn.danger').click();
    await page.waitForSelector('.modal-panel');
    await page.locator('.modal-foot .btn-danger').click();
    await page.waitForTimeout(900);
    if (await page.locator('.search-clear').count()) await page.locator('.search-clear').click();
    await page.waitForTimeout(500);
    const rowsAfter = await page.locator('.paper-row').count();
    const dirGone = !fs.existsSync(path.join(DATA, 'library', 'files', imported.id));
    check('删除论文并清理本地副本', rowsAfter === 4 && dirGone, `rows=${rowsAfter}, dirGone=${dirGone}`);
  }

  /* ── 9. Persistence check from index.json ──────────────────────── */
  const index = JSON.parse(await fsp.readFile(path.join(DATA, 'library', 'index.json'), 'utf8'));
  const flagship = index.papers.find((p) => p.id === 'mlip-electrolytes');
  check(
    '批注、高亮与阅读进度已持久化',
    flagship.annotation.usefulness.includes('【e2e】') &&
      flagship.highlights.length === 3 &&
      flagship.progress.pdfPage === 3,
    `highlights=${flagship.highlights.length}, page=${flagship.progress.pdfPage}`
  );

  /* ── 10. Second paper summary screenshot ───────────────────────── */
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+K');
  await page.keyboard.type('PVA');
  await page.waitForTimeout(350);
  await page.locator('.paper-row-main').first().click();
  await page.waitForSelector('.paper-sheet .md-body');
  await page.waitForTimeout(1000);
  await shot(page, '09-paper2-summary.png');

  /* ── 11. Reveal file in Explorer (real IPC call) ───────────────── */
  const reveal = await page.evaluate(() => window.lumen.files.showInFolder('mlip-electrolytes', 'summary'));
  check('「打开所在文件夹」IPC 成功调起系统文件管理器', reveal && reveal.ok === true, JSON.stringify(reveal));
  await page.waitForTimeout(800);

  /* ── 12. Configurable local data root: pick → confirm → migrate ── */
  const norm = (p) => path.resolve(p).replace(/[\\/]+$/, '').toLowerCase();
  await page.bringToFront();
  await page.waitForTimeout(500);
  await page.locator('.model-card').click();
  await page.waitForSelector('.storage-modal .storage-location', { timeout: 10000 });
  await page.waitForTimeout(400);
  const currentShown = (await page.locator('.storage-location .storage-path').innerText()).trim();
  await shot(page, '10-storage-location.png');
  check(
    '本地资料库卡片打开位置管理并显示当前路径',
    norm(currentShown) === norm(DATA),
    currentShown
  );

  const badMove = await page.evaluate(
    (p) => window.lumen.app.moveDataRoot(p).then(() => null).catch((e) => String(e?.message || e)),
    path.join(DATA, 'nested-target')
  );
  check('禁止迁移到当前资料库内部', /内部/.test(badMove || ''), badMove || 'no error');

  await page.locator('.storage-change-btn').click();
  await page.waitForSelector('.storage-confirm', { timeout: 10000 });
  await page.waitForTimeout(400);
  await page.bringToFront();
  await page.waitForTimeout(300);
  const confirmText = (await page.locator('.storage-confirm').innerText()).replace(/\s+/g, ' ');
  await shot(page, '11-storage-confirm.png');
  check(
    '选择新文件夹后先显示迁移确认（含旧数据删除提示）',
    confirmText.includes('确认迁移并切换') &&
      confirmText.includes('旧位置的数据会被删除') &&
      norm(confirmText).includes(norm(MIGRATED)),
    confirmText.slice(0, 120)
  );

  await page.locator('.storage-actions .btn-primary').click();
  await page.waitForSelector('.storage-done', { timeout: 20000 });
  await page.waitForTimeout(700);
  const donePath = (await page.locator('.storage-done .storage-path').innerText()).trim();
  const doneStats = (await page.locator('.storage-done-stats').innerText()).replace(/\s+/g, ' ');
  await shot(page, '12-storage-done.png');
  check(
    '确认后资料库自动迁移并切换到新位置',
    norm(donePath) === norm(MIGRATED) && doneStats.includes('4 篇论文') && doneStats.includes('9 个文件'),
    `${donePath} | ${doneStats}`
  );

  const oldLibGone = !fs.existsSync(path.join(DATA, 'library'));
  const newIndexFile = path.join(MIGRATED, 'library', 'index.json');
  const newIndex = fs.existsSync(newIndexFile) ? JSON.parse(await fsp.readFile(newIndexFile, 'utf8')) : null;
  const migratedFilesOk =
    !!newIndex &&
    newIndex.papers.length === 4 &&
    newIndex.papers.every((pp) => {
      const dir = path.join(MIGRATED, 'library', 'files', pp.id);
      return fs.existsSync(path.join(dir, 'summary.md')) && fs.existsSync(path.join(dir, 'paper.pdf'));
    });
  const settingsFile = path.join(DATA, 'profile', 'lumen-settings.json');
  const settingsRoot = fs.existsSync(settingsFile) ? JSON.parse(await fsp.readFile(settingsFile, 'utf8')).dataRoot : '';
  check(
    '旧位置已清理，新位置数据完整且写入位置配置',
    oldLibGone && migratedFilesOk && norm(settingsRoot) === norm(MIGRATED),
    `oldLibGone=${oldLibGone}, papers=${newIndex ? newIndex.papers.length : 'n/a'}, settings=${settingsRoot}`
  );

  await page.locator('.storage-done .btn-primary').click();
  await page.waitForTimeout(500);
  const modalClosed = (await page.locator('.storage-modal').count()) === 0;

  const postMove = await page.evaluate(
    async ({ md, pdf }) => {
      try {
        const paper = await window.lumen.library.importPaper({
          categoryId: 'c-md',
          title: '迁移后导入测试',
          mdPath: md,
          pdfPath: pdf,
        });
        const lib = await window.lumen.library.get();
        const del = await window.lumen.library.deletePaper(paper.id);
        return { id: paper.id, dataRoot: lib.dataRoot, deleted: !!(del && del.ok) };
      } catch (e) {
        return { error: String(e?.message || e) };
      }
    },
    {
      md: path.join(demoDir, 'polymer-electrolyte', 'summary.md'),
      pdf: path.join(demoDir, 'polymer-electrolyte', 'paper.pdf'),
    }
  );
  const oldImportedDir = postMove.id ? path.join(DATA, 'library', 'files', postMove.id) : '';
  const newImportedGone = postMove.id
    ? !fs.existsSync(path.join(MIGRATED, 'library', 'files', postMove.id))
    : false;
  check(
    '迁移后新导入的论文写入新位置，界面与数据根保持同步',
    modalClosed &&
      postMove.dataRoot &&
      norm(postMove.dataRoot) === norm(MIGRATED) &&
      postMove.deleted === true &&
      (!oldImportedDir || !fs.existsSync(oldImportedDir)) &&
      newImportedGone,
    JSON.stringify({ modalClosed, ...postMove })
  );

  /* ── 13. Restart: the chosen data root persists ────────────────── */
  await app.close();
  const app2 = await electron.launch({
    executablePath: packagedExe || path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe'),
    args: packagedExe ? [] : [ROOT],
    cwd: ROOT,
    env,
    timeout: 60000,
  });
  const page2 = await app2.firstWindow({ timeout: 30000 });
  await page2.waitForSelector('.paper-row', { timeout: 30000 });
  await page2.waitForTimeout(1200);
  const info2 = await page2.evaluate(() => window.lumen.app.getStorageInfo());
  const rows2 = await page2.locator('.paper-row').count();
  const title2 = await page2.locator('.paper-title').innerText().catch(() => '');
  await page2.screenshot({ path: path.join(SHOTS, '13-after-restart.png') });
  check(
    '重启后仍使用新位置并正常加载论文',
    norm(info2.dataRoot) === norm(MIGRATED) && rows2 === 4 && title2.length > 5,
    `root=${info2.dataRoot}, rows=${rows2}`
  );
  await app2.close();

  if (logs.length) console.log('BROWSER LOGS:\n' + logs.join('\n'));
  else console.log('BROWSER LOGS: none');


  const failed = results.filter((r) => !r.ok);
  console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) {
    console.log('FAILED: ' + failed.map((f) => f.name).join('; '));
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
