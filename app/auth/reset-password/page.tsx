"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { confirmPasswordReset, verifyPasswordResetCode } from "firebase/auth";
import { FirebaseError } from "firebase/app";

import Toast from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { auth } from "@/lib/firebase";
import { sendPasswordResetViaBackend } from "@/lib/authEmails";

function getResetRequestError(error: unknown) {
  if (!(error instanceof FirebaseError)) {
    return "Unable to send reset email right now.";
  }

  switch (error.code) {
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/user-not-found":
      return "No account found with this email.";
    case "auth/too-many-requests":
      return "Too many requests. Please wait and try again.";
    case "auth/network-request-failed":
      return "Network error. Check your connection and try again.";
    default:
      return "Unable to send reset email right now.";
  }
}

function getResetConfirmError(error: unknown) {
  if (!(error instanceof FirebaseError)) {
    return "Unable to reset password right now.";
  }

  switch (error.code) {
    case "auth/expired-action-code":
      return "This reset link has expired. Request a new password reset email.";
    case "auth/invalid-action-code":
      return "This reset link is invalid or has already been used.";
    case "auth/user-disabled":
      return "This account has been disabled. Contact support.";
    case "auth/weak-password":
      return "Password is too weak. Use at least 8 characters with a number and symbol.";
    case "auth/network-request-failed":
      return "Network error. Check your connection and try again.";
    default:
      return "Unable to reset password right now.";
  }
}

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const oobCode = searchParams.get("oobCode") ?? "";
  const initialEmail = searchParams.get("email") ?? "";
  const hasResetCode = Boolean(oobCode);

  const [email, setEmail] = useState(initialEmail);
  const [confirmedEmail, setConfirmedEmail] = useState("");
  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingCode, setCheckingCode] = useState(hasResetCode);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; variant?: "info" | "error" | "success" } | null>(null);
  const [resetComplete, setResetComplete] = useState(false);

  useEffect(() => {
    if (!oobCode) {
      setCheckingCode(false);
      return;
    }

    setCheckingCode(true);
    setError(null);
    verifyPasswordResetCode(auth, oobCode)
      .then((resetEmail) => {
        setVerifiedEmail(resetEmail);
        setConfirmedEmail(resetEmail);
      })
      .catch((err) => {
        setError(getResetConfirmError(err));
      })
      .finally(() => setCheckingCode(false));
  }, [oobCode]);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const passwordRules = useMemo(
    () => [
      { label: "At least 8 characters", valid: newPassword.length >= 8 },
      { label: "At least 1 symbol (e.g. !@#$%)", valid: /[^A-Za-z0-9]/.test(newPassword) },
      { label: "At least 1 number", valid: /\d/.test(newPassword) },
    ],
    [newPassword]
  );
  const passwordIsValid = passwordRules.every((rule) => rule.valid);
  const emailConfirmed =
    !verifiedEmail ||
    confirmedEmail.trim().toLowerCase() === verifiedEmail.trim().toLowerCase();

  const requestResetEmail = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmed = email.trim();
    if (!trimmed) {
      setError("Please enter your account email.");
      return;
    }

    try {
      setLoading(true);
      await sendPasswordResetViaBackend(trimmed);
      setToast({ message: "Password reset email sent. Check your inbox.", variant: "success" });
    } catch (err) {
      const message = getResetRequestError(err);
      setError(message);
      setToast({ message, variant: "error" });
    } finally {
      setLoading(false);
    }
  };

  const updatePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!oobCode || !verifiedEmail) {
      setError("Request a fresh password reset email before creating a new password.");
      return;
    }
    if (!emailConfirmed) {
      setError("Confirm the email address that received the reset link.");
      return;
    }
    if (!passwordIsValid) {
      setError("Password does not meet requirements.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);
      await confirmPasswordReset(auth, oobCode, newPassword);
      setResetComplete(true);
      setToast({ message: "Password has been reset. You can log in now.", variant: "success" });
    } catch (err) {
      const message = getResetConfirmError(err);
      setError(message);
      setToast({ message, variant: "error" });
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
              Reset your password
            </CardTitle>
            <CardDescription className="mt-2 text-base leading-6">
              {hasResetCode
                ? "Confirm your email, then create a new password."
                : "Enter your account email and we will send you a reset link."}
            </CardDescription>
          </CardHeader>
          <CardContent className="px-6 pb-6 sm:px-8 sm:pb-8">
            {checkingCode ? (
              <div className="rounded-xl border border-vault/10 bg-white/70 px-4 py-3 text-sm text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
                Checking reset link...
              </div>
            ) : hasResetCode ? (
              <form className="space-y-5" onSubmit={updatePassword}>
                <div className="space-y-2">
                  <Label htmlFor="confirmed-email">Confirm email address</Label>
                  <Input
                    id="confirmed-email"
                    type="email"
                    value={confirmedEmail}
                    onChange={(event) => setConfirmedEmail(event.target.value)}
                    placeholder="Enter the email that received the link"
                    className="auth-input h-12 rounded-xl text-base"
                    disabled={resetComplete}
                    required
                  />
                  {verifiedEmail ? (
                    <div className={emailConfirmed ? "text-xs text-emerald-600" : "text-xs text-red-600"}>
                      {emailConfirmed ? "Email confirmed." : "Email must match the reset link."}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="new-password">New password</Label>
                  <div className="relative">
                    <Input
                      id="new-password"
                      type={showPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      autoComplete="new-password"
                      minLength={8}
                      className="auth-input h-12 rounded-xl pr-16 text-base"
                      disabled={resetComplete}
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
                        className={rule.valid ? "text-emerald-600 dark:text-emerald-300" : ""}
                      >
                        {rule.label}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirm-new-password">Confirm new password</Label>
                  <div className="relative">
                    <Input
                      id="confirm-new-password"
                      type={showConfirmPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      autoComplete="new-password"
                      minLength={8}
                      className="auth-input h-12 rounded-xl pr-16 text-base"
                      disabled={resetComplete}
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

                {resetComplete ? (
                  <Link className="home-action-primary flex w-full justify-center" href="/auth/login">
                    Back to login
                  </Link>
                ) : (
                  <Button type="submit" className="home-action-primary w-full" disabled={loading || !verifiedEmail}>
                    {loading ? "Updating password..." : "Update password"}
                  </Button>
                )}
              </form>
            ) : (
              <form className="space-y-5" onSubmit={requestResetEmail}>
                <div className="space-y-2">
                  <Label htmlFor="email">Email address</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="Enter your account email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="email"
                    className="auth-input h-12 rounded-xl text-base"
                    required
                  />
                </div>

                {error ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200">
                    {error}
                  </div>
                ) : null}

                <Button type="submit" className="home-action-primary w-full" disabled={loading}>
                  {loading ? "Sending reset link..." : "Send reset link"}
                </Button>
                <div className="text-center">
                  <Link href="/auth/login" className="text-sm font-semibold text-vault transition hover:text-cyan-600 dark:text-cyan-200 dark:hover:text-white">
                    Back to login
                  </Link>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      {toast ? (
        <div className="fixed right-4 top-20 z-50 w-[90%] max-w-sm">
          <Toast
            message={toast.message}
            variant={toast.variant}
            onDismiss={() => setToast(null)}
          />
        </div>
      ) : null}
    </section>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <section className="page-gradient">
          <div className="container-wide flex min-h-[calc(100vh-4rem)] items-start justify-center py-10 sm:py-14">
            <Card className="auth-card mx-auto w-full max-w-xl border-slate-200 bg-white/[0.92] p-6 shadow-xl shadow-slate-900/5 dark:border-white/10 dark:bg-slate-900/[0.82]">
              <div className="text-sm text-slate-600 dark:text-slate-300">Loading password reset...</div>
            </Card>
          </div>
        </section>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
