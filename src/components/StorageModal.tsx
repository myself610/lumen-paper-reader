import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FolderOpen,
  FolderSearch,
  HardDrive,
  LoaderCircle,
  MoveRight,
  X,
} from 'lucide-react';
import { cleanIpcError } from '../lib/format';

interface StorageModalProps {
  onClose: () => void;
  onMoved: () => Promise<void> | void;
}

type Step = 'idle' | 'confirm' | 'moving' | 'done';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

export default function StorageModal({ onClose, onMoved }: StorageModalProps) {
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [step, setStep] = useState<Step>('idle');
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [moveResult, setMoveResult] = useState<MoveResult | null>(null);

  const loadInfo = useCallback(async () => {
    try {
      const next = await window.lumen.app.getStorageInfo();
      setInfo(next);
    } catch (e) {
      setError(cleanIpcError(e));
    }
  }, []);

  useEffect(() => {
    void loadInfo();
  }, [loadInfo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && step !== 'moving' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, busy, onClose]);

  const pickFolder = async () => {
    setError(null);
    setBusy(true);
    try {
      const chosen = await window.lumen.app.pickDataRoot();
      if (chosen) {
        setPicked(chosen);
        setStep('confirm');
      }
    } catch (e) {
      setError(cleanIpcError(e));
    } finally {
      setBusy(false);
    }
  };

  const openCurrent = async () => {
    try {
      const res = await window.lumen.app.openDataRoot();
      if (res) setError(`无法打开文件夹：${res}`);
    } catch (e) {
      setError(cleanIpcError(e));
    }
  };

  const confirmMove = async () => {
    if (!picked) return;
    setError(null);
    setStep('moving');
    try {
      const res = await window.lumen.app.moveDataRoot(picked);
      setMoveResult(res);
      const next = await window.lumen.app.getStorageInfo();
      setInfo(next);
      setStep('done');
      await onMoved();
    } catch (e) {
      setError(cleanIpcError(e));
      setStep('confirm');
    }
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && step !== 'moving' && !busy) onClose();
      }}
    >
      <div
        className="modal-panel medium storage-modal"
        role="dialog"
        aria-modal="true"
        aria-label="本地资料库位置"
      >
        <div className="modal-head" style={{ paddingBottom: 8 }}>
          <div className={`modal-head-icon ${step === 'done' ? 'ok' : ''}`}>
            {step === 'done' ? <CheckCircle2 size={19} /> : <HardDrive size={19} />}
          </div>
          <div className="modal-head-text">
            <h2 className="modal-title">本地资料库位置</h2>
            <p className="modal-sub">自定义资料库放在 C 盘、D 盘或任意本地文件夹，换位置时自动迁移现有资料。</p>
          </div>
          <button
            className="modal-close"
            onClick={onClose}
            disabled={step === 'moving' || busy}
            title="关闭"
          >
            <X size={17} />
          </button>
        </div>

        <div className="modal-body storage-body">
          {error && (
            <div className="form-error storage-error" role="alert">
              <AlertCircle size={15} style={{ flex: '0 0 auto', marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}

          {!info && !error && (
            <div className="storage-loading">
              <LoaderCircle size={18} className="pdf-spin" />
              <span>正在读取资料库位置…</span>
            </div>
          )}

          {info && step !== 'done' && (
            <>
              <div className="storage-section-label">当前位置</div>
              <div className="storage-location">
                <div className="storage-location-ico">
                  <FolderOpen size={16} />
                </div>
                <div className="storage-location-main">
                  <code className="storage-path" title={info.dataRoot}>
                    {info.dataRoot}
                  </code>
                  <span className="storage-stats">
                    {info.papers} 篇论文 · {info.files} 个文件 · 约 {formatBytes(info.bytes)}
                  </span>
                </div>
                <button
                  className="btn btn-ghost btn-sm storage-open-btn"
                  onClick={openCurrent}
                  disabled={step === 'moving'}
                >
                  打开文件夹
                </button>
              </div>
              <p className="storage-hint">
                资料库内包含 <code>library/index.json</code> 与 <code>library/files/</code>
                ：论文的 MD 精读总结、PDF 原文、分组、批注与高亮都保存在这里。也可以直接备份整个文件夹。
              </p>

              {step === 'idle' && (
                <button className="storage-change-btn" onClick={pickFolder} disabled={busy}>
                  <span className="storage-change-ico">
                    {busy ? (
                      <LoaderCircle size={18} className="pdf-spin" />
                    ) : (
                      <FolderSearch size={18} />
                    )}
                  </span>
                  <span className="storage-change-text">
                    <b>更改位置…</b>
                    <small>在 C 盘或 D 盘上选择（或新建）一个文件夹作为新的资料库根目录</small>
                  </span>
                  <ArrowRight size={16} />
                </button>
              )}

              {step === 'confirm' && picked && (
                <div className="storage-confirm">
                  <div className="storage-confirm-title">
                    <AlertTriangle size={16} />
                    确认迁移本地资料库？
                  </div>
                  <div className="storage-move-path">
                    <div>
                      <span>从</span>
                      <code title={info.dataRoot}>{info.dataRoot}</code>
                    </div>
                    <MoveRight size={15} />
                    <div>
                      <span>到</span>
                      <code title={picked}>{picked}</code>
                    </div>
                  </div>
                  <p>
                    确认后会先停用旧位置，把当前资料库的{' '}
                    <b>
                      {info.papers} 篇论文、{info.files} 个文件（约 {formatBytes(info.bytes)}）
                    </b>
                    完整迁移到新位置并校验；迁移成功后<b>旧位置的数据会被删除</b>
                    ，应用立即切换到新位置，无需重启。
                  </p>
                  <div className="confirm-warn">
                    迁移过程中请不要关闭 Lumen、休眠电脑或弹出磁盘。新位置内会生成{' '}
                    <code>library</code> 子文件夹；如果目标文件夹里已经有 <code>library</code>{' '}
                    数据，迁移会被拒绝，不会覆盖已有内容。
                  </div>
                  <div className="storage-actions">
                    <button
                      className="btn btn-secondary"
                      onClick={() => {
                        setStep('idle');
                        setPicked(null);
                        setError(null);
                      }}
                    >
                      返回
                    </button>
                    <button className="btn btn-primary" onClick={confirmMove}>
                      <CheckCircle2 size={15} />
                      确认迁移并切换
                    </button>
                  </div>
                </div>
              )}

              {step === 'moving' && (
                <div className="storage-moving" role="status" aria-live="polite">
                  <LoaderCircle size={20} className="pdf-spin" />
                  <div>
                    <b>正在迁移资料库…</b>
                    <span>
                      正在把 {info.papers} 篇论文的数据转移到新位置并校验，请不要关闭应用。
                    </span>
                  </div>
                </div>
              )}
            </>
          )}

          {step === 'done' && info && (
            <div className="storage-done">
              <div className="storage-done-ico">
                <CheckCircle2 size={28} />
              </div>
              <b>资料库已迁移并切换</b>
              <code className="storage-path" title={info.dataRoot}>
                {info.dataRoot}
              </code>
              <span className="storage-done-stats">
                共 {info.papers} 篇论文、{info.files} 个文件（约 {formatBytes(info.bytes)}）。
                {moveResult?.oldCleanupPending
                  ? `新位置已就绪；旧位置 ${moveResult.from} 有文件被其他程序暂时占用，未能立即删除，关闭资源管理器等占用程序后会自动清理，也可以稍后手动删除。`
                  : '旧位置的数据已清理，之后导入的论文也会保存到新位置。'}
              </span>
              <button className="btn btn-primary" onClick={onClose}>
                完成
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
