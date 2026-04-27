var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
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

// server.ts
var import_express = __toESM(require("express"), 1);
var import_vite = require("vite");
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
var port = 3e3;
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
app.use((0, import_cors.default)());
app.use(import_express.default.json());
app.post("/api/local/upload", upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, error: "No file uploaded" });
  const localDir = getLocalWorkspacePath();
  const targetPath = import_path.default.join(localDir, req.file.originalname);
  try {
    if (import_fs.default.existsSync(targetPath)) {
      import_fs.default.unlinkSync(targetPath);
    }
    import_fs.default.renameSync(req.file.path, targetPath);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
var wss = new import_ws.WebSocketServer({ server: httpServer, path: "/ssh" });
wss.on("connection", (ws) => {
  let conn = null;
  let shell = null;
  ws.on("message", (message) => {
    const data = JSON.parse(message.toString());
    if (data.type === "init") {
      const { host, port: port2, username, password } = data.config;
      conn = new import_ssh2.Client();
      conn.on("ready", () => {
        ws.send(JSON.stringify({ type: "status", data: "SSH Connection Established\r\n" }));
        conn?.shell((err, stream) => {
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
        port: port2 || 22,
        username,
        password
      });
    } else if (data.type === "input") {
      if (shell) {
        shell.write(data.data);
      }
    } else if (data.type === "resize") {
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
  const { host, port: port2, username, password } = req.body;
  try {
    const conn = await getSSHClient({ host, port: port2, username, password });
    conn.end();
    res.json({ success: true, message: "Connected successfully" });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
app.post("/api/ssh/exec", async (req, res) => {
  const { host, port: port2, username, password, command } = req.body;
  try {
    const conn = await getSSHClient({ host, port: port2, username, password });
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
    const localDir = getLocalWorkspacePath();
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
  const localDir = getLocalWorkspacePath();
  const filePath = import_path.default.join(localDir, req.params.name);
  if (import_fs.default.existsSync(filePath)) {
    res.download(filePath);
  } else {
    res.status(404).send("File not found");
  }
});
app.delete("/api/local/delete/:name", (req, res) => {
  const localDir = getLocalWorkspacePath();
  const filePath = import_path.default.join(localDir, req.params.name);
  try {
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
  const { host, port: port2, username, password, path: remotePath } = req.body;
  try {
    const conn = await getSSHClient({ host, port: port2, username, password });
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
  const { host, port: port2, username, password, path: remotePath } = req.query;
  if (!host || !username || !remotePath) {
    return res.status(400).send("Missing parameters");
  }
  try {
    const conn = await getSSHClient({
      host,
      port: parseInt(port2, 10),
      username,
      password
    });
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        return res.status(500).send(err.message);
      }
      const fileName = import_path.default.basename(remotePath);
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
  const { host, port: port2, username, password, path: remotePath, offset } = req.body;
  try {
    const conn = await getSSHClient({ host, port: port2, username, password });
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        return res.status(500).json({ success: false, error: err.message });
      }
      const fileName = import_path.default.basename(remotePath);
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
  const { host, port: port2, username, password, remotePath, offset } = req.body;
  const file = req.file;
  if (!file) {
    return res.status(400).json({ success: false, error: "No file uploaded" });
  }
  try {
    const conn = await getSSHClient({ host, port: port2, username, password });
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        import_fs.default.unlinkSync(file.path);
        return res.status(500).json({ success: false, error: err.message });
      }
      const dest = import_path.default.join(remotePath || ".", file.originalname);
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
  const { host, port: port2, username, password, remotePath, offset } = req.body;
  try {
    const conn = await getSSHClient({ host, port: port2, username, password });
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        return res.status(500).json({ success: false, error: err.message });
      }
      const fileName = import_path.default.basename(remotePath);
      const localDir = getLocalWorkspacePath();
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
  const { host, port: port2, username, password, fileName, remotePath: remoteDir, offset } = req.body;
  try {
    const localDir = getLocalWorkspacePath();
    const localPath = import_path.default.join(localDir, fileName);
    if (!import_fs.default.existsSync(localPath)) {
      return res.status(404).json({ success: false, error: "Local file not found" });
    }
    const conn = await getSSHClient({ host, port: port2, username, password });
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        return res.status(500).json({ success: false, error: err.message });
      }
      const remotePath = import_path.default.join(remoteDir || ".", fileName);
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
  const { host, port: port2, username, password, remotePath } = req.body;
  try {
    const conn = await getSSHClient({ host, port: port2, username, password });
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
async function start() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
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
  httpServer.listen(port, "0.0.0.0", () => {
    console.log(`Server running at http://0.0.0.0:${port}`);
  });
}
start();
