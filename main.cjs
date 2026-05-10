const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 850,
    icon: path.join(__dirname, 'dist', 'icon.png'),
    titleBarStyle: 'hidden',
    title: 'VaultMaster',
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  // Hide the menu bar
  mainWindow.setMenuBarVisibility(false);
  Menu.setApplicationMenu(null);

  // Allow F12 to toggle DevTools
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F12') {
      mainWindow.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  // In production, load the built index.html. In dev, use the vite server port.
  const isDev = !app.isPackaged && process.env.NODE_ENV !== 'production';
  
  if (isDev) {
    // Wait for vite to start
    mainWindow.loadURL('http://localhost:3000');
  } else {
    // Start the bundled express server
    try {
      process.env.NODE_ENV = 'production';
      const { startServer } = require('./server.cjs');
      startServer()
        .then((port) => {
          mainWindow.loadURL('http://localhost:' + port);
        })
        .catch(e => {
          console.error('Failed to start server:', e);
          mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));
        });
    } catch (e) {
      console.error('Failed to require server:', e);
      mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));
    }
  }

  mainWindow.on('closed', function () {
    mainWindow = null;
  });
}

app.on('ready', createWindow);

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', function () {
  if (mainWindow === null) createWindow();
});
