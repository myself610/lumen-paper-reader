import { useMemo, useState } from 'react';
import {
  Download,
  FileText,
  NotebookPen,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  Paper,
  PaperAnnotation,
  PaperHighlight,
  PaperProgress,
  PaperStatus,
  Priority,
  TabKey,
} from '../types';
import { STATUS_LABEL, STATUS_ORDER, formatRelativeTime, classNames } from '../lib/format';
import { renderSummary } from '../lib/markdown';
import SummaryView from './SummaryView';
import PdfViewer from './PdfViewer';
import AnnotationView from './AnnotationView';

interface Props {
  paper: Paper;
  categoryName: string;
  categoryColor: string;
  totalPapers: number;
  activeTab: TabKey;
  markdown: string;
  summaryLoading: boolean;
  saveState: 'saved' | 'saving';
  onTabChange: (tab: TabKey) => void;
  onPatchPaper: (patch: Partial<Paper>) => void;
  onAnnotationChange: (patch: Partial<PaperAnnotation>) => void;
  onStatusChange: (status: PaperStatus) => void;
  onPriorityChange: (priority: Priority) => void;
  onAddHighlight: (highlight: PaperHighlight) => void;
  onRemoveHighlight: (id: string) => void;
  onProgress: (progress: Partial<PaperProgress>) => void;
  onExportSummary: () => void;
  onDelete: () => void;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
}

const TABS: { id: TabKey; label: string; icon: typeof Sparkles }[] = [
  { id: 'summary', label: '精读总结', icon: Sparkles },
  { id: 'pdf', label: '原文 PDF', icon: FileText },
  { id: 'notes', label: '我的批注', icon: NotebookPen },
];

export default function PaperWorkspace({
  paper,
  categoryName,
  categoryColor,
  totalPapers,
  activeTab,
  markdown,
  summaryLoading,
  saveState,
  onTabChange,
  onPatchPaper,
  onAnnotationChange,
  onStatusChange,
  onPriorityChange,
  onAddHighlight,
  onRemoveHighlight,
  onProgress,
  onExportSummary,
  onDelete,
  onToast,
}: Props) {
  const [showKeyMarks, setShowKeyMarks] = useState(true);

  const rendered = useMemo(() => {
    if (!markdown) return null;
    return renderSummary(markdown, paper.highlights);
  }, [markdown, paper.highlights]);

  const highlightTotal = (rendered?.highlights.length || 0) + paper.highlights.length;

  const cycleStatus = () => {
    const idx = STATUS_ORDER.indexOf(paper.status);
    onStatusChange(STATUS_ORDER[(idx + 1) % STATUS_ORDER.length]);
  };

  return (
    <div className="workspace">
      <header className="paper-head">
        <div className="paper-head-top">
          <span className="cat-chip">
            <i style={{ background: categoryColor }} />
            {categoryName}
          </span>
          <span className="head-top-meta">
            上次精读 {formatRelativeTime(paper.lastOpenedAt)} · {paper.progress?.pdfPageCount ? `原文 ${paper.progress.pdfPageCount} 页` : 'PDF 原文'}
          </span>
        </div>

        <div className="title-row">
          <h1 className="paper-title">{paper.title}</h1>
          <div className="title-actions">
            <button
              className={classNames('icon-btn', paper.starred && 'starred')}
              title={paper.starred ? '取消重点标记' : '标记为重点'}
              onClick={() => {
                onPatchPaper({ starred: !paper.starred });
                onToast(paper.starred ? '已取消重点标记' : '已加入重点标记', 'success');
              }}
            >
              <Star size={16} fill={paper.starred ? 'currentColor' : 'none'} />
            </button>
            <button className="icon-btn danger" title="从资料库删除这篇论文" onClick={onDelete}>
              <Trash2 size={16} />
            </button>
          </div>
        </div>

        <div className="meta-row">
          {paper.authors && <span className="meta-authors">{paper.authors}</span>}
          {paper.authors && (paper.venue || paper.year) && <span className="meta-dot" />}
          {(paper.venue || paper.year) && (
            <span className="meta-venue">{[paper.venue, paper.year].filter(Boolean).join(' · ')}</span>
          )}
          <button
            className={`status-pill ${paper.status}`}
            onClick={cycleStatus}
            title="点击切换阅读状态：待读 → 精读中 → 已读完"
          >
            <i />
            {STATUS_LABEL[paper.status]}
          </button>
          {paper.tags.slice(0, 4).map((t) => (
            <span className="tag-pill" key={t}>
              {t}
            </span>
          ))}
        </div>

        <div className="tabs-row">
          <div className="segmented" role="tablist" aria-label="论文视图">
            {TABS.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={activeTab === t.id}
                  className={classNames('seg-btn', activeTab === t.id && 'active')}
                  onClick={() => onTabChange(t.id)}
                >
                  <Icon size={14} />
                  {t.label}
                  {t.id === 'notes' && paper.highlights.length > 0 && activeTab !== 'notes' && (
                    <span style={{ fontSize: 10.5, color: '#9a9ba3', fontWeight: 550 }}>{paper.highlights.length}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="tab-tools">
            {activeTab === 'summary' && (
              <>
                <button
                  className="switch-wrap"
                  onClick={() => setShowKeyMarks((v) => !v)}
                  title={showKeyMarks ? '隐藏自动重点高亮' : '显示自动重点高亮'}
                  aria-pressed={showKeyMarks}
                >
                  <span className={classNames('switch', showKeyMarks && 'on')} />
                  重点高亮
                </button>
                <span className="count-badge" title="自动识别与 ==强调== 的重点总数">
                  {highlightTotal} 处
                </span>
                <span className="tool-divider" />
                <button className="soft-btn" onClick={onExportSummary} disabled={summaryLoading || !markdown}>
                  <Download size={13} />
                  导出总结
                </button>
              </>
            )}
            {activeTab === 'pdf' && (
              <span style={{ fontSize: 11.8, color: '#9798a0' }}>
                原文共 {paper.progress?.pdfPageCount || '—'} 页 · 阅读进度自动保存
              </span>
            )}
            {activeTab === 'notes' && (
              <span style={{ fontSize: 11.8, color: '#9798a0' }}>
                共 {paper.highlights.length} 处手动高亮 · 修改实时保存
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="workspace-body">
        {activeTab === 'summary' && (
          <SummaryView
            paper={paper}
            markdown={markdown}
            loading={summaryLoading}
            rendered={rendered}
            showKeyMarks={showKeyMarks}
            onAddHighlight={onAddHighlight}
            onRemoveHighlight={onRemoveHighlight}
            onGoNotes={() => onTabChange('notes')}
            onToast={onToast}
          />
        )}
        {activeTab === 'pdf' && (
          <PdfViewer paper={paper} onProgress={onProgress} onToast={onToast} />
        )}
        {activeTab === 'notes' && (
          <AnnotationView
            paper={paper}
            saveState={saveState}
            onChange={onAnnotationChange}
            onStatusChange={onStatusChange}
            onPriorityChange={onPriorityChange}
            onRemoveHighlight={onRemoveHighlight}
          />
        )}
      </div>
    </div>
  );
}
