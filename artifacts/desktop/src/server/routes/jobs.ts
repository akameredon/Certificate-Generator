import { Router } from "express";
import { z } from "zod";
import type { DB } from "../db";
import { toJob } from "../schema";

const CreateBody = z.object({
  templateId:     z.number().int().positive(),
  status:         z.string().default("completed"),
  recipientCount: z.number().int().min(0),
  failedCount:    z.number().int().min(0).default(0),
  errorLog:       z.string().nullable().optional(),
});

const IdParam = z.object({ id: z.coerce.number().int().positive() });

export function createJobsRouter(db: DB): Router {
  const router = Router();

  /* GET /api/jobs */
  router.get("/jobs", (_req, res): void => {
    const rows = db
      .prepare("SELECT * FROM jobs ORDER BY created_at DESC LIMIT 50")
      .all();
    res.json((rows as any[]).map(toJob));
  });

  /* POST /api/jobs */
  router.post("/jobs", (req, res): void => {
    const p = CreateBody.safeParse(req.body);
    if (!p.success) { res.status(400).json({ error: p.error.message }); return; }

    // Verify template exists
    const tmpl = db
      .prepare("SELECT name FROM templates WHERE id = ?")
      .get(p.data.templateId);
    if (!tmpl) { res.status(404).json({ error: "Template not found" }); return; }

    const now = new Date().toISOString();
    const job = db
      .prepare(`
        INSERT INTO jobs
          (template_id, template_name, status, recipient_count, failed_count, error_log, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        RETURNING *
      `)
      .get(
        p.data.templateId,
        (tmpl as any).name,
        p.data.status,
        p.data.recipientCount,
        p.data.failedCount,
        p.data.errorLog ?? null,
        now,
      );

    // Increment totalGenerated on the template
    const successCount = p.data.recipientCount - p.data.failedCount;
    if (successCount > 0) {
      db.prepare(
        "UPDATE templates SET total_generated = total_generated + ?, updated_at = ? WHERE id = ?"
      ).run(successCount, now, p.data.templateId);
    }

    res.status(201).json(toJob(job));
  });

  /* GET /api/jobs/:id */
  router.get("/jobs/:id", (req, res): void => {
    const p = IdParam.safeParse(req.params);
    if (!p.success) { res.status(400).json({ error: "Invalid id" }); return; }

    const job = db
      .prepare("SELECT * FROM jobs WHERE id = ?")
      .get(p.data.id);
    if (!job) { res.status(404).json({ error: "Job not found" }); return; }
    res.json(toJob(job));
  });

  /* GET /api/stats */
  router.get("/stats", (_req, res): void => {
    const { templateCount } = db
      .prepare("SELECT COUNT(*) AS templateCount FROM templates")
      .get() as any;

    const { jobCount, totalGenerated } = db
      .prepare("SELECT COUNT(*) AS jobCount, COALESCE(SUM(recipient_count),0) AS totalGenerated FROM jobs")
      .get() as any;

    const recentJobs = db
      .prepare("SELECT * FROM jobs ORDER BY created_at DESC LIMIT 5")
      .all();

    res.json({
      totalTemplates:            Number(templateCount),
      totalJobs:                 Number(jobCount),
      totalCertificatesGenerated: Number(totalGenerated),
      recentJobs:                (recentJobs as any[]).map(toJob),
    });
  });

  return router;
}
