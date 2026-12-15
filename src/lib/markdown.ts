import { marked } from 'marked';
import markedKatex from 'marked-katex-extension';
import DOMPurify from 'dompurify';
import type { PaperHighlight } from '../types';

marked.use(
  markedKatex({
    throwOnError: false,
    nonStandard: true,
    output: 'html',
  }) as never
);
marked.setOptions({ gfm: true, breaks: false });

export interface SummaryHighlight {
  id: string;
  text: string;
  kind: 'explicit' | 'auto';
  section: string;
}

export interface SummaryHeading {
  id: string;
  text: string;
  level: number;
}

export interface RenderedSummary {
  html: string;
  highlights: SummaryHighlight[];
  headings: SummaryHeading[];
  explicitCount: number;
  autoCount: number;
}

const AUTO_LIMIT = 15;

const HIGH_SIGNAL = [
  '关键的区别',
  '关键区别',
  '决速步',
  '值得注意的是',
  '更重要的是',
  '最有用',
  '可以直接借用',
  '可直接借用',
  '直接借用',
  '瓶颈',
  '核心矛盾',
  '核心结论',
  '一句话结论',
  '必须留下',
  '关键一步',
];

const EVAL_SIGNAL = [
  '首次',
  '显著',
  '误差',
  '势垒',
  '提升',
  '降低',
  '优于',
  '突破',
  '不足',
  '局限',
  '风险',
  '不能',
  '证明',
  '决定',
  '支撑',
  '关键',
  '核心',
  '必须',
  '建议',
  '贡献',
  '创新',
  '解耦',
  '外推',
  '验证',
];

function scoreSentence(sentence: string): number {
  const s = sentence.trim();
  if (s.length < 16 || s.length > 150) return 0;
  let score = 0;
  if (HIGH_SIGNAL.some((k) => s.includes(k))) score += 6;
  if (EVAL_SIGNAL.some((k) => s.includes(k))) score += 2;
  if (/\d/.test(s)) score += 1.3;
  if (/(局限|不足|风险|不能|仍需|尚未|缺少|失败|未评估|证据不足)/.test(s)) score += 1.5;
  if (/(建议|值得|先看|重点看|精读|优先)/.test(s)) score += 1.2;
  if (/(\d+(\.\d+)?\s*(%|倍|mV|kJ|meV|MPa|nm|ns|ps|Å|S\/m|S m|W\/m))/.test(s)) score += 1.2;
  if (score >= 5.5) return score;
  if (score >= 3.3 && s.length <= 108) return score;
  return 0;
}

function preprocessMarkdown(md: string): string {
  // Convert ==important== markers into semantic <mark> elements, but leave code untouched.
  const segments = String(md || '').split(/(```[\s\S]*?```|`[^`\n]*`)/g);
  return segments
    .map((seg, i) => {
      if (i % 2 === 1) return seg;
      return seg.replace(/==([^=\n]+?)==/g, '<mark class="xl-mark">$1</mark>');
    })
    .join('');
}

function wrapTextRange(
  doc: Document,
  node: Text,
  start: number,
  end: number,
  className: string,
  attrs: Record<string, string>
): HTMLElement | null {
  try {
    const range = doc.createRange();
    range.setStart(node, start);
    range.setEnd(node, end);
    const mark = doc.createElement('mark');
    mark.className = className;
    for (const [k, v] of Object.entries(attrs)) mark.setAttribute(k, v);
    range.surroundContents(mark);
    return mark;
  } catch {
    return null;
  }
}

function enhanceDom(
  body: HTMLElement,
  manualHighlights: PaperHighlight[]
): { highlights: SummaryHighlight[]; headings: SummaryHeading[] } {
  const doc = body.ownerDocument;

  // Wrap tables so wide tables scroll horizontally instead of breaking the page.
  body.querySelectorAll('table').forEach((table) => {
    if (table.parentElement?.classList.contains('table-wrap')) return;
    const wrap = doc.createElement('div');
    wrap.className = 'table-wrap';
    table.parentNode?.insertBefore(wrap, table);
    wrap.appendChild(table);
  });

  // Assign heading anchors.
  const headings: SummaryHeading[] = [];
  body.querySelectorAll('h2, h3').forEach((el, i) => {
    const id = `sec-${i}`;
    el.id = id;
    headings.push({
      id,
      level: el.tagName === 'H2' ? 2 : 3,
      text: (el.textContent || '').replace(/^[0-9]+\s*[·.]?\s*/, '').trim() || (el.textContent || '').trim(),
    });
  });

  // ── Auto-highlight candidate collection ────────────────────────────
  interface Candidate {
    node: Text;
    start: number;
    end: number;
    score: number;
    order: number;
  }
  const selected: Candidate[] = [];
  const blocks = Array.from(body.querySelectorAll('p, li'));
  const leadQuote = body.querySelector(':scope > blockquote');
  let order = 0;

  for (const block of blocks) {
    if (block.closest('li') && block.parentElement?.closest('li')) continue;
    // The opening "一句话结论" callout has its own visual treatment and explicit
    // ==highlights==; auto-marking it again would make the card look noisy.
    if (leadQuote && leadQuote.contains(block)) continue;
    const walker = doc.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const value = node.nodeValue || '';
        if (!value.trim()) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest('mark, code, pre, a, h1, h2, h3, h4, h5, th, .katex')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const candidates: Candidate[] = [];
    let current: Node | null = walker.nextNode();
    while (current) {
      const textNode = current as Text;
      const text = textNode.nodeValue || '';
      const sentenceRe = /[^。！？!?；;\n]+[。！？!?；;]?/g;
      let match: RegExpExecArray | null;
      while ((match = sentenceRe.exec(text))) {
        const raw = match[0];
        let start = match.index + raw.length - raw.trimStart().length;
        let end = match.index + raw.trimEnd().length;
        // Drop punctuation at both ends left over from bold labels or explicit marks.
        while (start < end && /[：:，,、；;]/.test(text.charAt(start))) start += 1;
        while (end > start && /[：:，,、；;]/.test(text.charAt(end - 1))) end -= 1;
        if (end - start < 16) continue;
        const sentence = text.slice(start, end);
        const score = scoreSentence(sentence);
        if (score > 0) {
          candidates.push({ node: textNode, start, end, score, order: order++ });
        }
      }
      current = walker.nextNode();
    }
    // At most two auto highlights per paragraph / list item.
    candidates
      .sort((a, b) => b.score - a.score || a.order - b.order)
      .slice(0, 2)
      .forEach((c) => selected.push(c));
  }

  const top = selected
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, AUTO_LIMIT)
    .sort((a, b) => a.order - b.order);

  let autoCounter = 0;
  for (const c of top) {
    const mark = wrapTextRange(doc, c.node, c.start, c.end, 'key-mark', {
      'data-key-id': `auto-${autoCounter}`,
      'data-kind': 'auto',
    });
    if (mark) autoCounter += 1;
  }

  let explicitCounter = 0;
  body.querySelectorAll('mark.xl-mark').forEach((el) => {
    el.setAttribute('data-key-id', `xl-${explicitCounter}`);
    el.setAttribute('data-kind', 'explicit');
    explicitCounter += 1;
  });

  // ── Manual (user) highlights ────────────────────────────────────────
  for (const h of manualHighlights) {
    const needle = (h.text || '').trim();
    if (needle.length < 2) continue;
    const walker = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const value = node.nodeValue || '';
        if (!value.includes(needle)) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest('.user-mark, h1, h2, h3, h4, code, pre, .katex')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let node = walker.nextNode() as Text | null;
    while (node) {
      const idx = (node.nodeValue || '').indexOf(needle);
      if (idx >= 0) {
        wrapTextRange(doc, node, idx, idx + needle.length, 'user-mark', {
          'data-hl-id': h.id,
        });
        break;
      }
      node = walker.nextNode() as Text | null;
    }
  }

  // ── Collect highlights in DOM order for the key-points rail ─────────
  const highlights: SummaryHighlight[] = [];
  let currentSection = '导读';
  const all = doc.createTreeWalker(body, NodeFilter.SHOW_ELEMENT);
  let el = all.nextNode() as HTMLElement | null;
  while (el) {
    if (el.tagName === 'H2' || el.tagName === 'H3') {
      currentSection = (el.textContent || '').trim() || currentSection;
    }
    if (el.matches('mark.xl-mark, mark.key-mark')) {
      const nestedParent = el.parentElement?.closest('mark.xl-mark, mark.key-mark');
      if (!nestedParent) {
        highlights.push({
          id: el.getAttribute('data-key-id') || `hl-${highlights.length}`,
          text: (el.textContent || '').trim(),
          kind: el.classList.contains('xl-mark') ? 'explicit' : 'auto',
          section: currentSection,
        });
      }
    }
    el = all.nextNode() as HTMLElement | null;
  }

  return { highlights, headings };
}

export function renderSummary(markdown: string, manualHighlights: PaperHighlight[] = []): RenderedSummary {
  const preprocessed = preprocessMarkdown(markdown);
  const rawHtml = marked.parse(preprocessed, { async: false }) as string;
  const clean = DOMPurify.sanitize(rawHtml, {
    ADD_TAGS: ['mark'],
    ADD_ATTR: ['data-key-id', 'data-kind', 'data-hl-id', 'target', 'rel'],
    FORBID_TAGS: ['style', 'iframe', 'form', 'input', 'button', 'object', 'embed', 'link', 'meta'],
  });
  const host = document.createElement('div');
  host.className = 'md-body';
  host.innerHTML = clean;
  const { highlights, headings } = enhanceDom(host, manualHighlights);
  return {
    html: host.innerHTML,
    highlights,
    headings,
    explicitCount: highlights.filter((h) => h.kind === 'explicit').length,
    autoCount: highlights.filter((h) => h.kind === 'auto').length,
  };
}

/** Append annotations & highlights to the original markdown for export. */
export function buildSummaryExport(
  title: string,
  markdown: string,
  annotation: { usefulness: string; focus: string; notes: string },
  highlights: PaperHighlight[]
): string {
  const parts = [markdown.trim()];
  if (annotation.usefulness || annotation.focus || annotation.notes) {
    parts.push('\n\n---\n\n## 附：我的阅读定位\n');
    if (annotation.usefulness) parts.push(`### 这篇论文对我有什么用\n\n${annotation.usefulness}\n`);
    if (annotation.focus) parts.push(`### 重点看什么\n\n${annotation.focus}\n`);
    if (annotation.notes) parts.push(`### 其他笔记\n\n${annotation.notes}\n`);
  }
  if (highlights.length) {
    parts.push('\n\n## 附：我的高亮摘录\n');
    highlights.forEach((h, i) => parts.push(`${i + 1}. ${h.text}\n`));
  }
  return `${parts.join('\n')}\n`;
}
