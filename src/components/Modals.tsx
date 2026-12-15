import { useState } from 'react';
import { AlertCircle, AlertTriangle, FolderPlus, LoaderCircle, Pencil, Trash2, X } from 'lucide-react';
import type { Category } from '../types';
import { CATEGORY_COLORS, classNames, cleanIpcError } from '../lib/format';

interface CategoryDialogProps {
  mode: 'create' | 'rename';
  category?: Category;
  onClose: () => void;
  onSaved: (category: Category, mode: 'create' | 'rename') => void;
}

export function CategoryDialog({ mode, category, onClose, onSaved }: CategoryDialogProps) {
  const [name, setName] = useState(category?.name || '');
  const [color, setColor] = useState(category?.color || CATEGORY_COLORS[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('请输入分组名称。');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved =
        mode === 'create'
          ? await window.lumen.library.createCategory({ name: trimmed, color })
          : await window.lumen.library.updateCategory(category!.id, { name: trimmed, color });
      onSaved(saved, mode);
    } catch (e) {
      setError(cleanIpcError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel narrow" role="dialog" aria-modal="true" aria-label={mode === 'create' ? '新建分组' : '重命名分组'}>
        <div className="modal-head" style={{ paddingBottom: 8 }}>
          <div className="modal-head-icon">
            {mode === 'create' ? <FolderPlus size={19} /> : <Pencil size={18} />}
          </div>
          <div className="modal-head-text">
            <h2 className="modal-title">{mode === 'create' ? '新建分组' : '编辑分组'}</h2>
            <p className="modal-sub">用分组把同一课题、同一主题的论文收在一起。</p>
          </div>
          <button className="modal-close" onClick={onClose} title="关闭">
            <X size={17} />
          </button>
        </div>

        <div className="modal-body" style={{ paddingTop: 12 }}>
          <label className="field-label" htmlFor="cat-name">
            分组名称
          </label>
          <input
            id="cat-name"
            className="input"
            autoFocus
            value={name}
            maxLength={24}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：电解液模拟"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                submit();
              }
            }}
          />
          <div className="field-label" style={{ marginTop: 14 }}>
            标记颜色
          </div>
          <div className="palette-row">
            {CATEGORY_COLORS.map((c) => (
              <button
                key={c}
                className={classNames('palette-swatch', color === c && 'active')}
                style={{ background: c }}
                onClick={() => setColor(c)}
                title="选择颜色"
                aria-label={`选择颜色 ${c}`}
              />
            ))}
          </div>
          {error && (
            <div className="form-error">
              <AlertCircle size={15} style={{ flex: '0 0 auto', marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="modal-foot" style={{ justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={onClose} disabled={saving}>
            取消
          </button>
          <button className="btn btn-primary" onClick={submit} disabled={saving || !name.trim()}>
            {saving && <LoaderCircle size={14} className="pdf-spin" />}
            {mode === 'create' ? '创建分组' : '保存修改'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ConfirmDialogProps {
  title: string;
  icon?: 'folder' | 'paper';
  children: React.ReactNode;
  warning?: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmDialog({
  title,
  icon = 'paper',
  children,
  warning,
  confirmLabel,
  onClose,
  onConfirm,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handle = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
    } catch (e) {
      setError(cleanIpcError(e));
      setBusy(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="modal-panel narrow" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head" style={{ paddingBottom: 8 }}>
          <div className="modal-head-icon danger">{icon === 'folder' ? <Trash2 size={19} /> : <AlertTriangle size={19} />}</div>
          <div className="modal-head-text">
            <h2 className="modal-title">{title}</h2>
          </div>
          <button className="modal-close" onClick={onClose} disabled={busy} title="关闭">
            <X size={17} />
          </button>
        </div>
        <div className="confirm-body">
          {children}
          {warning && <div className="confirm-warn">{warning}</div>}
          {error && (
            <div className="form-error">
              <AlertCircle size={15} style={{ flex: '0 0 auto', marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}
        </div>
        <div className="modal-foot" style={{ justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>
            取消
          </button>
          <button className="btn btn-danger" onClick={handle} disabled={busy}>
            {busy && <LoaderCircle size={14} className="pdf-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
