# Socil

Standalone Next.js app for `social.ownerhive.com`.

This app is designed to be deployed independently and share Cognito auth with OwnerHive while maintaining separate DynamoDB storage for social data.

## What is implemented

- ✅ Login page using custom Cognito username/password flow
- ✅ Session check via Amplify Auth with cookie persistence
- ✅ "Welcome to Socila" post-auth success message
- ✅ Separate project folder (ready for own repository)
- ✅ Shared auth token storage using browser cookies
- ✅ Separate DynamoDB tables for social profiles, posts, comments, and likes
- ✅ JWT-verified API routes for all social operations

## Architecture

### Shared Authentication (Cognito)
- Both OwnerHive and Socil use **same User Pool** (`us-east-1_vSRakzVrq`)
- Authentication via custom email/password UI (no Hosted UI redirect)
- Token storage: Cognito cookies with domain-based sharing
- No re-login when moving between apps (same subdomain in production, localhost allows cross-port)

### Isolated Data Storage (DynamoDB)
- OwnerHive: Queue management, client management, etc.
- Socil: Social profiles, posts, comments, likes (completely separate tables)
- Each table has JWT endpoint protection

## Environment variables

Copy `.env.example` to `.env.local` and update values:

```bash
cp .env.example .env.local
```

### Cognito Configuration
- `NEXT_PUBLIC_COGNITO_USER_POOL_ID` - Shared user pool ID
- `NEXT_PUBLIC_COGNITO_USER_POOL_CLIENT_ID` - Socil app client ID
- `NEXT_PUBLIC_AUTH_COOKIE_DOMAIN` - Cookie domain for auth sharing
  - Local: `localhost`
  - Production: `.ownerhive.com`

### AWS Configuration (for DynamoDB)
- `AWS_REGION` - AWS region (default: `us-east-1`)
- `AWS_ACCESS_KEY_ID` - AWS access key (use IAM role in production)
- `AWS_SECRET_ACCESS_KEY` - AWS secret key (use IAM role in production)

### DynamoDB Tables
- `SOCIAL_PROFILES_TABLE` - User profiles (default: `social-profiles-dev`)
- `SOCIAL_POSTS_TABLE` - User posts (default: `social-posts-dev`)
- `SOCIAL_COMMENTS_TABLE` - Post comments (default: `social-comments-dev`)
- `SOCIAL_LIKES_TABLE` - Likes on posts/comments (default: `social-likes-dev`)

## DynamoDB Setup

See [DYNAMODB_SETUP.md](./DYNAMODB_SETUP.md) for detailed setup instructions, including:
- Table creation via AWS CLI
- Schema definitions
- GSI configuration
- Local vs. production table naming

Quick commands:

```bash
# Create tables directly with SDK (idempotent)
npm run db:migrate:table:local

# Create separate table set dynamically by namespace
npx tsx --env-file=.env.local scripts/migrate-tables.ts --namespace=client-acme

# Create stage-based table set dynamically
npx tsx --env-file=.env.local scripts/migrate-tables.ts --stage=staging

# Drop all resolved social tables (dangerous)
npx tsx --env-file=.env.local scripts/drop-tables.ts --yes

# Drop only selected table(s)
npx tsx --env-file=.env.local scripts/drop-tables.ts --only=socialPosts --yes
```

Dynamic naming rules:
1. If `SOCIAL_PROFILES_TABLE`/`SOCIAL_POSTS_TABLE`/etc are set, those exact names are used.
2. Else if `SOCIAL_TABLE_NAMESPACE` is set, names become `social-<resource>-<namespace>`.
3. Else names become `social-<resource>-<stage>` using `SOCIAL_TABLE_STAGE` (default `dev`).

### Automatic table creation on deploy

Socil runtime does not auto-create tables during `next build` or app startup.

Use infrastructure deployment before app deployment:

```bash
# Deploy CloudFormation tables (dev by default)
npm run db:deploy:iac
```

Template path: `infra/social-dynamodb.yaml`

Recommended CI/CD order:
1. Deploy DynamoDB infrastructure stack
2. Deploy Socil app
3. Run seed only for non-production

## API Endpoints

All endpoints require Cognito authentication token in `Authorization: Bearer <token>` header.

### GET /api/social/profiles
Get current user's profile

### PUT /api/social/profiles
Update current user's profile
- Body: `{ displayName: string, bio?: string, avatar?: string }`

### GET /api/social/posts?userId={userId}
Get posts by a user

### POST /api/social/posts
Create a new post
- Body: `{ content: string }`

### GET /api/social/comments?postId={postId}
Get comments on a post

### POST /api/social/comments
Add comment to a post
- Body: `{ postId: string, content: string }`

See [DYNAMODB_SETUP.md](./DYNAMODB_SETUP.md) for complete API documentation.

## Run locally

```bash
npm install
npm run dev
```

Server runs on `http://localhost:3001`

### Local deployment checklist (OwnerHive + Socil)

1. ✅ Run OwnerHive on `http://localhost:3000`
2. ✅ Run Socil on `http://localhost:3001`
3. ✅ Cognito User Pool created with credentials in both `.env` files
4. ✅ DynamoDB tables created locally or in AWS (see DYNAMODB_SETUP.md)
5. AWS credentials configured (`.env.local`)
6. ✅ Both apps configured to use same cookie domain (`localhost`)
7. Log in on OwnerHive → open Socil in new tab → should be auto-signed in

## Push Socil to separate repository

From inside the Socil folder:

```bash
git init
git add .
git commit -m "Initial Socil app with shared auth and separate DynamoDB"
git branch -M main
git remote add origin <YOUR_SOCIL_REPO_URL>
git push -u origin main
```

Then, unlink from parent repo:
```bash
cd ..
git rm --cached Socil
git commit -m "Remove Socil from parent repo"
```

## Architecture Diagram

```
┌─────────────────────────────────────────────────────┐
│         Shared Cognito User Pool                    │
│     (us-east-1_vSRakzVrq - auth only)              │
│  ✓ Authentication: Both OwnerHive + Socil          │
│  ✓ Cookie-based session sharing                    │
└─────────────────────────────────────────────────────┘
         │                          │
    ‾‾‾‾‾                      ‾‾‾‾‾
    │                              │
    ▼                              ▼
┌─────────────────┐      ┌──────────────────────┐
│   OwnerHive     │      │     Socil            │
│ (localhost:3000)│      │ (localhost:3001)     │
│                 │      │                      │
│ DynamoDB:       │      │ DynamoDB:            │
│ - Queue App     │      │ - social-profiles    │
│ - Clients       │      │ - social-posts       │
│ - Bookings      │      │ - social-comments    │
│ - etc.          │      │ - social-likes       │
└─────────────────┘      └──────────────────────┘
```
