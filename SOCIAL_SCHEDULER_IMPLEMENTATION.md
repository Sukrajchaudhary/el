# Social Media Scheduler 
## 1. Objective

Build a multi-tenant social media automation platform (SocialPilot-like) on the current stack:
- Frontend: Next.js App Router (dashboard UI)
- Backend: Next.js API routes + worker functions
- Auth: AWS Cognito (JWT claims)
- Database: DynamoDB
- Media: S3
- Queue: SQS
- Cron/Scheduling: EventBridge + Lambda workers

MVP is designed for multiple clients (Client A, Client B, ...) with strict tenant isolation.

## 2. MVP and Phase Scope

### MVP (Phase 1)
- Platforms: Facebook Pages, Instagram Business, LinkedIn Pages/Profiles, X, TikTok, YouTube
- Social account connect/disconnect (OAuth)
- Composer: caption, media, hashtags, platform selection
- Drafts + Post now + One-time scheduling with timezone
- Queue-based publishing with retries and status timeline
- Analytics: daily reach/engagement sync
- Unified inbox: comments only
- RBAC basics and audit logs

### Later Phases
- Recurring schedules
- DM/message inbox (where API allows)
- Advanced approval workflows
- AI caption and time optimization
- Deeper analytics and benchmarking

## 3. Overall Architecture

```mermaid
flowchart LR
  U[User - Client A/B Team] --> FE[Next.js Dashboard]
  FE --> API[Next.js API Routes]
  API --> AUTH[Cognito JWT Verification]
  API --> DB[(DynamoDB)]
  API --> S3[(S3 Media Bucket)]
  API --> Q[(SQS Publish Queue)]
  API --> AU[(Audit Logs)]

  CRON[EventBridge Cron] --> DISP[Scheduler Dispatcher Lambda]
  DISP --> DB
  DISP --> Q

  Q --> PUB[Publish Worker Lambda]
  PUB --> DB
  PUB --> P1[Facebook API]
  PUB --> P2[Instagram API]
  PUB --> P3[LinkedIn API]
  PUB --> P4[X API]
  PUB --> P5[TikTok API]
  PUB --> P6[YouTube API]

  CRON --> ANA[Analytics Sync Worker]
  ANA --> DB
  ANA --> P1
  ANA --> P2
  ANA --> P3
  ANA --> P4
  ANA --> P5
  ANA --> P6
```

## 4. Multi-Tenant Client Isolation (Client A vs Client B)

- Every business record has `tenantId`.
- JWT claim resolution determines tenant (`custom:tenant_id` or equivalent).
- Every query and write enforces tenant scope.
- Client A and Client B share infrastructure, but records never cross tenant boundaries.

```mermaid
flowchart TD
  TA[Client A User JWT tenantId=tenant-A] --> G1[Tenant Guard]
  TB[Client B User JWT tenantId=tenant-B] --> G2[Tenant Guard]

  G1 --> DBA[(DynamoDB Rows tenant-A only)]
  G2 --> DBB[(DynamoDB Rows tenant-B only)]

  G1 -. blocked .-> DBB
  G2 -. blocked .-> DBA
```

## 5. Social Account Connection Flow (OAuth)

### Steps
1. User clicks Connect for a platform.
2. Backend creates OAuth state + PKCE verifier/challenge.
3. User is redirected to provider consent screen.
4. Provider callback hits API with auth code.
5. API validates state and exchanges code for tokens.
6. Access/refresh token is encrypted at rest.
7. Account is marked connected and visible in dashboard.

### Token Refresh
- Lazy refresh before publish if token is near/at expiry.
- Background refresh cron for accounts expiring soon.

### Disconnect
- Revoke token at provider if supported.
- Mark account disconnected locally.
- Keep historical post/audit data.

```mermaid
sequenceDiagram
  participant User
  participant UI as Dashboard UI
  participant API as OAuth API
  participant Provider as Social Provider
  participant DB as DynamoDB

  User->>UI: Click Connect (Platform)
  UI->>API: GET /oauth/connect?platform=...
  API->>Provider: Redirect with state + PKCE
  Provider-->>User: Consent
  Provider->>API: Callback(code, state)
  API->>API: Validate state + PKCE
  API->>Provider: Exchange code for token
  Provider-->>API: access_token, refresh_token, expires
  API->>DB: Save encrypted tokens + account meta
  API-->>UI: Connected status
```

## 6. Token Verification Flow (Every Protected API)

### Verification Logic
1. Extract bearer token from `Authorization` header.
2. Decode JWT and verify signature via JWKS.
3. Validate expiration, issuer, audience.
4. Resolve tenant and role claims.
5. Authorize request (tenant + role + ownership).
6. Proceed to API logic.

### Failure Branches
- Missing/invalid token -> 401
- Expired token -> 401
- Invalid signature/issuer -> 401
- Missing tenant claim -> 403
- Cross-tenant resource access -> 403

```mermaid
flowchart TD
  A[API Request] --> B{Authorization header present?}
  B -- No --> E1[401 Unauthorized]
  B -- Yes --> C[Verify JWT via JWKS]
  C -- Fail --> E2[401 Invalid token]
  C -- Pass --> D[Resolve tenantId + role claims]
  D -- Missing tenant --> E3[403 Forbidden]
  D --> F{Access allowed for tenant/resource?}
  F -- No --> E4[403 Forbidden]
  F -- Yes --> G[Execute API handler]
```

## 7. Post Creation Flow

### User Input
- Caption
- Media (image/video)
- Hashtags
- Target platforms
- Mode: Draft / Post now / Schedule

### Processing
1. Validate text and platform constraints.
2. Validate media type/size/aspect ratio/duration.
3. For draft: save content only.
4. For post now: enqueue immediate publish job.
5. For schedule: convert local date/time + timezone to UTC and persist scheduled post.

```mermaid
flowchart TD
  U[User Composer Input] --> V[Validate caption/media/platform rules]
  V -- Invalid --> R1[Show validation error]
  V -- Valid --> M{Mode}
  M -- Draft --> D1[Save draft]
  M -- Post Now --> J1[Create publish job in queue]
  M -- Schedule --> S1[Store scheduledAt UTC + timezone]
  D1 --> O[Return status to UI]
  J1 --> O
  S1 --> O
```

## 8. Scheduling and Publishing Flow

### Scheduling
- Scheduled posts stored as `status=scheduled` with `publishAt` in UTC.
- EventBridge cron triggers dispatcher every minute.
- Dispatcher finds due posts and puts jobs into SQS.

### Publishing
- Worker consumes job.
- Loads post + connected account tokens.
- Applies platform adapter formatting.
- Publishes per platform.
- Saves per-platform outcome and external post IDs.

```mermaid
sequenceDiagram
  participant Cron as EventBridge
  participant Disp as Dispatcher
  participant DB as DynamoDB
  participant Q as SQS
  participant W as Publish Worker
  participant SP as Social APIs

  Cron->>Disp: Trigger every minute
  Disp->>DB: Query scheduled posts publishAt <= now
  Disp->>Q: Enqueue publish jobs
  W->>Q: Consume job
  W->>DB: Load post + accounts + tokens
  W->>SP: Publish to selected platforms
  SP-->>W: Success/Failure per platform
  W->>DB: Update status + attempts + external IDs
```

## 9. Failure Handling and Retries

### Rules
- Transient errors (429/5xx/network): retry with exponential backoff.
- Permanent errors (invalid media/scope/token revoked): fail immediately.
- Max retry attempts per platform/account.
- Idempotency keys prevent duplicate publish.

### User Visibility
- Status timeline: scheduled, publishing, published, failed, partially_published.
- Error details surfaced in dashboard (safe, user-readable message).

```mermaid
stateDiagram-v2
  [*] --> scheduled
  scheduled --> publishing
  publishing --> published: all platform success
  publishing --> partially_published: partial success
  publishing --> retry_wait: transient error
  retry_wait --> publishing: retry attempt
  retry_wait --> failed: max retries reached
  publishing --> failed: permanent error
```

## 10. Fetch Client Posts Flow (Dashboard)

### Use Cases
- My posts
- Team posts (admin/editor permissions)
- Filter by status/platform/date
- Paginated timeline

### Backend Behavior
1. Verify token and tenant.
2. Resolve user scope (self vs team).
3. Query DynamoDB with tenant-bound indexes.
4. Apply filters and pagination cursor.
5. Return normalized response for UI cards/table.

```mermaid
flowchart LR
  UI[Dashboard Posts Tab] --> API[/GET social posts/]
  API --> AUTH[Verify token + tenant]
  AUTH --> Q1[Build tenant-safe query]
  Q1 --> DB[(DynamoDB)]
  DB --> API
  API --> MAP[Map status/platform/date metadata]
  MAP --> UI
```

## 11. Analytics Reach Flow

### Metrics Stored (MVP)
- Reach
- Impressions
- Engagements (likes/comments/shares)
- Clicks (if available)
- Followers delta
- Per-post and per-account snapshots

### Sync Cadence
- Daily batch sync per account and platform.
- Cursor/checkpoint based sync to avoid duplicates.

```mermaid
sequenceDiagram
  participant Cron as Daily Cron
  participant Sync as Analytics Worker
  participant API as Platform APIs
  participant DB as DynamoDB
  participant UI as Dashboard Analytics

  Cron->>Sync: Start daily sync
  Sync->>DB: Load connected accounts
  loop each account/platform
    Sync->>API: Fetch metrics window
    API-->>Sync: Reach + engagement metrics
    Sync->>DB: Upsert daily snapshots
  end
  UI->>DB: Query trends and totals
  DB-->>UI: Reach charts and KPIs
```

## 12. Unified Inbox (MVP Comments Only)

### Scope
- Ingest comments from supported platforms.
- Unified timeline by tenant/account/post.
- Read/replied status tracking.

### Limitations in MVP
- No DMs/messages until phase 2.
- Capabilities depend on platform app permissions.

## 13. Database Design (Logical)

### Core Tables
- `socialProfiles` (existing)
- `socialPosts` (existing, will be extended)
- `socialComments` (existing)
- `socialLikes` (existing)
- `socialAccounts` (new)
- `socialMediaAssets` (new)
- `socialDrafts` (new)
- `socialScheduledPosts` (new)
- `socialPublishJobs` (new)
- `socialPublishAttempts` (new)
- `socialAnalyticsSnapshots` (new)
- `socialInboxItems` (new)
- `socialAuditLogs` (new)

### Logical Relationships
```mermaid
erDiagram
  TENANT ||--o{ USER : owns
  USER ||--o{ SOCIAL_ACCOUNT : connects
  USER ||--o{ DRAFT : creates
  USER ||--o{ SCHEDULED_POST : schedules
  SCHEDULED_POST ||--o{ PUBLISH_JOB : dispatches
  PUBLISH_JOB ||--o{ PUBLISH_ATTEMPT : tracks
  USER ||--o{ MEDIA_ASSET : uploads
  SOCIAL_ACCOUNT ||--o{ ANALYTICS_SNAPSHOT : reports
  SOCIAL_ACCOUNT ||--o{ INBOX_ITEM : receives
```

### Key Indexes
- `tenantIndex` for tenant-wide isolation and list views
- `userIdIndex` for user/team dashboards
- `publishAtIndex` for due schedule pickup
- `statusIndex` for operational dashboards
- `platformExternalIdIndex` for webhook/event correlation
- `dateIndex` for analytics trend queries

### 13.1 Detailed Database Field Design (Recommended)

#### Table: `socialAccounts`
| Field | Type | Required | Purpose |
|---|---|---|---|
| PK | string | Yes | `USER#<userId>` partition grouping |
| SK | string | Yes | `ACCOUNT#<platform>#<platformAccountId>` uniqueness |
| tenantId | string | Yes | Tenant boundary enforcement |
| accountId | string | Yes | Internal account identifier |
| userId | string | Yes | Account owner in tenant |
| platform | string | Yes | facebook/instagram/linkedin/x/tiktok/youtube |
| platformAccountId | string | Yes | Provider account/page/channel id |
| accountName | string | Yes | Display name in UI |
| scopes | string[] | No | Granted OAuth scopes |
| accessTokenEncrypted | string | Yes | Encrypted access token |
| refreshTokenEncrypted | string | No | Encrypted refresh token |
| tokenExpiresAt | string | No | Access token expiry timestamp |
| tokenStatus | string | Yes | active/expired/requires_reauth/revoked |
| isConnected | boolean | Yes | Current connection state |
| lastRefreshedAt | string | No | Last successful refresh |
| createdAt | string | Yes | Audit timestamp |
| updatedAt | string | Yes | Audit timestamp |

#### Table: `socialScheduledPosts`
| Field | Type | Required | Purpose |
|---|---|---|---|
| scheduledPostId | string | Yes | Primary post schedule id |
| tenantId | string | Yes | Tenant isolation key |
| userId | string | Yes | Post creator |
| content | string | Yes | Caption/body |
| hashtags | string[] | No | Normalized hashtag list |
| mediaAssetIds | string[] | No | References to `socialMediaAssets` |
| platforms | string[] | Yes | Target platforms |
| status | string | Yes | draft/scheduled/publishing/published/failed/partially_published/cancelled |
| timezone | string | No | User-selected timezone |
| publishAt | string | No | UTC schedule timestamp |
| publishedAt | string | No | Publish completion timestamp |
| errorMessage | string | No | User-safe failure summary |
| retryCount | number | No | Retry attempts across worker lifecycle |
| idempotencyKey | string | No | Prevent duplicate dispatch/publish |
| createdAt | string | Yes | Audit timestamp |
| updatedAt | string | Yes | Audit timestamp |

#### Table: `socialMediaAssets`
| Field | Type | Required | Purpose |
|---|---|---|---|
| mediaAssetId | string | Yes | Primary media id |
| tenantId | string | Yes | Tenant isolation key |
| ownerUserId | string | Yes | Uploader id |
| fileName | string | Yes | Original file name |
| mimeType | string | Yes | image/jpeg, image/png, video/mp4, etc. |
| fileSizeBytes | number | Yes | Validation and cost controls |
| width | number | No | Image/video dimension |
| height | number | No | Image/video dimension |
| durationSeconds | number | No | Video duration validation |
| checksumSha256 | string | No | Deduplication and integrity |
| s3KeyOriginal | string | Yes | Raw object path |
| s3KeyDerived | string | No | Optimized/converted object path |
| status | string | Yes | uploaded/processed/failed/archived |
| processingError | string | No | Transformation failure reason |
| tags | string[] | No | Search and categorization |
| createdAt | string | Yes | Audit timestamp |
| updatedAt | string | Yes | Audit timestamp |

#### Table: `socialAnalyticsSnapshots`
| Field | Type | Required | Purpose |
|---|---|---|---|
| snapshotId | string | Yes | Primary snapshot id |
| tenantId | string | Yes | Tenant isolation key |
| platform | string | Yes | Source platform |
| accountId | string | Yes | Linked connected account |
| externalPostId | string | No | Provider post id for post-level metrics |
| metricDate | string | Yes | Daily aggregation date (UTC) |
| impressions | number | No | Display count |
| reach | number | No | Unique audience count |
| likes | number | No | Reactions count |
| comments | number | No | Comment/reply count |
| shares | number | No | Shares/reposts |
| clicks | number | No | Link/media clicks |
| saves | number | No | Bookmark/save count |
| views | number | No | Video/content views |
| engagementTotal | number | No | Derived: likes+comments+shares+saves |
| engagementRate | number | No | Derived ratio for dashboards |
| rawPayload | object | No | Provider payload (redacted) |
| createdAt | string | Yes | Audit timestamp |

#### Table: `socialInboxItems`
| Field | Type | Required | Purpose |
|---|---|---|---|
| inboxItemId | string | Yes | Primary inbox id |
| tenantId | string | Yes | Tenant isolation key |
| platform | string | Yes | Message/comment source platform |
| accountId | string | Yes | Connected account link |
| externalItemId | string | Yes | Provider comment/message id |
| externalPostId | string | No | Related published post id |
| itemType | string | Yes | comment/reply/message |
| authorName | string | No | Display author |
| authorId | string | No | Provider author id |
| content | string | Yes | Message body |
| status | string | Yes | unread/read/replied |
| receivedAt | string | Yes | Ingest timestamp |
| repliedAt | string | No | Response timestamp |
| createdAt | string | Yes | Audit timestamp |
| updatedAt | string | Yes | Audit timestamp |

#### Table: `socialAuditLogs`
| Field | Type | Required | Purpose |
|---|---|---|---|
| eventId | string | Yes | Primary audit id |
| tenantId | string | Yes | Tenant boundary |
| actorUserId | string | Yes | Who performed action |
| action | string | Yes | connect/disconnect/post.create/publish.retry, etc. |
| resourceType | string | Yes | account/post/scheduledPost/media/inbox |
| resourceId | string | Yes | Entity id |
| metadata | object | No | Redacted context |
| ipAddress | string | No | Security trace |
| userAgent | string | No | Security trace |
| createdAt | string | Yes | Event timestamp |

### 13.2 Missing Field Analysis and Recommended Additions

The following fields are commonly missing in early scheduler designs and should be added for operational stability.

| Domain | Field | Why it matters |
|---|---|---|
| Scheduling | `retryCount` | Enables safe retry visibility and limits |
| Scheduling | `idempotencyKey` | Prevents duplicate dispatch/publish |
| Scheduling | `lastAttemptAt` | Helps diagnose stuck or silent failures |
| Publishing | `externalPostIds` map | Keeps per-platform publish references |
| Media | `durationSeconds` | Required for video platform rule checks |
| Media | `processingError` | Exposes transformation failure cause |
| Analytics | `metricDate` | Enables daily trend and backfill consistency |
| Analytics | `rawPayload` | Supports troubleshooting provider changes |
| Inbox | `externalItemId` | Dedupes webhook/ingest events |
| Inbox | `status` | Supports unread/read/replied workflow |
| Security | `ipAddress`, `userAgent` in audit | Forensics and incident response |

### 13.3 Relationship Mapping (Operational)

| Parent | Child | Relation |
|---|---|---|
| `socialAccounts.accountId` | `socialAnalyticsSnapshots.accountId` | 1-to-many |
| `socialScheduledPosts.scheduledPostId` | `socialPublishAttempts.scheduledPostId` | 1-to-many |
| `socialScheduledPosts.mediaAssetIds[]` | `socialMediaAssets.mediaAssetId` | many-to-many (logical) |
| `socialPosts.postId` | `socialInboxItems.externalPostId` | 1-to-many (provider mapped) |
| `socialAuditLogs.resourceId` | any resource id | polymorphic reference |

## 14. Permissions and Security

### Roles
- Owner: billing, all settings, all accounts
- Admin: manage users/accounts/posts
- Editor: create/schedule/publish
- Analyst: read-only dashboards and analytics

### Security Controls
- Encrypted token storage and key rotation
- Strict tenant-bound data access
- Webhook signature validation + replay protection
- Audit logs for critical actions
- PII/token redaction in application logs

## 15. Scalability Design

- Stateless API routes for horizontal scaling
- Queue decoupling for publish spikes
- Worker autoscaling by queue depth and age
- Partition-aware keys to reduce hot partitions
- Circuit breakers and provider-specific fallback on platform outage
- Per-tenant quotas to prevent noisy-neighbor impact

## 16. Implementation Order (Execution Plan)

1. Add new entities/tables and indexes.
2. Implement OAuth account routes and encrypted token persistence.
3. Build composer extensions (media/platform/schedule fields).
4. Implement scheduling dispatcher + publish worker + retries.
5. Implement fetch/list endpoints with filters and pagination.
6. Implement daily analytics reach sync and read endpoints.
7. Implement comments-only unified inbox ingest/read.
8. Add RBAC hardening, audit logs, and observability dashboards.

## 17. Client A/B Example End-to-End

### Client A
- Team connects LinkedIn + Instagram accounts.
- Creates post, schedules 10:00 AM Asia/Kolkata.
- Dispatcher enqueues at due time.
- Worker publishes to both platforms.
- Reach data appears next day in analytics dashboard.

### Client B
- Team connects YouTube + X.
- Creates draft, edits, posts now.
- X succeeds, YouTube fails due media format.
- System marks `partially_published`, retries if transient else fails with reason.
- Client B cannot access Client A data at any point.

---

## 18. Granular Step-by-Step Implementation Playbook

This section breaks the plan into executable tracks with deliverables, API contracts, data contracts, test gates, and rollout checks.

### 18.0 Requirement Coverage Checklist

This checklist confirms the document explicitly covers each required architecture and implementation topic.

| Requested topic | Covered in section |
|---|---|
| Overall architecture (frontend/backend/db/queues/cron) | Section 3 |
| Supported platforms in Phase 1 vs later phases | Section 2 |
| Social account connection flow (OAuth/token/refresh/disconnect) | Section 5 and 18.4 |
| Post creation flow (caption/media/hashtags/platform) | Section 7 and 18.5 |
| Scheduling flow (datetime/timezone/drafts/post now/recurring plan) | Section 8, Section 16, Section 2 Later Phases |
| Publishing flow (pickup and publish pipeline) | Section 8 and 18.7 |
| Failure handling (retry/log/status/error) | Section 9 and 18.10 |
| Database design (tables/fields/relationships) | Section 13, 13.1, 13.3 |
| Media handling (upload/storage/formatting/limits) | Section 18.5.1 |
| Analytics design (metrics/sync cadence) | Section 11 and 18.8 |
| Unified inbox scope and limits | Section 12 and 18.9 |
| Permissions and security | Section 14 and 18.3 |
| Scalability under high volume | Section 15 |
| MVP first vs later scope | Section 2 and 16 |

### 18.1 Track Plan and Dependency Graph

```mermaid
flowchart TD
  T1[Track 1 Foundation and Data Model]
  T2[Track 2 Auth and Tenant Guard]
  T3[Track 3 OAuth Connections]
  T4[Track 4 Composer and Media]
  T5[Track 5 Scheduler and Dispatcher]
  T6[Track 6 Publish Worker and Retries]
  T7[Track 7 Analytics Sync]
  T8[Track 8 Inbox and Audit]
  T9[Track 9 Observability and Hardening]

  T1 --> T2
  T2 --> T3
  T1 --> T4
  T3 --> T6
  T4 --> T5
  T5 --> T6
  T6 --> T7
  T6 --> T8
  T7 --> T9
  T8 --> T9
```

### 18.2 Track 1 - Foundation and Data Model

#### Goal
- Create all required tables/indexes and base repositories with tenant-safe query primitives.

#### Step-by-step
1. Define key schema for each table: PK, SK, TTL, GSI map.
2. Add table registration in schema source and migration scripts.
3. Run migration in non-prod and verify table statuses are ACTIVE.
4. Implement repository methods with mandatory `tenantId` parameters.
5. Add integration tests for create/get/list with tenant filters.
6. Add defensive guards so repository calls fail if `tenantId` is absent.

#### Exit criteria
- All tables exist and are queryable.
- No repository method allows unscoped reads.

### 18.3 Track 2 - Auth, RBAC, and Tenant Guard

#### Goal
- Enforce JWT verification and tenant+role authorization in all protected APIs.

#### Step-by-step
1. Build a shared auth verify utility: parse, verify JWKS, validate issuer/audience/exp.
2. Extract claim mapping: `tenantId`, `userId`, `role`.
3. Implement guard middleware helper returning a strongly typed auth context.
4. Apply guard to every API route under social namespace.
5. Add role policy map (`owner`, `admin`, `editor`, `analyst`) per endpoint action.
6. Add tests for 401/403 paths and cross-tenant access denial.

#### Authorization matrix
| Action | Owner | Admin | Editor | Analyst |
|---|---|---|---|---|
| Connect account | Yes | Yes | No | No |
| Create draft | Yes | Yes | Yes | No |
| Publish now | Yes | Yes | Yes | No |
| View analytics | Yes | Yes | Yes | Yes |
| Manage users | Yes | Yes | No | No |

### 18.4 Track 3 - OAuth Account Connectivity

#### Goal
- Complete connect/callback/disconnect flow with secure token storage and refresh strategy.

#### Step-by-step
1. Implement `GET /api/social/oauth/connect/[platform]`:
  - Validate platform.
  - Generate state and PKCE.
  - Persist verifier/state hash with expiration.
  - Return or redirect to provider auth URL.
2. Implement `GET /api/social/oauth/callback/[platform]`:
  - Validate state and expiry.
  - Exchange code for access token (and refresh token if provided).
  - Encrypt secrets before persistence.
  - Upsert social account record and set `isConnected=true`.
3. Implement token refresh helper used by worker before publish.
4. Implement disconnect endpoint:
  - Attempt provider revocation where supported.
  - Set `isConnected=false` and scrub active token references.
5. Add telemetry fields: connect success, callback latency, refresh success rate.

#### OAuth data contract (suggested)
| Field | Type | Notes |
|---|---|---|
| accountId | string | Internal unique account id |
| tenantId | string | Tenant partition key |
| platform | enum | facebook/instagram/linkedin/x/tiktok/youtube |
| platformAccountId | string | Provider-side id |
| encryptedAccessToken | string | Encrypted at rest |
| encryptedRefreshToken | string | Optional per provider |
| tokenExpiresAt | string | ISO timestamp |
| scopes | string[] | Granted scopes |
| isConnected | boolean | Current connectivity status |

### 18.5 Track 4 - Composer, Media, and Validation

#### Goal
- Deliver a stable content creation experience with deterministic validations.

#### Step-by-step
1. Finalize composer inputs:
  - caption
  - hashtags
  - location
  - URL
  - platform selection
  - mode (draft/now/schedule)
2. Implement media upload API:
  - pre-signed URL generation
  - asset metadata persistence
  - tenant-scoped key prefix in S3
3. Build platform validation rules:
  - max text length
  - allowed media type/size/duration
  - required combinations per platform
4. Normalize user input at submit time (timezone, hashtags, URL normalization).
5. Add form-level and field-level errors with clear remediation text.
6. Persist draft/scheduled payload as immutable content snapshot.

### 18.5.1 Photo Post Handling (Detailed)

Use this flow for all image/photo post types so the same payload can be published safely to Facebook, Instagram, LinkedIn, X, TikTok, and YouTube community posts (where supported).

#### Step-by-step (photo post)
1. User selects one or more images in composer.
2. UI calls upload-init endpoint to request pre-signed S3 URLs.
3. UI uploads original image files directly to S3.
4. UI calls finalize endpoint with uploaded object keys and metadata.
5. Backend validates:
  - mime type allowed (`image/jpeg`, `image/png`, `image/webp` as supported)
  - max size per platform
  - max image count per platform
  - min/max width-height and aspect ratio rules
6. Backend writes `socialMediaAssets` record per photo.
7. On post submit, backend builds platform-specific media plan:
  - single image post
  - carousel/multi-image (if platform allows)
  - fallback behavior (post first image only, or reject)
8. Publish worker fetches asset references and sends provider-specific payload.
9. Worker stores external media/post IDs and per-platform outcomes.

#### Suggested photo asset schema
| Field | Type | Notes |
|---|---|---|
| mediaAssetId | string | Internal media id |
| tenantId | string | Tenant partition key |
| ownerUserId | string | Uploader user id |
| s3KeyOriginal | string | Original object key |
| s3KeyDerived | string | Optional optimized key |
| mimeType | string | e.g. image/jpeg |
| fileSizeBytes | number | Raw size |
| width | number | Pixel width |
| height | number | Pixel height |
| checksumSha256 | string | Duplicate detection |
| status | enum | uploaded/processed/failed |
| createdAt | string | ISO timestamp |

#### Platform rule examples (configure as constants)
| Platform | Max Images | Notes |
|---|---|---|
| Facebook Page | 10 | Multi-image allowed; validate caption limits |
| Instagram Business | 10 | Enforce aspect ratio and media processing readiness |
| LinkedIn | 9 | Prefer optimized JPEG/WebP |
| X | 4 | Enforce strict per-image size and dimensions |
| TikTok | 35 | Photo mode depends on account/app capabilities |
| YouTube | 1 | Community image post only for eligible channels |

#### Photo processing pipeline
```mermaid
flowchart TD
  A[Select photos in UI] --> B[Upload-init API]
  B --> C[Pre-signed URLs]
  C --> D[Direct upload to S3]
  D --> E[Finalize upload API]
  E --> F[Validate mime size ratio count]
  F -- Invalid --> X1[Return actionable error]
  F -- Valid --> G[Save media asset records]
  G --> H[Create draft or scheduled post]
  H --> I[Dispatcher/Queue]
  I --> J[Publish Worker]
  J --> K[Platform adapters with photo payload]
  K --> L[Store external IDs and status]
```

#### Failure handling (photo-specific)
1. If upload fails: retry client upload with resumable strategy.
2. If validation fails: return per-file errors so user can replace only invalid images.
3. If platform rejects media after queue:
  - map provider error to user-safe reason
  - mark attempt failed for that platform
  - continue other platforms
4. If image processing is delayed:
  - keep post in `publishing_pending_media`
  - retry when media status becomes ready.

#### UI behavior recommendations
1. Show per-image preview with remove/replace actions.
2. Show platform compatibility badges before submit.
3. Show warning when selected platforms have incompatible image counts.
4. Keep original upload and transformed file references for traceability.

#### Validation flow
```mermaid
flowchart TD
  I[Composer submit] --> C1[Normalize payload]
  C1 --> C2{Content valid?}
  C2 -- No --> E1[Return field errors]
  C2 -- Yes --> C3{Media valid for all selected platforms?}
  C3 -- No --> E2[Return platform-specific errors]
  C3 -- Yes --> C4{Mode}
  C4 -- Draft --> D[Save draft]
  C4 -- Now --> N[Queue immediate job]
  C4 -- Schedule --> S[Save scheduled record]
```

### 18.6 Track 5 - Scheduler Dispatcher

#### Goal
- Reliably convert due schedules into queue jobs exactly once.

#### Step-by-step
1. Create EventBridge rule for every minute.
2. Implement dispatcher Lambda/API worker:
  - Query `status=scheduled` and `publishAt <= now`.
  - Use conditional update/lock token to prevent double dispatch.
3. Push one queue message per scheduled post with dedupe key.
4. Mark post as `publishing` with `dispatchedAt` timestamp.
5. Emit metric counters: due count, dispatched count, skipped count.

#### Dispatcher sequence
```mermaid
sequenceDiagram
  participant E as EventBridge
  participant D as Dispatcher
  participant DB as DynamoDB
  participant Q as SQS

  E->>D: Trigger (every minute)
  D->>DB: Query due scheduled posts
  loop each due post
   D->>DB: Conditional lock update
   alt lock acquired
    D->>Q: Send publish message
    D->>DB: Update status publishing
   else lock failed
    D->>D: Skip (already claimed)
   end
  end
```

### 18.7 Track 6 - Publish Worker, Adapter Layer, and Retry Policy

#### Goal
- Publish robustly across platforms with clear per-platform outcomes.

#### Step-by-step
1. Build adapter interface:
  - `publish(payload, account)`
  - `refreshToken(account)`
  - `mapError(error)`
2. Implement adapter per platform.
3. Worker consumes queue message and loads post+accounts.
4. For each platform:
  - Ensure account connected.
  - Refresh token if near expiry.
  - Publish through adapter.
  - Persist attempt result.
5. Aggregate results into post status:
  - all success -> `published`
  - mixed -> `partially_published`
  - all failed -> `failed`
6. Retry transient failures with exponential backoff and capped attempts.

#### Retry policy (recommended)
| Attempt | Backoff |
|---|---|
| 1 | immediate |
| 2 | 30 seconds |
| 3 | 2 minutes |
| 4 | 10 minutes |
| 5 | 30 minutes (final) |

### 18.8 Track 7 - Analytics Sync and Query APIs

#### Goal
- Store daily metrics snapshots and serve dashboard-ready aggregates.

#### Step-by-step
1. Define snapshot schema: tenant, account, platform, date, metrics map.
2. Build daily sync worker with checkpoint/cursor support.
3. Upsert snapshots idempotently (tenant+account+date key).
4. Build analytics query endpoints:
  - totals by range
  - trend series
  - account breakdown
5. Add cache headers and pagination for heavy ranges.
6. Add data quality checks (missing days, negative deltas, stale checkpoints).

### 18.9 Track 8 - Unified Inbox and Audit Trail

#### Goal
- Provide comment-centric inbox and complete operator visibility.

#### Step-by-step
1. Implement inbox item schema with tenant/account/post correlation fields.
2. Add comment ingestion workers/webhooks per supported provider.
3. Normalize inbound payload to common format.
4. Add endpoints to list inbox items and mark read/replied.
5. Write audit records for critical actions:
  - account connect/disconnect
  - post create/update/delete
  - publish attempts and retries
  - role or settings changes

#### Audit log event shape
| Field | Example |
|---|---|
| eventId | `evt_01...` |
| tenantId | `tenant-A` |
| actorUserId | `user_123` |
| action | `post.publish.retry` |
| resourceType | `scheduledPost` |
| resourceId | `sp_456` |
| timestamp | `2026-03-24T10:15:00Z` |
| metadata | JSON (redacted) |

### 18.10 Track 9 - Observability and Production Hardening

#### Goal
- Ensure safe operations and fast incident diagnosis.

#### Step-by-step
1. Standardize structured logs with correlation IDs.
2. Emit metrics for API latency, queue age, retry rate, publish success rate.
3. Create alarms:
  - queue age above threshold
  - publish failure ratio spike
  - token refresh failure spike
4. Add dead-letter queue processing runbook.
5. Add provider outage feature flags (pause specific platform).
6. Add tenant-level rate limits and quota alerts.

### 18.11 API Contract Details (MVP)

| Endpoint | Method | Purpose | Auth |
|---|---|---|---|
| `/api/social/accounts` | GET | List connected accounts | Required |
| `/api/social/oauth/connect/[platform]` | GET | Start OAuth connect | Required |
| `/api/social/oauth/callback/[platform]` | GET | Complete OAuth callback | Public callback + state validation |
| `/api/social/posts` | GET | List published posts | Required |
| `/api/social/scheduled` | GET | List drafts/scheduled/publishing posts | Required |
| `/api/social/scheduled` | POST | Create draft/post-now/scheduled post | Required |
| `/api/social/analytics` | GET | Read metrics summary/trends | Required |

### 18.11.1 OAuth Credentials and Secret Sources (Facebook and Others)

Use provider developer portals to obtain Client ID and Client Secret. Never hardcode these values in code or commit them to git.

#### Facebook (Meta) App ID and App Secret
1. Go to Meta for Developers: `https://developers.facebook.com/apps`.
2. Create or select your app.
3. Open `App Settings -> Basic`.
4. Copy:
   - App ID -> use as `FACEBOOK_CLIENT_ID`
   - App Secret -> use as `FACEBOOK_CLIENT_SECRET`
5. Add products/permissions required for publishing and analytics (example: pages read/manage scopes).
6. Add OAuth redirect URI:
   - `https://<your-domain>/api/social/oauth/callback/facebook`
7. For Instagram via Meta, use the same Meta app and set:
   - `INSTAGRAM_CLIENT_ID`
   - `INSTAGRAM_CLIENT_SECRET`

#### Other Provider Credential Sources
- LinkedIn: `https://www.linkedin.com/developers/apps` -> Auth tab -> `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`
- X: `https://developer.x.com/en/portal/dashboard` -> OAuth 2.0 app -> `X_CLIENT_ID`, `X_CLIENT_SECRET`
- TikTok: `https://developers.tiktok.com/` -> app credentials -> `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`
- YouTube/Google: Google Cloud Console OAuth credentials -> `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`

#### Required secret and config env vars
| Variable | Purpose |
|---|---|
| `FACEBOOK_CLIENT_ID` | Facebook OAuth client id |
| `FACEBOOK_CLIENT_SECRET` | Facebook OAuth client secret |
| `INSTAGRAM_CLIENT_ID` | Instagram OAuth client id |
| `INSTAGRAM_CLIENT_SECRET` | Instagram OAuth client secret |
| `LINKEDIN_CLIENT_ID` | LinkedIn OAuth client id |
| `LINKEDIN_CLIENT_SECRET` | LinkedIn OAuth client secret |
| `X_CLIENT_ID` | X OAuth client id |
| `X_CLIENT_SECRET` | X OAuth client secret |
| `TIKTOK_CLIENT_KEY` | TikTok OAuth client id/key |
| `TIKTOK_CLIENT_SECRET` | TikTok OAuth client secret |
| `YOUTUBE_CLIENT_ID` | YouTube OAuth client id |
| `YOUTUBE_CLIENT_SECRET` | YouTube OAuth client secret |
| `OAUTH_STATE_SECRET` | OAuth state signing secret |
| `PUBLIC_APP_BASE_URL` | Base URL used to build callback redirect URIs |

#### Secret management recommendation
1. Local development: keep secrets in `.env.local` only.
2. Production: store in AWS Secrets Manager or SSM Parameter Store.
3. Inject into runtime environment at deploy time.
4. Rotate provider secrets on a schedule and after any exposure incident.

### 18.11.2 Analytics Fetch APIs (Provider-side)

Unified analytics endpoint in this project:
- `GET /api/social/analytics?platform=<platform>&externalPostId=<id>`

The backend fetches metrics from provider APIs and normalizes response fields.

#### Provider API mapping (current implementation shape)
| Platform | Upstream API called | Example metrics |
|---|---|---|
| Facebook/Instagram | Graph API insights endpoint | impressions, reach, engaged users |
| LinkedIn | `v2/socialActions/{id}` | impressions, likes, comments, shares |
| X | `2/tweets/{id}?tweet.fields=public_metrics,organic_metrics` | impressions, likes, replies, reposts |
| YouTube | `youtube/v3/videos?part=statistics&id={id}` | views, likes, comments, watch time proxy |
| TikTok | Platform-specific analytics endpoint (to be finalized per app scope) | views, engagement metrics |

#### Normalized analytics response contract (recommended)
```json
{
  "analytics": {
    "platform": "facebook",
    "entityId": "external-post-id",
    "collectedAt": "2026-03-24T15:10:00.000Z",
    "metrics": {
      "impressions": 1200,
      "reach": 980,
      "likes": 74,
      "comments": 10,
      "shares": 6,
      "views": 0
    },
    "raw": {}
  }
}
```

#### Notes for analytics fetch reliability
1. Always validate token freshness before provider calls.
2. Retry only transient errors (`429`, `5xx`) with backoff.
3. Persist raw payload snapshot for troubleshooting (with PII redaction).
4. Map provider-specific failures to a user-safe error message.

#### Create scheduled post request example
```json
{
  "content": "Launching our new feature today.",
  "hashtags": ["#launch", "#product"],
  "platforms": ["linkedin", "x"],
  "status": "scheduled",
  "postNow": false,
  "publishAt": "2026-03-25T04:30:00.000Z",
  "timezone": "Asia/Kolkata"
}
```

#### Create scheduled post response example
```json
{
  "scheduledPostId": "sp_8f3c...",
  "status": "scheduled",
  "publishAt": "2026-03-25T04:30:00.000Z",
  "platforms": ["linkedin", "x"],
  "createdAt": "2026-03-24T14:12:31.000Z"
}
```

### 18.12 Testing Strategy by Layer

| Layer | Test Type | Focus |
|---|---|---|
| Utility | Unit | token parsing, validation, date normalization |
| API | Integration | auth guard, tenant isolation, payload validation |
| Worker | Integration | dispatcher lock, queue dispatch, retry transitions |
| Adapter | Contract | provider request/response mapping |
| UI | E2E | composer, schedule flow, status timeline |

#### Critical test cases
1. User from tenant-B cannot access tenant-A post by id.
2. Expired token causes 401 for protected endpoints.
3. Dispatcher does not enqueue duplicate jobs for same due post.
4. Worker retries transient failures and stops at max attempts.
5. Partial success marks post as `partially_published`.
6. URL normalization and location fields are persisted in outgoing content.

### 18.13 Release Plan with Gates

```mermaid
flowchart LR
  D1[Dev Complete] --> Q1[QA Functional Pass]
  Q1 --> S1[Staging Soak Test 48h]
  S1 --> G1[Go/No-Go Review]
  G1 --> P1[Prod Canary 5% tenants]
  P1 --> P2[Prod Ramp 25%]
  P2 --> P3[Prod Full Rollout]
```

#### Gate checklist
- Functional tests green.
- Security checks complete (token redaction, authz tests).
- Queue and worker alarms configured.
- Rollback command/documentation tested.
- Support runbook published.

### 18.14 Rollback and Recovery

1. Disable dispatcher rule to stop new publish dispatch.
2. Pause worker consumer if platform API instability is detected.
3. Requeue safe transient failures from DLQ after fix.
4. Run consistency script:
  - find stuck `publishing` > threshold
  - transition to retry or failed with reason
5. Communicate incident status by tenant impact and ETA.

### 18.15 Ownership Model

| Area | Primary Owner | Secondary Owner |
|---|---|---|
| OAuth and account management | Backend | Security |
| Composer and dashboard UX | Frontend | Product |
| Scheduler/worker runtime | Platform/DevOps | Backend |
| Analytics pipeline | Data/Backend | Frontend |
| Runbooks and on-call | DevOps | Engineering Manager |

---

This document now serves as a detailed implementation baseline and execution handbook for product, frontend, backend, QA, and DevOps teams.
