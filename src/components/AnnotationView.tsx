import {
  Check,
  Eye,
  FileText,
  Lightbulb,
  LoaderCircle,
  NotebookPen,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import type { Paper, PaperAnnotation, PaperStatus, Priority } from '../types';
import { STATUS_LABEL, formatBytes, formatRelativeTime, classNames } from '../lib/format';

interface Props {
  paper: Paper;
  saveState: 'saved' | 'saving';
  onChange: (patch: Partial<PaperAnnotation>) => void;
  onStatusChange: (status: PaperStatus) => void;
  onPriorityChange: (priority: Priority) => void;
  onRemoveHighlight: (id: string) => void;
}

const IDEA_OPTIONS = [
  '组会汇报',
  '方法可借鉴',
  '实验可借鉴',
  '模拟补位',
  '结论可引用',
  '写进综述',
  '复现步骤',
  '仅作背景',
];

const PLACEHOLDER_USEFUL =
  '例如：这篇的方法能否迁移到我的体系？哪个图表/参数可以直接借用？\n\n写下具体章节或图表编号，下次打开时一眼就能恢复判断。';

const PLACEHOLDER_FOCUS =
  '例如：先看 Table 1 的误差—成本权衡，再读 2.2 节的长程静电实现；4.2 节的局限决定它能否外推到我的体系。';

const PLACEHOLDER_NOTES = '随手记下疑问、组会要讲的点、待验证的假设……';

export default function AnnotationView({
  paper,
  saveState,
  onChange,
  onStatusChange,
  onPriorityChange,
  onRemoveHighlight,
}: Props) {
  const a = paper.annotation;
  const toggleIdea = (idea: string) => {
    const has = a.ideas.includes(idea);
    onChange({ ideas: has ? a.ideas.filter((x) => x !== idea) : [...a.ideas, idea] });
  };

  return (
    <div className="notes-scroll">
      <div className="notes-inner">
        <div className="notes-hero">
          <div>
            <h2>阅读定位</h2>
            <p>写给下一次打开这篇论文的自己：它能帮我什么、哪里必须精读、还有哪些没想明白。</p>
          </div>
          <div className={classNames('save-chip', saveState === 'saving' && 'saving')}>
            {saveState === 'saving' ? <LoaderCircle size={13} /> : <Check size={13} />}
            {saveState === 'saving' ? '正在保存…' : '已自动保存到本地'}
          </div>
        </div>

        <div className="notes-grid">
          <div className="notes-main">
            <div className="position-grid">
              <section className="note-card">
                <div className="note-head">
                  <span className="note-icon blue">
                    <Target size={16} />
                  </span>
                  <div>
                    <div className="note-title">这篇论文对我有什么用？</div>
                    <div className="note-sub">关联课题 · 可借鉴的方法 · 可引用的结论</div>
                  </div>
                </div>
                <textarea
                  className="note-textarea"
                  value={a.usefulness}
                  placeholder={PLACEHOLDER_USEFUL}
                  onChange={(e) => onChange({ usefulness: e.target.value })}
                  spellCheck={false}
                />
                <div className="note-foot">
                  <span>越具体越好：写到章节、图表或参数</span>
                  <b>{a.usefulness.trim().length} 字</b>
                </div>
              </section>

              <section className="note-card focus-card">
                <div className="note-head">
                  <span className="note-icon amber">
                    <Eye size={16} />
                  </span>
                  <div>
                    <div className="note-title">重点看什么？</div>
                    <div className="note-sub">必读章节 · 关键图表 · 需要核对的参数</div>
                  </div>
                </div>
                <textarea
                  className="note-textarea"
                  value={a.focus}
                  placeholder={PLACEHOLDER_FOCUS}
                  onChange={(e) => onChange({ focus: e.target.value })}
                  spellCheck={false}
                />
                <div className="note-foot">
                  <span>列出 2–4 个具体位置，避免下次从头翻</span>
                  <b>{a.focus.trim().length} 字</b>
                </div>
              </section>
            </div>

            <div className="ideas-row">
              <span className="ideas-label">快速标记</span>
              {IDEA_OPTIONS.map((idea) => (
                <button
                  key={idea}
                  className={classNames('idea-chip', a.ideas.includes(idea) && 'active')}
                  onClick={() => toggleIdea(idea)}
                >
                  {idea}
                </button>
              ))}
            </div>

            <section className="note-card notes-card">
              <div className="note-head">
                <span className="note-icon violet">
                  <Lightbulb size={16} />
                </span>
                <div>
                  <div className="note-title">其他笔记与疑问</div>
                  <div className="note-sub">组会要点 · 审稿式质疑 · 想补做的验证</div>
                </div>
              </div>
              <textarea
                className="note-textarea"
                value={a.notes}
                placeholder={PLACEHOLDER_NOTES}
                onChange={(e) => onChange({ notes: e.target.value })}
                spellCheck={false}
              />
              <div className="note-foot">
                <span>疑问清单往往就是下一个课题的起点</span>
                <b>{a.notes.trim().length} 字</b>
              </div>
            </section>
          </div>

          <aside className="notes-aside">
            <section className="aside-card">
              <div className="aside-card-title">
                <NotebookPen size={14} /> 阅读状态
              </div>
              <div className="status-seg">
                {(['unread', 'reading', 'done'] as PaperStatus[]).map((s) => (
                  <button
                    key={s}
                    className={classNames(paper.status === s && 'active')}
                    onClick={() => onStatusChange(s)}
                  >
                    {STATUS_LABEL[s]}
                  </button>
                ))}
              </div>
              <div className="priority-row">
                {(
                  [
                    ['high', '重点精读'],
                    ['medium', '常规阅读'],
                    ['low', '仅作参考'],
                  ] as [Priority, string][]
                ).map(([p, label]) => (
                  <button
                    key={p}
                    className={classNames(paper.priority === p && 'active')}
                    onClick={() => onPriorityChange(p)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="meta-list">
                <div className="meta-list-row">
                  <span>作者</span>
                  <b>{paper.authors || '未填写'}</b>
                </div>
                <div className="meta-list-row">
                  <span>来源</span>
                  <b>{[paper.venue, paper.year].filter(Boolean).join(' · ') || '未填写'}</b>
                </div>
                <div className="meta-list-row">
                  <span>总结 MD</span>
                  <b>
                    {formatBytes(paper.files.summary.size)} · {formatRelativeTime(paper.addedAt)}加入
                  </b>
                </div>
                <div className="meta-list-row">
                  <span>原文 PDF</span>
                  <b>
                    {formatBytes(paper.files.pdf.size)}
                    {paper.progress?.pdfPageCount ? ` · ${paper.progress.pdfPageCount} 页` : ''}
                  </b>
                </div>
              </div>
            </section>

            <section className="aside-card">
              <div className="aside-card-title">
                <Sparkles size={14} /> 我的高亮摘录
                <span className="count-badge">{paper.highlights.length}</span>
              </div>
              {paper.highlights.length === 0 ? (
                <div className="aside-empty">
                  <span className="icon-wrap">
                    <FileText size={16} />
                  </span>
                  还没有手动高亮。<br />
                  在「精读总结」中划选文字，点击「高亮」即可收藏到这里。
                </div>
              ) : (
                <div className="manual-hl-list">
                  {paper.highlights.map((h) => (
                    <div className="manual-hl" key={h.id}>
                      {h.text}
                      <button title="删除这处高亮" onClick={() => onRemoveHighlight(h.id)}>
                        <X size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
