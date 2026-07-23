import { z } from "zod";

// ── Field schema (same shape as the web API) ──────────────────────────────
export const TemplateFieldSchema = z.object({
  key:        z.string(),
  label:      z.string(),
  xRatio:     z.number(),
  yRatio:     z.number(),
  fontSize:   z.number().int(),
  fontFamily: z.string(),
  color:      z.string(),
  align:      z.enum(["left", "center", "right"]),
  bold:       z.boolean().optional(),
  italic:     z.boolean().optional(),
});
export type TemplateField = z.infer<typeof TemplateFieldSchema>;

// ── API response shapes (camelCase, matching web API) ─────────────────────
export interface TemplateRow {
  id: number;
  name: string;
  backgroundImage: string | null;
  fields: TemplateField[];
  totalGenerated: number;
  createdAt: string;
  updatedAt: string;
}

export interface JobRow {
  id: number;
  templateId: number;
  templateName: string;
  status: string;
  recipientCount: number;
  failedCount: number;
  errorLog: string | null;
  createdAt: string;
}

// ── SQLite row → API shape helpers ────────────────────────────────────────
// SQLite returns snake_case; we expose camelCase to match the web API so the
// React frontend needs zero changes.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toTemplate(r: any): TemplateRow {
  return {
    id:              r.id,
    name:            r.name,
    backgroundImage: r.background_image ?? null,
    fields:          JSON.parse(r.fields || "[]"),
    totalGenerated:  r.total_generated ?? 0,
    createdAt:       r.created_at,
    updatedAt:       r.updated_at,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toJob(r: any): JobRow {
  return {
    id:            r.id,
    templateId:    r.template_id,
    templateName:  r.template_name,
    status:        r.status,
    recipientCount: r.recipient_count ?? 0,
    failedCount:   r.failed_count ?? 0,
    errorLog:      r.error_log ?? null,
    createdAt:     r.created_at,
  };
}
