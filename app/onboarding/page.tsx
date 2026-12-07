"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Organisation = { id: string; name: string; role: string };

export default function OnboardingPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      const supabase = createClient();
      if (!supabase) {
        if (active) { setMessage("Supabase is not configured."); setLoading(false); }
        return;
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login?next=/onboarding");
        return;
      }
      const { data: memberships, error } = await supabase
        .from("memberships")
        .select("organisation_id, role")
        .eq("user_id", user.id);
      if (error) {
        if (active) { setMessage(error.message); setLoading(false); }
        return;
      }
      const ids = (memberships || []).map(item => item.organisation_id);
      if (ids.length) {
        const { data: rows } = await supabase.from("organisations").select("id,name").in("id", ids);
        if (active) setOrganisations((rows || []).map(org => ({
          id: org.id,
          name: org.name,
          role: memberships.find(item => item.organisation_id === org.id)?.role || "member",
        })));
      }
      if (active) setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [router]);

  async function createOrganisation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const supabase = createClient();
    if (!supabase) { setBusy(false); setMessage("Supabase is not configured."); return; }
    const { data, error } = await supabase.rpc("create_organisation", { org_name: name.trim() });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    if (!data) { setMessage("The organisation was not created. Please try again."); return; }
    router.push(`/people?org=${encodeURIComponent(data)}`);
    router.refresh();
  }

  return (
    <main className="auth-wrap">
      <section className="auth-card">
        <div className="tag">SET UP YOUR WORKSPACE</div>
        <h1>Organisation onboarding</h1>
        <p className="muted">Create a workspace for your organisation, or open one you have already joined through an invitation.</p>
        {loading ? <p className="muted">Checking your memberships...</p> : null}
        {organisations.length > 0 && (
          <div className="card">
            <h2>Your organisations</h2>
            {organisations.map(org => (
              <div className="org-row" key={org.id}>
                <div><b>{org.name}</b><div className="muted">{org.role}</div></div>
                <Link className="btn alt" href={`/people?org=${encodeURIComponent(org.id)}`}>Open</Link>
              </div>
            ))}
          </div>
        )}
        <form onSubmit={createOrganisation}>
          <label className="label" htmlFor="orgName">New organisation name</label>
          <input className="field" id="orgName" value={name} onChange={event => setName(event.target.value)} minLength={2} maxLength={120} placeholder="Example: Northstar Finance" required />
          <button className="btn" type="submit" disabled={busy || loading}>{busy ? "Creating workspace..." : "Create organisation workspace"}</button>
        </form>
        <p className="muted">Have an invitation link? <Link href="/login">Sign in</Link>, then open that link to join.</p>
        {message && <p className="form-message" role="status">{message}</p>}
      </section>
    </main>
  );
}
