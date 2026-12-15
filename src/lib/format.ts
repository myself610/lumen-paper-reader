import type { PaperStatus, Priority, TabKey } from '../types';

export const STATUS_LABEL: Record<PaperStatus, string> = {
  unread: '待读',
  reading: '精读中',
  done: '已读完',
};

export const STATUS_ORDER: PaperStatus[] = ['unread', 'reading', 'done'];

export const PRIORITY_LABEL: Record<Priority, string> = {
  high: '重点精读',
  medium: '常规阅读',
  low: '仅作参考',
};

export const TAB_META: Record<TabKey, { label: string; short: string }> = {
  summary: { label: '精读总结', short: '总结' },
  pdf: { label: '原文 PDF', short: '原文' },
  notes: { label: '我的批注', short: '批注' },
};

export const CATEGORY_COLORS = [
  '#5B7CFA',
  '#10A39A',
  '#D98A3D',
  '#D9648A',
  '#8B5CF6',
  '#3B9AD9',
  '#8E8E93',
];

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function formatRelativeTime(iso?: string): string {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '';
  const diff = Date.now() - t;
  const min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  return new Date(t).toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatClock(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function stripMarkdown(md: string): string {
  return String(md || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/[*_~`]/g, '')
    .replace(/==|\$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countReadingTime(md: string): { words: number; minutes: number } {
  const text = stripMarkdown(md);
  const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const latin = (text.replace(/[\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
  const words = cjk + latin;
  return { words, minutes: Math.max(1, Math.round(words / 380)) };
}

export function truncate(text: string, max = 80): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function classNames(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

export function cleanIpcError(error: unknown): string {
  const raw = String((error as { message?: string })?.message || error || '操作失败');
  return raw
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .trim();
}
