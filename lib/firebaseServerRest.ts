type FirebaseAuthUser = {
  uid: string;
  email: string;
  displayName: string;
};

const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

export async function verifyFirebaseIdToken(idToken: string): Promise<FirebaseAuthUser> {
  if (!apiKey) {
    throw new Error("Firebase API key is not configured.");
  }

  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    }
  );

  if (!response.ok) {
    throw new Error("Authentication required.");
  }

  const body = await response.json();
  const user = body?.users?.[0];
  if (!user?.localId) {
    throw new Error("Authentication required.");
  }

  return {
    uid: user.localId,
    email: user.email ?? "",
    displayName: user.displayName ?? "",
  };
}

export function getBearerToken(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) {
    return null;
  }
  return header.slice(7).trim();
}

