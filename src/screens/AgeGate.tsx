import { useState, type FormEvent } from "react";
import { useStore } from "../store";
import { navigate } from "../router";
import { recordAgeCheck } from "../lib/account";
import { Icon, Logo } from "../ui";

/**
 * Shown once to a signed in account that has no stored age check, which is
 * what a Google sign in looks like. One question, then the feed.
 */
export default function AgeGate({ onDone }: { onDone?: () => void }) {
  const { signOut, toast } = useStore();
  const [year, setYear] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const value = Number(year);
    const thisYear = new Date().getFullYear();
    if (!Number.isInteger(value) || value < 1900 || value > thisYear) {
      setError("Enter your birth year.");
      return;
    }
    if (thisYear - value < 13) {
      setError("You must be 13 or older to use TABLE.");
      return;
    }

    setBusy(true);
    try {
      const result = await recordAgeCheck(value);
      if (result.error) {
        setError(result.error);
        if (/13 or older/i.test(result.error)) await signOut();
        return;
      }
      toast("Saved");
      if (onDone) onDone();
      else navigate("feed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="screen auth-screen">
      <div className="auth-top">
        <Logo size={54} />
        <h1>One quick check</h1>
      </div>

      <form className="auth-form" noValidate onSubmit={submit}>
        <label className="field">
          <span>Birth year</span>
          <input
            type="number"
            inputMode="numeric"
            name="birth-year"
            min={1900}
            max={new Date().getFullYear()}
            value={year}
            onChange={(event) => setYear(event.target.value)}
            disabled={busy}
            placeholder="1996"
          />
        </label>

        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}

        <button className="btn btn-primary btn-block auth-submit" type="submit" disabled={busy}>
          {busy ? "Saving…" : "Continue"}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-block"
          disabled={busy}
          onClick={() => {
            void signOut();
          }}
        >
          <Icon name="back" size={16} /> Sign out
        </button>
      </form>

      <p className="fine-print">TABLE is for people 13 and older. We keep the year, not the date.</p>
    </div>
  );
}
