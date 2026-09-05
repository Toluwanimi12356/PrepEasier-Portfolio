import { httpsCallable } from "firebase/functions";
import {
  sendEmailVerification,
  sendPasswordResetEmail as sendFirebasePasswordResetEmail,
} from "firebase/auth";

import { auth, functions } from "@/lib/firebase";

export async function sendVerificationEmailViaBackend() {
  try {
    const callable = httpsCallable<undefined, { ok: boolean }>(functions, "sendVerificationEmail");
    const result = await callable();
    return result.data;
  } catch {
    if (!auth.currentUser) {
      throw new Error("No authenticated user to send verification email.");
    }
    await sendEmailVerification(auth.currentUser);
    return { ok: true };
  }
}

export async function sendPasswordResetViaBackend(email: string) {
  try {
    const callable = httpsCallable<{ email: string }, { ok: boolean }>(
      functions,
      "sendPasswordResetEmail"
    );
    const result = await callable({ email });
    return result.data;
  } catch {
    await sendFirebasePasswordResetEmail(auth, email);
    return { ok: true };
  }
}
