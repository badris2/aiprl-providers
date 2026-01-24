const AUTH_API_URL = "https://aiprlauth-production.up.railway.app";

export async function verifyToken(token: string) {
  const response = await fetch(`${AUTH_API_URL}/auth/me`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error("Invalid or expired token");
  }

  const data = await response.json();
  // @ts-ignore
  const userId = data.user?.id;
  
  if (!userId) {
      console.error("DEBUG: Auth Response", JSON.stringify(data, null, 2));
      throw new Error("User ID not found in auth response");
  }

  return userId as string;
}
