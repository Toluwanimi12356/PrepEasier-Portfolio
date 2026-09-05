import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";

import { db } from "@/lib/firebase";

export type Profile = {
  uid: string;
  email: string;
  username: string;
  level: "100" | "200" | "300" | "400" | "500";
  college: string;
  courseOfStudy: string;
  isAdmin: boolean;
  createdAt: ReturnType<typeof serverTimestamp>;
  updatedAt: ReturnType<typeof serverTimestamp>;
};

export function normalizeUsername(username: string) {
  return username.toLowerCase().trim();
}

export async function getProfile(uid: string) {
  const ref = doc(db, "profiles", uid);
  const snapshot = await getDoc(ref);
  if (!snapshot.exists()) {
    return null;
  }
  return snapshot.data() as Profile;
}

export async function ensureProfileStub(uid: string, email: string) {
  const ref = doc(db, "profiles", uid);
  const snapshot = await getDoc(ref);
  if (snapshot.exists()) {
    return;
  }
  await setDoc(ref, {
    uid,
    email,
    username: "",
    level: "100",
    college: "",
    courseOfStudy: "",
    isAdmin: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function createProfileWithUsername({
  uid,
  email,
  username,
  level,
  college,
  courseOfStudy,
}: {
  uid: string;
  email: string;
  username: string;
  level: Profile["level"];
  college: string;
  courseOfStudy: string;
}) {
  const usernameLower = normalizeUsername(username);
  const usernameRef = doc(db, "usernames", usernameLower);
  const profileRef = doc(db, "profiles", uid);

  await runTransaction(db, async (transaction) => {
    const usernameSnap = await transaction.get(usernameRef);
    if (usernameSnap.exists()) {
      throw new Error("Username is already taken.");
    }

    const profileSnap = await transaction.get(profileRef);

    transaction.set(usernameRef, {
      uid,
      createdAt: serverTimestamp(),
    });

    if (profileSnap.exists()) {
      transaction.update(profileRef, {
        username,
        level,
        college,
        courseOfStudy,
        updatedAt: serverTimestamp(),
      });
    } else {
      transaction.set(profileRef, {
        uid,
        email,
        username,
        level,
        college,
        courseOfStudy,
        isAdmin: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function updateProfile(uid: string, data: Partial<Profile>) {
  const ref = doc(db, "profiles", uid);
  await updateDoc(ref, { ...data, updatedAt: serverTimestamp() });
}
