"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Heading } from "@/components/heading";

type Membership = { organisation_id: string; user_id: string; role: string; created_at: string };
type Organisation = { id: string; name: string };
type Profile = { id: string; full_name: string | null };
type Invitation = { id: string; email: string; invitee_name: string | null; role: string; created_at: string; expires_at: string; accepted_at: string | null; revoked_at: string | null };

function parseCsv(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (character === '"') {
      if (quoted && source[index + 1] === '"') { cell += '"'; index += 1; }
      else quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(cell.trim()); cell = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && source[index + 1] === "\n") index += 1;
      row.push(cell.trim()); cell = "";
      if (row.some(value => value.length)) rows.push(row);
      row = [];
    } else cell += character;
  }
  row.push(cell.trim());
  if (row.some(value => value.length)) rows.push(row);
  return rows;
}

export default function PeoplePage() {
  const router = useRouter();
  const [userId, setUserId] = useState("");
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [organisationId, setOrganisationId] = useState("");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [email, setEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState("learner");
  const [latestLink, setLatestLink] = useState("");
  const [bulkLinks, setBulkLinks] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [csvBusy, setCsvBusy] = useState(false);

  const selectedMembership = memberships.find(item => item.organisation_id === organisationId);
  const canInvite = !!selectedMembership && ["owner", "admin", "trainer"].includes(selectedMembership.role);
  const canAssignElevated = !!selectedMembership && ["owner", "admin"].includes(selectedMembership.role);

  const profileNames = useMemo(() => new Map(profiles.map(profile => [profile.id, profile.full_name || "Member"])), [profiles]);

  async function loadWorkspace(preferredId?: string) {
    const supabase = createClient();
    if (!supabase) { setNotice("Supabase is not configured. Add your project URL and publishable key in Vercel."); setLoading(false); return; }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.replace("/login?next=/people"); return; }
    setUserId(user.id);
    const { data: memberRows, error: memberError } = await supabase
      .from("memberships")
      .select("organisation_id,user_id,role,created_at")
      .eq("user_id", user.id);
    if (memberError) { setNotice(memberError.message); setLoading(false); return; }
    const membershipsData = (memberRows || []) as Membership[];
    setMemberships(membershipsData);
    if (!membershipsData.length) { router.replace("/onboarding"); return; }

    const organisationIds = membershipsData.map(row => row.organisation_id);
    const { data: orgRows, error: orgError } = await supabase
      .from("organisations")
      .select("id,name")
      .in("id", organisationIds);
    if (orgError) { setNotice(orgError.message); setLoading(false); return; }
    const orgData = (orgRows || []) as Organisation[];
    setOrganisations(orgData);
    const queryId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("org") : null;
    const nextId = [preferredId, queryId, organisationId, orgData[0]?.id].find(id => !!id && orgData.some(org => org.id === id)) || "";
    setOrganisationId(nextId);

    const currentMembers = membershipsData.filter(row => row.organisation_id === nextId);
    if (currentMembers.length) {
      const { data: profileRows } = await supabase.from("profiles").select("id,full_name").in("id", currentMembers.map(row => row.user_id));
      setProfiles((profileRows || []) as Profile[]);
    }
    const selectedRole = membershipsData.find(row => row.organisation_id === nextId)?.role;
    if (selectedRole && ["owner", "admin", "trainer"].includes(selectedRole)) {
      const { data: inviteRows, error: inviteError } = await supabase.rpc("list_org_invitations", { target_org: nextId });
      if (inviteError) setNotice(inviteError.message);
      else setInvitations((inviteRows || []) as Invitation[]);
    } else {
      setInvitations([]);
    }
    setLoading(false);
  }

  useEffect(() => { void loadWorkspace(); }, [router]);

  async function sendInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    const response = await fetch("/api/organisations/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organisationId, email, name: inviteName, role: inviteRole }),
    });
    const result = await response.json();
    setBusy(false);
    if (!response.ok) { setNotice(result.error || "Unable to create invitation."); return; }
    setLatestLink(result.invitationUrl);
    setNotice(result.message);
    setEmail("");
    setInviteName("");
    await loadWorkspace(organisationId);
  }

  async function importCsv(file?: File) {
    if (!file) return;
    setCsvBusy(true);
    setNotice("");
    const rows = parseCsv(await file.text());
    if (rows.length < 2) { setNotice("The CSV needs a header row and at least one employee."); setCsvBusy(false); return; }
    const headers = rows[0].map(value => value.toLowerCase().replace(/\s+/g, "_"));
    const emailIndex = headers.indexOf("email");
    const nameIndex = headers.findIndex(value => ["name", "full_name", "fullname"].includes(value));
    const roleIndex = headers.indexOf("role");
    if (emailIndex < 0) { setNotice("CSV header must include an email column. Optional columns: name and role."); setCsvBusy(false); return; }

    if (rows.length > 51) { setNotice("Import up to 50 employees per CSV file. Split larger lists into smaller files."); setCsvBusy(false); return; }
    let sent = 0;
    let emailsSent = 0;
    const failures: string[] = [];
    const links: string[] = [];
    for (const row of rows.slice(1)) {
      const address = (row[emailIndex] || "").trim().toLowerCase();
      if (!address) continue;
      const role = (roleIndex >= 0 ? row[roleIndex] : "")?.trim().toLowerCase() || "learner";
      const name = nameIndex >= 0 ? row[nameIndex] || "" : "";
      const response = await fetch("/api/organisations/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organisationId, email: address, name, role }),
      });
      const result = await response.json();
      if (response.ok) { sent += 1; if (result.emailSent) emailsSent += 1; if (result.invitationUrl) links.push(result.invitationUrl); }
      else failures.push(`${address}: ${result.error || "failed"}`);
    }
    setCsvBusy(false);
    setBulkLinks(links);
    setNotice(`Created ${sent} invitation(s); ${emailsSent} email(s) sent. ${Math.max(0, links.length - emailsSent)} invitation link(s) may need to be shared manually. ${failures.length ? `${failures.length} row(s) need attention: ${failures.slice(0, 3).join("; ")}` : "No row errors."}`);
    await loadWorkspace(organisationId);
  }

  async function revokeInvitation(invitationId: string) {
    const supabase = createClient();
    if (!supabase) return;
    const { error } = await supabase.rpc("revoke_org_invitation", { invitation_id: invitationId });
    setNotice(error ? error.message : "Invitation revoked.");
    await loadWorkspace(organisationId);
  }

  async function signOut() {
    const supabase = createClient();
    await supabase?.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const selectedOrganisation = organisations.find(org => org.id === organisationId);

  return (
    <>
      <Heading tag="ORGANISATION" title="People & invitations" desc="Invite employees individually or import a CSV, manage organisation membership and onboard learners transparently." />
      <div className="toolbar">
        <div className="toolbar-grow">
          <label className="label" htmlFor="organisation">Organisation workspace</label>
          <select id="organisation" className="field" value={organisationId} onChange={event => { setOrganisationId(event.target.value); void loadWorkspace(event.target.value); }}>
            {organisations.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}
          </select>
        </div>
        <button className="btn alt" onClick={signOut}>Sign out</button>
      </div>
      {loading && <div className="notice">Loading organisation members...</div>}
      {selectedOrganisation && <div className="notice"><b>{selectedOrganisation.name}</b> · Your role: {selectedMembership?.role}. Employees should be told that this organisation runs authorised security-awareness simulations during registration.</div>}
      {!loading && !canInvite && <section className="card"><h2>Organisation members</h2><p className="muted">Your current role does not allow you to invite or manage people. Ask an organisation owner, admin or trainer for help.</p></section>}

      {canInvite && (
        <>
          <div className="cols">
            <section className="card">
              <h2>Invite one employee</h2>
              <form onSubmit={sendInvitation}>
                <label className="label" htmlFor="inviteName">Employee name (optional)</label>
                <input id="inviteName" className="field" value={inviteName} onChange={event => setInviteName(event.target.value)} maxLength={100} placeholder="Ada Okafor" />
                <label className="label" htmlFor="inviteEmail">Email address</label>
                <input id="inviteEmail" className="field" type="email" value={email} onChange={event => setEmail(event.target.value)} required placeholder="ada@company.com" />
                <label className="label" htmlFor="inviteRole">Organisation role</label>
                <select id="inviteRole" className="field" value={inviteRole} onChange={event => setInviteRole(event.target.value)}>
                  <option value="learner">Learner</option>
                  {canAssignElevated && <><option value="trainer">Trainer</option><option value="admin">Admin</option></>}
                </select>
                <button className="btn" type="submit" disabled={busy}>{busy ? "Creating invitation..." : "Create invitation"}</button>
              </form>
            </section>
            <section className="card">
              <h2>Import employee CSV</h2>
              <p className="muted">Upload a CSV with a header row containing <code>email</code>. Optional columns: <code>name</code> and <code>role</code>. If role is omitted, employees are invited as learners.</p>
              <label className="upload-box">
                <span>{csvBusy ? "Importing invitations..." : "Choose CSV file"}</span>
                <input type="file" accept=".csv,text/csv" disabled={csvBusy} onChange={event => { void importCsv(event.target.files?.[0]); event.currentTarget.value = ""; }} />
              </label>
              <p className="muted">Each row is checked against your role permissions and the organisation's invitation limits.</p>
            </section>
          </div>
          {bulkLinks.length > 0 && <section className="card"><h2>Bulk invitation links</h2><p className="muted">These links are for the matching email addresses only. Share each link with its intended employee through an approved channel.</p><textarea className="field" rows={Math.min(10, bulkLinks.length)} readOnly value={bulkLinks.join("\\n")} /><button className="btn alt" onClick={() => { void navigator.clipboard.writeText(bulkLinks.join("\\n")); setNotice("Bulk invitation links copied."); }}>Copy all invitation links</button></section>}
          {latestLink && <section className="card"><h2>Latest invitation link</h2><p className="muted">Share this link only with the employee whose email address you invited.</p><input className="field" readOnly value={latestLink} /><button className="btn alt" onClick={() => { void navigator.clipboard.writeText(latestLink); setNotice("Invitation link copied."); }}>Copy invitation link</button></section>}
          {notice && <div className="notice" role="status">{notice}</div>}
          <section className="card">
            <h2>Invitations</h2>
            {invitations.length === 0 ? <p className="muted">No invitations yet.</p> : <div className="table-wrap"><table className="table"><thead><tr><th>Employee</th><th>Role</th><th>Status</th><th>Action</th></tr></thead><tbody>{invitations.map(invite => {
              const status = invite.accepted_at ? "Accepted" : invite.revoked_at ? "Revoked" : new Date(invite.expires_at) < new Date() ? "Expired" : "Pending";
              return <tr key={invite.id}><td>{invite.invitee_name || invite.email}<div className="muted">{invite.email}</div></td><td>{invite.role}</td><td className="status">{status}</td><td>{status === "Pending" && canAssignElevated ? <button className="btn alt small-btn" onClick={() => void revokeInvitation(invite.id)}>Revoke</button> : "—"}</td></tr>;
            })}</tbody></table></div>}
          </section>
        </>
      )}

      <section className="card">
        <h2>Current members</h2>
        {memberships.filter(item => item.organisation_id === organisationId).length === 0 ? <p className="muted">No members found.</p> : <div className="table-wrap"><table className="table"><thead><tr><th>Employee</th><th>Role</th><th>Joined</th></tr></thead><tbody>{memberships.filter(item => item.organisation_id === organisationId).map(member => <tr key={member.user_id}><td>{profileNames.get(member.user_id) || (member.user_id === userId ? "You" : "Organisation member")}</td><td>{member.role}</td><td>{new Date(member.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div>}
      </section>
    </>
  );
}
