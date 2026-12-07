import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] || character);
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return NextResponse.json({ error: "Sign in to invite people." }, { status: 401 });

  let body: { organisationId?: string; email?: string; name?: string; role?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const organisationId = body.organisationId?.trim();
  const email = body.email?.trim().toLowerCase();
  const name = body.name?.trim() || "";
  const role = body.role || "learner";
  if (!organisationId || !email || email.length > 254 || name.length > 100 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Provide an organisation and a valid email address." }, { status: 400 });
  }
  if (!["admin", "trainer", "learner"].includes(role)) {
    return NextResponse.json({ error: "Invalid invitation role." }, { status: 400 });
  }

  const token = randomBytes(32).toString("hex");
  const tokenDigest = createHash("sha256").update(token).digest("hex");
  const { data: invitationId, error: invitationError } = await supabase.rpc("create_org_invitation", {
    target_org: organisationId,
    invite_email: email,
    invite_role: role,
    invite_name: name,
    token_digest: tokenDigest,
  });

  if (invitationError || !invitationId) {
    return NextResponse.json({ error: invitationError?.message || "Unable to create invitation." }, { status: 403 });
  }

  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin).replace(/\/$/, "");
  const invitationUrl = `${baseUrl}/join?token=${token}`;
  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.PHISHIELD_FROM_EMAIL;
  let emailSent = false;

  if (apiKey && fromEmail) {
    const greeting = name ? `Hello ${escapeHtml(name)},` : "Hello,";
    const emailResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: fromEmail,
        to: [email],
        subject: "You're invited to join PhishShield",
        html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#183126"><h2>You're invited to PhishShield</h2><p>${greeting}</p><p>Your organisation has invited you to join its cybersecurity awareness workspace.</p><p>PhishShield supports awareness training, including authorised simulated phishing messages. The programme is intended for education and must never request your real password or one-time codes.</p><p><a href="${invitationUrl}">Accept your invitation</a></p><p>This link expires in seven days and can only be accepted using the invited email address.</p></div>`,
      }),
    });
    emailSent = emailResponse.ok;
  }

  return NextResponse.json({
    invitationId,
    invitationUrl,
    emailSent,
    message: emailSent
      ? "Invitation created and email sent."
      : "Invitation created, but email delivery is not configured or the provider rejected it. Share the secure invitation link manually.",
  });
}
