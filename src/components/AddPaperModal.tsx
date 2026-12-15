import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  FileDown,
  FileText,
  FolderPlus,
  LoaderCircle,
  Plus,
  X,
} from 'lucide-react';
import type { Category, LibraryData, Paper } from '../types';
import { CATEGORY_COLORS, classNames, cleanIpcError, formatBytes } from '../lib/format';

interface Props {
  library: LibraryData;
  preset?: { mdPath?: string; pdfPath?: string };
  defaultCategoryId?: string;
  onClose: () => void;
  onImported: (paper: Paper) => void;
  onCategoryCreated: (category: Category) => void;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
}

function baseName(p: string): string {
  const parts = p.split(/[\\/]/);
  return parts[parts.length - 1] || p;
}

function isMd(p: string): boolean {
  return /\.(md|markdown)$/i.test(p);
}

function isPdf(p: string): boolean {
  return /\.pdf$/i.test(p);
}

export default function AddPaperModal({
  library,
  preset,
  defaultCategoryId,
  onClose,
  onImported,
  onCategoryCreated,
  onToast,
}: Props) {
  const initialCategory = useMemo(() => {
    if (defaultCategoryId && library.categories.some((c) => c.id === defaultCategoryId)) {
      return defaultCategoryId;
    }
    const firstReal = library.categories.find((c) => c.id !== 'inbox');
    return firstReal?.id || library.categories[0]?.id || '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [categoryId, setCategoryId] = useState(initialCategory);
  const [mdPath, setMdPath] = useState(preset?.mdPath && isMd(preset.mdPath) ? preset.mdPath : '');
  const [pdfPath, setPdfPath] = useState(preset?.pdfPath && isPdf(preset.pdfPath) ? preset.pdfPath : '');
  const [title, setTitle] = useState('');
  const [authors, setAuthors] = useState('');
  const [venue, setVenue] = useState('');
  const [year, setYear] = useState('');
  const [tags, setTags] = useState(preset?.mdPath || preset?.pdfPath ? '' : '');
  const [dragKind, setDragKind] = useState<'md' | 'pdf' | null>(null);
  const [inlineCat, setInlineCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState(CATEGORY_COLORS[library.categories.length % 6]);
  const [creatingCat, setCreatingCat] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const pick = async (kind: 'md' | 'pdf') => {
    const p = await window.lumen.files.pickFile(kind);
    if (!p) return;
    if (kind === 'md') {
      if (!isMd(p)) {
        setError('精读总结需要是 Markdown（.md）文件。');
        return;
      }
      setMdPath(p);
    } else {
      if (!isPdf(p)) {
        setError('论文原文需要是 PDF（.pdf）文件。');
        return;
      }
      setPdfPath(p);
    }
    setError(null);
  };

  const acceptFiles = (files: File[], preferred?: 'md' | 'pdf') => {
    const paths = files
      .map((f) => window.lumen.files.getPathForFile(f))
      .filter((p): p is string => !!p);
    if (!paths.length) {
      setError('没有读取到文件路径，请点击文件槽手动选择。');
      return;
    }
    const md = paths.find(isMd);
    const pdf = paths.find(isPdf);
    let used = false;
    if (preferred === 'md' && md) {
      setMdPath(md);
      used = true;
      if (pdf) setPdfPath(pdf);
    } else if (preferred === 'pdf' && pdf) {
      setPdfPath(pdf);
      used = true;
      if (md) setMdPath(md);
    } else {
      if (md) {
        setMdPath(md);
        used = true;
      }
      if (pdf) {
        setPdfPath(pdf);
        used = true;
      }
      if (!used && pdf === undefined && md === undefined) {
        // e.g. dropping a pdf on the md slot still fills the right one
        if (paths.some(isPdf)) {
          setPdfPath(paths.find(isPdf)!);
          used = true;
        } else if (paths.some(isMd)) {
          setMdPath(paths.find(isMd)!);
          used = true;
        }
      }
    }
    if (!used) {
      setError('只能放入 .md 精读总结和 .pdf 论文原文。');
      return;
    }
    setError(null);
  };

  const handleCreateCategory = async () => {
    const name = newCatName.trim();
    if (!name) {
      setError('请输入新分组名称。');
      return;
    }
    setCreatingCat(true);
    try {
      const cat = await window.lumen.library.createCategory({ name, color: newCatColor });
      onCategoryCreated(cat);
      setCategoryId(cat.id);
      setInlineCat(false);
      setNewCatName('');
      setError(null);
    } catch (e) {
      setError(cleanIpcError(e));
    } finally {
      setCreatingCat(false);
    }
  };

  const handleSubmit = async () => {
    if (!mdPath || !pdfPath) {
      setError('请把 AI 精读总结（.md）和论文原文（.pdf）都放进来。');
      return;
    }
    if (!categoryId) {
      setError('请选择分组，或先新建一个分组。');
      return;
    }
    setImporting(true);
    setError(null);
    try {
      const tagList = tags
        .split(/[,，;；\n]/)
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 8);
      const paper = await window.lumen.library.importPaper({
        categoryId,
        title: title.trim(),
        authors: authors.trim(),
        venue: venue.trim(),
        year: year.trim(),
        tags: tagList,
        mdPath,
        pdfPath,
      });
      onImported(paper);
    } catch (e) {
      setError(cleanIpcError(e));
    } finally {
      setImporting(false);
    }
  };

  const renderSlot = (kind: 'md' | 'pdf', path: string, setPath: (v: string) => void) => {
    const filled = !!path;
    const isMdSlot = kind === 'md';
    const Icon = isMdSlot ? FileText : FileDown;
    return (
      <div
        className={classNames(
          'drop-slot',
          isMdSlot ? 'md-slot' : 'pdf-slot',
          filled && 'filled',
          dragKind === kind && 'dragging'
        )}
        role="button"
        tabIndex={0}
        onClick={() => pick(kind)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            pick(kind);
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragKind(kind);
        }}
        onDragLeave={(e) => {
          e.stopPropagation();
          setDragKind((prev) => (prev === kind ? null : prev));
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (e.dataTransfer?.files?.length) {
            acceptFiles(Array.from(e.dataTransfer.files), kind);
          } else {
            const p = e.dataTransfer?.getData?.('text/plain') || '';
            if (p && (isMdSlot ? isMd(p) : isPdf(p))) {
              setPath(p);
              setError(null);
            }
          }
          setDragKind(null);
        }}
      >
        <span className="drop-icon">
          <Icon size={19} />
        </span>
        <span className="drop-text">
          <span className="drop-title">
            {isMdSlot ? 'AI 精读总结' : '论文原文'}
            <span className="drop-req">必需</span>
          </span>
          {filled ? (
            <span className="drop-filename" title={path}>
              {baseName(path)}
            </span>
          ) : (
            <span className="drop-hint">
              {isMdSlot ? '点击选择或拖入 .md 文件' : '点击选择或拖入 .pdf 文件'}
            </span>
          )}
        </span>
        {filled && (
          <>
            <span className="drop-check">
              <Check size={13} strokeWidth={2.6} />
            </span>
            <button
              className="drop-clear"
              title="移除这个文件"
              onClick={(e) => {
                e.stopPropagation();
                setPath('');
              }}
            >
              <X size={13} />
            </button>
          </>
        )}
      </div>
    );
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        acceptFiles(Array.from(e.dataTransfer?.files || []));
      }}
    >
      <div
        className="modal-panel"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="添加论文"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div className="modal-head-icon">
            <Plus size={20} strokeWidth={2.2} />
          </div>
          <div className="modal-head-text">
            <h2 className="modal-title">添加论文</h2>
            <p className="modal-sub">把 AI 精读总结（Markdown）和论文原文（PDF）成对放进资料库，再归入合适的分组。</p>
          </div>
          <button className="modal-close" onClick={onClose} title="关闭">
            <X size={17} />
          </button>
        </div>

        <div className="modal-body">
          <div className="add-section-label" style={{ marginTop: 2 }}>
            配对文件
          </div>
          <div className="drop-grid">
            {renderSlot('md', mdPath, setMdPath)}
            {renderSlot('pdf', pdfPath, setPdfPath)}
          </div>

          <div className="add-section-label">论文信息</div>
          <div className="form-grid">
            <div className="span-2">
              <label className="field-label" htmlFor="add-title">
                标题 <span className="opt">选填</span>
              </label>
              <input
                id="add-title"
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="留空则自动读取 Markdown 的一级标题"
                spellCheck={false}
              />
            </div>

            <div>
              <label className="field-label">分组</label>
              <div className="cat-select-row">
                <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="选择分组">
                  {library.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}（{library.papers.filter((p) => p.categoryId === c.id).length}）
                    </option>
                  ))}
                </select>
                <button
                  className={classNames('soft-btn', inlineCat && 'active')}
                  style={{ height: 38, flex: '0 0 auto' }}
                  onClick={() => setInlineCat((v) => !v)}
                  title="新建分组"
                >
                  <FolderPlus size={14} />
                  新建
                </button>
              </div>
            </div>

            <div>
              <label className="field-label" htmlFor="add-tags">
                标签 <span className="opt">选填，用逗号分隔</span>
              </label>
              <input
                id="add-tags"
                className="input"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="例如：MLIP, 水系电解质, 方法参考"
                spellCheck={false}
              />
            </div>

            {inlineCat && (
              <div className="span-2">
                <div className="inline-create-cat">
                  <input
                    className="input"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="新分组名称，如：电解液模拟"
                    maxLength={24}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreateCategory();
                      }
                    }}
                  />
                  <div className="palette-row" style={{ marginTop: 0, flexWrap: 'nowrap', gap: 5 }}>
                    {CATEGORY_COLORS.slice(0, 6).map((c) => (
                      <button
                        key={c}
                        className={classNames('palette-swatch', newCatColor === c && 'active')}
                        style={{ background: c, width: 22, height: 22 }}
                        onClick={() => setNewCatColor(c)}
                        title="选择分组颜色"
                      />
                    ))}
                  </div>
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={creatingCat || !newCatName.trim()}
                    onClick={handleCreateCategory}
                  >
                    {creatingCat ? <LoaderCircle size={13} className="pdf-spin" /> : '创建'}
                  </button>
                </div>
              </div>
            )}

            <div className="span-2">
              <div className="form-grid three">
                <div>
                  <label className="field-label" htmlFor="add-authors">
                    作者 <span className="opt">选填</span>
                  </label>
                  <input
                    id="add-authors"
                    className="input"
                    value={authors}
                    onChange={(e) => setAuthors(e.target.value)}
                    placeholder="Wei Zhang, Hannah Park…"
                    spellCheck={false}
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="add-venue">
                    期刊 / 来源 <span className="opt">选填</span>
                  </label>
                  <input
                    id="add-venue"
                    className="input"
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    placeholder="期刊名或预印本平台"
                    spellCheck={false}
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="add-year">
                    年份 <span className="opt">选填</span>
                  </label>
                  <input
                    id="add-year"
                    className="input"
                    value={year}
                    onChange={(e) => setYear(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
                    placeholder="2026"
                    inputMode="numeric"
                  />
                </div>
              </div>
            </div>
          </div>

          {error && (
            <div className="form-error" role="alert">
              <AlertCircle size={15} style={{ flex: '0 0 auto', marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="modal-foot">
          <div className="modal-foot-note">
            <FileText size={13} />
            文件会复制到本地资料库，不会修改或移动原文件
          </div>
          <div className="modal-foot-actions">
            <button className="btn btn-ghost" onClick={onClose} disabled={importing}>
              取消
            </button>
            <button
              className="btn btn-primary"
              onClick={handleSubmit}
              disabled={importing || !mdPath || !pdfPath || !categoryId}
              title={!mdPath || !pdfPath ? '请先放入精读总结和论文原文' : '添加到资料库'}
            >
              {importing ? <LoaderCircle size={15} className="pdf-spin" /> : <Plus size={15} />}
              {importing ? '正在添加…' : '添加到资料库'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
