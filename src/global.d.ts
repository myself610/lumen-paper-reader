import type { Category, ImportPayload, LibraryData, Paper } from './types';
declare global {

interface StorageInfo {
  dataRoot: string;
  libraryDir: string;
  defaultRoot: string;
  papers: number;
  files: number;
  bytes: number;
}

interface MoveResult {
  ok: boolean;
  from: string;
  dataRoot: string;
  libraryDir: string;
  papers: number;
  files: number;
  bytes: number;
  mode: 'move' | 'copy';
  oldCleanupPending?: boolean;
}

  interface Window {
    lumen: {
      platform: string;
      library: {
        get: () => Promise<LibraryData>;
        updatePaper: (paperId: string, patch: Partial<Paper>) => Promise<Paper>;
        importPaper: (payload: ImportPayload) => Promise<Paper>;
        deletePaper: (paperId: string) => Promise<{ ok: boolean }>;
        createCategory: (input: { name: string; color?: string }) => Promise<Category>;
        updateCategory: (categoryId: string, patch: Partial<Category>) => Promise<Category>;
        deleteCategory: (categoryId: string) => Promise<{ ok: boolean; movedTo: string }>;
      };
      files: {
        readSummary: (paperId: string) => Promise<string>;
        readPdf: (paperId: string) => Promise<Uint8Array>;
        showInFolder: (paperId: string, kind: 'summary' | 'pdf') => Promise<{ ok: boolean }>;
        pickFile: (kind: 'md' | 'pdf') => Promise<string | null>;
        pickAny: () => Promise<string[]>;
        exportText: (payload: { defaultName: string; content: string; kind?: 'md' | 'txt' }) => Promise<string | null>;
        getPathForFile: (file: File) => string;
      };
      app: {
        openDataRoot: () => Promise<string>;
        getStorageInfo: () => Promise<StorageInfo>;
        pickDataRoot: () => Promise<string | null>;
        moveDataRoot: (targetPath: string) => Promise<MoveResult>;
      };
      win: {
        minimize: () => Promise<void>;
        toggleMaximize: () => Promise<boolean>;
        isMaximized: () => Promise<boolean>;
        close: () => Promise<void>;
        onMaximized: (cb: (val: boolean) => void) => () => void;
      };
    };
  }
}

export {};
