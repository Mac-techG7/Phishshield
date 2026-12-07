"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const NOTICE_VERSION = "2026-12-07";

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [inviteToken, setInviteToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setInviteToken(params.get("invite") || "");
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (!acknowledged) {
      setMessage("Please acknowledge the training programme notice before creating an account.");
      return;
    }
    const supabase = createClient();
    if (!supabase) {
      setMessage("Supabase is not configured. Add the project URL and publishable key in Vercel.");
      return;
    }
    setBusy(true);
    const nextPath = inviteToken ? `/join?token=${encodeURIComponent(inviteToken)}` : "/onboarding";
    const callback = new URL("/auth/callback", window.location.origin);
    callback.searchParams.set("next", nextPath);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: callback.toString(),
        data: {
          full_name: fullName.trim(),
          phishshield_notice_acknowledged: true,
          phishshield_notice_version: NOTICE_VERSION,
        },
      },
    });
    setBusy(false);
    if (error) {
      setMessage(error.message);
      return;
    }
    if (data.session) {
      router.push(nextPath);
      router.refresh();
      return;
    }
    setMessage("Account created. Check your inbox for the Supabase verification email. After verifying, sign in to continue.");
  }

  return (
    <main className="auth-wrap">
      <section className="auth-card">
        <div className="tag">CREATE YOUR ACCOUNT</div>
        <h1>Join PhishShield</h1>
        <p className="muted">Create an account for your organisation's security-awareness workspace.</p>
        {inviteToken && <div className="notice">You are joining through an organisation invitation. Register with the same email address that received the invitation.</div>}
        <form onSubmit={handleSubmit}>
          <label className="label" htmlFor="fullName">Full name</label>
          <input className="field" id="fullName" autoComplete="name" value={fullName} onChange={event => setFullName(event.target.value)} required maxLength={100} />
          <label className="label" htmlFor="email">Work email</label>
          <input className="field" id="email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required maxLength={254} />
          <label className="label" htmlFor="password">Password</label>
          <input className="field" id="password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={event => setPassword(event.target.value)} required />
          <div className="notice">
            <b>Before you register: how PhishShield is used</b>
            <p>PhishShield supports your organisation's cybersecurity awareness programme. This may include authorised simulated phishing emails or workplace messages designed to teach people how to recognise suspicious communications.</p>
            <p>With your organisation's approved programme, limited training events such as delivery, link clicks and reports may be recorded. These results should be used for education and programme improvement.</p>
            <p>PhishShield simulations must never ask for or collect real passwords, one-time codes or authentication tokens. Read your organisation's privacy notice for details about retention and access to training records.</p>
            <label className="checkline">
              <input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} />
              <span>I have read and acknowledge this training programme notice.</span>
            </label>
          </div>
          <button className="btn" type="submit" disabled={busy || !acknowledged}>{busy ? "Creating account..." : "Create account"}</button>
        </form>
        {message && <p className="form-message" role="status">{message}</p>}
        <p className="muted">Already registered? <Link href="/login">Sign in</Link></p>
      </section>
    </main>
  );
}
