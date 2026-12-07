"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nextPath, setNextPath] = useState("/onboarding");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const next = params.get("next");
    if (next && next.startsWith("/") && !next.startsWith("//")) setNextPath(next);
    if (params.get("message") === "check-email") setMessage("Verify your email first, then sign in to continue.");
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const supabase = createClient();
    if (!supabase) {
      setBusy(false);
      setMessage("Supabase is not configured. Add the project URL and publishable key in Vercel.");
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    setBusy(false);
    if (error) {
      setMessage(error.message);
      return;
    }
    router.push(nextPath);
    router.refresh();
  }

  return (
    <main className="auth-wrap">
      <section className="auth-card">
        <div className="tag">WELCOME BACK</div>
        <h1>Sign in to PhishShield</h1>
        <p className="muted">Access your organisation's security-awareness workspace.</p>
        <form onSubmit={handleSubmit}>
          <label className="label" htmlFor="email">Email address</label>
          <input className="field" id="email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required />
          <label className="label" htmlFor="password">Password</label>
          <input className="field" id="password" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required />
          <button className="btn" type="submit" disabled={busy}>{busy ? "Signing in..." : "Sign in"}</button>
        </form>
        {message && <p className="form-message" role="status">{message}</p>}
        <p className="muted">New to PhishShield? <Link href="/register">Create an account</Link></p>
      </section>
    </main>
  );
}
