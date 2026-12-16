const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('lumen', {
  platform: process.platform,
  library: {
    get: () => ipcRenderer.invoke('library:get'),
    updatePaper: (paperId, patch) => ipcRenderer.invoke('library:update-paper', paperId, patch),
    importPaper: (payload) => ipcRenderer.invoke('library:import-paper', payload),
    deletePaper: (paperId) => ipcRenderer.invoke('library:delete-paper', paperId),
    createCategory: (input) => ipcRenderer.invoke('library:create-category', input),
    updateCategory: (categoryId, patch) => ipcRenderer.invoke('library:update-category', categoryId, patch),
    deleteCategory: (categoryId) => ipcRenderer.invoke('library:delete-category', categoryId),
  },
  files: {
    readSummary: (paperId) => ipcRenderer.invoke('file:read-summary', paperId),
    readPdf: (paperId) => ipcRenderer.invoke('file:read-pdf', paperId),
    showInFolder: (paperId, kind) => ipcRenderer.invoke('file:show-in-folder', paperId, kind),
    pickFile: (kind) => ipcRenderer.invoke('dialog:pick-file', kind),
    pickAny: () => ipcRenderer.invoke('dialog:pick-any'),
    exportText: (payload) => ipcRenderer.invoke('dialog:export-text', payload),
    getPathForFile: (file) => {
      try {
        return webUtils.getPathForFile(file);
      } catch {
        return '';
      }
    },
  },
  app: {
    openDataRoot: () => ipcRenderer.invoke('app:open-data-root'),
    getStorageInfo: () => ipcRenderer.invoke('app:get-storage-info'),
    pickDataRoot: () => ipcRenderer.invoke('app:pick-data-root'),
    moveDataRoot: (targetPath) => ipcRenderer.invoke('app:move-data-root', targetPath),
  },
  win: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
    isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
    close: () => ipcRenderer.invoke('window:close'),
    onMaximized: (cb) => {
      const listener = (_e, val) => cb(val);
      ipcRenderer.on('window:maximized', listener);
      return () => ipcRenderer.removeListener('window:maximized', listener);
    },
  },
});
