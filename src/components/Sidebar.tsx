import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Clock,
  FileDown,
  FileText,
  FolderOpen,
  FolderPlus,
  Library,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { Category, LibraryData, LibraryFilter, Paper, TabKey } from '../types';
import { classNames, cleanIpcError, formatRelativeTime } from '../lib/format';
import BrandMark from './BrandMark';

interface Props {
  library: LibraryData;
  view: 'home' | 'paper';
  activePaperId: string | null;
  activeTab: TabKey;
  filter: LibraryFilter;
  onSelectPaper: (paperId: string, tab: TabKey) => void;
  onGoHome: (filter: LibraryFilter) => void;
  onAddPaper: (categoryId?: string) => void;
  onOpenAddModalForCategory: (categoryId: string) => void;
  onCreateCategory: () => void;
  onRenameCategory: (category: Category) => void;
  onDeleteCategory: (category: Category) => void;
  onManageStorage: () => void;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
}

interface PaperItemProps {
  paper: Paper;
  categoryColor: string;
  activePaperId: string | null;
  activeTab: TabKey;
  onSelectPaper: (paperId: string, tab: TabKey) => void;
  onRevealFile: (paperId: string, kind: 'summary' | 'pdf') => void;
  onFileMenu: (e: React.MouseEvent, paper: Paper, kind: 'summary' | 'pdf') => void;
}

function PaperItem({
  paper,
  categoryColor,
  activePaperId,
  activeTab,
  onSelectPaper,
  onRevealFile,
  onFileMenu,
}: PaperItemProps) {
  const isActive = paper.id === activePaperId;
  return (
    <div className={classNames('paper-row', isActive && 'active')}>
      <div
        className="paper-row-main"
        role="button"
        tabIndex={0}
        title={paper.title}
        onClick={() => onSelectPaper(paper.id, isActive ? activeTab : 'summary')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectPaper(paper.id, isActive ? activeTab : 'summary');
          }
        }}
      >
        <span className={`paper-status-dot ${paper.status}`} style={paper.status === 'unread' ? { background: categoryColor } : undefined} />
        <span className="paper-row-title">{paper.title}</span>
        {paper.starred && <Star size={12} className="paper-row-star" fill="currentColor" />}
      </div>

      {isActive ? (
        <div className="paper-files">
          <div
            className={classNames('file-row summary', activeTab === 'summary' && 'active')}
            role="button"
            tabIndex={0}
            title="点击打开精读总结 · 右键可打开所在文件夹"
            onClick={() => onSelectPaper(paper.id, 'summary')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectPaper(paper.id, 'summary');
              }
            }}
            onContextMenu={(e) => onFileMenu(e, paper, 'summary')}
          >
            <FileText size={14} />
            <span className="file-label">精读总结</span>
            <span className="ext-pill">MD</span>
            <button
              className="file-folder-btn"
              title="打开精读总结所在文件夹"
              aria-label="打开精读总结所在文件夹"
              onClick={(e) => {
                e.stopPropagation();
                onRevealFile(paper.id, 'summary');
              }}
              onKeyDown={(e) => e.stopPropagation()}
            >
              <FolderOpen size={13} />
            </button>
          </div>
          <div
            className={classNames('file-row pdf', activeTab === 'pdf' && 'active')}
            role="button"
            tabIndex={0}
            title="点击打开论文原文 · 右键可打开所在文件夹"
            onClick={() => onSelectPaper(paper.id, 'pdf')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectPaper(paper.id, 'pdf');
              }
            }}
            onContextMenu={(e) => onFileMenu(e, paper, 'pdf')}
          >
            <FileDown size={14} />
            <span className="file-label">论文原文</span>
            <span className="ext-pill">PDF</span>
            <button
              className="file-folder-btn"
              title="打开论文原文所在文件夹"
              aria-label="打开论文原文所在文件夹"
              onClick={(e) => {
                e.stopPropagation();
                onRevealFile(paper.id, 'pdf');
              }}
              onKeyDown={(e) => e.stopPropagation()}
            >
              <FolderOpen size={13} />
            </button>
          </div>
        </div>
      ) : (
        <div className="paper-pair-line">
          <span className="mini-tag md">MD</span>
          <span>总结</span>
          <span className="mini-tag pdf">PDF</span>
          <span>原文</span>
        </div>
      )}
    </div>
  );
}

export default function Sidebar({
  library,
  view,
  activePaperId,
  activeTab,
  filter,
  onSelectPaper,
  onGoHome,
  onAddPaper,
  onOpenAddModalForCategory,
  onCreateCategory,
  onRenameCategory,
  onDeleteCategory,
  onManageStorage,
  onToast,
}: Props) {
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<{ catId: string; x: number; y: number } | null>(null);
  const [fileMenu, setFileMenu] = useState<{
    x: number;
    y: number;
    paperId: string;
    kind: 'summary' | 'pdf';
    label: string;
  } | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const papersByCat = useMemo(() => {
    const map = new Map<string, Paper[]>();
    for (const c of library.categories) map.set(c.id, []);
    for (const p of library.papers) {
      if (!map.has(p.categoryId)) map.set(p.categoryId, []);
      map.get(p.categoryId)!.push(p);
    }
    return map;
  }, [library]);

  const catMap = useMemo(() => {
    const m = new Map<string, Category>();
    for (const c of library.categories) m.set(c.id, c);
    return m;
  }, [library.categories]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    return library.papers
      .filter((p) => {
        const cat = catMap.get(p.categoryId)?.name || '';
        const haystack = [
          p.title,
          p.authors,
          p.venue,
          p.year,
          p.tags.join(' '),
          cat,
          p.annotation.usefulness,
          p.annotation.focus,
          p.annotation.notes,
          p.annotation.ideas.join(' '),
        ]
          .join('\n')
          .toLowerCase();
        return tokens.every((t) => haystack.includes(t));
      })
      .sort((a, b) => new Date(b.lastOpenedAt).getTime() - new Date(a.lastOpenedAt).getTime());
  }, [query, library.papers, catMap]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!menu && !fileMenu) return;
    const close = (e: MouseEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('.cat-menu, .file-menu')) return;
      setMenu(null);
      setFileMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu(null);
        setFileMenu(null);
      }
    };
    document.addEventListener('mousedown', close, true);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu, fileMenu]);

  const revealFile = async (paperId: string, kind: 'summary' | 'pdf') => {
    try {
      await window.lumen.files.showInFolder(paperId, kind);
    } catch (e) {
      onToast(cleanIpcError(e), 'error');
    }
  };

  const openFileMenu = (e: React.MouseEvent, paper: Paper, kind: 'summary' | 'pdf') => {
    e.preventDefault();
    e.stopPropagation();
    setMenu(null);
    setFileMenu({
      x: Math.min(e.clientX, window.innerWidth - 210),
      y: Math.min(e.clientY, window.innerHeight - 78),
      paperId: paper.id,
      kind,
      label: `${kind === 'summary' ? '精读总结' : '论文原文'} · ${paper.title}`,
    });
  };

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const starredCount = library.papers.filter((p) => p.starred).length;
  const unreadCount = library.papers.filter((p) => p.status === 'unread').length;
  const searching = query.trim().length > 0;
  const menuCat = menu ? catMap.get(menu.catId) || null : null;

  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <div className="brand-row">
          <BrandMark />
          <div className="brand-text">
            <span className="brand-name">Lumen</span>
            <span className="brand-sub">论文精读工作台</span>
          </div>
        </div>

        <button className="add-paper-btn" onClick={() => onAddPaper()} title="添加论文（Ctrl + O）">
          <Plus size={16} strokeWidth={2.4} />
          添加论文
          <span className="kbd">MD + PDF</span>
        </button>

        <div className="sidebar-search">
          <Search size={15} />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索论文、标签、笔记"
            spellCheck={false}
            aria-label="搜索论文"
          />
          {query ? (
            <button className="search-clear" onClick={() => setQuery('')} title="清空搜索">
              <X size={12} />
            </button>
          ) : (
            <span className="search-kbd">Ctrl K</span>
          )}
        </div>
      </div>

      <div className="sidebar-scroll">
        {searching ? (
          <>
            <div className="search-summary">
              找到 {searchResults.length} 篇与「{query.trim()}」相关的论文
            </div>
            {searchResults.length === 0 ? (
              <div className="search-empty">
                <div className="icon-wrap">
                  <Search size={17} />
                </div>
                没有匹配的论文。<br />
                试试标题、作者、标签，或批注里的关键词。
              </div>
            ) : (
              <div className="cat-body" style={{ paddingLeft: 0 }}>
                {searchResults.map((p) => (
                  <PaperItem
                    key={p.id}
                    paper={p}
                    categoryColor={catMap.get(p.categoryId)?.color || '#9a9ba3'}
                    activePaperId={view === 'paper' ? activePaperId : null}
                    activeTab={activeTab}
                    onSelectPaper={(id, tab) => {
                      onSelectPaper(id, tab);
                    }}
                    onRevealFile={revealFile}
                    onFileMenu={openFileMenu}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <nav className="nav-section" aria-label="资料库视图">
              <button
                className={classNames('nav-item', view === 'home' && filter === 'all' && 'active')}
                onClick={() => onGoHome('all')}
              >
                <Library size={16} />
                全部论文
                <span className="nav-count">{library.papers.length}</span>
              </button>
              <button
                className={classNames('nav-item', view === 'home' && filter === 'starred' && 'active')}
                onClick={() => onGoHome('starred')}
              >
                <Star size={16} />
                重点标记
                <span className="nav-count">{starredCount}</span>
              </button>
              <button
                className={classNames('nav-item', view === 'home' && filter === 'recent' && 'active')}
                onClick={() => onGoHome('recent')}
              >
                <Clock size={16} />
                最近阅读
                <span className="nav-count">{library.papers.length}</span>
              </button>
              <button
                className={classNames('nav-item', view === 'home' && filter === 'unread' && 'active')}
                onClick={() => onGoHome('unread')}
              >
                <FolderOpen size={16} />
                待读清单
                <span className="nav-count">{unreadCount}</span>
              </button>
            </nav>

            <div className="sidebar-sep" />

            <div className="section-label">
              <span>分组</span>
              <span className="label-actions">
                <button className="label-icon-btn" title="新建分组" onClick={onCreateCategory}>
                  <FolderPlus size={14} />
                </button>
              </span>
            </div>

            {library.categories.map((cat) => {
              const papers = papersByCat.get(cat.id) || [];
              if (cat.id === 'inbox' && papers.length === 0) return null;
              const isCollapsed = collapsed.has(cat.id);
              return (
                <div className="cat-block" key={cat.id}>
                  <div
                    className="cat-head"
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleCollapse(cat.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleCollapse(cat.id);
                      }
                    }}
                  >
                    <ChevronDown size={13} className={classNames('cat-chevron', isCollapsed && 'collapsed')} />
                    <span className="cat-dot" style={{ background: cat.color }} />
                    <span className="cat-name">{cat.name}</span>
                    <span className="cat-count">{papers.length}</span>
                    <span className="cat-actions">
                      <button
                        className="cat-action-btn"
                        title={`在「${cat.name}」添加论文`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenAddModalForCategory(cat.id);
                        }}
                      >
                        <Plus size={13} />
                      </button>
                      <button
                        className="cat-action-btn"
                        title="分组操作"
                        onClick={(e) => {
                          e.stopPropagation();
                          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                          setMenu({
                            catId: cat.id,
                            x: Math.min(r.right - 152, window.innerWidth - 166),
                            y: r.bottom + 4,
                          });
                        }}
                      >
                        <MoreHorizontal size={14} />
                      </button>
                    </span>
                  </div>

                  {!isCollapsed && (
                    <div className="cat-body">
                      {papers.length === 0 ? (
                        <button className="cat-empty" onClick={() => onOpenAddModalForCategory(cat.id)}>
                          暂无 · 点击添加论文
                        </button>
                      ) : (
                        papers.map((p) => (
                          <PaperItem
                            key={p.id}
                            paper={p}
                            categoryColor={cat.color}
                            activePaperId={view === 'paper' ? activePaperId : null}
                            activeTab={activeTab}
                            onSelectPaper={onSelectPaper}
                            onRevealFile={revealFile}
                            onFileMenu={openFileMenu}
                          />
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>

      <div className="sidebar-footer">
        <button className="model-card" onClick={onManageStorage} title="查看或更改本地资料库位置">
          <span className="model-icon">
            <FolderOpen size={15} />
          </span>
          <span className="model-text">
            <span className="model-title">本地资料库</span>
            <span className="model-sub">
              {library.papers.length} 篇论文 · 点击管理位置
            </span>
          </span>
          <span className="model-dot on" />
        </button>
        <div className="sidebar-meta">
          <span>Lumen 1.1 · 本地优先</span>
          <span>更新于 {formatRelativeTime(library.updatedAt)}</span>
        </div>
      </div>

      {menu && menuCat && (
        <div className="cat-menu" style={{ left: menu.x, top: menu.y }}>
          <button
            onClick={() => {
              setMenu(null);
              onOpenAddModalForCategory(menuCat.id);
            }}
          >
            <Plus size={14} /> 在此分组添加论文
          </button>
          <button
            onClick={() => {
              setMenu(null);
              onRenameCategory(menuCat);
            }}
          >
            <Pencil size={14} /> 重命名分组
          </button>
          <button
            className="danger"
            disabled={menuCat.id === 'inbox'}
            style={menuCat.id === 'inbox' ? { opacity: 0.4 } : undefined}
            onClick={() => {
              if (menuCat.id === 'inbox') return;
              setMenu(null);
              onDeleteCategory(menuCat);
            }}
          >
            <Trash2 size={14} /> 删除分组
          </button>
        </div>
      )}

      {fileMenu && (
        <div className="file-menu" style={{ left: fileMenu.x, top: fileMenu.y }} role="menu">
          <div className="file-menu-head" title={fileMenu.label}>
            {fileMenu.label}
          </div>
          <button
            role="menuitem"
            onClick={() => {
              const target = fileMenu;
              setFileMenu(null);
              revealFile(target.paperId, target.kind);
            }}
          >
            <FolderOpen size={14} />
            打开文件所在文件夹
          </button>
        </div>
      )}
    </aside>
  );
}
