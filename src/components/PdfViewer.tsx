import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  LoaderCircle,
  Maximize2,
  PanelLeft,
  PanelLeftClose,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Paper, PaperProgress } from '../types';
import { openPdfDocument, pdfjsLib } from '../lib/pdf';
import { copyText, classNames } from '../lib/format';

interface Props {
  paper: Paper;
  onProgress: (progress: Partial<PaperProgress>) => void;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
}

interface SelPopup {
  x: number;
  y: number;
  text: string;
}

const ZOOM_MIN = 0.55;
const ZOOM_MAX = 2.6;

export default function PdfViewer({ paper, onProgress, onToast }: Props) {
  const [doc, setDoc] = useState<any>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(paper.progress?.pdfZoom || 1);
  const [fitScale, setFitScale] = useState(1.12);
  const [baseSize, setBaseSize] = useState<{ w: number; h: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [showThumbs, setShowThumbs] = useState(true);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [selPopup, setSelPopup] = useState<SelPopup | null>(null);
  const [copied, setCopied] = useState(false);
  const [loadNonce, setLoadNonce] = useState(0);

  const mainRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const renderTaskRef = useRef<any>(null);
  const progressRef = useRef(onProgress);
  progressRef.current = onProgress;

  /* ── Load document ─────────────────────────────────────────────── */
  useEffect(() => {
    let cancelled = false;
    let localDoc: any = null;
    setLoading(true);
    setError(null);
    setDoc(null);
    setBaseSize(null);
    setThumbs([]);
    setNumPages(0);
    setSelPopup(null);
    setRenderError(null);

    (async () => {
      try {
        const d = await openPdfDocument(paper.id);
        if (cancelled) {
          d.destroy();
          return;
        }
        localDoc = d;
        const first = await d.getPage(1);
        const vp = first.getViewport({ scale: 1 });
        if (cancelled) return;
        const initialPage = Math.min(Math.max(1, Number(paper.progress?.pdfPage) || 1), d.numPages);
        setBaseSize({ w: vp.width, h: vp.height });
        setNumPages(d.numPages);
        setPageNum(initialPage);
        setPageInput(String(initialPage));
        setThumbs(new Array(d.numPages).fill(''));
        setLoading(false);
        setDoc(d);
        progressRef.current({ pdfPage: initialPage, pdfPageCount: d.numPages });

        // Render thumbnails lazily in the background.
        for (let p = 1; p <= d.numPages; p += 1) {
          if (cancelled) return;
          try {
            // eslint-disable-next-line no-await-in-loop
            const page = await d.getPage(p);
            const base = page.getViewport({ scale: 1 });
            const tvp = page.getViewport({ scale: 128 / base.width });
            const c = document.createElement('canvas');
            c.width = Math.round(tvp.width);
            c.height = Math.round(tvp.height);
            const ctx = c.getContext('2d');
            if (!ctx) continue;
            // eslint-disable-next-line no-await-in-loop
            await page.render({ canvasContext: ctx, viewport: tvp }).promise;
            const url = c.toDataURL('image/jpeg', 0.8);
            if (cancelled) return;
            setThumbs((prev) => {
              const next = prev.slice();
              next[p - 1] = url;
              return next;
            });
          } catch {
            /* skip a failed thumbnail */
          }
        }
      } catch (e: any) {
        if (cancelled) return;
        const msg = String(e?.message || e || '');
        setLoading(false);
        if (/password/i.test(msg)) setError('这份 PDF 受密码保护，暂时无法在 Lumen 中打开。');
        else setError('PDF 原文加载失败，文件可能已损坏或格式不受支持。');
      }
    })();

    return () => {
      cancelled = true;
      try {
        renderTaskRef.current?.cancel?.();
      } catch {
        /* ignore */
      }
      try {
        localDoc?.destroy?.();
      } catch {
        /* ignore */
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paper.id, loadNonce]);

  /* ── Observe the viewer width to compute fit-to-width scale ────── */
  useEffect(() => {
    const el = mainRef.current;
    if (!el || !baseSize) return;
    const update = () => {
      const w = el.clientWidth;
      if (!w) return;
      const next = Math.min(2.2, Math.max(0.45, (w - 62) / baseSize.w));
      setFitScale(next);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [baseSize, doc]);

  /* ── Render the current page + selectable text layer ───────────── */
  useEffect(() => {
    if (!doc || !baseSize) return;
    let cancelled = false;
    const scale = fitScale * zoom;

    (async () => {
      try {
        setRendering(true);
        setRenderError(null);
        try {
          renderTaskRef.current?.cancel?.();
        } catch {
          /* ignore */
        }
        const page = await doc.getPage(pageNum);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const task = page.render({
          canvasContext: ctx,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        renderTaskRef.current = task;
        await task.promise;
        ctx.restore();
        renderTaskRef.current = null;
        if (cancelled) return;

        const layer = textLayerRef.current;
        if (layer) {
          layer.innerHTML = '';
          layer.style.setProperty('--scale-factor', String(scale));
          const textContent = await page.getTextContent();
          if (!cancelled) {
            const tl = new (pdfjsLib as any).TextLayer({
              textContentSource: textContent,
              container: layer,
              viewport,
            });
            await tl.render();
          }
        }
        if (!cancelled) setRendering(false);
      } catch (e: any) {
        if (cancelled || e?.name === 'RenderingCancelledException') return;
        setRendering(false);
        setRenderError('这一页渲染失败，请切换页面或重新打开论文。');
      }
    })();

    return () => {
      cancelled = true;
      try {
        renderTaskRef.current?.cancel?.();
      } catch {
        /* ignore */
      }
    };
  }, [doc, pageNum, fitScale, zoom, baseSize]);

  /* ── Close selection popup on outside click / scroll ───────────── */
  useEffect(() => {
    if (!selPopup) return;
    const onDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('.sel-pop')) return;
      setSelPopup(null);
    };
    const onScroll = () => setSelPopup(null);
    document.addEventListener('mousedown', onDown, true);
    mainRef.current?.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      mainRef.current?.removeEventListener('scroll', onScroll);
    };
  }, [selPopup]);

  const goToPage = useCallback(
    (n: number) => {
      if (!doc) return;
      const next = Math.min(Math.max(1, Math.round(n)), numPages);
      setPageNum(next);
      setPageInput(String(next));
      setSelPopup(null);
      progressRef.current({ pdfPage: next, pdfPageCount: numPages });
      mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    },
    [doc, numPages]
  );

  const commitPageInput = () => {
    const n = parseInt(pageInput, 10);
    if (Number.isFinite(n)) goToPage(n);
    else setPageInput(String(pageNum));
  };

  const changeZoom = (next: number) => {
    const clamped = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(next * 100) / 100));
    setZoom(clamped);
    setSelPopup(null);
    progressRef.current({ pdfZoom: clamped });
  };

  const handleMouseUp = () => {
    window.setTimeout(() => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setSelPopup(null);
        return;
      }
      const text = sel.toString().replace(/\s+/g, ' ').trim();
      if (text.length < 2) {
        setSelPopup(null);
        return;
      }
      const anchor = sel.anchorNode;
      if (!anchor || !textLayerRef.current?.contains(anchor)) return;
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) return;
      const x = Math.min(Math.max(rect.left + rect.width / 2, 110), window.innerWidth - 110);
      const top = rect.bottom + 12 + 44 < window.innerHeight ? rect.bottom + 10 : rect.top - 48;
      setSelPopup({ x, y: Math.min(Math.max(8, top), window.innerHeight - 52), text });
    }, 10);
  };

  const handleCopySelection = async () => {
    if (!selPopup) return;
    const ok = await copyText(selPopup.text);
    if (ok) {
      setCopied(true);
      onToast('已复制所选原文', 'success');
      window.setTimeout(() => {
        setCopied(false);
        setSelPopup(null);
      }, 650);
    } else {
      onToast('复制失败，请重试', 'error');
    }
  };

  const displayScale = fitScale * zoom;
  const pageW = baseSize ? Math.round(baseSize.w * displayScale) : 0;
  const pageH = baseSize ? Math.round(baseSize.h * displayScale) : 0;

  if (loading) {
    return (
      <div className="pdf-view">
        <div className="pdf-state">
          <div className="state-icon">
            <LoaderCircle size={22} className="pdf-spin" />
          </div>
          <b>正在打开论文原文</b>
          <span>读取 PDF 页面与可选择的文字层…</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="pdf-view">
        <div className="pdf-state error">
          <div className="state-icon">
            <AlertCircle size={22} />
          </div>
          <b>无法打开 PDF 原文</b>
          <span>{error}</span>
          <button className="btn btn-secondary btn-sm" onClick={() => setLoadNonce((n) => n + 1)}>
            重新加载
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pdf-view">
      <div className="pdf-toolbar">
        <div className="pdf-tb-group">
          <button
            className={classNames('pdf-tool-btn', showThumbs && 'on')}
            title={showThumbs ? '收起页面缩略图' : '展开页面缩略图'}
            onClick={() => setShowThumbs((v) => !v)}
          >
            {showThumbs ? <PanelLeftClose size={16} /> : <PanelLeft size={16} />}
          </button>
          <div className="pdf-tb-sep" />
          <button
            className="pdf-tool-btn"
            title="上一页"
            disabled={pageNum <= 1}
            onClick={() => goToPage(pageNum - 1)}
          >
            <ChevronLeft size={17} />
          </button>
          <div className="page-pill">
            <input
              aria-label="页码"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
              onBlur={commitPageInput}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitPageInput();
                  (e.target as HTMLInputElement).blur();
                }
              }}
            />
            <span>/ {numPages}</span>
          </div>
          <button
            className="pdf-tool-btn"
            title="下一页"
            disabled={pageNum >= numPages}
            onClick={() => goToPage(pageNum + 1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>

        <div className="pdf-doc-chip">
          <FileText size={14} />
          <span>{paper.files.pdf.name}</span>
        </div>

        <div className="pdf-tb-group">
          <button
            className="pdf-tool-btn"
            title="缩小"
            disabled={zoom <= ZOOM_MIN + 0.001}
            onClick={() => changeZoom(zoom - 0.12)}
          >
            <ZoomOut size={16} />
          </button>
          <span className="zoom-label">{Math.round(displayScale * 100)}%</span>
          <button
            className="pdf-tool-btn"
            title="放大"
            disabled={zoom >= ZOOM_MAX - 0.001}
            onClick={() => changeZoom(zoom + 0.12)}
          >
            <ZoomIn size={16} />
          </button>
          <button
            className={classNames('pdf-tool-btn', Math.abs(zoom - 1) < 0.01 && 'on')}
            title="适合宽度"
            onClick={() => changeZoom(1)}
          >
            <Maximize2 size={15} />
          </button>
        </div>
      </div>

      <div className="pdf-body">
        {showThumbs && (
          <div className="pdf-thumbs">
            {Array.from({ length: numPages }).map((_, i) => (
              <button
                key={i}
                className={classNames('pdf-thumb', pageNum === i + 1 && 'active')}
                onClick={() => goToPage(i + 1)}
                title={`第 ${i + 1} 页`}
              >
                {thumbs[i] ? (
                  <img src={thumbs[i]} alt={`第 ${i + 1} 页缩略图`} draggable={false} />
                ) : (
                  <div className="pdf-thumb-placeholder" />
                )}
                <span>{i + 1}</span>
              </button>
            ))}
          </div>
        )}

        <div
          className="pdf-main"
          ref={mainRef}
          onMouseUp={handleMouseUp}
          onClick={(e) => {
            const sel = window.getSelection();
            if ((!sel || sel.isCollapsed) && !(e.target as HTMLElement).closest('.sel-pop')) {
              setSelPopup(null);
            }
          }}
        >
          <div className="pdf-canvas-host">
            <div className="pdf-page-wrap" style={{ width: pageW, height: pageH }}>
              <canvas ref={canvasRef} />
              <div className="textLayer" ref={textLayerRef} />
              {rendering && (
                <div className="pdf-page-loading">
                  <LoaderCircle size={24} className="pdf-spin" />
                </div>
              )}
              {renderError && (
                <div className="pdf-page-loading" style={{ pointerEvents: 'auto' }}>
                  <span style={{ color: '#b3403c', fontSize: 12.5 }}>{renderError}</span>
                </div>
              )}
            </div>
          </div>
          <div className="pdf-hint">划选文字可直接复制 · 使用顶部按钮缩放与翻页</div>
        </div>
      </div>

      {selPopup && (
        <div
          className="sel-pop"
          style={{ left: selPopup.x, top: selPopup.y }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <button className="hl-btn" onClick={handleCopySelection}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? '已复制' : '复制原文'}
          </button>
        </div>
      )}
    </div>
  );
}
