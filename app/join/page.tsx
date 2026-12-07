"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function JoinOrganisationPage() {
  const router = useRouter();
  const [message, setMessage] = useState("Checking your invitation...");
  const [needsSignIn, setNeedsSignIn] = useState(false);

  useEffect(() => {
    let active = true;
    async function accept() {
      const token = new URLSearchParams(window.location.search).get("token");
      if (!token) { if (active) setMessage("This invitation link is missing its token."); return; }
      const supabase = createClient();
      if (!supabase) { if (active) setMessage("Supabase is not configured."); return; }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        if (active) {
          setNeedsSignIn(true);
          setMessage("Sign in or create an account using the email address that received this invitation.");
        }
        return;
      }
      const response = await fetch("/api/organisations/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (active) setMessage(result.error || "Unable to accept this invitation.");
        return;
      }
      if (active) {
        setMessage("Invitation accepted. Opening your organisation...");
        router.replace(`/people?org=${encodeURIComponent(result.organisationId)}`);
        router.refresh();
      }
    }
    void accept();
    return () => { active = false; };
  }, [router]);

  const token = typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("token") || "";
  return (
    <main className="auth-wrap">
      <section className="auth-card">
        <div className="tag">ORGANISATION INVITATION</div>
        <h1>Join your organisation</h1>
        <p className="muted" role="status">{message}</p>
        {needsSignIn && (
          <div className="button-row">
            <Link className="btn" href={`/login?next=${encodeURIComponent(`/join?token=${token}`)}`}>Sign in</Link>
            <Link className="btn alt" href={`/register?invite=${encodeURIComponent(token)}`}>Create account</Link>
          </div>
        )}
      </section>
    </main>
  );
}
