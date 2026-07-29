"use client";

import { CheckCircle2, Download, FileOutput, LoaderCircle, RefreshCcw, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";

type JobStatus = "QUEUED" | "NEEDS_REVIEW" | "READY" | "ENGRAVING" | "QUALITY_CONTROL" | "PASSED" | "FAILED" | "COMPLETED" | "CANCELLED";

type FileView = {
  id: string;
  status: "PENDING" | "READY" | "FAILED";
  version: number;
  checksumSha256: string;
  byteSize: number;
};

type MachineView = { id: string; name: string; manufacturer: string | null; model: string | null };

const primaryActions: Partial<Record<JobStatus, { label: string; status: JobStatus }>> = {
  QUEUED: { label: "Mark ready", status: "READY" },
  NEEDS_REVIEW: { label: "Review complete", status: "READY" },
  READY: { label: "Start engraving", status: "ENGRAVING" },
  ENGRAVING: { label: "Send to quality control", status: "QUALITY_CONTROL" },
  PASSED: { label: "Mark production complete", status: "COMPLETED" },
  FAILED: { label: "Return to ready", status: "READY" },
};

const exportableStatuses = new Set<JobStatus>(["READY", "ENGRAVING", "QUALITY_CONTROL", "PASSED", "FAILED", "COMPLETED"]);

export function ProductionJobActions({
  job,
  machines,
  canManage,
  canExport,
}: {
  job: { id: string; status: JobStatus; version: number; internalNotes: string | null; files: FileView[] };
  machines: MachineView[];
  canManage: boolean;
  canExport: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState(job.internalNotes ?? "");
  const [machineProfileId, setMachineProfileId] = useState(machines[0]?.id ?? "");
  const [checks, setChecks] = useState({ spelling: false, placement: false, finish: false });
  const [failureReason, setFailureReason] = useState("");
  const primary = primaryActions[job.status];
  const latestReadyFile = useMemo(
    () => job.files.filter((file) => file.status === "READY").sort((a, b) => b.version - a.version)[0],
    [job.files],
  );

  async function request(path: string, method: "PATCH" | "POST", body: object, key: string) {
    setPending(key);
    setError(null);
    try {
      const response = await fetch(path, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json() as { error?: { message?: string } };
      if (!response.ok) throw new Error(payload.error?.message ?? "The production action failed.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The production action failed.");
    } finally {
      setPending(null);
    }
  }

  function transition(status: JobStatus) {
    return request(
      `/api/v1/production/jobs/${job.id}/status`,
      "PATCH",
      {
        expectedVersion: job.version,
        status,
        internalNotes: notes || undefined,
        machineProfileId: machineProfileId || undefined,
      },
      `transition-${status}`,
    );
  }

  function qualityControl(result: "PASS" | "FAIL") {
    return request(
      `/api/v1/production/jobs/${job.id}/qc`,
      "POST",
      {
        expectedVersion: job.version,
        result,
        checks,
        failureReason: result === "FAIL" ? failureReason : undefined,
      },
      `qc-${result}`,
    );
  }

  function generateExport() {
    return request(
      "/api/v1/production/exports",
      "POST",
      { jobId: job.id, expectedVersion: job.version, idempotencyKey: crypto.randomUUID() },
      "export",
    );
  }

  return (
    <section className="job-actions" aria-labelledby={`job-actions-${job.id}`}>
      <div className="job-actions-heading">
        <div><p className="eyebrow">Controlled actions</p><h3 id={`job-actions-${job.id}`}>Move this job forward</h3></div>
        <span>Current version {job.version}</span>
      </div>

      {canManage && !["COMPLETED", "CANCELLED"].includes(job.status) && (
        <div className="job-action-fields">
          <label>
            Machine profile
            <select value={machineProfileId} onChange={(event) => setMachineProfileId(event.target.value)}>
              <option value="">No machine selected</option>
              {machines.map((machine) => <option value={machine.id} key={machine.id}>{machine.name}</option>)}
            </select>
          </label>
          <label>
            Internal operator notes
            <textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={2_000} rows={3} />
          </label>
        </div>
      )}

      {canManage && job.status === "QUALITY_CONTROL" && (
        <fieldset className="qc-fields">
          <legend><ShieldCheck aria-hidden="true" /> Required quality control</legend>
          {(["spelling", "placement", "finish"] as const).map((check) => (
            <label key={check}>
              <input
                type="checkbox"
                checked={checks[check]}
                onChange={(event) => setChecks((current) => ({ ...current, [check]: event.target.checked }))}
              />
              {check === "spelling" ? "Spelling and personalization match the order" : check === "placement" ? "Placement and scale match the approved proof" : "Finish and engraving quality pass inspection"}
            </label>
          ))}
          <label>
            Failure reason
            <textarea value={failureReason} onChange={(event) => setFailureReason(event.target.value)} maxLength={1_000} rows={2} />
          </label>
          <div className="job-button-row">
            <Button onClick={() => qualityControl("PASS")} disabled={pending !== null || !Object.values(checks).every(Boolean)}>
              {pending === "qc-PASS" ? <LoaderCircle className="spin" /> : <CheckCircle2 />}
              Pass quality control
            </Button>
            <Button variant="outline" onClick={() => qualityControl("FAIL")} disabled={pending !== null || !failureReason.trim()}>
              Record failure
            </Button>
          </div>
        </fieldset>
      )}

      <div className="job-button-row">
        {canManage && primary && (
          <Button onClick={() => transition(primary.status)} disabled={pending !== null}>
            {pending?.startsWith("transition") ? <LoaderCircle className="spin" /> : <RefreshCcw />}
            {primary.label}
          </Button>
        )}
        {canManage && ["QUEUED", "READY"].includes(job.status) && (
          <Button variant="outline" onClick={() => transition("NEEDS_REVIEW")} disabled={pending !== null || !notes.trim()}>
            Needs review
          </Button>
        )}
        {canManage && job.status === "ENGRAVING" && (
          <Button variant="outline" onClick={() => transition("FAILED")} disabled={pending !== null || !notes.trim()}>
            Report production failure
          </Button>
        )}
        {canExport && exportableStatuses.has(job.status) && (
          <Button variant="outline" onClick={generateExport} disabled={pending !== null}>
            {pending === "export" ? <LoaderCircle className="spin" /> : <FileOutput />}
            Generate immutable SVG
          </Button>
        )}
        {latestReadyFile && (
          <Button asChild variant="outline">
            <a href={`/api/v1/production/files/${latestReadyFile.id}/download`}>
              <Download aria-hidden="true" />Download SVG v{latestReadyFile.version}
            </a>
          </Button>
        )}
      </div>
      {error && <p className="job-action-error" role="alert">{error}</p>}
    </section>
  );
}

