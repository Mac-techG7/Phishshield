import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return NextResponse.json({ error: "Sign in before accepting an invitation." }, { status: 401 });

  let token = "";
  try {
    const body = await request.json();
    token = typeof body.token === "string" ? body.token : "";
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return NextResponse.json({ error: "Invalid invitation link." }, { status: 400 });
  }

  const tokenDigest = createHash("sha256").update(token).digest("hex");
  const { data: organisationId, error } = await supabase.rpc("accept_org_invitation", {
    invitation_token_digest: tokenDigest,
  });
  if (error || !organisationId) {
    return NextResponse.json({ error: error?.message || "Unable to accept invitation." }, { status: 400 });
  }

  return NextResponse.json({ organisationId });
}
