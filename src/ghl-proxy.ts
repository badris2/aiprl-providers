import sql from "./db";
import { isBodiedRequest } from "./utils";
import {
  refreshHighLevelAccessToken,
} from "./services/highLevel";
import { verifyToken } from "./auth";

const GHL_API_BASE = "https://services.leadconnectorhq.com";

export async function forwardGHLAPICall(req: Request) {
  const authHeader = req.headers.get("Authorization");

  if (!authHeader) {
    return Response.json(
      { message: "Header `Authorization` is required." },
      { status: 400 }
    );
  }

  // Verify User
  let userId: string;
  try {
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7)
      : authHeader;
    userId = await verifyToken(token);
  } catch (e) {
    return Response.json({ message: "Unauthorized" }, { status: 401 });
  }

  const locationId = req.headers.get("locationId");

  if (!locationId) {
    return Response.json(
      { message: "Request is missing locationId header." },
      { status: 400 }
    );
  }

  // Find the connector for this user and location
  const [connector] = await sql`
    SELECT * FROM "Connector"
    WHERE "highLevelLocationId" = ${locationId}
    AND "aiprlAuthUserId" = ${userId}
    LIMIT 1
  `;

  if (!connector) {
    return Response.json(
      { message: "Connector not found or access denied." },
      { status: 404 }
    );
  }

  // Construct the target URL
  // The path comes from the request URL, stripping the /proxy/ghl prefix
  const url = new URL(req.url);
  const targetPath = url.pathname.replace("/proxy/ghl", "");
  const targetUrl = `${GHL_API_BASE}${targetPath}${url.search}`;

  // Prepare headers
  const headers = new Headers();
  headers.append("Authorization", `Bearer ${connector.highLevelAccessToken}`);
  headers.append("Content-Type", "application/json");
  headers.append("Version", "2021-07-28");
  // Add other necessary headers or copy from req.headers if needed

  const method = req.method;
  const body = isBodiedRequest(req) ? await req.text() : undefined;

  let response = await fetch(targetUrl, {
    method,
    headers,
    body,
  });

  // specific GHL token refresh logic might be needed here if 401
  if (response.status === 401) {
      try {
        const newTokens = await refreshHighLevelAccessToken(connector.id, connector.highLevelRefreshToken);
        headers.set("Authorization", `Bearer ${newTokens.access_token}`);
        
        // Retry request
        response = await fetch(targetUrl, {
            method,
            headers,
            body,
        });
      } catch (e) {
          return Response.json({ message: "Failed to refresh GHL token" }, { status: 401 });
      }
  }

  return response;
}
