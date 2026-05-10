function getApiUrl(path: string) {
  const isFile = window.location.protocol === 'file:';
  const base = isFile ? 'http://localhost:46310' : '';
  return `${base}${path}`;
}

export interface ServerConfig {
  host: string;
  port?: number;
  username?: string;
  password?: string;
}

export const testSSHConnection = async (config: ServerConfig) => {
  const response = await fetch(getApiUrl('/api/ssh/test'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
  return response.json();
};

export const executeSSHCommand = async (config: ServerConfig, command: string) => {
  const response = await fetch(getApiUrl('/api/ssh/exec'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...config, command }),
  });
  return response.json();
};

export const listSFTPFiles = async (config: ServerConfig, path?: string) => {
  const response = await fetch(getApiUrl('/api/sftp/list'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...config, path }),
  });
  return response.json();
};

export const downloadSFTPFile = async (config: ServerConfig, remotePath: string) => {
  const response = await fetch(getApiUrl('/api/sftp/download'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...config, path: remotePath }),
  });
  
  if (!response.ok) throw new Error('Download failed');
  
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = remotePath.split('/').pop() || 'download';
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
  document.body.removeChild(a);
};

export const uploadSFTPFile = async (config: ServerConfig, file: File, remotePath?: string) => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('host', config.host);
  formData.append('port', (config.port || 22).toString());
  formData.append('username', config.username || '');
  formData.append('password', config.password || '');
  if (remotePath) formData.append('remotePath', remotePath);

  const response = await fetch(getApiUrl('/api/sftp/upload'), {
    method: 'POST',
    body: formData,
  });
  return response.json();
};

export const deleteRemoteFile = async (config: ServerConfig, remotePath: string) => {
  const response = await fetch(getApiUrl('/api/sftp/delete'), {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...config, remotePath }),
  });
  return response.json();
};

export const syncRemoteToLocal = async (config: ServerConfig, remotePath: string, localPath: string = '') => {
  const response = await fetch(getApiUrl('/api/sftp/sync-remote-to-local'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...config, remotePath, localPath }),
  });
  return response.json();
};

export const syncLocalToRemote = async (config: ServerConfig, localFileName: string, remoteDir?: string, localPath: string = '') => {
  const response = await fetch(getApiUrl('/api/sftp/sync-local-to-remote'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...config, fileName: localFileName, remotePath: remoteDir, localPath }),
  });
  return response.json();
};
