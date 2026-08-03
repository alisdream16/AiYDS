// Masaustu kabugu: yerel sunucuyu baslatir ve pencerede acar.
// Ayni sistem Railway'de "npm start" ile web olarak calisir.
require('dotenv').config();
process.env.PORT = process.env.PORT || '4823';

require('./server/index.js'); // sunucuyu baslat

const { app, BrowserWindow } = require('electron');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'AiYDS Hoca',
    backgroundColor: '#0f1220'
  });
  win.setMenuBarVisibility(false);
  win.webContents.on('console-message', (_e, level, message) => {
    if (level >= 2) console.log('[renderer]', message);
  });
  win.loadURL('http://localhost:' + process.env.PORT);
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
