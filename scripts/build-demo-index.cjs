/* Builds resources/demo/library.seed.json from the demo source papers. */
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const DEMO_DIR = path.join(ROOT, 'resources', 'demo');

const iso = (d) => new Date(d).toISOString();
const NOW = Date.now();
const hoursAgo = (h) => iso(NOW - h * 3600 * 1000);
const daysAgo = (d) => iso(NOW - d * 24 * 3600 * 1000);

const CATEGORIES = [
  { id: 'c-md', name: '分子动力学', color: '#5B7CFA', createdAt: daysAgo(30) },
  { id: 'c-hydrogel', name: '水凝胶 · 热电', color: '#10A39A', createdAt: daysAgo(28) },
  { id: 'c-method', name: '方法与写作', color: '#D98A3D', createdAt: daysAgo(25) },
  { id: 'inbox', name: '未分组', color: '#8E8E93', createdAt: daysAgo(30) },
];

const PAPERS = [
  {
    id: 'mlip-electrolytes',
    title: 'Machine-Learned Interatomic Potentials for Aqueous Electrolytes：在从头算精度与纳秒动力学之间架桥',
    authors: 'Wei Zhang, Lin Chen, Marco Alvarez, Hannah Park',
    venue: 'Lumen Demo Manuscript · Comput. Chem.',
    year: '2026',
    categoryId: 'c-md',
    tags: ['MLIP', '水系电解质', '增强采样', '方法参考'],
    status: 'reading',
    starred: true,
    priority: 'high',
    addedAt: daysAgo(6),
    lastOpenedAt: hoursAgo(0.2),
    annotation: {
      usefulness:
        '我的 GROMACS 体系里蛋白–离子相互作用一直靠经验参数。这篇的 MLIP 路线可以作为「第一性原理校验经典力场」的备选方案：用 AquaIP 在纯 CaCl₂ 水溶液上生成基准，检查现有力场是否把 Ca²⁺ 的配位数和扩散算偏；第 3 节的训练集构建思路也可以迁移到 PAM/CaCl₂ 水凝胶体系。',
      focus:
        '先看 Table 1 的误差–成本权衡，再对照 3.3 节的离子对寿命分析。Methods 2.2 的 Wannier 中心 Ewald 实现和 2.3 的主动学习阈值值得逐段读；4.2 节的失败案例决定它能不能外推到我的体系。',
      notes:
        '组会可以讲的三点：①短程学习 + 长程物理分离；②用动力学量而不只是能量/力做验证；③单卡 5 ns 约 2 天，1 ns 校验一天内可完成。待确认：水凝胶中聚合物链–离子的界面误差是否被低估。',
      ideas: ['组会汇报', '方法可借鉴', '第一性原理校验'],
      updatedAt: hoursAgo(0.4),
    },
    highlights: [
      {
        id: 'h_demo_1',
        text: '用 AquaIP 生成参考轨迹或校验经典力场，而不是全面替代',
        createdAt: hoursAgo(1.2),
      },
      {
        id: 'h_demo_2',
        text: '用不确定度驱动的主动学习专门补采过渡态附近构型，而不是均匀加帧',
        createdAt: hoursAgo(1.1),
      },
    ],
  },
  {
    id: 'pva-thermogalvanic',
    title: 'PVA/C4P/Fe(CN)₆³⁻/⁴⁻ 热电水凝胶：离子传输、自修复与热电转换的耦合机制',
    authors: 'Yuting Lin, Qiang He, Sofia Moreno',
    venue: 'Lumen Demo Manuscript · Soft Matter & Energy Mater.',
    year: '2026',
    categoryId: 'c-hydrogel',
    tags: ['热电水凝胶', '自修复', '离子传输'],
    status: 'reading',
    starred: false,
    priority: 'high',
    addedAt: daysAgo(4),
    lastOpenedAt: hoursAgo(22),
    annotation: {
      usefulness:
        'C4P「一剂多用」的设计可以直接借用到我的 PAM/PVA 水凝胶配方；EIS 拟合活化能来验证离子通道是否降低迁移能垒，这个验证思路成本低、说服力强。分子模拟部分正好是这篇缺的：可以用 RDF 和 MSD 验证 C4P 是否真的锚定了 Fe(CN)₆³⁻。',
      focus:
        '重点核对 3.3 节自修复的测试条件（室温、无负载、切开即贴合），以及 3.1 节电导率随 C4P 含量变化的平台点。Fig. 1 的拉伸保留率和 Table 1 的配方对照要结合正文一起看。',
      notes: '实验对照组可以从 PVA 12 wt% + C4P 8 wt% + 硼砂 0.3 wt% 起步；需补查 C4P 的合成路线与纯度。',
      ideas: ['实验可借鉴', '模拟补位', '配方参考'],
      updatedAt: daysAgo(0.8),
    },
    highlights: [
      {
        id: 'h_demo_3',
        text: '用径向分布函数与均方位移验证 C4P 是否真的锚定了 Fe(CN)₆³⁻',
        createdAt: daysAgo(0.9),
      },
    ],
  },
  {
    id: 'polymer-electrolyte',
    title: '机器学习集体变量增强采样：聚合物电解质中锂离子跳跃的自由能全景',
    authors: 'Daniel Okafor, Mei Sato, Robert Klein',
    venue: 'Lumen Demo Manuscript · Polymer Physics & Simulation',
    year: '2026',
    categoryId: 'c-md',
    tags: ['聚合物电解质', '元动力学', '机器学习CV'],
    status: 'unread',
    starred: false,
    priority: 'medium',
    addedAt: daysAgo(2),
    lastOpenedAt: daysAgo(1.5),
    annotation: {
      usefulness: '',
      focus: '',
      notes: '',
      ideas: [],
      updatedAt: daysAgo(2),
    },
    highlights: [],
  },
  {
    id: 'deep-reading',
    title: '科研论文的三遍阅读法与可复用笔记系统',
    authors: 'Lumen 方法研究组',
    venue: 'Lumen 方法指南 · 阅读方法系列 01',
    year: '2026',
    categoryId: 'c-method',
    tags: ['阅读方法', '笔记系统', '组会'],
    status: 'done',
    starred: true,
    priority: 'medium',
    addedAt: daysAgo(12),
    lastOpenedAt: daysAgo(3),
    annotation: {
      usefulness:
        '给我自己的精读流程定规矩：每篇论文导入后先写「对我有什么用 / 重点看什么」，再用三遍阅读法分配时间；组会前用结构卡（问题 → 方法 → 证据 → 结论 → 局限）组织幻灯片。',
      focus:
        '表 1 的三遍目标与交付物，以及第 2 节每遍阅读结束时「必须留下的产出」。第 4 节的四个误区适合每次组会前快速自检。',
      notes: '试用两周后复盘：第一遍是否真的控制在 10 分钟内？有多少篇论文停留在「划线式阅读」？',
      ideas: ['组会汇报', '工作流改进'],
      updatedAt: daysAgo(3),
    },
    highlights: [
      {
        id: 'h_demo_4',
        text: '每一遍只做一件事，并且必须留下一个具体产出',
        createdAt: daysAgo(3.1),
      },
    ],
  },
];

async function main() {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');

  const papers = [];
  for (const meta of PAPERS) {
    const dir = path.join(DEMO_DIR, 'files', meta.id);
    const mdPath = path.join(dir, 'summary.md');
    const pdfPath = path.join(dir, 'paper.pdf');
    const [mdStat, pdfStat, mdText, pdfData] = await Promise.all([
      fsp.stat(mdPath),
      fsp.stat(pdfPath),
      fsp.readFile(mdPath, 'utf8'),
      fsp.readFile(pdfPath),
    ]);

    const doc = await pdfjs.getDocument({ data: new Uint8Array(pdfData), disableFontFace: true, isEvalSupported: false }).promise;
    const pageCount = doc.numPages;
    await doc.destroy();

    papers.push({
      ...meta,
      files: {
        summary: { path: `files/${meta.id}/summary.md`, name: `${meta.title.slice(0, 28)}.md`, size: mdStat.size },
        pdf: { path: `files/${meta.id}/paper.pdf`, name: `${meta.title.slice(0, 28)}.pdf`, size: pdfStat.size },
      },
      highlights: meta.highlights || [],
      progress: { pdfPage: 1, pdfZoom: 1, summaryScroll: 0, pdfPageCount: pageCount },
      updatedAt: meta.lastOpenedAt,
      isDemo: true,
    });
    console.log(`[seed] ${meta.id}: ${mdText.length} chars md, ${(pdfStat.size / 1024).toFixed(0)} KB pdf, ${pageCount} pages`);
  }

  const seed = {
    version: 1,
    categories: CATEGORIES,
    papers,
    updatedAt: new Date().toISOString(),
  };
  await fsp.writeFile(path.join(DEMO_DIR, 'library.seed.json'), JSON.stringify(seed, null, 2), 'utf8');
  console.log(`[seed] wrote library.seed.json with ${papers.length} papers`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
