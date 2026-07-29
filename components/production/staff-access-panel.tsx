import { LockKeyhole, UserRoundCheck } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import type { StaffAccessError } from "@/lib/security/staff-access";

const copy: Record<StaffAccessError["code"], { title: string; description: string }> = {
  STAFF_AUTH_NOT_CONFIGURED: {
    title: "Staff authentication needs configuration.",
    description: "Connect Supabase Auth before the operator workspace can load tenant production data.",
  },
  STAFF_AUTH_REQUIRED: {
    title: "Sign in to the studio workspace.",
    description: "Production data is available only to authenticated staff with an active tenant membership.",
  },
  STAFF_MEMBERSHIP_REQUIRED: {
    title: "This account is not studio staff.",
    description: "A business owner must add this Supabase user to the tenant with an active staff role.",
  },
  STAFF_CAPABILITY_REQUIRED: {
    title: "Your role cannot open this workspace.",
    description: "The server checked your active tenant role and denied this capability.",
  },
};

export function StaffAccessPanel({ code, next = "/dashboard" }: {
  code: StaffAccessError["code"];
  next?: string;
}) {
  const message = copy[code];
  return (
    <section className="staff-access-card" aria-labelledby="staff-access-title">
      <span className="staff-access-icon" aria-hidden="true">
        {code === "STAFF_AUTH_REQUIRED" ? <UserRoundCheck /> : <LockKeyhole />}
      </span>
      <div>
        <h2 id="staff-access-title">{message.title}</h2>
        <p>{message.description}</p>
      </div>
      {(code === "STAFF_AUTH_REQUIRED" || code === "STAFF_MEMBERSHIP_REQUIRED") && (
        <Button asChild size="lg">
          <Link href={`/auth/sign-in?next=${encodeURIComponent(next)}`}>Sign in securely</Link>
        </Button>
      )}
    </section>
  );
}

