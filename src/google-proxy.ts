import sql from "./db"
import { executeAction, isBodiedRequest } from "./utils"
import {
  forwardGoogleCall,
  type GoogleServiceType,
  refreshGoogleAccessToken,
} from "./services/google"
import { verifyToken } from "./auth";

export async function forwardGoogleAPICall(
  req: Request,
  serviceType: GoogleServiceType
) {
  const authHeader = req.headers.get("Authorization")

  if (!authHeader) {
    return Response.json(
      {
        message: "Header `Authorization` is required.",
      },
      {
        status: 400,
      }
    )
  }

  // Verify User
  let userId: string;
  try {
      const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : authHeader;
      userId = await verifyToken(token);
  } catch (e) {
      return Response.json({ message: "Unauthorized" }, { status: 401 });
  }

  const email = req.headers.get("email")

  if (!email) {
    return Response.json(
      {
        message: "Request is missing email header.",
      },
      {
        status: 404,
      }
    )
  }

  const [connector] = await sql`
    SELECT * FROM "GoogleConnector"
    WHERE email = ${email}
    AND "aiprlAuthUserId" = ${userId}
    LIMIT 1
  `

  if (!connector) {
    console.log(`Cannot find connector.`)

    return Response.json(
      {
        message: "Connector not found.",
      },
      {
        status: 404,
      }
    )
  }

  const body = isBodiedRequest(req) ? await req.text() : undefined

  return await executeAction(
    connector.id,
    connector.googleAccessToken,
    connector.googleRefreshToken,
    (accessToken) =>
      forwardGoogleCall(
        serviceType,
        accessToken,
        connector.googleAccountId,
        req.url,
        req.method,
        body
      ),
    refreshGoogleAccessToken
  )
}
