# Shared Auth (Short)

This project uses shared Cognito auth so the frontend and API trust the same user session/token.

## How It Works
1. User signs in on frontend via Amplify Auth.
2. Frontend includes Bearer token in API requests.
3. API verifies JWT against Cognito JWKS.
4. On success, API runs Amplify Data client with that user JWT (or API key mode if configured).
5. Todo endpoints use the verified user id to read/write only that user data.

## Required Files
- src/lib/amplify.ts
  - Configures frontend Amplify Auth and token storage.
- src/lib/auth-verify.ts
  - Verifies JWT, validates allowed app client, and provides shared auth wrapper for API handlers.
- src/lib/server-data.ts
  - Creates server-side Amplify Data client and injects auth context (jwt/apiKey) for model calls.
- src/app/api/todos/route.ts
  - Uses shared auth wrapper and data client to handle Todo CRUD operations.

## What Shared Auth Handles
- Token verification and request authorization.
- Enforcing valid Cognito app client ids.
- Passing authenticated context into Amplify Data operations.
- Preventing unauthenticated access to protected API routes.
- Keeping frontend session auth and backend data auth consistent.

## How Client Separation Works
- App-client separation:
  - API accepts tokens only from allowed Cognito app client ids (`NEXT_PUBLIC_COGNITO_USER_POOL_CLIENT_ID` and optional `COGNITO_ALLOWED_CLIENT_IDS`).
  - This prevents tokens from unknown app clients from calling your API.
- User data separation:
  - After token verify, API uses `sub` as `userId`.
  - Todo queries and writes are scoped by `userId`, so each user only reads/writes their own todos.
- Auth mode separation:
  - Default is JWT mode per signed-in user.
  - Optional API key mode is controlled server-side via `SOCIAL_SERVER_DATA_AUTH_MODE` for backend-only scenarios.
