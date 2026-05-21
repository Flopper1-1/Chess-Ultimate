const { app, BrowserWindow, Menu, ipcMain, powerSaveBlocker } = require("electron");
const path = require("path");
const discordPresence = require("./discordPresence");

let launcherWin = null;
let powerSaveBlockerId = null;
let isQuitting = false;
const APP_ICON = path.join(__dirname, "icon.png");
const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
}

if (process.platform === "win32") {
  app.setAppUserModelId("com.flopper.chessultimate");
}

function stopPowerSaveBlocker() {
  if (powerSaveBlocker && powerSaveBlockerId != null && powerSaveBlocker.isStarted(powerSaveBlockerId)) {
    powerSaveBlocker.stop(powerSaveBlockerId);
  }
  powerSaveBlockerId = null;
}

function cleanupBeforeExit() {
  stopPowerSaveBlocker();
  discordPresence.shutdown();
}

function quitCleanly() {
  if (isQuitting) return;
  isQuitting = true;
  cleanupBeforeExit();

  BrowserWindow.getAllWindows().forEach((win) => {
    try {
      if (!win.isDestroyed()) win.destroy();
    } catch (_) {}
  });

  // Hard-kill the process tree after a short grace period.
  // app.exit() alone can leave renderer subprocesses as orphans on Windows.
  setTimeout(() => process.exit(0), 400).unref();

  app.quit();
}

function createGameWindow(htmlFile) {
  const titles = {
    "index3.html": "Wilderness Chess - Don't Starve",
    "index.html":  "Chess Ultimate — Battle Edition",
    "index2.html": "Chess Balatro — The Joker's Gambit",
    "index4.html": "Terraria Chess — Mine. Fight. Conquer.",
    "index5.html": "Kerbal Space Chess - Science Mode",
  };
  const win = new BrowserWindow({
    icon: APP_ICON,
    title: titles[htmlFile] || "Chess Ultimate",
    fullscreen: true,
    frame: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false,
      preload: path.join(__dirname, "preload.js"),
    },
    backgroundColor: "#07050f",
    show: false,
  });
  win.loadFile(htmlFile);
  win.once("ready-to-show", () => win.show());
  win.on("closed", () => {
    if (isQuitting) return;
    const gameStillOpen = BrowserWindow.getAllWindows().some(w => w !== launcherWin && !w.isDestroyed());
    if (!gameStillOpen) discordPresence.setLauncher(app.getVersion());
  });
  discordPresence.setGame(htmlFile);
  Menu.setApplicationMenu(null);

  /* ESC exits fullscreen (optional UX) */
  win.webContents.on("before-input-event", (event, input) => {
    if (input.key === "Escape" && input.type === "keyDown") {
      /* Let the game handle ESC internally; don't force exit */
    }
  });
}

function createLauncher() {
  launcherWin = new BrowserWindow({
    width: 980,
    height: 720,
    minWidth: 760,
    minHeight: 600,
    resizable: true,
    frame: false,
    icon: APP_ICON,
    title: "Chess Ultimate",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false,
      preload: path.join(__dirname, "preload.js"),
    },
    backgroundColor: "#07050f",
    show: false,
  });
  launcherWin.loadFile("launcher.html");
  launcherWin.once("ready-to-show", () => launcherWin.show());
  Menu.setApplicationMenu(null);
}

app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return;

  if (powerSaveBlocker && powerSaveBlockerId == null) {
    powerSaveBlockerId = powerSaveBlocker.start("prevent-display-sleep");
  }

  if (process.platform === "darwin" && app.dock) {
    app.dock.setIcon(APP_ICON);
  }

  discordPresence.setLogPath(path.join(app.getPath("userData"), "discord-presence.log"));
  discordPresence.init();
  discordPresence.setLauncher(app.getVersion());

  ipcMain.handle("get-app-version", () => app.getVersion());
  ipcMain.handle("get-discord-presence-status", () => discordPresence.getStatus());
  ipcMain.on("discord-presence-update", (event, payload) => {
    if (!payload || typeof payload !== "object") return;
    discordPresence.updateGame(payload);
  });

  createLauncher();

  ipcMain.on("open-game", (event, file) => {
    createGameWindow(file);
    if (launcherWin && !launcherWin.isDestroyed()) launcherWin.hide();
  });

  ipcMain.on("close-app", () => {
    quitCleanly();
  });

  ipcMain.on("back-to-menu", () => {
    /* Destroy game windows so WebAudio/timers cannot keep running behind the launcher. */
    BrowserWindow.getAllWindows().forEach(w => {
      if (w !== launcherWin) {
        try {
          if (!w.isDestroyed()) w.destroy();
        } catch (_) {}
      }
    });
    if (launcherWin && !launcherWin.isDestroyed()) {
      launcherWin.setFullScreen(false);
      // Re-center the launcher window — setBounds needs x/y or it may stay oversized
      const { screen } = require("electron");
      const { width: sw, height: sh } = screen.getPrimaryDisplay().workAreaSize;
      const w = 980, h = 720;
      launcherWin.setBounds({ x: Math.round((sw - w) / 2), y: Math.round((sh - h) / 2), width: w, height: h });
      launcherWin.show();
      launcherWin.focus();
      launcherWin.webContents.reload();
    } else {
      createLauncher();
    }
    discordPresence.setLauncher(app.getVersion());
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createLauncher();
  });
});

app.on("second-instance", () => {
  if (launcherWin && !launcherWin.isDestroyed()) {
    launcherWin.show();
    launcherWin.focus();
  }
});

app.on("before-quit", () => {
  isQuitting = true;
  cleanupBeforeExit();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") quitCleanly();
});
