"use client";

import { Mail, Send } from "lucide-react";
import { type FormEvent, useState } from "react";

import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/integrations/supabase/browser";

export function MagicLinkForm({ configured, next, purpose = "account" }: {
  configured: boolean;
  next: string;
  purpose?: "account" | "shopify";
}) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!configured) return;
    setState("sending");
    const supabase = createSupabaseBrowserClient();
    const callback = new URL("/auth/callback", window.location.origin);
    callback.searchParams.set("next", next);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: callback.toString() },
    });
    setState(error ? "error" : "sent");
  }

  return (
    <form className="auth-card" onSubmit={submit}>
      <span className="auth-icon"><Mail aria-hidden="true" /></span>
      <div>
        <h2>One secure link, no password.</h2>
        <p>{purpose === "shopify"
          ? "We’ll email a sign-in link. Open it in this browser to return to the Shopify connection—no API keys or admin tokens needed."
          : "We’ll email a sign-in link. Return in this browser to claim the guest design already stored here."}</p>
      </div>
      <label htmlFor="sign-in-email">Email address
        <input id="sign-in-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" disabled={!configured || state === "sending" || state === "sent"} />
      </label>
      <Button type="submit" size="lg" disabled={!configured || state === "sending" || state === "sent"}>
        <Send aria-hidden="true" />{state === "sending" ? "Sending…" : state === "sent" ? "Check your inbox" : "Email my secure link"}
      </Button>
      {!configured && <p className="field-error" role="alert">Supabase authentication is not configured in this environment.</p>}
      {state === "sent" && <p className="save-success" role="status">Link sent. You can close this tab after opening the email.</p>}
      {state === "error" && <p className="field-error" role="alert">The sign-in link could not be sent. Check the address and try again.</p>}
    </form>
  );
}
