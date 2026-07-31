import { integrationReadiness } from "@/lib/config/env";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({
    status: "ok",
    service: "coordinate-studio-web",
    sprint: 12,
    integrations: integrationReadiness(),
    timestamp: new Date().toISOString(),
  });
}
