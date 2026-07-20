import { Router, type IRouter } from "express";
import { eq, sql, sum, count, desc } from "drizzle-orm";
import { db, jobsTable, templatesTable } from "@workspace/db";
import {
  CreateJobBody,
  GetJobParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/jobs", async (_req, res): Promise<void> => {
  const jobs = await db
    .select()
    .from(jobsTable)
    .orderBy(desc(jobsTable.createdAt))
    .limit(50);
  res.json(jobs);
});

router.post("/jobs", async (req, res): Promise<void> => {
  const parsed = CreateJobBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  // Look up template name
  const [template] = await db
    .select({ name: templatesTable.name })
    .from(templatesTable)
    .where(eq(templatesTable.id, parsed.data.templateId));

  if (!template) {
    res.status(404).json({ error: "Template not found" });
    return;
  }

  // Record the job
  const [job] = await db
    .insert(jobsTable)
    .values({
      templateId: parsed.data.templateId,
      templateName: template.name,
      status: parsed.data.status,
      recipientCount: parsed.data.recipientCount,
      failedCount: parsed.data.failedCount,
      errorLog: parsed.data.errorLog ?? null,
    })
    .returning();

  // Increment totalGenerated on the template
  const successCount = parsed.data.recipientCount - parsed.data.failedCount;
  if (successCount > 0) {
    await db
      .update(templatesTable)
      .set({
        totalGenerated: sql`${templatesTable.totalGenerated} + ${successCount}`,
      })
      .where(eq(templatesTable.id, parsed.data.templateId));
  }

  res.status(201).json(job);
});

router.get("/jobs/:id", async (req, res): Promise<void> => {
  const params = GetJobParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [job] = await db
    .select()
    .from(jobsTable)
    .where(eq(jobsTable.id, params.data.id));

  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  res.json(job);
});

router.get("/stats", async (_req, res): Promise<void> => {
  const [templateCount] = await db
    .select({ count: count() })
    .from(templatesTable);

  const [jobStats] = await db
    .select({
      jobCount: count(),
      totalGenerated: sum(jobsTable.recipientCount),
    })
    .from(jobsTable);

  const recentJobs = await db
    .select()
    .from(jobsTable)
    .orderBy(desc(jobsTable.createdAt))
    .limit(5);

  res.json({
    totalTemplates: Number(templateCount?.count ?? 0),
    totalJobs: Number(jobStats?.jobCount ?? 0),
    totalCertificatesGenerated: Number(jobStats?.totalGenerated ?? 0),
    recentJobs,
  });
});

export default router;
