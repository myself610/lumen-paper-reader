import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  Highlighter,
  PencilLine,
  Sparkles,
  Target,
  UserRound,
} from 'lucide-react';
import type { Paper, PaperHighlight } from '../types';
import type { RenderedSummary } from '../lib/markdown';
import { copyText, countReadingTime } from '../lib/format';

interface Props {
  paper: Paper;
  markdown: string;
  loading: boolean;
  rendered: RenderedSummary | null;
  showKeyMarks: boolean;
  onAddHighlight: (highlight: PaperHighlight) => void;
  onRemoveHighlight: (id: string) => void;
  onGoNotes: () => void;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
}

interface SelPop {
  x: number;
  y: number;
  text: string;
  removeId?: string;
  insideExisting: boolean;
}

export default function SummaryView({
  paper,
  markdown,
  loading,
  rendered,
  showKeyMarks,
  onAddHighlight,
  onRemoveHighlight,
  onGoNotes,
  onToast,
}: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const mdRef = useRef<HTMLDivElement | null>(null);
  const [selPop, setSelPop] = useState<SelPop | null>(null);
  const [copied, setCopied] = useState(false);
  const [pulseId, setPulseId] = useState<string | null>(null);

  // Load the cached scroll position when switching papers.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const top = Number(paper.progress?.summaryScroll) || 0;
    el.scrollTop = top;
    setSelPop(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paper.id]);

  // Dismiss the selection popover when clicking elsewhere.
  useEffect(() => {
    if (!selPop) return;
    const onDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('.sel-pop')) return;
      setSelPop(null);
    };
    document.addEventListener('mousedown', onDown, true);
    return () => document.removeEventListener('mousedown', onDown, true);
  }, [selPop]);

  const evaluateSelection = () => {
    window.setTimeout(() => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !mdRef.current) {
        setSelPop(null);
        return;
      }
      const anchor = sel.anchorNode;
      if (!anchor || !mdRef.current.contains(anchor)) {
        setSelPop(null);
        return;
      }
      const raw = sel.toString();
      const text = raw.replace(/\s+/g, ' ').trim();
      if (text.length < 2) {
        setSelPop(null);
        return;
      }
      if (text.length > 320) {
        setSelPop(null);
        onToast('所选内容过长，请控制在 320 字以内再高亮', 'info');
        return;
      }
      // Ignore selections inside code blocks or formulas.
      const anchorEl = anchor.nodeType === Node.ELEMENT_NODE ? (anchor as HTMLElement) : anchor.parentElement;
      if (anchorEl?.closest('pre, code, .katex')) {
        setSelPop(null);
        return;
      }
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        setSelPop(null);
        return;
      }
      const existing = anchorEl?.closest('.user-mark') as HTMLElement | null;
      const removeId = existing?.getAttribute('data-hl-id') || undefined;
      const x = Math.min(Math.max(rect.left + rect.width / 2, 120), window.innerWidth - 120);
      const top = rect.bottom + 12 + 44 < window.innerHeight ? rect.bottom + 10 : rect.top - 48;
      setCopied(false);
      setSelPop({ x, y: Math.max(8, top), text, removeId, insideExisting: !!existing });
    }, 8);
  };

  const handleAdd = () => {
    if (!selPop) return;
    if (selPop.removeId) {
      onRemoveHighlight(selPop.removeId);
      onToast('已取消这处高亮', 'info');
    } else {
      onAddHighlight({
        id: `h_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
        text: selPop.text,
        createdAt: new Date().toISOString(),
      });
      onToast('已高亮并保存到「我的批注」', 'success');
    }
    window.getSelection()?.removeAllRanges();
    setSelPop(null);
  };

  const handleCopy = async () => {
    if (!selPop) return;
    const ok = await copyText(selPop.text);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => {
        setCopied(false);
        setSelPop(null);
      }, 700);
    } else {
      onToast('复制失败，请重试', 'error');
    }
  };

  const jumpToHighlight = (id: string) => {
    const root = mdRef.current;
    if (!root) return;
    const el = root.querySelector(`mark[data-key-id="${id}"]`) as HTMLElement | null;
    const target = el || (root.querySelector(`mark[data-hl-id="${id}"]`) as HTMLElement | null);
    if (!target) {
      onToast('该重点在当前报告中未找到', 'info');
      return;
    }
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.classList.remove('flash');
    // Force a reflow so the animation can restart for repeated clicks.
    void target.offsetWidth;
    target.classList.add('flash');
    setPulseId(id);
    window.setTimeout(() => {
      target.classList.remove('flash');
      setPulseId((prev) => (prev === id ? null : prev));
    }, 1600);
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (selPop) setSelPop(null);
    const top = (e.currentTarget as HTMLDivElement).scrollTop;
    (e.currentTarget as HTMLDivElement).dataset.scrollTop = String(top);
  };

  const persistScroll = () => {
    const el = scrollRef.current;
    if (!el || !paper.id) return;
    const top = Math.round(el.scrollTop);
    if (Math.abs(top - (Number(paper.progress?.summaryScroll) || 0)) > 40) {
      window.lumen.library
        .updatePaper(paper.id, { progress: { ...paper.progress, summaryScroll: top } })
        .catch(() => undefined);
    }
  };

  const { minutes } = countReadingTime(markdown);
  const autoCount = rendered?.autoCount ?? 0;
  const explicitCount = rendered?.explicitCount ?? 0;
  const manualCount = paper.highlights.length;
  const highlights = rendered?.highlights ?? [];
  const annotation = paper.annotation;

  return (
    <div
      className="summary-scroll"
      ref={scrollRef}
      onMouseUp={evaluateSelection}
      onScroll={handleScroll}
      onMouseDown={(e) => {
        if (!(e.target as HTMLElement).closest('.sel-pop')) setSelPop(null);
      }}
    >
      <div className="summary-grid">
        <article className="paper-sheet" aria-label="AI 精读总结">
          <div className="sheet-top">
            <div className="sheet-kicker">
              <span className="kicker-icon">
                <Sparkles size={13} />
              </span>
              AI 精读报告
            </div>
            <div className="sheet-stats">
              <span>
                约 <b>{minutes}</b> 分钟
              </span>
              <span>·</span>
              <span>
                <b>{highlights.length + manualCount}</b> 处重点
              </span>
            </div>
          </div>

          {loading ? (
            <div className="summary-skeleton" aria-label="正在加载精读总结">
              <div className="sk sk-title" />
              <div className="sk sk-line w90" />
              <div className="sk sk-line w76" />
              <div className="sk sk-block" />
              <div className="sk sk-line w64" />
              <div className="sk sk-line w92" />
              <div className="sk sk-line w80" />
              <div className="sk sk-block short" />
            </div>
          ) : (
            <div
              ref={mdRef}
              className={`md-body${showKeyMarks ? '' : ' hide-key-marks'}${
                pulseId ? '' : ''
              }`}
              onMouseUp={evaluateSelection}
              dangerouslySetInnerHTML={{ __html: rendered?.html || '<p>这篇论文还没有精读总结。</p>' }}
            />
          )}
        </article>

        <aside className="summary-rail" aria-label="阅读定位与重点速览">
          <section className="rail-card">
            <div className="rail-head">
              <span className="rail-icon blue">
                <UserRound size={14} />
              </span>
              <span className="rail-title">阅读定位</span>
              <button className="rail-edit" onClick={onGoNotes} title="编辑我的批注">
                编辑
              </button>
            </div>
            <div className="rail-block">
              <div className="rail-block-label">
                <Target size={11} /> 这篇对我有什么用
              </div>
              <div className={`rail-block-text${annotation.usefulness.trim() ? '' : ' empty'}`}>
                {annotation.usefulness.trim() || '还没有写。先想清楚这篇论文和你的课题有什么关系。'}
              </div>
            </div>
            <div className="rail-block">
              <div className="rail-block-label">
                <Eye size={11} /> 重点看什么
              </div>
              <div className={`rail-block-text${annotation.focus.trim() ? '' : ' empty'}`}>
                {annotation.focus.trim() || '记下值得精读的章节、图表或参数，下次直接看这里。'}
              </div>
            </div>
            <div className="rail-foot">
              <span>
                自动识别 <b>{autoCount}</b> 处 · 强调 <b>{explicitCount}</b> 处
              </span>
              <span>
                手动 <b>{manualCount}</b>
              </span>
            </div>
          </section>

          <section className="rail-card">
            <div className="rail-head">
              <span className="rail-icon amber">
                <Highlighter size={14} />
              </span>
              <span className="rail-title">重点速览</span>
              <span className="count-badge rail-count">{highlights.length}</span>
            </div>
            {highlights.length === 0 ? (
              <div className="rail-empty">这篇总结里还没有可定位的重点。</div>
            ) : (
              <div className="hl-list">
                {highlights.map((h, i) => (
                  <button
                    key={h.id}
                    className={`hl-item${h.kind === 'explicit' ? ' explicit' : ''}`}
                    onClick={() => jumpToHighlight(h.id)}
                    title="点击定位到原文位置"
                  >
                    <span className="hl-num">{String(i + 1).padStart(2, '0')}</span>
                    <span className="hl-copy">
                      <span className="hl-sec">{h.section}</span>
                      <span className="hl-text">{h.text}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
            <div className="rail-tip">
              <PencilLine size={12} /> 在正文中划选任意文字，可手动高亮或取消。
            </div>
          </section>
        </aside>
      </div>

      {selPop && (
        <div
          className="sel-pop"
          style={{ left: selPop.x, top: selPop.y }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <button className="hl-btn" onClick={handleAdd}>
            {selPop.insideExisting ? (
              <>
                <Highlighter size={14} />
                取消高亮
              </>
            ) : (
              <>
                <Highlighter size={14} />
                高亮
              </>
            )}
          </button>
          <span className="pop-sep" />
          <button onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? '已复制' : '复制'}
          </button>
        </div>
      )}
    </div>
  );
}
