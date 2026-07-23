import { Router } from "express";
import { z } from "zod";
import type { DB } from "../db";
import { toTemplate } from "../schema";

const CreateBody = z.object({
  name:            z.string().min(1),
  backgroundImage: z.string().nullable().optional(),
  fields:          z.array(z.record(z.unknown())).default([]),
});

const UpdateBody = z.object({
  name:            z.string().min(1).optional(),
  backgroundImage: z.string().nullable().optional(),
  fields:          z.array(z.record(z.unknown())).optional(),
});

const IdParam = z.object({ id: z.coerce.number().int().positive() });

export function createTemplatesRouter(db: DB): Router {
  const router = Router();

  /* GET /api/templates */
  router.get("/templates", (_req, res): void => {
    const rows = db
      .prepare("SELECT * FROM templates ORDER BY updated_at DESC")
      .all();
    res.json((rows as any[]).map(toTemplate));
  });

  /* POST /api/templates */
  router.post("/templates", (req, res): void => {
    const p = CreateBody.safeParse(req.body);
    if (!p.success) { res.status(400).json({ error: p.error.message }); return; }

    const now = new Date().toISOString();
    const row = db
      .prepare(`
        INSERT INTO templates (name, background_image, fields, total_generated, created_at, updated_at)
        VALUES (?, ?, ?, 0, ?, ?)
        RETURNING *
      `)
      .get(
        p.data.name,
        p.data.backgroundImage ?? null,
        JSON.stringify(p.data.fields),
        now, now,
      );

    res.status(201).json(toTemplate(row));
  });

  /* GET /api/templates/:id */
  router.get("/templates/:id", (req, res): void => {
    const p = IdParam.safeParse(req.params);
    if (!p.success) { res.status(400).json({ error: "Invalid id" }); return; }

    const row = db
      .prepare("SELECT * FROM templates WHERE id = ?")
      .get(p.data.id);
    if (!row) { res.status(404).json({ error: "Template not found" }); return; }
    res.json(toTemplate(row));
  });

  /* PUT /api/templates/:id */
  router.put("/templates/:id", (req, res): void => {
    const p = IdParam.safeParse(req.params);
    if (!p.success) { res.status(400).json({ error: "Invalid id" }); return; }

    const u = UpdateBody.safeParse(req.body);
    if (!u.success) { res.status(400).json({ error: u.error.message }); return; }

    // Build dynamic SET clause
    const sets: string[] = ["updated_at = ?"];
    const vals: unknown[] = [new Date().toISOString()];

    if (u.data.name !== undefined)            { sets.push("name = ?");             vals.push(u.data.name); }
    if (u.data.backgroundImage !== undefined) { sets.push("background_image = ?"); vals.push(u.data.backgroundImage); }
    if (u.data.fields !== undefined)          { sets.push("fields = ?");           vals.push(JSON.stringify(u.data.fields)); }

    vals.push(p.data.id);

    const row = db
      .prepare(`UPDATE templates SET ${sets.join(", ")} WHERE id = ? RETURNING *`)
      .get(...(vals as Parameters<typeof db.prepare>));

    if (!row) { res.status(404).json({ error: "Template not found" }); return; }
    res.json(toTemplate(row));
  });

  /* DELETE /api/templates/:id */
  router.delete("/templates/:id", (req, res): void => {
    const p = IdParam.safeParse(req.params);
    if (!p.success) { res.status(400).json({ error: "Invalid id" }); return; }

    const row = db
      .prepare("DELETE FROM templates WHERE id = ? RETURNING *")
      .get(p.data.id);
    if (!row) { res.status(404).json({ error: "Template not found" }); return; }
    res.sendStatus(204);
  });

  return router;
}
