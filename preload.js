const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getConfig: () => ipcRenderer.invoke('get-config'),
  getAvatar: () => ipcRenderer.invoke('get-avatar'),
  chat: (history) => ipcRenderer.invoke('chat', history),
  tts: (text) => ipcRenderer.invoke('tts', text),
  getProfile: () => ipcRenderer.invoke('get-profile'),
  saveProfile: (profile) => ipcRenderer.invoke('save-profile', profile),
  getChat: () => ipcRenderer.invoke('get-chat'),
  saveChat: (historyArr) => ipcRenderer.invoke('save-chat', historyArr),
  genJson: (prompt, schema) => ipcRenderer.invoke('gen-json', { prompt, schema })
});
