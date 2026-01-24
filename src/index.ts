import { Elysia, t } from "elysia";
import { swagger } from "@elysiajs/swagger";
import sql from "./db";
import {
  getHighLevelAuthToken,
  type HighLevelAuthToken,
} from "./services/highLevel";
import { getGoogleAuthToken, getGoogleProfile } from "./services/google";
import { forwardGoogleAPICall } from "./google-proxy";
import { forwardGHLAPICall } from "./ghl-proxy";
import { verifyToken } from "./auth";
import { randomBytes } from "crypto";

const app = new Elysia()
  .use(
    swagger({
      path: "/docs",
      documentation: {
        info: {
          title: "AIPRL Providers API",
          version: "1.0.0",
        },
        paths: {
          "/health": {
            get: {
              summary: "Health Check",
              description: "Check if the API is running and database is connected.",
              responses: {
                "200": {
                  description: "API is healthy",
                  content: {
                    "application/json": {
                      schema: {
                        type: "object",
                        properties: {
                          status: { type: "string" },
                          db_status: { type: "string" },
                        },
                      },
                    },
                  },
                },
                "503": {
                  description: "API is unhealthy",
                },
              },
            },
          },
          "/proxy/google/{service}/{path}": {
            get: {
              summary: "Google Service Proxy (GET)",
              description:
                "Forward requests to Google services.\n\nSupported Services:\n- `gmail`\n- `calendar`\n- `docs`\n- `sheets`\n- `drive`\n\nExample: `/proxy/google/gmail/messages`",
              tags: ["Proxy"],
              parameters: [
                {
                  name: "service",
                  in: "path",
                  required: true,
                  schema: {
                    type: "string",
                    enum: ["gmail", "calendar", "docs", "sheets", "drive"],
                  },
                  description: "The Google service to target",
                },
                {
                  name: "path",
                  in: "path",
                  required: true,
                  schema: { type: "string" },
                  description: "The specific API path (e.g., messages/123)",
                },
              ],
              responses: {
                "200": {
                  description: "Successful response from Google API",
                },
              },
            },
            post: {
              summary: "Google Service Proxy (POST)",
              description:
                "Forward POST requests to Google services.\n\nSupported Services:\n- `gmail`\n- `calendar`\n- `docs`\n- `sheets`\n- `drive`",
              tags: ["Proxy"],
              parameters: [
                {
                  name: "service",
                  in: "path",
                  required: true,
                  schema: {
                    type: "string",
                    enum: ["gmail", "calendar", "docs", "sheets", "drive"],
                  },
                  description: "The Google service to target",
                },
                {
                  name: "path",
                  in: "path",
                  required: true,
                  schema: { type: "string" },
                  description: "The specific API path",
                },
              ],
              responses: {
                "200": {
                  description: "Successful response from Google API",
                },
              },
            },
          },
          "/proxy/ghl/{path}": {
            get: {
              summary: "HighLevel API Proxy (GET)",
              description:
                "Forward requests to HighLevel API.\n\nExample: `/proxy/ghl/contacts/`",
              tags: ["Proxy"],
              parameters: [
                {
                  name: "path",
                  in: "path",
                  required: true,
                  schema: { type: "string" },
                  description: "The HighLevel API path",
                },
              ],
              responses: {
                "200": {
                  description: "Successful response from HighLevel API",
                },
              },
            },
            post: {
              summary: "HighLevel API Proxy (POST)",
              description: "Forward POST requests to HighLevel API.",
              tags: ["Proxy"],
              parameters: [
                {
                  name: "path",
                  in: "path",
                  required: true,
                  schema: { type: "string" },
                  description: "The HighLevel API path",
                },
              ],
              responses: {
                "200": {
                  description: "Successful response from HighLevel API",
                },
              },
            },
          },
        },
        components: {
          securitySchemes: {
            bearerAuth: {
              type: "http",
              scheme: "bearer",
              bearerFormat: "JWT",
            },
          },
        },
        security: [
          {
            bearerAuth: [],
          },
        ],
      },
    })
  )
  .get("/health", async ({ set }) => {
    try {
      await sql`SELECT 1`;
      return { status: "ok", db_status: "connected" };
    } catch (e) {
      set.status = 503;
      return { status: "unhealthy", db_status: "disconnected", error: String(e) };
    }
  })
  .get("/api/gh/auth", async ({ query, set }) => {
    const code = query.code;
    const token = query.state;

    if (!code) {
      set.status = 400;
      return { error: "No oauth code provided" };
    }

    if (!token) {
      set.status = 400;
      return {
        error:
          "No state (auth token) provided. Please initiate auth with your Bearer token in the state parameter.",
      };
    }

    try {
      // Verify the token matches a real user
      const userId = await verifyToken(token);

      const authToken = await getHighLevelAuthToken(code);

      const [connectorExists] = await sql`
        SELECT * FROM "Connector"
        WHERE "highLevelLocationId" = ${authToken.locationId}
        LIMIT 1
      `;

      if (connectorExists) {
        await sql`
          UPDATE "Connector"
          SET "aiprlAuthUserId" = ${userId},
              "highLevelAccessToken" = ${authToken.access_token},
              "highLevelRefreshToken" = ${authToken.refresh_token || ""},
              "updatedAt" = NOW()
          WHERE id = ${connectorExists.id}
        `;

        return {
          status: "success",
          message: "Account linked successfully",
          locationId: authToken.locationId,
        };
      }

      const key = randomBytes(32).toString("hex");
      const newId = crypto.randomUUID();

      await sql`
        INSERT INTO "Connector" (
          id, "aiprlAuthUserId", "highLevelLocationId", 
          "highLevelAccessToken", "highLevelRefreshToken", 
          key, "createdAt", "updatedAt"
        ) VALUES (
          ${newId}, ${userId}, ${authToken.locationId},
          ${authToken.access_token}, ${authToken.refresh_token || ""},
          ${key}, NOW(), NOW()
        )
      `;

      return {
        status: "success",
        message: "Account linked successfully",
        locationId: authToken.locationId,
      };
    } catch (e) {
      console.error(e);
      set.status = 401;
      return { error: "Authentication failed: " + (e as Error).message };
    }
  })
  .get("/api/google/auth", async ({ query, set }) => {
    const code = query.code;
    const token = query.state;

    if (!code) {
      set.status = 400;
      return { error: "No oauth code provided" };
    }

    if (!token) {
      set.status = 400;
      return {
        error:
          "No state (auth token) provided. Please initiate auth with your Bearer token in the state parameter.",
      };
    }

    try {
      const userId = await verifyToken(token);

      const authToken = await getGoogleAuthToken(code);
      const profile = await getGoogleProfile(authToken.access_token);

      console.log("DEBUG: Google Auth Data", {
          userId,
          email: profile.email,
          googleId: profile.id,
          hasAccessToken: !!authToken.access_token,
          hasRefreshToken: !!authToken.refresh_token
      });

      const [connectorExists] = await sql`
        SELECT * FROM "GoogleConnector"
        WHERE email = ${profile.email}
        LIMIT 1
      `;

      if (!connectorExists) {
        const newId = crypto.randomUUID();
        await sql`
          INSERT INTO "GoogleConnector" (
            id, "aiprlAuthUserId", email, 
            "googleAccessToken", "googleRefreshToken", 
            "googleAccountId", "createdAt", "updatedAt"
          ) VALUES (
            ${newId}, ${userId}, ${profile.email},
            ${authToken.access_token}, ${authToken.refresh_token || ""},
            ${profile.id}, NOW(), NOW()
          )
        `;
      } else {
        await sql`
          UPDATE "GoogleConnector"
          SET "aiprlAuthUserId" = ${userId},
              "googleAccessToken" = ${authToken.access_token},
              "googleRefreshToken" = ${authToken.refresh_token || ""},
              "updatedAt" = NOW()
          WHERE id = ${connectorExists.id}
        `;
      }

      return {
        status: "success",
        message: "Google account linked successfully",
        email: profile.email,
      };
    } catch (e) {
      console.error(e);
      set.status = 401;
      return { error: "Authentication failed: " + (e as Error).message };
    }
  })
  .get(
    "/proxy/google/:service/*",
    async ({ params, request }) => {
      const service = params.service as any;
      return forwardGoogleAPICall(request, service);
    }
  )
  .post(
    "/proxy/google/:service/*",
    async ({ params, request }) => {
      const service = params.service as any;
      return forwardGoogleAPICall(request, service);
    }
  )
  .get(
    "/proxy/ghl/*",
    async ({ request }) => {
      return forwardGHLAPICall(request);
    }
  )
  .post(
    "/proxy/ghl/*",
    async ({ request }) => {
      return forwardGHLAPICall(request);
    }
  )
  .listen(5001);

console.log(
  `🦊 Elysia is running at ${app.server?.hostname}:${app.server?.port}`
);
