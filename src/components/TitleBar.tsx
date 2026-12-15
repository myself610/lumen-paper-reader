import { Copy, Minus, Square, X } from 'lucide-react';
import type { Paper, TabKey } from '../types';
import { TAB_META } from '../lib/format';

interface Props {
  view: 'home' | 'paper';
  paper: Paper | null;
  categoryName?: string;
  activeTab: TabKey;
  homeLabel: string;
  isMaximized: boolean;
}

export default function TitleBar({ view, paper, categoryName, activeTab, homeLabel, isMaximized }: Props) {
  return (
    <div className="titlebar">
      <div className="titlebar-crumb">
        <b>Lumen</b>
        <span>/</span>
        <span>{view === 'paper' && paper ? categoryName || '未分组' : homeLabel}</span>
        {view === 'paper' && paper && (
          <>
            <span>/</span>
            <span>{TAB_META[activeTab].label}</span>
          </>
        )}
      </div>
      <div className="window-controls">
        <button className="window-btn" title="最小化" onClick={() => window.lumen.win.minimize()}>
          <Minus size={15} />
        </button>
        <button
          className="window-btn"
          title={isMaximized ? '向下还原' : '最大化'}
          onClick={() => window.lumen.win.toggleMaximize()}
        >
          {isMaximized ? <Copy size={12} style={{ transform: 'scaleX(-1)' }} /> : <Square size={12} />}
        </button>
        <button className="window-btn close" title="关闭" onClick={() => window.lumen.win.close()}>
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
