const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');
const http = require('http');
const fs = require('fs');

let mainWindow = null;
let server = null;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.txt': 'text/plain; charset=utf-8'
};

function startLocalServer(baseDir) {
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      try {
        const parsedUrl = new URL(req.url, 'http://127.0.0.1');
        let pathname = decodeURIComponent(parsedUrl.pathname);
        if (pathname === '/' || pathname === '') {
          pathname = '/index.html';
        }

        let filePath = path.normalize(path.join(baseDir, pathname));

        // Prevent path traversal
        if (!filePath.startsWith(baseDir)) {
          res.writeHead(403);
          res.end('Access Denied');
          return;
        }

        if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
          filePath = path.join(filePath, 'index.html');
        }

        if (!fs.existsSync(filePath)) {
          // Check for .html extension
          if (fs.existsSync(filePath + '.html')) {
            filePath = filePath + '.html';
          } else {
            // Fallback to 404 or index for SPA
            const notFoundPath = path.join(baseDir, '404.html');
            if (fs.existsSync(notFoundPath)) {
              filePath = notFoundPath;
            } else {
              res.writeHead(404);
              res.end('Not Found');
              return;
            }
          }
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';

        res.writeHead(200, {
          'Content-Type': contentType,
          'Cache-Control': 'no-cache'
        });

        const stream = fs.createReadStream(filePath);
        stream.pipe(res);
      } catch (err) {
        res.writeHead(500);
        res.end('Internal Server Error: ' + err.message);
      }
    });

    // Stable localStorage origin keeps campaign and garage progress across launches.
    srv.listen(37847, '127.0.0.1', () => {
      const port = srv.address().port;
      resolve({ server: srv, port });
    });

    srv.on('error', reject);
  });
}

async function createWindow() {
  const outDir = path.resolve(__dirname, '..', 'out');
  const serverInfo = await startLocalServer(outDir);
  server = serverInfo.server;
  const port = serverInfo.port;

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    fullscreen: true,
    fullscreenable: true,
    resizable: true,
    center: true,
    title: 'ODYSSEY: Rally Horizon',
    backgroundColor: '#121616',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false
    }
  });

  Menu.setApplicationMenu(null);

  // F11 and Alt+Enter switch between immersive borderless fullscreen and
  // a normal resizable window without consuming the game's Escape/pause key.
  mainWindow.webContents.on('before-input-event', (event, input) => {
    const toggleFullscreen = input.key === 'F11' || (input.key === 'Enter' && input.alt);
    if (input.type === 'keyDown' && toggleFullscreen && !input.isAutoRepeat) {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  mainWindow.loadURL(`http://127.0.0.1:${port}/`);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Stable origin keeps campaign/localStorage progress available after restarting Windows.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.show(); mainWindow.focus(); } });
  app.whenReady().then(createWindow).catch(error => { console.error('Could not open ODYSSEY:', error); app.quit(); });
}

app.on('window-all-closed', () => {
  if (server) {
    server.close();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
