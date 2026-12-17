import { useState, type FormEvent } from "react";
import { useStore } from "../store";
import { recordAgeCheck } from "../lib/account";
import { Icon, Logo } from "../ui";

type Mode = "signin" | "signup";

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export default function Auth() {
  const {
    authConfigured,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    resendVerification,
    requestPasswordReset,
    updatePassword,
    passwordRecovery,
    demoSignIn,
    toast,
  } = useStore();
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [verifyingEmail, setVerifyingEmail] = useState<string | null>(null);
  const [verificationSource, setVerificationSource] = useState<Mode>("signup");
  const [newPassword, setNewPassword] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const mail = email.trim();

    setFormError(null);
    if (mode === "signup" && !name.trim()) {
      setFormError("Enter your name");
      return;
    }
    if (mode === "signup") {
      const year = Number(birthYear);
      const thisYear = new Date().getFullYear();
      if (!Number.isInteger(year) || year < 1900 || year > thisYear) {
        setFormError("Enter your birth year");
        return;
      }
      if (thisYear - year < 13) {
        setFormError("You must be 13 or older to use TABLE.");
        return;
      }
    }
    if (!isEmail(mail)) {
      setFormError("Enter a valid email");
      return;
    }
    if (password.length < 6) {
      setFormError("Password must be at least 6 characters");
      return;
    }

    setSubmitting(true);
    try {
      const result =
        mode === "signup"
          ? await signUpWithEmail(name.trim(), mail, password)
          : await signInWithEmail(mail, password);

      // An unconfirmed sign-in lands here too: open the verification screen
      // instead of leaving the user on a dead-end error.
      if (result.needsVerification) {
        setVerifyingEmail(mail);
        setVerificationSource(mode);
        setPassword("");
        return;
      }
      if (result.error) {
        setFormError(result.error);
        return;
      }
      // Stamp the check on the new profile. With email confirmation on there is
      // no session yet, so the AgeGate asks again after the first sign in.
      if (mode === "signup") {
        const age = await recordAgeCheck(Number(birthYear));
        if (age.error && /13 or older/i.test(age.error)) {
          setFormError(age.error);
          return;
        }
      }
      // A successful session is picked up by the store and the app moves to the feed.
    } finally {
      setSubmitting(false);
    }
  };

  const google = async () => {
    setFormError(null);
    setSubmitting(true);
    try {
      const result = await signInWithGoogle();
      if (result.error) setFormError(result.error);
    } finally {
      setSubmitting(false);
    }
  };

  const forgot = async () => {
    const mail = email.trim();
    if (!isEmail(mail)) {
      setFormError("Enter your email first.");
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      const result = await requestPasswordReset(mail);
      if (result.error) setFormError(result.error);
      else toast("Password reset link sent");
    } finally {
      setSubmitting(false);
    }
  };

  const resend = async () => {
    if (!verifyingEmail) return;

    setFormError(null);
    setSubmitting(true);
    try {
      const result = await resendVerification(verifyingEmail);
      if (result.error) setFormError(result.error);
      else toast("Confirmation email sent again");
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = () => {
    setMode((current) => (current === "signin" ? "signup" : "signin"));
    setFormError(null);
  };

  if (!authConfigured) {
    return (
      <div className="screen auth-screen">
        <div className="auth-top">
          <Logo size={54} />
          <h1>Connect Supabase</h1>
        </div>

        <div className="auth-setup">
          <p>Add these to <code>.env.local</code>, then restart the dev server.</p>
          <pre>VITE_SUPABASE_URL=...</pre>
          <pre>VITE_SUPABASE_PUBLISHABLE_KEY=...</pre>
          <p className="muted small">
            Run <code>supabase/migrations/0001_profiles.sql</code>, then enable Email and Google in the
            Supabase dashboard.
          </p>
          <button className="btn btn-primary btn-block" onClick={() => demoSignIn()}>
            Preview in demo mode
          </button>
        </div>
      </div>
    );
  }

  if (passwordRecovery) {
    const recover = async (event: FormEvent) => {
      event.preventDefault();
      setFormError(null);
      if (newPassword.length < 6) {
        setFormError("Password must be at least 6 characters");
        return;
      }

      setSubmitting(true);
      try {
        const result = await updatePassword(newPassword);
        if (result.error) setFormError(result.error);
        else toast("Password updated");
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="screen auth-screen">
        <div className="auth-top">
          <Logo size={54} />
          <h1>Set a new password</h1>
        </div>

        <form className="auth-form" noValidate onSubmit={recover}>
          <label className="field">
            <span>New password</span>
            <input
              type={showPassword ? "text" : "password"}
              name="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              disabled={submitting}
            />
          </label>
          {formError && (
            <p className="auth-error" role="alert">
              {formError}
            </p>
          )}
          <button className="btn btn-primary btn-block auth-submit" type="submit" disabled={submitting}>
            {submitting ? "Updating…" : "Update password"}
          </button>
        </form>
      </div>
    );
  }

  if (verifyingEmail) {
    return (
      <div className="screen auth-screen">
        <div className="auth-top">
          <Logo size={54} />
          <h1>Check your email</h1>
        </div>

        <div className="auth-verify">
          <span className="auth-verify-icon">
            <Icon name="send" size={24} />
          </span>
          <p>
            {verificationSource === "signin" ? (
              <>
                Not confirmed. Open the link sent to <strong>{verifyingEmail}</strong>.
              </>
            ) : (
              <>
                Link sent to <strong>{verifyingEmail}</strong>.
              </>
            )}
          </p>
          <p className="muted small">Open it in this browser. Check spam.</p>
          {formError && (
            <p className="auth-error" role="alert">
              {formError}
            </p>
          )}
          <button
            className="btn btn-primary btn-block"
            disabled={submitting}
            onClick={() => void resend()}
          >
            {submitting ? "Sending…" : "Resend email"}
          </button>
          <button
            className="btn btn-ghost btn-block"
            onClick={() => {
              setVerifyingEmail(null);
              setFormError(null);
            }}
          >
            Use a different email
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen auth-screen">
      <div className="auth-top">
        <Logo size={54} />
        <h1>{mode === "signin" ? "Welcome back" : "Create your account"}</h1>
      </div>

      <div className="auth-social">
        <button type="button" className="social-btn" disabled={submitting} onClick={() => void google()}>
          <GoogleMark />
          Continue with Google
        </button>
      </div>

      <div className="auth-divider">
        <span>or</span>
      </div>

      <form className="auth-form" noValidate onSubmit={submit}>
        {mode === "signup" && (
          <>
            <label className="field">
              <span>Name</span>
              <input
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                disabled={submitting}
              />
            </label>
            <label className="field">
              <span>Birth year</span>
              <input
                type="number"
                inputMode="numeric"
                name="birth-year"
                min={1900}
                max={new Date().getFullYear()}
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value)}
                autoComplete="bday-year"
                disabled={submitting}
                placeholder="1996"
              />
            </label>
          </>
        )}
        <label className="field">
          <span>Email</span>
          <input
            type="email"
            name="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            disabled={submitting}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <span className="auth-password">
            <input
              type={showPassword ? "text" : "password"}
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              disabled={submitting}
            />
            <button
              type="button"
              className="auth-eye"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              <Icon name="eye" size={17} />
            </button>
          </span>
        </label>

        {formError && (
          <p className="auth-error" role="alert">
            {formError}
          </p>
        )}

        {mode === "signin" && (
          <button type="button" className="auth-forgot" disabled={submitting} onClick={() => void forgot()}>
            Forgot password?
          </button>
        )}

        <button className="btn btn-primary btn-block auth-submit" type="submit" disabled={submitting}>
          {submitting ? (mode === "signin" ? "Signing in…" : "Creating…") : mode === "signin" ? "Sign in" : "Create account"}
        </button>
      </form>

      <p className="auth-switch">
        {mode === "signin" ? "New here?" : "Already have an account?"}{" "}
        <button type="button" onClick={switchMode} disabled={submitting}>
          {mode === "signin" ? "Create an account" : "Sign in"}
        </button>
      </p>
    </div>
  );
}
