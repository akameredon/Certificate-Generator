// Preload script — runs in the renderer before page load.
// Exposes only what the renderer explicitly needs via contextBridge.
// Currently the React app talks to the embedded API via HTTP (no IPC needed).
import { contextBridge } from "electron";

contextBridge.exposeInMainWorld("certigen", {
  version: process.env.npm_package_version ?? "1.0.0",
  platform: process.platform,
  isOffline: true,
});
