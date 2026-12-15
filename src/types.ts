export type PaperStatus = 'unread' | 'reading' | 'done';
export type Priority = 'high' | 'medium' | 'low';
export type TabKey = 'summary' | 'pdf' | 'notes';
export type LibraryFilter = 'all' | 'starred' | 'recent' | 'unread';

export interface Category {
  id: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface PaperAnnotation {
  usefulness: string;
  focus: string;
  notes: string;
  ideas: string[];
  updatedAt: string;
}

export interface PaperHighlight {
  id: string;
  text: string;
  note?: string;
  createdAt: string;
}

export interface PaperProgress {
  pdfPage?: number;
  pdfZoom?: number;
  pdfPageCount?: number;
  summaryScroll?: number;
}

export interface PaperFile {
  path: string;
  name: string;
  size: number;
}

export interface Paper {
  id: string;
  title: string;
  authors: string;
  venue: string;
  year: string;
  categoryId: string;
  tags: string[];
  status: PaperStatus;
  starred: boolean;
  priority: Priority;
  addedAt: string;
  updatedAt: string;
  lastOpenedAt: string;
  files: {
    summary: PaperFile;
    pdf: PaperFile;
  };
  annotation: PaperAnnotation;
  highlights: PaperHighlight[];
  progress: PaperProgress;
  isDemo?: boolean;
}

export interface LibraryData {
  version: number;
  categories: Category[];
  papers: Paper[];
  updatedAt?: string;
  dataRoot: string;
}

export interface ImportPayload {
  categoryId: string;
  title?: string;
  authors?: string;
  venue?: string;
  year?: string;
  tags?: string[];
  mdPath: string;
  pdfPath: string;
}

export interface ToastItem {
  id: string;
  message: string;
  kind?: 'success' | 'error' | 'info';
}
