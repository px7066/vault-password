# VaultMaster

一个安全的密码管理和 SSH 连接桌面应用。

![密码管理界面](img/first.png)

![新增界面](img/second.png)

![SSH连接界面](img/third.png)

![ssh连接界面](img/four.png)

![sftp连接界面](img/five.png)

## 功能特性

- **密码管理** - 安全存储和管理密码，支持加密存储
- **SSH 连接** - 通过 WebSocket 实现实时 SSH 终端
- **SFTP 文件传输** - 支持上传、下载、同步文件
- **数据导入导出** - 支持 Excel 格式的数据导入导出

## 项目结构

```
vault-password/
├── src/
│   ├── components/          # React 组件
│   │   ├── PasswordList.tsx       # 密码列表组件
│   │   ├── PasswordForm.tsx        # 密码表单组件
│   │   ├── Sidebar.tsx             # 侧边栏组件
│   │   ├── UnlockScreen.tsx        # 解锁屏幕组件
│   │   ├── DataManagementModal.tsx # 数据管理弹窗
│   │   └── ServerManagementModal.tsx # 服务器管理弹窗
│   ├── lib/
│   │   ├── crypto.ts         # 加密工具
│   │   ├── utils.ts           # 通用工具
│   │   └── exportImport.ts    # 导入导出功能
│   ├── services/
│   │   ├── localFilesService.ts    # 本地文件服务
│   │   └── sshService.ts            # SSH 服务
│   ├── App.tsx               # 主应用组件
│   ├── main.tsx              # 入口文件
│   ├── index.css             # 全局样式
│   └── types.ts              # 类型定义
├── server.ts                 # Express 服务器 (SSH/SFTP 端点)
├── main.cjs                  # Electron 主进程
├── package.json
└── vite.config.ts
```

## 技术栈

- **前端**: React 19 + TypeScript + Vite + TailwindCSS
- **桌面**: Electron
- **后端**: Express + WebSocket (SSH Terminal)
- **加密**: CryptoJS (AES-256)
- **SSH**: ssh2
- **终端**: xterm.js

## 本地运行

**前置要求**: Node.js

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 或启动 Electron 开发模式
npm run dev:electron
```

## 构建

```bash
# 构建 Electron 应用
npm run dist:win
```

构建完成后，安装包位于 `release/` 目录。

## API 端点

### SSH
- `POST /api/ssh/test` - 测试 SSH 连接
- `POST /api/ssh/exec` - 执行远程命令

### SFTP
- `POST /api/sftp/list` - 列出远程目录
- `POST /api/sftp/download` - 下载文件
- `POST /api/sftp/upload` - 上传文件
- `POST /api/sftp/sync-remote-to-local` - 同步远程到本地
- `POST /api/sftp/sync-local-to-remote` - 同步本地上传到远程
- `DELETE /api/sftp/delete` - 删除远程文件/目录

### 本地文件
- `GET /api/local/list` - 列出本地目录
- `GET /api/local/download/:name` - 下载本地文件
- `DELETE /api/local/delete/:name` - 删除本地文件
- `POST /api/local/upload` - 上传到本地工作区
