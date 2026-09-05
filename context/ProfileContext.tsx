"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { onSnapshot, doc } from "firebase/firestore";

import { db } from "@/lib/firebase";
import { type Profile } from "@/lib/profile";
import { useAuth } from "@/context/AuthContext";

type ProfileContextValue = {
  profile: Profile | null;
  loading: boolean;
  needsOnboarding: boolean;
};

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const ref = doc(db, "profiles", user.uid);
    const unsubscribe = onSnapshot(
      ref,
      (snapshot) => {
        if (snapshot.exists()) {
          setProfile(snapshot.data() as Profile);
        } else {
          setProfile(null);
        }
        setLoading(false);
      },
      () => {
        setProfile(null);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user]);

  const value = useMemo<ProfileContextValue>(() => {
    const needsOnboarding = Boolean(user) && !loading && !profile;
    return { profile, loading, needsOnboarding };
  }, [profile, loading, user]);

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  const context = useContext(ProfileContext);
  if (!context) {
    throw new Error("useProfile must be used within ProfileProvider");
  }
  return context;
}
