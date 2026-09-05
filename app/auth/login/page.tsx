"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  GoogleAuthProvider,
  signInWithEmailAndPassword,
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

function getLoginErrorMessage(error: unknown) {
  if (!(error instanceof FirebaseError)) {
    return "Login failed. Please try again.";
  }

  switch (error.code) {
    case "auth/popup-closed-by-user":
      return "Google login was cancelled.";
    case "auth/account-exists-with-different-credential":
      return "An account already exists with this email. Try logging in with your original method.";
    case "auth/operation-not-allowed":
      return "Google sign in is not enabled yet.";
    case "auth/unauthorized-domain":
      return "This domain is not allowed for Google sign in in Firebase.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Incorrect email or password.";
    case "auth/user-disabled":
      return "This account has been disabled. Contact support.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait and try again.";
    case "auth/network-request-failed":
      return "Network error. Check your connection and try again.";
    default:
      return "Login failed. Please try again.";
  }
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  const handleGoogleLogin = async () => {
    setError(null);

    try {
      setGoogleLoading(true);
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(auth, provider);
    } catch (err) {
      setError(getLoginErrorMessage(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!email || !password) {
      setError("Please enter your email and password.");
      return;
    }


    try {
      setLoading(true);
      await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      router.push("/dashboard");
    } catch (err) {
      setError(getLoginErrorMessage(err));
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
              Welcome back
            </CardTitle>
            <CardDescription className="mt-2 text-base leading-6">
              Log in to continue practicing TMC and DLD.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-6 pb-6 sm:px-8 sm:pb-8">
            <button
              type="button"
              className="auth-google-button"
              onClick={handleGoogleLogin}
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
                  type="email"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  className="auth-input h-12 rounded-xl text-base"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    minLength={6}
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
                <div className="text-right">
                  <button
                    type="button"
                    className="text-xs font-semibold text-vault transition hover:text-cyan-600 dark:text-cyan-200 dark:hover:text-white"
                    onClick={() => {
                      const query = email.trim()
                        ? `?email=${encodeURIComponent(email.trim())}`
                        : "";
                      router.push(`/auth/reset-password${query}`);
                    }}
                    disabled={loading}
                  >
                    Forgot password?
                  </button>
                </div>
              </div>
              {error ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200">
                  {error}
                </div>
              ) : null}
              <Button type="submit" className="home-action-primary w-full" disabled={loading}>
                {loading ? "Logging in..." : "Log in"}
              </Button>
            </form>
            <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Need an account?{" "}
              <Link href="/auth/signup" className="font-semibold text-vault transition hover:text-cyan-600 dark:text-cyan-200 dark:hover:text-white">
                Sign up
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
