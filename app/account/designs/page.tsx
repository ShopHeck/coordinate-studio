import { Archive, ArrowRight, LockKeyhole, MapPin } from "lucide-react";
import Link from "next/link";

import { ScaffoldPage } from "@/components/layout/scaffold-page";
import { Button } from "@/components/ui/button";
import { getPublicCatalog } from "@/lib/db/catalog-repository";
import { listUserDesignProjects } from "@/lib/db/design-project-repository";
import { syncSupabaseUser } from "@/lib/db/user-repository";
import { getSupabaseIdentity, isSupabaseConfigured } from "@/lib/integrations/supabase/server";

export const dynamic = "force-dynamic";

export default async function AccountDesignsPage() {
  const configured = isSupabaseConfigured();
  const identity = configured ? await getSupabaseIdentity() : null;

  if (!configured || !identity) {
    return (
      <ScaffoldPage eyebrow="Saved designs" title="Return to what you created." description="Sign in to see designs you explicitly claimed from a guest browser session.">
        <div className="account-empty-card">
          <LockKeyhole aria-hidden="true" />
          <div><h2>{configured ? "Sign in to your studio." : "Account connection pending."}</h2><p>{configured ? "A secure email link brings your claimed designs back." : "Supabase configuration enables customer identity and claiming; guest designs remain protected in their original browser."}</p></div>
          {configured && <Button asChild><Link href="/auth/sign-in?next=/account/designs">Sign in</Link></Button>}
        </div>
      </ScaffoldPage>
    );
  }

  const catalog = await getPublicCatalog();
  if (!catalog.persistent) {
    return <ScaffoldPage eyebrow="Saved designs" title="Database connection required." description="Account identity is available, but PostgreSQL must be connected before claimed projects can be listed." />;
  }
  const user = await syncSupabaseUser(identity);
  const projects = await listUserDesignProjects(catalog.tenant.id, user.id);

  return (
    <ScaffoldPage eyebrow="Saved designs" title="Your meaningful places." description={`Signed in as ${identity.email}. Claimed projects remain tenant-scoped and server-authorized.`}>
      <div className="account-toolbar"><span>{projects.length} design{projects.length === 1 ? "" : "s"}</span><form action="/auth/sign-out" method="post"><button type="submit">Sign out</button></form></div>
      {projects.length === 0 ? (
        <div className="account-empty-card"><MapPin aria-hidden="true" /><div><h2>No claimed designs yet.</h2><p>Open a guest design in the original browser and choose “Claim to account.”</p></div><Button asChild><Link href="/design/new">Create a design</Link></Button></div>
      ) : (
        <div className="account-design-grid">
          {projects.map((project) => (
            <Link className="account-design-card" href={`/design/${project.id}`} key={project.id}>
              <span className="account-design-status">{project.status === "ARCHIVED" ? <Archive aria-hidden="true" /> : project.status === "APPROVED" ? <LockKeyhole aria-hidden="true" /> : <MapPin aria-hidden="true" />}{project.status.replaceAll("_", " ")}</span>
              <h2>{project.name}</h2>
              <p>{project.formattedCoordinates}</p>
              <small>Version {project.version} · {new Date(project.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</small>
              <ArrowRight aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
    </ScaffoldPage>
  );
}
