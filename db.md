# DB and Auth Documentation (Socil)

## 1) Direct Answer to Your Question
Yes, this app shares the same Cognito User Pool for login/authentication, and uses DynamoDB for storage.

But it is separated like this:
1. Authentication is shared with OwnerHive (same Cognito User Pool).
2. Data tables are separate for Socil features (profiles, posts, comments, likes, etc.).
3. Inside Socil, tenants can still share the same physical tables, but records are isolated by tenantId.

So:
- Same Cognito User Pool: YES.
- Same DynamoDB service/account: usually YES.
- Same exact tables as OwnerHive business data: NO (Socil has its own social tables).

---

## 2) Current Architecture from Your Code

### 2.1 Authentication Source
In src/lib/auth-verify.ts:
1. `NEXT_PUBLIC_COGNITO_USER_POOL_ID` is used to build issuer URL.
2. JWT is verified using Cognito JWKS.
3. `sub` is used as userId.
4. `tenantId` is resolved from claims/groups.
5. `isAdmin` is derived from Cognito groups containing `admin`.

### 2.2 Data Source
In src/lib/Schema/tables.ts:
1. Socil defines its own table registry (socialProfiles, socialPosts, socialAccounts, etc.).
2. Names are generated dynamically using namespace/stage.
3. Tables include tenant-aware indexes (for tenantId-based access patterns).

### 2.3 API Protection Pattern
In API routes:
1. Validate bearer token.
2. Reject unauthorized requests.
3. Enforce tenant-aware queries/writes using `tenantId`.
4. Apply admin/non-admin guard rails per route.

---

## 3) High-Level Diagram

```mermaid
flowchart LR
  U[User Browser] --> A[OwnerHive App]
  U --> S[Socil App]

  A --> C[Cognito User Pool\nShared Auth]
  S --> C

  S --> P[(Socil DynamoDB Tables)]
  A --> O[(OwnerHive DynamoDB Tables)]

  P -. social data only .- S
  O -. business data only .- A
```

Meaning:
1. Both apps trust the same Cognito for identity.
2. Each app can use different table sets for domain separation.

---

## 4) Request Flow Diagram (Socil API)

```mermaid
sequenceDiagram
  participant UI as Socil Frontend
  participant API as /api/social/*
  participant AUTH as auth-verify.ts
  participant COG as Cognito JWKS
  participant DB as DynamoDB

  UI->>API: Authorization: Bearer <JWT>
  API->>AUTH: validateRequest(token)
  AUTH->>COG: Verify signature + issuer
  COG-->>AUTH: Valid/Invalid
  AUTH-->>API: { userId, tenantId, groups, isAdmin }

  alt valid token and tenant resolved
    API->>DB: tenant-aware query/write
    DB-->>API: result
    API-->>UI: 200/201 + data
  else invalid
    API-->>UI: 401 Unauthorized
  end
```

---

## 5) Tenant Isolation Model

You are using shared tables with logical tenant isolation.

```mermaid
flowchart TD
  T[JWT Claims and Groups] --> R[Resolve tenantId]
  R --> Q[Route-level authorization checks]
  Q --> D[Tenant-aware DynamoDB call]
  D --> E[Only records for tenantId]
```

Practical effect:
1. Two tenants can live in one physical table.
2. Each request is filtered/scoped by tenantId.
3. Admin behavior is still controlled in route logic.

---

## 6) Table Strategy Used by Socil

From src/lib/Schema/tables.ts, Socil table groups include:
1. socialProfiles
2. socialPosts
3. socialAccounts
4. socialScheduledPosts
5. socialMediaAssets
6. socialPublishAttempts
7. socialAnalyticsSnapshots
8. socialInboxItems
9. socialAuditLogs

Name generation logic:
1. If SOCIAL_TABLE_NAMESPACE exists -> social-<resource>-<namespace>
2. Else -> social-<resource>-<stage>
3. Stage defaults to dev in non-production

This supports:
1. Per-environment separation (dev/staging/prod).
2. Optional namespace-based isolation.

---

## 7) Are We Using One DB or Multiple DBs?

DynamoDB is service-level (tables are the key boundary). So in practice:
1. You can use one AWS account/region and many tables.
2. Socil and OwnerHive can run in same DynamoDB service but different table names.
3. Socil itself can isolate per stage/namespace by table naming.

Recommended view:
1. Shared identity plane: Cognito User Pool.
2. Separated data plane: Table sets by domain and environment.

---

## 8) Security Notes

1. JWT verification fallback to decode-only is currently non-production only (good for local dev only).
2. TenantId is mandatory in validateRequest for successful auth context.
3. Route code must continue to pass tenantId into DB calls.
4. Do not rely only on frontend for role/tenant checks.

---

## 9) What To Improve Next (Optional)

1. Add explicit role enum field in schema types (admin, manager, member, etc.).
2. Centralize authorization helpers (`canReadUser`, `canWriteTenantResource`).
3. Add automated tests for cross-tenant access denial.
4. Optionally enforce tenant condition expressions in all write operations.

---

## 10) Quick Summary

1. Shared Cognito User Pool: YES.
2. Same social data tables as OwnerHive core business tables: NO.
3. Socil uses its own DynamoDB table set.
4. Tenant isolation is logical (tenantId-based), not separate AWS account per tenant.
5. This is a common and scalable SaaS pattern.
