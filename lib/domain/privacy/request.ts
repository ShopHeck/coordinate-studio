import { z } from "zod";

export const privacyRequestStatusFilterSchema = z.enum([
  "RECEIVED",
  "REVIEW_REQUIRED",
  "COMPLETED",
  "LEGAL_HOLD",
  "FAILED",
]);

export const resolvePrivacyRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("EXPORT_DELIVERED"),
    expectedVersion: z.number().int().positive(),
    confirmation: z.literal(true),
  }).strict(),
  z.object({
    action: z.literal("ERASURE_CONFIRMED"),
    expectedVersion: z.number().int().positive(),
    confirmation: z.literal(true),
  }).strict(),
  z.object({
    action: z.literal("PLACE_LEGAL_HOLD"),
    expectedVersion: z.number().int().positive(),
    confirmation: z.literal(true),
    reason: z.string().trim().min(10).max(500),
    reviewAt: z.string().datetime({ offset: true }),
  }).strict(),
  z.object({
    action: z.literal("REOPEN"),
    expectedVersion: z.number().int().positive(),
    confirmation: z.literal(true),
  }).strict(),
]);

export type ResolvePrivacyRequestInput = z.infer<typeof resolvePrivacyRequestSchema>;
