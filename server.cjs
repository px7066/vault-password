var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// server.ts
var server_exports = {};
__export(server_exports, {
  startServer: () => startServer
});
module.exports = __toCommonJS(server_exports);
var import_express = __toESM(require("express"), 1);
var import_path = __toESM(require("path"), 1);
var import_ssh2 = require("ssh2");
var import_multer = __toESM(require("multer"), 1);
var import_fs = __toESM(require("fs"), 1);
var import_cors = __toESM(require("cors"), 1);
var import_os = __toESM(require("os"), 1);
var import_ws = require("ws");
var import_http = require("http");
var app = (0, import_express.default)();
var httpServer = (0, import_http.createServer)(app);
var tempUploadsDir = import_path.default.join(import_os.default.tmpdir(), "vaultmaster_uploads");
if (!import_fs.default.existsSync(tempUploadsDir)) {
  import_fs.default.mkdirSync(tempUploadsDir, { recursive: true });
}
var upload = (0, import_multer.default)({ dest: tempUploadsDir });
var getLocalWorkspacePath = () => {
  const desktopPath = import_path.default.join(import_os.default.homedir(), "Desktop");
  if (import_fs.default.existsSync(desktopPath)) {
    return desktopPath;
  }
  return tempUploadsDir;
};
var getSafeLocalPath = (subPath) => {
  const baseDir = getLocalWorkspacePath();
  const safeSubPath = (subPath || ".").replace(/\\/g, "/").replace(/^\/+/, "");
  const targetPath = import_path.default.join(baseDir, safeSubPath);
  if (!targetPath.startsWith(baseDir)) {
    throw new Error("Invalid path");
  }
  return targetPath;
};
app.use((0, import_cors.default)());
app.use(import_express.default.json());
app.post("/api/local/upload", upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, error: "No file uploaded" });
  try {
    const localDir = getSafeLocalPath(req.body.path || "");
    const originalName = import_path.default.basename(req.file.originalname.replace(/\\/g, "/"));
    const targetPath = import_path.default.join(localDir, originalName);
    import_fs.default.mkdirSync(import_path.default.dirname(targetPath), { recursive: true });
    if (import_fs.default.existsSync(targetPath)) {
      import_fs.default.unlinkSync(targetPath);
    }
    import_fs.default.renameSync(req.file.path, targetPath);
    res.json({ success: true });
  } catch (err) {
    if (req.file) import_fs.default.unlinkSync(req.file.path);
    res.status(500).json({ success: false, error: err.message });
  }
});
var wss = new import_ws.WebSocketServer({ noServer: true });
httpServer.on("upgrade", (request, socket, head) => {
  const url = request.url || "";
  if (url.startsWith("/ssh")) {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit("connection", ws, request);
    });
  }
});
wss.on("connection", (ws) => {
  let conn = null;
  let shell = null;
  let termCols = 80;
  let termRows = 24;
  ws.on("message", (message) => {
    const data = JSON.parse(message.toString());
    if (data.type === "init") {
      const { host, port, username, password } = data.config;
      conn = new import_ssh2.Client();
      conn.on("ready", () => {
        ws.send(JSON.stringify({ type: "status", data: "SSH Connection Established\r\n" }));
        conn?.shell({ term: "xterm-256color", cols: termCols, rows: termRows }, (err, stream) => {
          if (err) {
            ws.send(JSON.stringify({ type: "error", data: err.message }));
            return;
          }
          shell = stream;
          stream.on("data", (d) => {
            ws.send(JSON.stringify({ type: "data", data: d.toString() }));
          });
          stream.on("close", () => {
            ws.send(JSON.stringify({ type: "status", data: "\r\nConnection Closed" }));
            ws.close();
          });
        });
      }).on("error", (err) => {
        ws.send(JSON.stringify({ type: "error", data: err.message }));
      }).connect({
        host,
        port: port || 22,
        username,
        password
      });
    } else if (data.type === "input") {
      if (shell) {
        shell.write(data.data);
      }
    } else if (data.type === "resize") {
      termRows = data.rows;
      termCols = data.cols;
      if (shell) {
        shell.setWindow(data.rows, data.cols, 0, 0);
      }
    }
  });
  ws.on("close", () => {
    if (conn) conn.end();
  });
});
var getSSHClient = (config) => {
  return new Promise((resolve, reject) => {
    const conn = new import_ssh2.Client();
    conn.on("ready", () => resolve(conn)).on("error", (err) => reject(err)).connect({
      host: config.host,
      port: config.port || 22,
      username: config.username,
      password: config.password
    });
  });
};
app.post("/api/ssh/test", async (req, res) => {
  const { host, port, username, password } = req.body;
  try {
    const conn = await getSSHClient({ host, port, username, password });
    conn.end();
    res.json({ success: true, message: "Connected successfully" });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
app.post("/api/ssh/exec", async (req, res) => {
  const { host, port, username, password, command } = req.body;
  try {
    const conn = await getSSHClient({ host, port, username, password });
    conn.exec(command, (err, stream) => {
      if (err) {
        conn.end();
        return res.status(500).json({ success: false, error: err.message });
      }
      let output = "";
      let stderr = "";
      stream.on("close", (code, signal) => {
        conn.end();
        res.json({ success: true, output, stderr, code });
      }).on("data", (data) => {
        output += data.toString();
      }).stderr.on("data", (data) => {
        stderr += data.toString();
      });
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
app.get("/api/local/list", (req, res) => {
  try {
    const localDir = getSafeLocalPath(req.query.path || "");
    if (!import_fs.default.existsSync(localDir)) {
      return res.json({ success: true, list: [] });
    }
    const files = import_fs.default.readdirSync(localDir).map((name) => {
      const stats = import_fs.default.statSync(import_path.default.join(localDir, name));
      return {
        filename: name,
        size: stats.size,
        mtime: stats.mtime,
        isDirectory: stats.isDirectory()
      };
    });
    res.json({ success: true, list: files });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
app.get("/api/local/download/:name", (req, res) => {
  try {
    const localDir = getSafeLocalPath(req.query.path || "");
    const filePath = import_path.default.join(localDir, req.params.name);
    if (import_fs.default.existsSync(filePath)) {
      res.download(filePath);
    } else {
      res.status(404).send("File not found");
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
app.delete("/api/local/delete/:name", (req, res) => {
  try {
    const localDir = getSafeLocalPath(req.query.path || "");
    const filePath = import_path.default.join(localDir, req.params.name);
    if (import_fs.default.existsSync(filePath)) {
      if (import_fs.default.statSync(filePath).isDirectory()) {
        import_fs.default.rmdirSync(filePath, { recursive: true });
      } else {
        import_fs.default.unlinkSync(filePath);
      }
      res.json({ success: true });
    } else {
      res.status(404).json({ success: false, error: "File not found" });
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
app.post("/api/sftp/list", async (req, res) => {
  const { host, port, username, password, path: remotePath } = req.body;
  try {
    const conn = await getSSHClient({ host, port, username, password });
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        return res.status(500).json({ success: false, error: err.message });
      }
      sftp.readdir(remotePath || ".", (err2, list) => {
        conn.end();
        if (err2) return res.status(500).json({ success: false, error: err2.message });
        res.json({ success: true, list });
      });
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
app.get("/api/sftp/drag-download", async (req, res) => {
  const { host, port, username, password, path: remotePath } = req.query;
  if (!host || !username || !remotePath) {
    return res.status(400).send("Missing parameters");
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
      const fileName = import_path.default.posix.basename(remotePath);
      res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
      const readStream = sftp.createReadStream(remotePath);
      readStream.on("error", (err2) => {
        console.error("SFTP Read Error:", err2);
        if (!res.headersSent) {
          res.status(500).send(err2.message);
        }
        conn.end();
      });
      readStream.on("end", () => {
        conn.end();
      });
      res.on("close", () => {
        readStream.destroy();
        conn.end();
      });
      readStream.pipe(res);
    });
  } catch (err) {
    res.status(500).send(err.message);
  }
});
app.post("/api/sftp/download", async (req, res) => {
  const { host, port, username, password, path: remotePath, offset } = req.body;
  try {
    const conn = await getSSHClient({ host, port, username, password });
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        return res.status(500).json({ success: false, error: err.message });
      }
      const fileName = import_path.default.posix.basename(remotePath);
      const startOffset = parseInt(offset, 10) || 0;
      sftp.stat(remotePath, (err2, stats) => {
        if (!err2 && stats) {
          const totalSize = stats.size;
          if (startOffset > 0 && startOffset < totalSize) {
            res.setHeader("Content-Range", `bytes ${startOffset}-${totalSize - 1}/${totalSize}`);
            res.setHeader("Content-Length", totalSize - startOffset);
            res.status(206);
          } else if (startOffset >= totalSize && totalSize > 0) {
            conn.end();
            return res.status(204).end();
          } else {
            res.setHeader("Content-Length", totalSize);
          }
        }
        res.setHeader("Content-Disposition", `attachment; filename="${fileName.replace(/"/g, "")}"`);
        res.setHeader("Content-Type", "application/octet-stream");
        res.setHeader("Accept-Ranges", "bytes");
        const readStream = sftp.createReadStream(remotePath, { start: startOffset });
        readStream.on("error", (err3) => {
          console.error("SFTP Read Error:", err3);
          if (!res.headersSent) {
            res.status(500).json({ success: false, error: err3.message });
          } else {
            res.end();
          }
          conn.end();
        });
        readStream.pipe(res);
        res.on("finish", () => conn.end());
        res.on("close", () => {
          readStream.destroy();
          conn.end();
        });
      });
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
app.post("/api/sftp/upload", upload.single("file"), async (req, res) => {
  const { host, port, username, password, remotePath, offset } = req.body;
  const file = req.file;
  if (!file) {
    return res.status(400).json({ success: false, error: "No file uploaded" });
  }
  try {
    const conn = await getSSHClient({ host, port, username, password });
    const safeOrigName = file.originalname.replace(/\\/g, "/");
    const destName = import_path.default.posix.basename(safeOrigName);
    const posixRemotePath = (remotePath || ".").replace(/\\/g, "/");
    const dest = import_path.default.posix.join(posixRemotePath, destName);
    const destDir = import_path.default.posix.dirname(dest);
    await new Promise((resolve, reject) => {
      conn.exec(`mkdir -p "${destDir}"`, (err, stream) => {
        if (err) return reject(err);
        stream.on("close", () => resolve()).on("data", () => {
        }).stderr.on("data", () => {
        });
      });
    });
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        import_fs.default.unlinkSync(file.path);
        return res.status(500).json({ success: false, error: err.message });
      }
      const startOffset = parseInt(offset, 10) || 0;
      if (startOffset > 0) {
        const readStream = import_fs.default.createReadStream(file.path);
        const writeStream = sftp.createWriteStream(dest, { flags: "r+", start: startOffset });
        readStream.pipe(writeStream);
        writeStream.on("close", () => {
          conn.end();
          import_fs.default.unlinkSync(file.path);
          res.json({ success: true, message: "File uploaded (resumed) successfully" });
        });
        writeStream.on("error", (err2) => {
          conn.end();
          import_fs.default.unlinkSync(file.path);
          res.status(500).json({ success: false, error: err2.message });
        });
      } else {
        sftp.fastPut(file.path, dest, (err2) => {
          conn.end();
          import_fs.default.unlinkSync(file.path);
          if (err2) return res.status(500).json({ success: false, error: err2.message });
          res.json({ success: true, message: "File uploaded successfully" });
        });
      }
    });
  } catch (err) {
    if (file) import_fs.default.unlinkSync(file.path);
    res.status(500).json({ success: false, error: err.message });
  }
});
app.post("/api/sftp/sync-remote-to-local", async (req, res) => {
  const { host, port, username, password, remotePath, offset, localPath: subPath } = req.body;
  try {
    const conn = await getSSHClient({ host, port, username, password });
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        return res.status(500).json({ success: false, error: err.message });
      }
      const fileName = import_path.default.posix.basename(remotePath);
      const localDir = getSafeLocalPath(subPath || "");
      const localPath = import_path.default.join(localDir, fileName);
      const startOffset = parseInt(offset, 10) || 0;
      if (startOffset > 0) {
        if (!import_fs.default.existsSync(localPath)) {
          sftp.fastGet(remotePath, localPath, (err2) => {
            conn.end();
            if (err2) return res.status(500).json({ success: false, error: err2.message });
            res.json({ success: true, message: "Synced to local" });
          });
          return;
        }
        const readStream = sftp.createReadStream(remotePath, { start: startOffset });
        const writeStream = import_fs.default.createWriteStream(localPath, { flags: "r+", start: startOffset });
        readStream.pipe(writeStream);
        let errorSent = false;
        writeStream.on("close", () => {
          if (!errorSent) {
            conn.end();
            res.json({ success: true, message: "Synced to local (resumed)" });
          }
        });
        writeStream.on("error", (err2) => {
          errorSent = true;
          conn.end();
          res.status(500).json({ success: false, error: err2.message });
        });
        readStream.on("error", (err2) => {
          errorSent = true;
          conn.end();
          res.status(500).json({ success: false, error: err2.message });
        });
      } else {
        sftp.fastGet(remotePath, localPath, (err2) => {
          conn.end();
          if (err2) return res.status(500).json({ success: false, error: err2.message });
          res.json({ success: true, message: "Synced to local" });
        });
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
app.post("/api/sftp/sync-local-to-remote", async (req, res) => {
  const { host, port, username, password, fileName, remotePath: remoteDir, offset, localPath: subPath } = req.body;
  try {
    const localDir = getSafeLocalPath(subPath || "");
    const localPath = import_path.default.join(localDir, fileName);
    if (!import_fs.default.existsSync(localPath)) {
      return res.status(404).json({ success: false, error: "Local file not found" });
    }
    const conn = await getSSHClient({ host, port, username, password });
    const safeName = fileName.replace(/\\/g, "/");
    const destName = import_path.default.posix.basename(safeName);
    const posixRemotePath = (remoteDir || ".").replace(/\\/g, "/");
    const remotePath = import_path.default.posix.join(posixRemotePath, destName);
    const destDir = import_path.default.posix.dirname(remotePath);
    await new Promise((resolve, reject) => {
      conn.exec(`mkdir -p "${destDir}"`, (err, stream) => {
        if (err) return reject(err);
        stream.on("close", () => resolve()).on("data", () => {
        }).stderr.on("data", () => {
        });
      });
    });
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        return res.status(500).json({ success: false, error: err.message });
      }
      const startOffset = parseInt(offset, 10) || 0;
      if (startOffset > 0) {
        const readStream = import_fs.default.createReadStream(localPath, { start: startOffset });
        const writeStream = sftp.createWriteStream(remotePath, { flags: "r+", start: startOffset });
        readStream.pipe(writeStream);
        let errorSent = false;
        writeStream.on("close", () => {
          if (!errorSent) {
            conn.end();
            res.json({ success: true, message: "Synced to remote (resumed)" });
          }
        });
        writeStream.on("error", (err2) => {
          errorSent = true;
          conn.end();
          res.status(500).json({ success: false, error: err2.message });
        });
        readStream.on("error", (err2) => {
          errorSent = true;
          conn.end();
          res.status(500).json({ success: false, error: err2.message });
        });
      } else {
        sftp.fastPut(localPath, remotePath, (err2) => {
          conn.end();
          if (err2) return res.status(500).json({ success: false, error: err2.message });
          res.json({ success: true, message: "Synced to remote" });
        });
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
app.delete("/api/sftp/delete", async (req, res) => {
  const { host, port, username, password, remotePath } = req.body;
  try {
    const conn = await getSSHClient({ host, port, username, password });
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        return res.status(500).json({ success: false, error: err.message });
      }
      sftp.unlink(remotePath, (err2) => {
        if (err2) {
          sftp.rmdir(remotePath, (err22) => {
            conn.end();
            if (err22) return res.status(500).json({ success: false, error: err22.message });
            res.json({ success: true, message: "Remote directory deleted" });
          });
        } else {
          conn.end();
          res.json({ success: true, message: "Remote file deleted" });
        }
      });
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
function startServer() {
  return new Promise(async (resolve, reject) => {
    try {
      if (process.env.NODE_ENV !== "production") {
        const { createServer: createViteServer } = await import("vite");
        const vite = await createViteServer({
          server: { middlewareMode: true },
          appType: "spa"
        });
        app.use(vite.middlewares);
      } else {
        app.use(import_express.default.static(import_path.default.join(__dirname, "dist")));
        app.get("*", (req, res) => {
          res.sendFile(import_path.default.join(__dirname, "dist", "index.html"));
        });
      }
      const defaultPort = process.versions.electron ? "46310" : "3000";
      const initialPort = parseInt(process.env.APP_PORT || defaultPort, 10);
      const server = httpServer.listen(initialPort, "0.0.0.0", () => {
        const addr = server.address();
        const actualPort = typeof addr === "string" ? initialPort : addr?.port || initialPort;
        console.log(`Server running at http://0.0.0.0:${actualPort}`);
        resolve(actualPort);
      });
      server.on("error", (e) => {
        if (e.code === "EADDRINUSE") {
          console.log(`Port ${initialPort} in use, retrying with random port...`);
          server.close();
          const retryServer = httpServer.listen(0, "0.0.0.0", () => {
            const addr = retryServer.address();
            const actualPort = typeof addr === "string" ? 0 : addr?.port || 0;
            console.log(`Server running at http://0.0.0.0:${actualPort}`);
            resolve(actualPort);
          });
          retryServer.on("error", reject);
        } else {
          reject(e);
        }
      });
    } catch (e) {
      reject(e);
    }
  });
}
var isMain = process.argv[1] && (process.argv[1].endsWith("server.ts") || process.argv[1].endsWith("server.cjs"));
if (isMain || !process.env.NODE_ENV || process.env.NODE_ENV === "development") {
  startServer().catch(console.error);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  startServer
});
