import sql from "../db"

export type GoogleAuthToken = {
  access_token: string
  expires_in: number
  refresh_token: string
  scope: string
  token_type: string
}

export type GoogleProfile = {
  id: string
  name: string
  family_name: string
  given_name: string
  picture: string
  email: string
  verified_email: boolean
}

export type GoogleServiceType =
  | "gmail"
  | "calendar"
  | "docs"
  | "sheets"
  | "drive"

export async function getGoogleAuthToken(code: string) {
  if (!code) {
    throw new Error("Google code is required to retrieve auth token")
  }

  const headers = new Headers()
  headers.append("Content-Type", "application/x-www-form-urlencoded")

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      code,
      client_id: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_SECRET!,
      redirect_uri: `${process.env.NEXT_PUBLIC_BASE_URL}/api/google/auth`,
      grant_type: "authorization_code",
    }),
    headers,
  })

  if (!response.ok) {
    throw new Error("Failed to fetch Google auth token.")
  }

  return (await response.json()) as GoogleAuthToken
}

export async function getGoogleProfile(accessToken: string) {
  if (!accessToken) {
    throw new Error("Google access token required to get google profile")
  }

  const headers = new Headers()
  headers.append("Authorization", `Bearer ${accessToken}`)

  const response = await fetch(
    "https://www.googleapis.com/oauth2/v2/userinfo",
    {
      headers,
    }
  )

  return (await response.json()) as GoogleProfile
}

export async function createGoogleAccessToken(refreshToken: string) {
  if (!refreshToken) {
    throw new Error("RefreshToken is required to refresh Google auth token.")
  }

  const headers = new Headers()
  headers.append("Content-Type", "application/x-www-form-urlencoded")

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_SECRET!,
      grant_type: "refresh_token",
    }),
  })

  if (!response.ok) {
    throw new Error("Failed to refresh Google auth token.")
  }

  return (await response.json()) as Omit<GoogleAuthToken, "refresh_token">
}

export async function refreshGoogleAccessToken(
  connectorId: string,
  refreshToken: string
) {
  const token = await createGoogleAccessToken(refreshToken)

  const [connector] = await sql`
    UPDATE "GoogleConnector"
    SET "googleAccessToken" = ${token.access_token}
    WHERE id = ${connectorId}
    RETURNING *
  `

  return connector.googleAccessToken
}

export async function forwardGoogleCall(
  service: GoogleServiceType,
  accessToken: string,
  userId: string,
  originalUrl: string,
  method: string,
  body?: string
) {
  const url = new URL(originalUrl)

  const headers = new Headers()
  headers.append("Authorization", `Bearer ${accessToken}`)
  headers.append("Content-Type", "application/json")

  const urlBase = getGoogleServiceBaseUrl(service)
  const urlPath = url.pathname
    .replace(`/proxy/google/${service}`, "")
    .replace("%7BuserId%7D", userId)

  const apiUrl = `${urlBase}${urlPath}${url.search}`
  console.log(`Forwarding Google call to ${apiUrl}`)

  const response = await fetch(apiUrl, {
    // cache: "no-store", // Removed as it might not be supported/needed in this context
    headers,
    method,
    body,
  })

  if (!response.ok && response.status === 401) {
    throw new Error(`Google response is not ok. Status=${response.status}`)
  }

  return new Response(await response.text(), {
    status: response.status,
    headers: {
      "Content-Type":
        response.headers.get("Content-Type") || "application/json",
    },
  })
}

function getGoogleServiceBaseUrl(service: GoogleServiceType) {
  switch (service) {
    case "gmail":
      return "https://gmail.googleapis.com/gmail/v1"
    case "calendar":
      return "https://www.googleapis.com/calendar/v3"
    case "docs":
      return "https://docs.googleapis.com/v1"
    case "sheets":
      return "https://sheets.googleapis.com/v4"
    case "drive":
      return "https://www.googleapis.com/drive/v3"
    default:
      throw new Error("Invalid Google service type.")
  }
}
