function getApiUrl(path: string) {
  const isFile = window.location.protocol === 'file:';
  const base = isFile ? 'http://localhost:46310' : '';
  return `${base}${path}`;
}

export const listLocalWorkspace = async (subPath: string = '') => {
  const url = subPath ? `/api/local/list?path=${encodeURIComponent(subPath)}` : '/api/local/list';
  const response = await fetch(getApiUrl(url));
  return response.json();
};

export const deleteLocalFile = async (baseName: string, subPath: string = '') => {
  const url = subPath ? `/api/local/delete/${encodeURIComponent(baseName)}?path=${encodeURIComponent(subPath)}` : `/api/local/delete/${encodeURIComponent(baseName)}`;
  const response = await fetch(getApiUrl(url), { method: 'DELETE' });
  return response.json();
};

export const downloadLocalFileToBrowser = (baseName: string, subPath: string = '') => {
  const a = document.createElement('a');
  const url = subPath ? `/api/local/download/${encodeURIComponent(baseName)}?path=${encodeURIComponent(subPath)}` : `/api/local/download/${encodeURIComponent(baseName)}`;
  a.href = getApiUrl(url);
  a.download = baseName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
};

export const uploadFileToLocal = async (file: File, subPath: string = '') => {
  const formData = new FormData();
  formData.append('file', file);
  if (subPath) formData.append('path', subPath);
  const response = await fetch(getApiUrl('/api/local/upload'), {
    method: 'POST',
    body: formData,
  });
  return response.json();
};

// Browser File System Access API
export async function pickLocalDirectory() {
  if (!('showDirectoryPicker' in window)) {
    throw new Error('Your browser does not support the File System Access API');
  }
  const handle = await (window as any).showDirectoryPicker();
  return handle;
}

export async function listDirectoryContents(dirHandle: any) {
  const files = [];
  for await (const entry of dirHandle.values()) {
    const file = entry.kind === 'file' ? await entry.getFile() : null;
    files.push({
      filename: entry.name,
      isDirectory: entry.kind === 'directory',
      size: file ? file.size : 0,
      mtime: file ? new Date(file.lastModified) : new Date(),
      handle: entry
    });
  }
  return files;
}
