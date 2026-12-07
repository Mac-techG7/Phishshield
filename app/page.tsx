import Link from "next/link";
import { Heading } from "@/components/heading";

export default function Home() {
  return (
    <>
      <Heading
        tag="SECURITY AWARENESS PLATFORM"
        title="Build a safer organisation"
        desc="PhishShield helps teams practise recognising suspicious messages, learn from safe simulations and improve security reporting."
      />
      <div className="notice">
        PhishShield is being configured. No simulation messages are sent from this starter workspace. Real campaigns will require explicit organisation approval, an authorised participant scope and a reviewed educational landing page.
      </div>
      <div className="cols">
        <section className="card">
          <div className="tag">GET STARTED</div>
          <h2>Set up your organisation</h2>
          <p className="muted">Create a workspace or join one using an invitation from your organisation. Employees acknowledge the awareness programme notice when they register.</p>
          <div className="button-row">
            <Link className="btn" href="/register">Create account</Link>
            <Link className="btn alt" href="/login">Sign in</Link>
          </div>
          <p><Link href="/onboarding">Continue to organisation setup →</Link></p>
        </section>
        <section className="card">
          <div className="tag">THE PHISHSHIELD WORKFLOW</div>
          <h2>From practice to learning</h2>
          <ol className="steps">
            <li>Invite employees or let them register with an organisation invitation.</li>
            <li>Explain the awareness programme and record acknowledgement.</li>
            <li>Run approved simulations without collecting passwords or one-time codes.</li>
            <li>Show a helpful lesson when a participant opens a simulation link.</li>
            <li>Review privacy-conscious training trends and employee reports.</li>
          </ol>
        </section>
      </div>
    </>
  );
}
