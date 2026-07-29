import { z } from "zod";

export const PRIVACY_EXPORT_RETENTION_DAYS = 30;
export const GUEST_DRAFT_RETENTION_DAYS = 90;
export const PRODUCTION_RECORD_RETENTION_DAYS = 180;
export const PRIVACY_EVIDENCE_RETENTION_MONTHS = 24;

export const privacyExportPayloadSchema = z.object({
  schemaVersion: z.literal(1),
  orderIds: z.array(z.string().uuid()).max(500),
}).strict();

export const storefrontMediaPurgePayloadSchema = z.object({
  schemaVersion: z.literal(1),
  connectionId: z.string().uuid(),
}).strict();

export const retentionPayloadSchema = z.object({
  schemaVersion: z.literal(1),
  scheduledFor: z.iso.date(),
}).strict();

export function retryDelaySeconds(attemptCount: number) {
  const safeAttempt = Math.max(1, Math.floor(attemptCount));
  return Math.min(6 * 60 * 60, 30 * (2 ** Math.min(safeAttempt - 1, 10)));
}

export function retentionCutoff(now: Date, days: number) {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1_000);
}

export function evidenceCutoff(now: Date) {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - PRIVACY_EVIDENCE_RETENTION_MONTHS);
  return cutoff;
}

export function retentionScheduleKey(now: Date) {
  return now.toISOString().slice(0, 10);
}
