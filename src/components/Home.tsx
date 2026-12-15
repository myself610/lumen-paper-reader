import {
  ArrowRight,
  BookOpen,
  Highlighter,
  Library,
  Plus,
  Sparkles,
  Star,
} from 'lucide-react';
import type { Category, LibraryData, LibraryFilter, Paper } from '../types';
import { STATUS_LABEL, formatRelativeTime } from '../lib/format';

interface Props {
  library: LibraryData;
  filter: LibraryFilter;
  onSelectPaper: (paperId: string, tab?: 'summary' | 'pdf' | 'notes') => void;
  onAddPaper: () => void;
}

const FILTER_COPY: Record<LibraryFilter, { title: string; sub: string; section: string }> = {
  all: {
    title: '把每一篇论文，读成自己的东西。',
    sub: 'AI 精读总结、重点高亮、PDF 原文和你的阅读定位，都安静地收在同一个地方。',
    section: '全部论文',
  },
  starred: {
    title: '值得反复读的那几篇。',
    sub: '你标了星的文章会集中在这里，方便在组会、开题或写综述前快速回看。',
    section: '重点标记',
  },
  recent: {
    title: '接着上次读到的地方继续。',
    sub: '按最近打开时间排列，精读总结、原文 PDF 与批注都保持在你离开时的状态。',
    section: '最近阅读',
  },
  unread: {
    title: '待读清单：先判断，再决定读多深。',
    sub: '用第一遍阅读快速筛选：值得精读的留下，不值得的可以果断跳过。',
    section: '待读清单',
  },
};

export default function Home({ library, filter, onSelectPaper, onAddPaper }: Props) {
  const catMap = new Map<string, Category>();
  for (const c of library.categories) catMap.set(c.id, c);

  let papers: Paper[] = [...library.papers];
  if (filter === 'starred') papers = papers.filter((p) => p.starred);
  if (filter === 'unread') papers = papers.filter((p) => p.status === 'unread');
  papers.sort((a, b) => new Date(b.lastOpenedAt).getTime() - new Date(a.lastOpenedAt).getTime());

  const recent = [...library.papers].sort(
    (a, b) => new Date(b.lastOpenedAt).getTime() - new Date(a.lastOpenedAt).getTime()
  )[0];

  const readingCount = library.papers.filter((p) => p.status === 'reading').length;
  const doneCount = library.papers.filter((p) => p.status === 'done').length;
  const highlightCount = library.papers.reduce((sum, p) => sum + p.highlights.length, 0);
  const starredCount = library.papers.filter((p) => p.starred).length;
  const copy = FILTER_COPY[filter];

  return (
    <div className="home-scroll">
      <div className="home-inner">
        <header className="home-hero">
          <div>
            <div className="home-eyebrow">
              <Sparkles size={13} /> Lumen · Reading Desk
            </div>
            <h1 className="home-title">{copy.title}</h1>
            <p className="home-sub">{copy.sub}</p>
          </div>
        </header>

        {filter === 'all' && (
          <div className="home-stats">
            <div className="stat-tile">
              <div className="stat-label">
                <Library size={13} /> 资料库论文
              </div>
              <div className="stat-value">
                {library.papers.length}
                <small>篇</small>
              </div>
            </div>
            <div className="stat-tile">
              <div className="stat-label">
                <BookOpen size={13} /> 精读中
              </div>
              <div className="stat-value">
                {readingCount}
                <small>篇</small>
              </div>
            </div>
            <div className="stat-tile">
              <div className="stat-label">
                <Star size={13} /> 重点标记
              </div>
              <div className="stat-value">
                {starredCount}
                <small>篇</small>
              </div>
            </div>
            <div className="stat-tile">
              <div className="stat-label">
                <Highlighter size={13} /> 我的高亮
              </div>
              <div className="stat-value">
                {highlightCount}
                <small>处</small>
              </div>
            </div>
          </div>
        )}

        {filter === 'all' && recent && (
          <button className="continue-card" onClick={() => onSelectPaper(recent.id, 'summary')}>
            <span className="continue-art" aria-hidden="true">
              <span className="continue-lines">
                <i />
                <i />
                <i />
              </span>
            </span>
            <span className="continue-body">
              <span className="continue-kicker">
                <Sparkles size={12} /> 继续精读
              </span>
              <span className="continue-title">{recent.title}</span>
              <span className="continue-meta">
                <span>{catMap.get(recent.categoryId)?.name || '未分组'}</span>
                <span>·</span>
                <span>{STATUS_LABEL[recent.status]}</span>
                <span>·</span>
                <span>{formatRelativeTime(recent.lastOpenedAt)}打开</span>
                {recent.highlights.length > 0 && (
                  <>
                    <span>·</span>
                    <span>{recent.highlights.length} 处手动高亮</span>
                  </>
                )}
              </span>
            </span>
            <span className="continue-cta">
              打开精读总结 <ArrowRight size={15} />
            </span>
          </button>
        )}

        <div className="home-section-head">
          <div className="home-section-title">
            {copy.section}
            <span className="home-section-sub" style={{ marginLeft: 8, fontWeight: 450 }}>
              {papers.length} 篇
            </span>
          </div>
          <div className="home-section-sub">
            {filter === 'unread' ? '读完后记得在批注里更新状态' : '点击卡片即可继续精读'}
          </div>
        </div>

        {papers.length === 0 ? (
          <div className="paper-grid">
            <button className="paper-card paper-card-add" onClick={onAddPaper}>
              <span className="plus-circle">
                <Plus size={18} />
              </span>
              <span>{filter === 'starred' ? '还没有标星的论文' : filter === 'unread' ? '待读清单是空的' : '添加第一篇论文'}</span>
              <span style={{ fontSize: 11.5, color: '#9a9ba3' }}>把精读总结（.md）与原文（.pdf）成对放进来</span>
            </button>
          </div>
        ) : (
          <div className="paper-grid">
            {papers.map((p) => {
              const cat = catMap.get(p.categoryId);
              const note = p.annotation.usefulness.trim() || p.annotation.focus.trim();
              return (
                <button key={p.id} className="paper-card" onClick={() => onSelectPaper(p.id, 'summary')}>
                  <div className="paper-card-top">
                    <span className="paper-card-cat">
                      <i style={{ background: cat?.color || '#9a9ba3' }} />
                      {cat?.name || '未分组'}
                    </span>
                    <span className="spacer" />
                    <span className={`status-pill ${p.status}`} style={{ height: 22, padding: '0 7px', fontSize: 10.8 }}>
                      <i />
                      {STATUS_LABEL[p.status]}
                    </span>
                    {p.starred && <Star size={13} className="paper-card-star" fill="currentColor" />}
                  </div>
                  <h3 className="paper-card-title">{p.title}</h3>
                  <div className="paper-card-meta">
                    {[p.authors, p.venue, p.year].filter(Boolean).join(' · ') || '未填写作者与来源'}
                  </div>
                  <div className={`paper-card-note${note ? '' : ' empty'}`}>
                    {note || '还没有填写阅读定位，点开写下这篇论文对你的用处。'}
                  </div>
                  <div className="paper-card-foot">
                    <span className="pair">
                      <span className="mini-tag md">MD</span>
                      <span style={{ fontSize: 10.8, color: '#8d8e96' }}>总结</span>
                    </span>
                    <span className="pair">
                      <span className="mini-tag pdf">PDF</span>
                      <span style={{ fontSize: 10.8, color: '#8d8e96' }}>原文</span>
                    </span>
                    {p.annotation.ideas[0] && (
                      <span className="tag-pill" style={{ height: 20, fontSize: 10.3 }}>
                        {p.annotation.ideas[0]}
                      </span>
                    )}
                    <span className="time">{formatRelativeTime(p.lastOpenedAt)}</span>
                  </div>
                </button>
              );
            })}
            <button className="paper-card paper-card-add" onClick={onAddPaper}>
              <span className="plus-circle">
                <Plus size={18} />
              </span>
              <span>添加论文</span>
              <span style={{ fontSize: 11.5, color: '#9a9ba3' }}>精读总结 .md + 原文 .pdf</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
