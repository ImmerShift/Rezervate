# Volume 01 — System Architecture, Stack, Bootstrap Infra & Security SRS

- **Document ID:** `RZV-SRS-VOL-01`
- **Version:** `1.0.0`
- **Parent:** [00-MASTER-PRD-AND-PRODUCT-VISION.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/00-MASTER-PRD-AND-PRODUCT-VISION.md)
- **Locked Decisions Covered:** `A2` (Fastify + Drizzle + Zod + Next.js App Router in pnpm/Turborepo), `A3` (Shared stock LibreDesk container with per-tenant Inboxes/Teams + HMAC router), `A4` (Namecheap today → affordable `4 GB` Singapore Linux VPS Docker Compose bootstrap + Cloudflare R2)

---

## 1. High-Level System Context & Container Architecture

```mermaid
flowchart LR
    subgraph EDGE["Cloudflare Edge (Free Tier + R2)"]
        CF["Cloudflare DNS, CDN, WAF, Turnstile, SSL"]
        R2["Cloudflare R2 Bucket\n(WebP Media, Reg Cards, Encrypted RZV1 Backups)"]
    end

    subgraph EXT["External Channels & Gateways"]
        DOKU["DOKU Checkout & QRIS\n(HMAC-SHA256 Webhooks)"]
        CHX["Channex ARI Hub & OTAs\n(Airbnb / Booking.com / VRBO / iCal)"]
        META["Meta WhatsApp Cloud API,\nInstagram DM, Messenger, Email IMAP/SMTP"]
        LLM["Google Gemini 2.5 Flash\n& Anthropic Claude Sonnet 4.6"]
        GOOG["Google OAuth 2.0, Places API v1\n& Daily FX Feed (jsDelivr + pages.dev)"]
    end

    subgraph VPS["Singapore Linux VPS (Docker Compose — Bootstrap 4 GB RAM Profile)"]
        CADDY["Caddy Reverse Proxy\n(Auto-TLS & Custom Tenant Domains)"]
        WEB["apps/web: Next.js App Router\n(Storefront, QR Guest App, Portal, Admin UI)"]
        API["apps/api: Fastify + Drizzle + Zod\n(REST API, Webhooks, Auth, SSE/WS)"]
        WRK["apps/worker: BullMQ Daemon\n(22 Cron/Queue Workers: Channels, AI, Backups)"]
        LD["Stock LibreDesk Binary (AGPLv3 Unmodified)\n(Shared Omnichannel Agent Inbox UI & API)"]
        PG[("PostgreSQL 16 + pgvector\n(ACID, FORCE RLS, Folio Triggers)\n+ Separate libredesk_db")]
        RDS[("Redis 7\n(BullMQ Queues, Rate Limits, Cache Versions)")]
    end

    CF --> CADDY
    CADDY --> WEB
    CADDY --> API
    CADDY --> LD
    WEB --> API
    API --> PG
    API --> RDS
    WRK --> PG
    WRK --> RDS
    API <-->|"REST API + HMAC Webhooks"| LD
    LD --> PG
    LD <--> META
    API <--> DOKU
    API <--> CHX
    WRK <--> CHX
    WRK <--> LLM
    API <--> LLM
    API <--> GOOG
    WRK --> R2
    API --> R2
```

### 1.1 Core Architectural Requirements
- **`ARCH-01` (Strict Separation of Deterministic Domain from HTTP & AI):** All money, availability, night-ledger locking, tax calculation, refund tiering, folio summarization, and conflict detection MUST live in pure deterministic TypeScript services (`packages/domain`) backed by PostgreSQL ACID transactions. No LLM output may ever compute prices, mutate availability directly without calling a validated domain service, or bypass `NightLedger` constraints.
- **`ARCH-02` (Zero Outbound HTTP Inside Database Transactions):** Database transactions holding row or unique locks (`SELECT ... FOR UPDATE`, `INSERT INTO unit_nights`) MUST commit in `< 20 ms`. External HTTP calls (DOKU invoice creation, synchronous iCal recheck, Channex ARI push, WhatsApp dispatch, LLM inference) MUST execute strictly outside open PostgreSQL transactions.
- **`ARCH-03` (AGPLv3 Clean-Room Boundary for Stock LibreDesk):** Stock **LibreDesk** runs as an unmodified official container/binary connected to its own isolated database (`libredesk_db` inside the same Postgres instance or container). `Rezervate` communicates with LibreDesk exclusively via HTTP REST API calls and HMAC-signed webhooks (`X-LibreDesk-Signature`). Zero LibreDesk Go/Vue source files are modified, forked, or linked into `Rezervate` packages.

---

## 2. Monorepo Structure & Technology Stack (`pnpm` + `Turborepo`)

```text
rezervate/
├── apps/
│   ├── web/                 # Next.js 15+ App Router (React 19, Tailwind CSS v4, shadcn/ui)
│   │                        # - Public Storefront (/[tenant] or custom domain, 16 locales)
│   │                        # - QR Digital Guest App (/g/[stayToken]) & Tipping (/tip/[token])
│   │                        # - Guest Self-Service Portal & Online Check-In (/portal/*)
│   │                        # - Interactive Proposals (/proposal/[token]) & Owner Statements
│   │                        # - Admin Back-Office (/admin/*)
│   ├── api/                 # Fastify 5 + @fastify/cookie + Zod type provider
│   │                        # - Public & Admin REST/RPC endpoints
│   │                        # - Raw-body HMAC webhook receivers (DOKU, Channex, LibreDesk, Meta)
│   │                        # - Tokenized .ics feed exporter & embeddable widget JSON endpoints
│   └── worker/              # Node.js TypeScript BullMQ Worker + Cron Scheduler
│                            # - All 22 scheduled jobs, channel syncs, AI async runs, R2 backups
├── packages/
│   ├── db/                  # Drizzle ORM schema, raw SQL migrations (RLS, triggers, pgvector),
│   │                        # tenant-scoped transaction wrapper: withTenantTx(ctx, fn)
│   ├── domain/              # Pure deterministic business engines (Keepers 1–5 + V2/V3 interfaces)
│   ├── ai/                  # Multi-Agent Orchestrator, Gemini 2.5 Flash + Claude Sonnet 4.6 router,
│   │                        # stay-aware context assembler, pgvector hybrid RAG, Zod tool registry
│   ├── integrations/        # DOKU client, SafeIcalFetcher, ChannexAdapter, LibreDeskClient,
│   │                        # GooglePlacesClient, FxFeedClient, R2EncryptedBackupStream
│   ├── i18n/                # 16 storefront translation dictionaries + day-first date & IDR/FX formatters
│   ├── ui/                  # Shared design tokens, WCAG 2.2 AA accessible primitives, SVG flags
│   └── shared/              # Shared Zod schemas, enums, error codes, CsvFormulaGuard, SecretRedactor
├── infra/
│   ├── docker-compose.dev.yml
│   ├── docker-compose.prod.yml   # RAM-capped 4 GB Singapore VPS bootstrap stack
│   └── Caddyfile                 # On-demand TLS for *.rezervate.com + tenant custom domains
├── docs/                    # Volumes 00–07 Aerospace SRS/PRD Suite
└── turbo.json
```

### 2.1 Technology Selections & Rationale (Locked Decision A2)
| Layer | Technology | Rationale |
|---|---|---|
| **Runtime & Language** | `Node.js 22 LTS` + `TypeScript 5.x` (`strict: true`, `noUncheckedIndexedAccess: true`) | End-to-end type safety across DB, domain Keepers, AI Zod tools, and React UI |
| **Database** | `PostgreSQL 16` + `pgvector` | Native `FORCE ROW LEVEL SECURITY`, transactional DDL, `BEFORE UPDATE OR DELETE` immutability triggers, `BIGINT` IDR math, `tsvector` + `pgvector` HNSW hybrid RAG in one DB (zero Pinecone bill) |
| **Data Access** | `Drizzle ORM` + `postgres.js` (`pg`) | Thin SQL-first layer with zero Rust binary bloat; seamless raw SQL `SET LOCAL app.current_account_id`, `SELECT ... FOR UPDATE`, `ON CONFLICT`, and range/vector operators |
| **Backend HTTP** | `Fastify 5` + `fastify-type-provider-zod` | High throughput, low memory (`~90 MB`), native raw-body access per route for DOKU/Channex/LibreDesk HMAC verification before JSON parsing |
| **Frontend** | `Next.js App Router` (`output: 'standalone'`) + `Tailwind CSS` + `shadcn/ui` | SSR SEO for 16-language direct booking storefronts, fast mobile QR compendium, shared accessible components for Admin PMS |
| **Queues & Cache** | `Redis 7` + `BullMQ` | Durable retries with exponential backoff (Channex ARI 5/15/30/60m, email/WhatsApp jobs), distributed locks (`withoutOverlapping`), and `AvailabilityCache` version keys |
| **Media & PDFs** | `sharp` (WebP sanitizer) + `PDFKit` / `@react-pdf/renderer` | Strips EXIF/GPS metadata and re-encodes `orig/1600w/800w/400w` WebP variants; generates Receipt, Tax Invoice, Cancellation, Owner Statement, and Signed Reg Card PDFs |

---

## 3. Bootstrap Hosting & Deployment Topology (Locked Decision A4)

### 3.1 Phase-0 / Development Continuity on Namecheap
- **`ARCH-04`:** Inspirit Ubud's live Laravel 12 application continues operating untouched on **Namecheap shared hosting** during `Rezervate.com` development. Namecheap remains the domain registrar.
- Local development and CI run the full 7-container topology via `docker compose -f infra/docker-compose.dev.yml up`.

### 3.2 Pilot Launch: Lean `4 GB RAM / 2 vCPU` Singapore VPS Budget (`~\$12–\$24/mo`)
When onboarding pilot tenants (Inspirit Ubud cutover + first external Bali properties), `Rezervate.com` deploys to a single **Singapore (`sgp1`) Ubuntu 24.04 LTS VPS** (`2 vCPU / 4 GB RAM / 80 GB NVMe` + `2 GB` swapfile on DigitalOcean, Vultr, Linode, or Hetzner Singapore) with deterministic container memory budgets:

| Container | Process | Memory Limit (`mem_limit`) | Expected Steady RAM | Notes |
|---|---|---|---|---|
| `rzv-caddy` | Caddy 2 Reverse Proxy | `128 MB` | `~45 MB` | On-demand Let's Encrypt TLS for `*.rezervate.com` & custom domains (`book.inspiritubud.com`) |
| `rzv-postgres` | PostgreSQL 16 + `pgvector` | `1280 MB` | `~750 MB` | `shared_buffers=384MB`, `work_mem=8MB`, `max_connections=80`; hosts `rezervate_prod` + `libredesk_prod` DBs |
| `rzv-redis` | Redis 7 Alpine | `256 MB` | `~80 MB` | `appendonly yes`, `maxmemory 200mb`, `noeviction` for BullMQ + separate namespace for cache |
| `rzv-api` | Fastify Node 22 | `384 MB` | `~110 MB` | `--max-old-space-size=300` |
| `rzv-worker` | BullMQ Worker Node 22 | `384 MB` | `~130 MB` | Runs scheduled crons + async webhook/channel/RAG/backup workers; `sharp` concurrency capped at `2` |
| `rzv-web` | Next.js Standalone | `512 MB` | `~180 MB` | `output: 'standalone'`, `--max-old-space-size=400` |
| `rzv-libredesk` | Stock LibreDesk (Go) | `256 MB` | `~75 MB` | Single static Go binary + embedded Vue SPA; connects to `libredesk_prod` DB & Redis |
| **Total** | **All 7 Containers** | **`3,200 MB` hard cap** | **`~1,370 MB` steady** | **Leaves `> 2.5 GB` headroom + OS page cache on a `4 GB` VPS** |

### 3.3 Storage & Scale-Up Triggers
- **`ARCH-05` (Stateless Disk / R2 Object Offload):** All uploaded unit photos, hero videos, guest venue photos, ticket attachments, signed registration card PNGs/PDFs, and `RZV1` encrypted database backups are stored in **Cloudflare R2** (`S3`-compatible API, zero egress fees). Local VPS disk holds only Docker images, PostgreSQL WAL/data, Redis AOF, and rolling 7-day container logs (`max-size: 20m`, `max-file: 5`).
- **`ARCH-06` (Scale-Up Thresholds):** Upgrade VPS from `4 GB` to `8 GB RAM` (`~\$36–\$48/mo`) when sustained host memory exceeds `75%` for 15 minutes or active tenants exceed `15` properties; split PostgreSQL to a dedicated server when DB size exceeds `40 GB` or active tenants exceed `75` properties.

---

## 4. Multi-Tenancy & LibreDesk Isolation Topology (Locked Decision A3)

### 4.1 Tenant Resolution (`ARCH-07`)
Every inbound HTTP request resolves `account_id` deterministically before executing any business logic:
1. **Custom Domain Match:** `Host` header matches `accounts.custom_domain` (e.g., `book.inspiritubud.com` — verified via Caddy TLS check endpoint `/internal/tls/allow-domain?domain=...`).
2. **Subdomain Match:** `Host` matches `{slug}.rezervate.com` against `accounts.slug`.
3. **Webhook Route Binding:** Signed webhooks resolve tenant via immutable mapping tables (`channel_listings.export_token`, `channel_connections.webhook_token`, `libredesk_inboxes.external_inbox_id`, or DOKU `INVOICE` prefix/lookup) and immediately set `account_id` into the PostgreSQL RLS transaction session.
4. Unknown hosts fail closed with HTTP `404` before touching tenant tables.

### 4.2 Stock LibreDesk Multi-Tenant Topology (`ARCH-08`)
- **Phase 1–2 Shared Instance:** One stock LibreDesk container serves pilot tenants by provisioning **one dedicated LibreDesk Team + Inbox set per `account_id`** via LibreDesk's REST API, recorded in Rezervate's `tenant_inboxes` table (`account_id`, `libredesk_base_url`, `libredesk_inbox_id`, `libredesk_team_id`, encrypted `libredesk_api_key`, encrypted `webhook_hmac_secret`).
- **Zero-Refactor Enterprise Graduation:** Because `libredesk_base_url` and credentials are stored per-tenant on `tenant_inboxes` rather than global env vars, moving a high-tier resort group to its own dedicated LibreDesk container requires only updating `libredesk_base_url` for that tenant row.

---

## 5. Four-Gate Defense-in-Depth Security & RBAC Architecture

Every protected admin, staff, owner, or AI-tool request MUST pass four sequential security gates:

```mermaid
flowchart LR
    REQ["Inbound Request"] --> G1["Gate 1: Authentication\nArgon2id + 2FA (TOTP / Email OTP)\nSession Pw-Sig Check"]
    G1 --> G2["Gate 2: Tenant Isolation\nHost/Account Match +\nPostgres SET LOCAL app.current_account_id\n(FORCE ROW LEVEL SECURITY)"]
    G2 --> G3["Gate 3: 7-Role RBAC Guard\nowner | manager | reservations |\nhousekeeping | accountant | marketing | developer"]
    G3 --> G4["Gate 4: Unit / Property Scope\nusers.unit_scope[] Filter\n(Queries, Manifests, Reports, CSVs)"]
```

### 5.1 Gate 1 — Authentication, Separate Guards & 2FA (`SEC-01`..`SEC-05`)
- **`SEC-01` (Dual Isolated Identity Guards):** Staff users (`users` table, cookie `__Host-rzv_staff_sid`) and public storefront guests (`guest_users` table, cookie `__Host-rzv_guest_sid`) use completely separate session tables, cookie names, and token namespaces (`staff:{account_id}:{email}` vs `guest:{account_id}:{email}`). A guest session can NEVER authenticate an `/admin/*` or staff API route.
- **`SEC-02` (Password Hashing & Instant Session Revocation):** Passwords use **Argon2id** (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`). Changing or resetting a password updates `password_changed_at` and invalidates all other active sessions immediately via session password-signature comparison.
- **`SEC-03` (Mandatory 2FA for High-Privilege Staff Roles):** Roles `owner`, `manager`, `accountant`, and `developer` MUST enroll in either **TOTP (RFC 6238, AES-256-GCM encrypted secret, +-1 window, replay-blocked per 30s counter)** or **Email 2FA** (`6-digit` CSPRNG code, stored as `SHA-256` hash, `10-minute` TTL, `60-second` resend cooldown, max `5` attempts before code burn). Roles `reservations`, `housekeeping`, and `marketing` support optional 2FA (configurable to mandatory per tenant).
- **`SEC-04` (Guest Google OAuth 2.0 & Contact Verification):** Public guests can register/sign in via email+password or **Google OAuth 2.0** (`openid email profile` with cryptographic `state` + `PKCE`), and verify email or WhatsApp (`E.164`) via 6-digit OTP (`ContactVerificationService` parity) before accessing past bookings or support tickets tied to that contact.
- **`SEC-05` (Rate Limiting & Turnstile Anti-Abuse):**
  - Staff/Guest login & 2FA verify: `5 attempts / minute / IP + email`.
  - Public booking hold initiation & support ticket submit: **Cloudflare Turnstile** server-side token verification + `10 requests / minute / IP` + **maximum `2` active unpaid web holds per guest email per tenant**.
  - Availability search: `60 requests / minute / IP`.

### 5.2 Gate 2 — PostgreSQL Row-Level Security (`SEC-06`)
- **`SEC-06`:** Every tenant-scoped table carries `account_id BIGINT NOT NULL` with `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`.
- Every database access inside `packages/db` runs inside `withTenantContext(accountId, fn)` which executes:
  ```sql
  SELECT set_config('app.current_account_id', $1::text, true);
  ```
  scoped strictly to the current transaction (`is_local = true`). Any query executed without setting `app.current_account_id` returns `0` rows by default and fails closed on `INSERT`.

### 5.3 Gate 3 — Seven-Role RBAC Matrix (`SEC-07`)
| Capability / Module | `owner` | `manager` | `reservations` | `housekeeping` | `accountant` | `marketing` | `developer` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Dashboard KPIs & `"Commission saved"` | R | R | R (Ops only) | — | R | R (Mktg) | R |
| Calendar, Reservations, Check-In/Out, Room Assign | R/W | R/W | R/W | R (No PII/Rates) | R | — | R |
| Manual Booking, Proposals, Group/Retreat Blocks | R/W | R/W | R/W | — | R | — | R |
| Folio Charges, Windows A/B/C, Record Payment | R/W | R/W | R/W | — | R/W | — | R |
| Folio Reversals, Refunds, Cashier Variance Approve | R/W | R/W | — | — | R/W | — | — |
| Accounting Month-End Lock (`closed_months`) | R/W | — | — | — | R/W | — | — |
| Night Audit Run & Business Date Rollover | R/W | R/W | R/W | — | R | — | — |
| Villa Owner Profiles & Owner Statements | R/W | R (Scoped) | — | — | R/W | — | — |
| Units, Pooled Types, Seasons, Rates, Policies | R/W | R/W | R | — | R | R (Copy/Media) | R/W |
| Promos, Add-ons, Guest Service Catalog, Reviews | R/W | R/W | R | — | — | R/W | R/W |
| 2-Way iCal & Channex Channel Mapping / Conflicts | R/W | R/W | R (Resolve soft) | — | — | — | R/W |
| Housekeeping Checklists, Maintenance & Ops Tasks | R/W | R/W | R/W (Create) | R/W | — | — | R |
| LibreDesk Shared Inbox & Human Takeover | R/W | R/W | R/W | — | — | R (Social) | R |
| AI Knowledge Studio, Overrides & Agent Config | R/W | R/W | — | — | — | R/W (KB/FAQ) | R/W |
| Reports, Forecast & Formula-Safe CSV Exports | R/W | R/W | R (Manifest) | — | R/W | R (Demand) | R |
| Staff Users, 2FA Policy, DOKU Keys, Backups | R/W | — | — | — | — | — | R/W |

### 5.4 Gate 4 — Property & Unit Scope (`SEC-08`)
- **`SEC-08`:** `users.property_scope BIGINT[]` and `users.unit_scope BIGINT[]` (`NULL` = unrestricted across tenant; empty `{}` = zero units) MUST filter every query touching `units`, `reservations`, `folio_lines`, `housekeeping_tasks`, `maintenance_orders`, `operational_tasks`, `ReportingService`, `ForecastService`, daily manifests, and CSV exports. Attempting to access an out-of-scope unit or reservation returns HTTP `403`.

---

## 6. Edge, File, Webhook, Audit & Backup Hardening

- **`SEC-09` (Per-Request Cryptographic CSP Nonces & Security Headers):** Every HTML response generates a fresh 128-bit cryptographic nonce (`script-src 'self' 'nonce-{N}' https://challenges.cloudflare.com`), paired with `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'` (except explicit `/embed/*` widget routes), `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: strict-origin-when-cross-origin`.
- **`SEC-10` (SSRF Pre-Connect Guard on All Outbound URLs):** All tenant-supplied URLs (iCal `import_url`, Channex/webhook endpoints, AI URL ingestion) MUST enforce `HTTPS` on port `443`, resolve DNS A/AAAA records prior to socket connect, block loopback/RFC1918/link-local/cloud-metadata (`169.254.169.254`, `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `fc00::/7`, `fe80::/10`), pin the verified IP for the request, cap redirects at `2` (re-validating each hop), and cap response bodies at `2 MB` (`SafeUrlFetcher`).
- **`SEC-11` (Raw-Body HMAC Verification Before JSON Decode):** DOKU (`Client-Id`, `Request-Id`, `Request-Timestamp`, `Signature` HMAC-SHA256), Channex (`x-channex-signature`), LibreDesk (`x-libredesk-signature`), and Meta WhatsApp (`x-hub-signature-256`) webhooks MUST verify signatures against the exact raw request buffer using `crypto.timingSafeEqual` and reject stale timestamps (`> 300s` skew) with HTTP `401` before parsing JSON.
- **`SEC-12` (Media Sanitization & Signature Ink Verification):**
  - Photos (`<= 10 MB`, max `30`/unit): verified by magic bytes, stripped of all EXIF/GPS/ICC metadata, and re-encoded via `sharp` into `orig`, `1600w`, `800w`, and `400w` WebP variants.
  - Hero videos (`<= 20 MB`, max `8` slides): strict MP4/WebM container validation.
  - Online check-in signatures: PNG magic-byte check, bounded dimensions, and pixel-scan verifying `>= 8` non-blank ink pixels before storing.
- **`SEC-13` (Formula-Safe CSV & Secret-Redacted Audit Trail):**
  - Every CSV export cell starting with `=`, `+`, `-`, `@`, `\t`, or `\r` (including after leading whitespace) is prefixed with `'` (`CsvFormulaGuard`).
  - Every sensitive mutation writes to `activity_logs` after passing payloads through `SecretRedactor` (redacting keys matching `password|secret|token|signature|api_key|totp|authorization|cookie|card|cvv`).
  - Guest GDPR/UU-PDP right-to-erasure (`anonymizeGuest`) scrubs PII on `guests` and `online_checkins` while preserving immutable `folio_lines` financial integrity.
- **`SEC-14` (`RZV1` Streaming Encrypted R2 Backups & Weekly Restore Drill):**
  - Nightly `03:15 WITA` job streams `pg_dump --format=custom` through `1 MB` chunked **AES-256-GCM** (or `INSBK1`-compatible PBKDF2-SHA256 `100,000` iterations + AES-256-CBC + Encrypt-then-MAC HMAC-SHA256) to Cloudflare R2 (`backups/{yyyy}/{mm}/rzv-{timestamp}.rzv1`) with retention pruning (30 daily + 12 monthly).
  - Weekly Sunday `04:00 WITA` job (`rzv:verify-backup-restore`) downloads the latest encrypted archive from R2, verifies MAC/auth tags, restores into an ephemeral scratch database `rzv_restore_verify`, asserts non-zero table counts and folio checksums, drops the scratch database, and alerts `owner`/`developer` immediately on any failure.
