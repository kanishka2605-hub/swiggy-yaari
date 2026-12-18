import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { postAuthenticated } from "./api";

export default function StudentVerification() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data: { subscription } } =
      supabase.auth.onAuthStateChange((_event, currentSession) => {
        setSession(currentSession);
      });

    return () => subscription.unsubscribe();
  }, []);

  async function sendLink(event) {
    event.preventDefault();
    setBusy(true);
    setMessage("");

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: { emailRedirectTo: window.location.origin },
      });

      if (error) throw error;
      setMessage("Open the link in your college inbox, then return to Plans.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function verifyStudent(event) {
    event.preventDefault();
    if (!session) return;

    setBusy(true);
    setMessage("");

    try {
      await postAuthenticated(
        "/me",
        { fullName: fullName.trim() },
        session.access_token
      );

      await postAuthenticated(
        "/student-verification",
        {},
        session.access_token
      );

      setMessage("Student verified successfully.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    setMessage(error ? error.message : "Signed out.");
    setShowForm(false);
  }

  if (session) {
    return (
      <form className="verify-form" onSubmit={verifyStudent}>
        <p>Signed in as {session.user.email}</p>
        <input
          type="text"
          placeholder="Your full name"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          required
        />
        <button className="button button-primary" disabled={busy}>
          {busy ? "Checking…" : "Verify student"}
        </button>
        <button type="button" className="button button-outline" onClick={signOut}>
          Sign out
        </button>
        {message && <p role="status">{message}</p>}
      </form>
    );
  }

  return (
    <div>
      {!showForm ? (
        <button
          className="button button-outline"
          onClick={() => setShowForm(true)}
        >
          Verify college email
        </button>
      ) : (
        <form className="verify-form" onSubmit={sendLink}>
          <input
            type="email"
            placeholder="Your college email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <button className="button button-primary" disabled={busy}>
            {busy ? "Sending…" : "Send sign-in link"}
          </button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}