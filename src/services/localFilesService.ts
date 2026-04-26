export const listLocalWorkspace = async () => {
  const response = await fetch('/api/local/list');
  return response.json();
};

export const deleteLocalFile = async (fileName: string) => {
  const response = await fetch(`/api/local/delete/${fileName}`, { method: 'DELETE' });
  return response.json();
};

export const downloadLocalFileToBrowser = (fileName: string) => {
  const a = document.createElement('a');
  a.href = `/api/local/download/${fileName}`;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
};

export const uploadFileToLocal = async (file: File) => {
  const formData = new FormData();
  formData.append('file', file);
  const response = await fetch('/api/local/upload', {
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
