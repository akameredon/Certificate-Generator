import { app, BrowserWindow, shell, dialog, Menu } from "electron";
import { join } from "path";
import { startServer } from "./server/index";

// Prevent multiple instances
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;
let serverPort: number | null = null;

function createWindow(port: number) {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 860,
    minWidth: 1000,
    minHeight: 640,
    title: "CertiGen — Certificate Generator",
    webPreferences: {
      preload: join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
      // Allow loading localhost resources
      webSecurity: true,
    },
    backgroundColor: "#1e3a8a",
    show: false,
  });

  // Show window once content is ready (prevents white flash)
  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });

  // Load the React app served by the embedded Express server
  mainWindow.loadURL(`http://127.0.0.1:${port}`);

  // Open external links in system browser, not Electron window
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  // Build minimal menu
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: "CertiGen",
      submenu: [
        { label: "About CertiGen", role: "about" },
        { type: "separator" },
        { label: "Quit CertiGen", accelerator: "CmdOrCtrl+Q", click: () => app.quit() },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" }, { role: "redo" }, { type: "separator" },
        { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "reload" }, { role: "forceReload" }, { type: "separator" },
        { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(async () => {
  // Database lives in user's app data folder (persists across updates)
  const dbPath = join(app.getPath("userData"), "certigen.db");

  // Static React files — in packaged app they're in resources/app/
  const staticPath = app.isPackaged
    ? join(process.resourcesPath, "app")
    : join(__dirname, "../../certigen/dist");

  console.log("[CertiGen] DB path:", dbPath);
  console.log("[CertiGen] Static path:", staticPath);
  console.log("[CertiGen] Starting embedded server…");

  try {
    serverPort = await startServer({ dbPath, staticPath });
    createWindow(serverPort);
  } catch (err) {
    console.error("[CertiGen] Failed to start server:", err);
    dialog.showErrorBox("Startup Error", String(err));
    app.quit();
  }

  // Re-focus app on macOS dock click when no windows are open
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0 && serverPort) {
      createWindow(serverPort);
    }
  });
});

// Second instance: focus existing window
app.on("second-instance", () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

// Quit when all windows closed (except macOS)
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
