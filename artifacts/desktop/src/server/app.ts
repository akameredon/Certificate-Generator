import express, { type Express } from "express";
import cors from "cors";
import { join } from "node:path";
import type { DB } from "./db";
import { createTemplatesRouter } from "./routes/templates";
import { createJobsRouter } from "./routes/jobs";

export function createApp(db: DB, staticPath: string): Express {
  const app = express();

  app.use(cors({ origin: "*" }));
  app.use(express.json({ limit: "25mb" }));
  app.use(express.urlencoded({ extended: true, limit: "25mb" }));

  // ── API ─────────────────────────────────────────────────────────────────
  app.use("/api", createTemplatesRouter(db));
  app.use("/api", createJobsRouter(db));
  app.get("/api/healthz", (_req, res) => res.json({ status: "ok", offline: true }));

  // ── Static React app ────────────────────────────────────────────────────
  app.use(express.static(staticPath));

  // Let React Router handle all non-API paths
  app.get("*", (_req, res) => {
    res.sendFile(join(staticPath, "index.html"));
  });

  return app;
}
