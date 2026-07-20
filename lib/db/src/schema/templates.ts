import { pgTable, text, serial, timestamp, integer, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const TemplateFieldSchema = z.object({
  key: z.string(),
  label: z.string(),
  xRatio: z.number(),
  yRatio: z.number(),
  fontSize: z.number().int(),
  fontFamily: z.string(),
  color: z.string(),
  align: z.enum(["left", "center", "right"]),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
});

export type TemplateField = z.infer<typeof TemplateFieldSchema>;

export const templatesTable = pgTable("templates", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  backgroundImage: text("background_image"),
  fields: jsonb("fields").notNull().default([]),
  totalGenerated: integer("total_generated").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertTemplateSchema = createInsertSchema(templatesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertTemplate = z.infer<typeof insertTemplateSchema>;
export type Template = typeof templatesTable.$inferSelect;
