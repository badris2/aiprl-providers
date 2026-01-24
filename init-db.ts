import "dotenv/config";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";

const envPath = path.resolve(process.cwd(), ".env");
console.log(`Loading .env from: ${envPath}`);

if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    console.log(".env loaded.");
} else {
    console.error(".env NOT FOUND");
}

// Dynamic import to ensure env is ready
const { default: sql } = await import("./src/db");

async function main() {
  console.log("Checking environment...");
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
      console.error("ERROR: process.env.DATABASE_URL is undefined!");
      process.exit(1);
  }
  // Mask the password for logging
  const maskedUrl = dbUrl.replace(/:([^:@]+)@/, ":****@");
  console.log(`Connecting to database at: ${maskedUrl}`);

  console.log("Initializing database...");

  await sql`
    CREATE TABLE IF NOT EXISTS "Connector" (
      "id" TEXT PRIMARY KEY,
      "aiprlAuthUserId" TEXT NOT NULL,
      "highLevelLocationId" TEXT NOT NULL,
      "highLevelAccessToken" TEXT NOT NULL,
      "highLevelRefreshToken" TEXT NOT NULL,
      "key" TEXT NOT NULL DEFAULT '',
      "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS "GoogleConnector" (
      "id" TEXT PRIMARY KEY,
      "aiprlAuthUserId" TEXT NOT NULL,
      "email" TEXT NOT NULL,
      "googleAccountId" TEXT NOT NULL,
      "googleAccessToken" TEXT NOT NULL,
      "googleRefreshToken" TEXT NOT NULL,
      "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `;

  console.log("Database initialized successfully.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
