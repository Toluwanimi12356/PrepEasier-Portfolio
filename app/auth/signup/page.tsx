"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
} from "firebase/auth";
import { FirebaseError } from "firebase/app";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { auth } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import { useProfile } from "@/context/ProfileContext";

type PasswordCredentialConstructor = new (data: {
  id: string;
  password: string;
  name?: string;
}) => Credential;

type CredentialWindow = Window &
  typeof globalThis & {
    PasswordCredential?: PasswordCredentialConstructor;
  };

function getSignupErrorMessage(error: unknown) {
  if (!(error instanceof FirebaseError)) {
    return "Could not create account. Please try again.";
  }

  switch (error.code) {
    case "auth/popup-closed-by-user":
      return "Google sign up was cancelled.";
    case "auth/account-exists-with-different-credential":
      return "An account already exists with this email. Try logging in with your original method.";
    case "auth/operation-not-allowed":
      return "Google sign in is not enabled yet.";
    case "auth/unauthorized-domain":
      return "This domain is not allowed for Google sign in in Firebase.";
    case "auth/email-already-in-use":
      return "This email is already in use. Try logging in instead.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/weak-password":
      return "Password is too weak. Use at least 8 characters with a number and symbol.";
    case "auth/network-request-failed":
      return "Network error. Check your connection and try again.";
    default:
      return "Could not create account. Please try again.";
  }
}

async function offerCredentialSave(email: string, password: string) {
  if (typeof window === "undefined" || !("credentials" in navigator)) {
    return;
  }

  const credentialWindow = window as CredentialWindow;
  if (!credentialWindow.PasswordCredential) {
    return;
  }

  try {
    await navigator.credentials.store(
      new credentialWindow.PasswordCredential({
        id: email,
        name: email,
        password,
      })
    );
  } catch {
    // Browsers decide whether to prompt, save, ignore, or block credential storage.
  }
}

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const { user } = useAuth();
  const { needsOnboarding } = useProfile();

  useEffect(() => {
    if (user && needsOnboarding) {
      router.replace("/onboarding");
      return;
    }
    if (user && !needsOnboarding) {
      router.replace("/dashboard");
    }
  }, [user, needsOnboarding, router]);

  const passwordRules = [
    { label: "At least 8 characters", valid: password.length >= 8 },
    { label: "At least 1 symbol (e.g. !@#$%)", valid: /[^A-Za-z0-9]/.test(password) },
    { label: "At least 1 number", valid: /\d/.test(password) },
  ];

  const passwordIsValid = passwordRules.every((rule) => rule.valid);

  const handleGoogleSignup = async () => {
    setError(null);
    setSuccess(null);

    try {
      setGoogleLoading(true);
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(auth, provider);
    } catch (err) {
      setError(getSignupErrorMessage(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (!email || !password || !confirmPassword) {
      setError("Please enter your email, password, and confirm password.");
      return;
    }

    if (!passwordIsValid) {
      setError("Password does not meet requirements.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);
      const trimmedEmail = email.trim();
      await createUserWithEmailAndPassword(auth, trimmedEmail, password);
      await offerCredentialSave(trimmedEmail, password);
      setSuccess("Account created successfully.");
    } catch (err) {
      setError(getSignupErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="page-gradient">
      <div className="container-wide flex min-h-[calc(100vh-4rem)] items-start justify-center py-10 sm:py-14">
        <Card className="auth-card mx-auto w-full max-w-xl overflow-hidden border-slate-200 bg-white/[0.92] shadow-xl shadow-slate-900/5 backdrop-blur dark:border-white/10 dark:bg-slate-900/[0.82] dark:shadow-black/20">
          <CardHeader className="px-6 pb-3 pt-6 sm:px-8 sm:pt-8">
            <CardTitle className="text-2xl tracking-tight sm:text-3xl">
              Create your PrepEasier account
            </CardTitle>
            <CardDescription className="mt-2 text-base leading-6">
              Create an account to start practicing TMC and DLD.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-6 pb-6 sm:px-8 sm:pb-8">
            <button
              type="button"
              className="auth-google-button"
              onClick={handleGoogleSignup}
              disabled={loading || googleLoading}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l3.66-2.84z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06L5.84 9.9C6.71 7.31 9.14 5.38 12 5.38z"
                />
              </svg>
              {googleLoading ? "Connecting to Google..." : "Continue with Google"}
            </button>

            <div className="my-5 flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-slate-400">
              <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
              or
              <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
            </div>

            <form className="space-y-5" onSubmit={handleSubmit}>
              <div className="space-y-2">
                <Label htmlFor="email">Email address</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="username"
                  className="auth-input h-12 rounded-xl text-base"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    name="new-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="new-password"
                    minLength={8}
                    className="auth-input h-12 rounded-xl pr-16 text-base"
                    required
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full px-2 py-1 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
                <ul className="grid gap-1.5 pt-1 text-xs text-slate-500 dark:text-slate-400">
                  {passwordRules.map((rule) => (
                    <li
                      key={rule.label}
                      className={[
                        "flex items-center gap-2 transition",
                        rule.valid ? "text-emerald-600 dark:text-emerald-300" : "",
                      ].join(" ")}
                    >
                      <span
                        className={[
                          "flex h-4 w-4 items-center justify-center rounded-full border text-[10px]",
                          rule.valid
                            ? "border-emerald-400 bg-emerald-400/10"
                            : "border-slate-300 dark:border-white/15",
                        ].join(" ")}
                      >
                        {rule.valid ? "" : ""}
                      </span>
                      {rule.label}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirm password</Label>
                <div className="relative">
                  <Input
                    id="confirm-password"
                    name="confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    autoComplete="new-password"
                    minLength={8}
                    className="auth-input h-12 rounded-xl pr-16 text-base"
                    required
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full px-2 py-1 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                    onClick={() => setShowConfirmPassword((current) => !current)}
                    aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                  >
                    {showConfirmPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>
              {error ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200">
                  {error}
                </div>
              ) : null}
              {success ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-500/10 dark:text-emerald-200">
                  {success}
                </div>
              ) : null}
              <Button type="submit" className="home-action-primary w-full" disabled={loading}>
                {loading ? "Creating account..." : "Sign up"}
              </Button>
            </form>
            <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Already have an account?{" "}
              <Link href="/auth/login" className="font-semibold text-vault transition hover:text-cyan-600 dark:text-cyan-200 dark:hover:text-white">
                Log in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}


