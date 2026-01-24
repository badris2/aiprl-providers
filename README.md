# AIPRL Providers API

This is a standalone API service built with [Bun](https://bun.sh) and [Elysia](https://elysiajs.com) that mirrors the functionality of the original GHL Connector.

## Features

- **GoHighLevel Auth**: OAuth2 flow to connect GHL Locations.
- **Google Auth**: OAuth2 flow to connect Google Accounts.
- **Proxy**: Forwards requests to Google APIs (Gmail, Calendar, etc.) with automatic token injection and refreshing.
- **No React**: Uses simple HTML templates for necessary UI (Login, Signup, Success).

## Prerequisites

- [Bun](https://bun.sh) v1.0+
- PostgreSQL Database

## Setup

1.  Install dependencies:
    ```bash
    bun install
    ```

2.  Setup Environment:
    Copy `ENV_EXAMPLE` to `.env` and fill in your credentials.
    ```bash
    cp ENV_EXAMPLE .env
    ```

3.  Database:
    Ensure your database is running and accessible via `DATABASE_URL`.
    Generate Prisma client:
    ```bash
    bunx prisma generate
    ```

## Running

Start the server:
```bash
bun run src/index.ts
```

The server listens on a random port (or configure in `src/index.ts`).

## Routes

- `GET /` - Login page
- `GET /dashboard` - Success page
- `GET /api/gh/auth` - GHL OAuth callback
- `GET /api/google/auth` - Google OAuth callback
- `ALL /proxy/google/:service/*` - Google API Proxy (Requires `Authorization` and `email` headers)
