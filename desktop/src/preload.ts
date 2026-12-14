import { contextBridge } from 'electron';

contextBridge.exposeInMainWorld('garmentDesktop', {
  platform: process.platform,
  isDesktopApp: true,
});
