import express from 'express';
import path from 'path';
import { Client } from 'ssh2';
import multer from 'multer';
import fs from 'fs';
import cors from 'cors';
import os from 'os';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer } from 'http';

const app = express();
const httpServer = createServer(app);
const port = 3000;
const tempUploadsDir = path.join(os.tmpdir(), 'vaultmaster_uploads');
if (!fs.existsSync(tempUploadsDir)) {
  fs.mkdirSync(tempUploadsDir, { recursive: true });
}
const upload = multer({ dest: tempUploadsDir });

// Helper to get local workspace path
const getLocalWorkspacePath = () => {
  const desktopPath = path.join(os.homedir(), 'Desktop');
  if (fs.existsSync(desktopPath)) {
    return desktopPath;
  }
  return tempUploadsDir;
};

const getSafeLocalPath = (subPath: string) => {
  const baseDir = getLocalWorkspacePath();
  const safeSubPath = (subPath || '.').replace(/\\/g, '/').replace(/^\/+/, '');
  const targetPath = path.join(baseDir, safeSubPath);
  if (!targetPath.startsWith(baseDir)) {
    throw new Error('Invalid path');
  }
  return targetPath;
};

app.use(cors());
app.use(express.json());

app.post('/api/local/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, error: 'No file uploaded' });
  
  try {
    const localDir = getSafeLocalPath(req.body.path || '');
    const originalName = path.basename(req.file.originalname.replace(/\\/g, '/'));
    const targetPath = path.join(localDir, originalName);
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
    fs.renameSync(req.file.path, targetPath);
    res.json({ success: true });
  } catch (err: any) {
    if (req.file) fs.unlinkSync(req.file.path);
    res.status(500).json({ success: false, error: err.message });
  }
});

// --- WebSocket for SSH Terminal ---
const wss = new WebSocketServer({ noServer: true });

httpServer.on('upgrade', (request, socket, head) => {
  const url = request.url || '';
  if (url.startsWith('/ssh')) {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  }
});

wss.on('connection', (ws: WebSocket) => {
  let conn: Client | null = null;
  let shell: any = null;
  let termCols = 80;
  let termRows = 24;

  ws.on('message', (message: any) => {
    const data = JSON.parse(message.toString());

    if (data.type === 'init') {
      const { host, port, username, password } = data.config;
      conn = new Client();
      conn.on('ready', () => {
        ws.send(JSON.stringify({ type: 'status', data: 'SSH Connection Established\r\n' }));
        conn?.shell({ term: 'xterm-256color', cols: termCols, rows: termRows }, (err, stream) => {
          if (err) {
            ws.send(JSON.stringify({ type: 'error', data: err.message }));
            return;
          }
          shell = stream;
          stream.on('data', (d: any) => {
            ws.send(JSON.stringify({ type: 'data', data: d.toString() }));
          });
          stream.on('close', () => {
            ws.send(JSON.stringify({ type: 'status', data: '\r\nConnection Closed' }));
            ws.close();
          });
        });
      }).on('error', (err) => {
        ws.send(JSON.stringify({ type: 'error', data: err.message }));
      }).connect({
        host,
        port: port || 22,
        username,
        password,
      });
    } else if (data.type === 'input') {
      if (shell) {
        shell.write(data.data);
      }
    } else if (data.type === 'resize') {
      termRows = data.rows;
      termCols = data.cols;
      if (shell) {
        shell.setWindow(data.rows, data.cols, 0, 0);
      }
    }
  });

  ws.on('close', () => {
    if (conn) conn.end();
  });
});

const getSSHClient = (config: any) => {
  return new Promise<Client>((resolve, reject) => {
    const conn = new Client();
    conn.on('ready', () => resolve(conn))
        .on('error', (err) => reject(err))
        .connect({
          host: config.host,
          port: config.port || 22,
          username: config.username,
          password: config.password,
        });
  });
};

// --- SSH Endpoints ---

app.post('/api/ssh/test', async (req, res) => {
  const { host, port, username, password } = req.body;
  try {
    const conn = await getSSHClient({ host, port, username, password });
    conn.end();
    res.json({ success: true, message: 'Connected successfully' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/ssh/exec', async (req, res) => {
  const { host, port, username, password, command } = req.body;
  try {
    const conn = await getSSHClient({ host, port, username, password });
    conn.exec(command, (err, stream) => {
      if (err) {
        conn.end();
        return res.status(500).json({ success: false, error: err.message });
      }
      let output = '';
      let stderr = '';
      stream.on('close', (code: number, signal: any) => {
        conn.end();
        res.json({ success: true, output, stderr, code });
      }).on('data', (data: any) => {
        output += data.toString();
      }).stderr.on('data', (data: any) => {
        stderr += data.toString();
      });
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// --- SFTP Endpoints ---

// --- Local Workspace Endpoints ---
app.get('/api/local/list', (req, res) => {
  try {
    const localDir = getSafeLocalPath((req.query.path as string) || '');
    if (!fs.existsSync(localDir)) {
      return res.json({ success: true, list: [] });
    }
    const files = fs.readdirSync(localDir).map(name => {
      const stats = fs.statSync(path.join(localDir, name));
      return {
        filename: name,
        size: stats.size,
        mtime: stats.mtime,
        isDirectory: stats.isDirectory()
      };
    });
    res.json({ success: true, list: files });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/local/download/:name', (req, res) => {
  try {
    const localDir = getSafeLocalPath((req.query.path as string) || '');
    const filePath = path.join(localDir, req.params.name);
    if (fs.existsSync(filePath)) {
      res.download(filePath);
    } else {
      res.status(404).send('File not found');
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/local/delete/:name', (req, res) => {
  try {
    const localDir = getSafeLocalPath((req.query.path as string) || '');
    const filePath = path.join(localDir, req.params.name);
    if (fs.existsSync(filePath)) {
      if (fs.statSync(filePath).isDirectory()) {
        fs.rmdirSync(filePath, { recursive: true });
      } else {
        fs.unlinkSync(filePath);
      }
      res.json({ success: true });
    } else {
      res.status(404).json({ success: false, error: 'File not found' });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/sftp/list', async (req, res) => {
  const { host, port, username, password, path: remotePath } = req.body;
  try {
    const conn = await getSSHClient({ host, port, username, password });
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        return res.status(500).json({ success: false, error: err.message });
      }
      sftp.readdir(remotePath || '.', (err, list) => {
        conn.end();
        if (err) return res.status(500).json({ success: false, error: err.message });
        res.json({ success: true, list });
      });
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/sftp/drag-download', async (req, res) => {
  const { host, port, username, password, path: remotePath } = req.query as any;
  if (!host || !username || !remotePath) {
    return res.status(400).send('Missing parameters');
  }
  
  try {
    const conn = await getSSHClient({ 
      host, 
      port: parseInt(port, 10), 
      username, 
      password 
    });
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        return res.status(500).send(err.message);
      }
      
      const fileName = path.posix.basename(remotePath);
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      
      // Use a read stream for the remote file
      const readStream = sftp.createReadStream(remotePath);
      
      readStream.on('error', (err) => {
        console.error('SFTP Read Error:', err);
        if (!res.headersSent) {
          res.status(500).send(err.message);
        }
        conn.end();
      });

      readStream.on('end', () => {
        conn.end();
      });

      // Handle response close (user cancels download)
      res.on('close', () => {
        readStream.destroy();
        conn.end();
      });

      readStream.pipe(res);
    });
  } catch (err: any) {
    res.status(500).send(err.message);
  }
});

app.post('/api/sftp/download', async (req, res) => {
  const { host, port, username, password, path: remotePath, offset } = req.body;
  try {
    const conn = await getSSHClient({ host, port, username, password });
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        return res.status(500).json({ success: false, error: err.message });
      }
      
      const fileName = path.posix.basename(remotePath);
      const startOffset = parseInt(offset, 10) || 0;
      
      sftp.stat(remotePath, (err, stats) => {
        if (!err && stats) {
          const totalSize = stats.size;
          if (startOffset > 0 && startOffset < totalSize) {
            res.setHeader('Content-Range', `bytes ${startOffset}-${totalSize - 1}/${totalSize}`);
            res.setHeader('Content-Length', totalSize - startOffset);
            res.status(206);
          } else if (startOffset >= totalSize && totalSize > 0) {
            // Already finished or offset beyond file
            conn.end();
            return res.status(204).end();
          } else {
            res.setHeader('Content-Length', totalSize);
          }
        }
        
        res.setHeader('Content-Disposition', `attachment; filename="${fileName.replace(/"/g, '')}"`);
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Accept-Ranges', 'bytes');

        const readStream = sftp.createReadStream(remotePath, { start: startOffset });
        
        readStream.on('error', (err) => {
          console.error('SFTP Read Error:', err);
          if (!res.headersSent) {
            res.status(500).json({ success: false, error: err.message });
          } else {
            res.end();
          }
          conn.end();
        });

        readStream.pipe(res);
        
        res.on('finish', () => conn.end());
        res.on('close', () => {
          readStream.destroy();
          conn.end();
        });
      });
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/sftp/upload', upload.single('file'), async (req, res) => {
  const { host, port, username, password, remotePath, offset } = req.body;
  const file = req.file;

  if (!file) {
    return res.status(400).json({ success: false, error: 'No file uploaded' });
  }

  try {
    const conn = await getSSHClient({ host, port, username, password });
    
    // Ensure remote directory exists
    const safeOrigName = file.originalname.replace(/\\/g, '/');
    const destName = path.posix.basename(safeOrigName);
    const posixRemotePath = (remotePath || '.').replace(/\\/g, '/');
    const dest = path.posix.join(posixRemotePath, destName);
    const destDir = path.posix.dirname(dest);
    
    await new Promise<void>((resolve, reject) => {
      conn.exec(`mkdir -p "${destDir}"`, (err, stream) => {
        if (err) return reject(err);
        stream.on('close', () => resolve()).on('data', () => {}).stderr.on('data', () => {});
      });
    });

    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        fs.unlinkSync(file!.path);
        return res.status(500).json({ success: false, error: err.message });
      }
      
      const startOffset = parseInt(offset, 10) || 0;

      if (startOffset > 0) {
        // For resumable upload, we need to append or use writeStream with flags
        const readStream = fs.createReadStream(file.path);
        const writeStream = sftp.createWriteStream(dest, { flags: 'r+', start: startOffset });
        
        readStream.pipe(writeStream);
        
        writeStream.on('close', () => {
          conn.end();
          fs.unlinkSync(file.path);
          res.json({ success: true, message: 'File uploaded (resumed) successfully' });
        });
        
        writeStream.on('error', (err) => {
          conn.end();
          fs.unlinkSync(file.path);
          res.status(500).json({ success: false, error: err.message });
        });
      } else {
        sftp.fastPut(file.path, dest, (err) => {
          conn.end();
          fs.unlinkSync(file.path);
          if (err) return res.status(500).json({ success: false, error: err.message });
          res.json({ success: true, message: 'File uploaded successfully' });
        });
      }
    });
  } catch (err: any) {
    if (file) fs.unlinkSync(file.path);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/sftp/sync-remote-to-local', async (req, res) => {
  const { host, port, username, password, remotePath, offset, localPath: subPath } = req.body;
  try {
    const conn = await getSSHClient({ host, port, username, password });
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        return res.status(500).json({ success: false, error: err.message });
      }
      const fileName = path.posix.basename(remotePath);
      const localDir = getSafeLocalPath(subPath || '');
      const localPath = path.join(localDir, fileName);
      const startOffset = parseInt(offset, 10) || 0;

      if (startOffset > 0) {
        // Ensure file exists even if we think it should
        if (!fs.existsSync(localPath)) {
          sftp.fastGet(remotePath, localPath, (err) => {
            conn.end();
            if (err) return res.status(500).json({ success: false, error: err.message });
            res.json({ success: true, message: 'Synced to local' });
          });
          return;
        }

        const readStream = sftp.createReadStream(remotePath, { start: startOffset });
        const writeStream = fs.createWriteStream(localPath, { flags: 'r+', start: startOffset });
        
        readStream.pipe(writeStream);
        
        let errorSent = false;
        writeStream.on('close', () => {
          if (!errorSent) {
            conn.end();
            res.json({ success: true, message: 'Synced to local (resumed)' });
          }
        });
        
        writeStream.on('error', (err) => {
          errorSent = true;
          conn.end();
          res.status(500).json({ success: false, error: err.message });
        });

        readStream.on('error', (err) => {
          errorSent = true;
          conn.end();
          res.status(500).json({ success: false, error: err.message });
        });
      } else {
        sftp.fastGet(remotePath, localPath, (err) => {
          conn.end();
          if (err) return res.status(500).json({ success: false, error: err.message });
          res.json({ success: true, message: 'Synced to local' });
        });
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/sftp/sync-local-to-remote', async (req, res) => {
  const { host, port, username, password, fileName, remotePath: remoteDir, offset, localPath: subPath } = req.body;
  try {
    const localDir = getSafeLocalPath(subPath || '');
    const localPath = path.join(localDir, fileName);
    if (!fs.existsSync(localPath)) {
      return res.status(404).json({ success: false, error: 'Local file not found' });
    }

    const conn = await getSSHClient({ host, port, username, password });
    
    // Ensure remote directory exists
    const safeName = fileName.replace(/\\/g, '/');
    const destName = path.posix.basename(safeName);
    const posixRemotePath = (remoteDir || '.').replace(/\\/g, '/');
    const remotePath = path.posix.join(posixRemotePath, destName);
    const destDir = path.posix.dirname(remotePath);
    
    await new Promise<void>((resolve, reject) => {
      conn.exec(`mkdir -p "${destDir}"`, (err, stream) => {
        if (err) return reject(err);
        stream.on('close', () => resolve()).on('data', () => {}).stderr.on('data', () => {});
      });
    });

    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        return res.status(500).json({ success: false, error: err.message });
      }
      const startOffset = parseInt(offset, 10) || 0;

      if (startOffset > 0) {
        const readStream = fs.createReadStream(localPath, { start: startOffset });
        const writeStream = sftp.createWriteStream(remotePath, { flags: 'r+', start: startOffset });
        
        readStream.pipe(writeStream);
        
        let errorSent = false;
        writeStream.on('close', () => {
          if (!errorSent) {
            conn.end();
            res.json({ success: true, message: 'Synced to remote (resumed)' });
          }
        });
        
        writeStream.on('error', (err) => {
          errorSent = true;
          conn.end();
          res.status(500).json({ success: false, error: err.message });
        });

        readStream.on('error', (err) => {
          errorSent = true;
          conn.end();
          res.status(500).json({ success: false, error: err.message });
        });
      } else {
        sftp.fastPut(localPath, remotePath, (err) => {
          conn.end();
          if (err) return res.status(500).json({ success: false, error: err.message });
          res.json({ success: true, message: 'Synced to remote' });
        });
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/sftp/delete', async (req, res) => {
  const { host, port, username, password, remotePath } = req.body;
  try {
    const conn = await getSSHClient({ host, port, username, password });
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        return res.status(500).json({ success: false, error: err.message });
      }
      sftp.unlink(remotePath, (err) => {
        if (err) {
          // If unlink fails, it might be a directory
          sftp.rmdir(remotePath, (err2) => {
            conn.end();
            if (err2) return res.status(500).json({ success: false, error: err2.message });
            res.json({ success: true, message: 'Remote directory deleted' });
          });
        } else {
          conn.end();
          res.json({ success: true, message: 'Remote file deleted' });
        }
      });
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// --- Vite Middleware ---

export function startServer(): Promise<number> {
  return new Promise(async (resolve, reject) => {
    try {
      if (process.env.NODE_ENV !== 'production') {
        const { createServer: createViteServer } = await import('vite');
        const vite = await createViteServer({
          server: { middlewareMode: true },
          appType: 'spa'
        });
        app.use(vite.middlewares);
      } else {
        app.use(express.static(path.join(__dirname, 'dist')));
        app.get('*', (req, res) => {
          res.sendFile(path.join(__dirname, 'dist', 'index.html'));
        });
      }

      const defaultPort = (process.versions as any).electron ? '46310' : '3000';
      const initialPort = parseInt(process.env.APP_PORT || defaultPort, 10);
      
      const server = httpServer.listen(initialPort, '0.0.0.0', () => {
        const addr = server.address();
        const actualPort = typeof addr === 'string' ? initialPort : addr?.port || initialPort;
        console.log(`Server running at http://0.0.0.0:${actualPort}`);
        resolve(actualPort);
      });

      server.on('error', (e: any) => {
        if (e.code === 'EADDRINUSE') {
          console.log(`Port ${initialPort} in use, retrying with random port...`);
          server.close();
          const retryServer = httpServer.listen(0, '0.0.0.0', () => {
            const addr = retryServer.address();
            const actualPort = typeof addr === 'string' ? 0 : addr?.port || 0;
            console.log(`Server running at http://0.0.0.0:${actualPort}`);
            resolve(actualPort);
          });
          retryServer.on('error', reject);
        } else {
          reject(e);
        }
      });
    } catch (e) {
      reject(e);
    }
  });
}

// Support running directly
const isMain = process.argv[1] && (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.cjs'));

if (isMain || !process.env.NODE_ENV || process.env.NODE_ENV === 'development') {
  startServer().catch(console.error);
}
