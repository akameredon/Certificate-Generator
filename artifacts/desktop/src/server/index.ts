import { createServer } from "node:http";
import { createDb } from "./db";
import { createApp } from "./app";

interface StartOptions {
  dbPath: string;
  staticPath: string;
}

/**
 * Start the embedded Express + SQLite server.
 * Returns the port number it bound to (OS-assigned).
 */
export async function startServer({ dbPath, staticPath }: StartOptions): Promise<number> {
  const db = createDb(dbPath);
  const app = createApp(db, staticPath);
  const server = createServer(app);

  return new Promise<number>((resolve, reject) => {
    // Port 0 → OS picks a free port → guaranteed no conflicts
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        reject(new Error("Server failed to bind to a port"));
        return;
      }
      console.log(`[CertiGen] Embedded server on http://127.0.0.1:${addr.port}`);
      resolve(addr.port);
    });
    server.on("error", reject);
  });
}
