# Internship Task - Ayman Abdulgalil

A full-stack web application with a Rust/Axum backend, React/Vite frontend, PostgreSQL database, and nginx reverse proxy — all containerised with Docker Compose.

---

## Stack

| Layer     | Technology                          |
|-----------|-------------------------------------|
| Backend   | Rust · Axum · sqlx · PostgreSQL     |
| Frontend  | React · Vite                        |
| Proxy     | nginx                               |
| Database  | PostgreSQL 16                       |
| Auth      | JWT (access token + refresh cookie) |

---

## Prerequisites

- Docker + Docker Compose
- Rust toolchain (for local `cargo`/`sqlx` commands)
- `openssl` (for secret generation)

---

## First-time setup

### 1. Environment

Copy the example env file and fill in the values:

```bash
cp .env.example .env
```

Generate secure JWT secrets:

```bash
make gen-secrets
```

Paste the output into `.env`.

### 2. Start Postgres and prepare sqlx

sqlx validates queries at compile time against a live database. You need to generate a `.sqlx/` snapshot before building the Rust image. This only needs to be done once on initialisation, and again after any schema or query change.

```bash
make sqlx-prepare
```

This starts Postgres, waits for it to be healthy, then runs `cargo sqlx prepare` from the `app/` directory. Commit the resulting `.sqlx/` directory.

### 3. Start all services

**Development** (with hot-reload override, logs attached):

```bash
make up
```

**Production** (no override, detached):

```bash
make up-prod
```

The first `make up` triggers a full Rust compile — expect ~30–90 seconds. Subsequent builds are cached.

---

## First user

The first account registered becomes an admin automatically. All subsequent registrations are assigned the `user` role.

---

## Services

| Service    | Exposed port | Description                                  |
|------------|-------------|----------------------------------------------|
| nginx      | `80`        | Entry point — serves frontend + proxies API  |
| nginx      | `443`       | HTTPS (configure TLS cert to enable)         |
| nginx      | `8080`      | Plain HTTP mirror (dev override only)        |
| postgres   | `5432`      | Direct DB access (dev override only)         |

All inter-service traffic stays on the internal `backend` Docker network. Only nginx is exposed externally in production.

---

## API

All endpoints are prefixed with `/api/v1`.

### Auth — `/api/v1/auth`

| Method | Path        | Auth required | Description          |
|--------|-------------|---------------|----------------------|
| POST   | `/register` | No            | Create account       |
| POST   | `/login`    | No            | Obtain tokens        |
| POST   | `/refresh`  | Cookie        | Rotate refresh token |
| POST   | `/logout`   | Bearer        | Revoke refresh token |
| GET    | `/me`       | Bearer        | Current user info    |

Access tokens are returned in the JSON response body and kept in memory only. Refresh tokens are set as `HttpOnly; Secure; SameSite=Strict` cookies scoped to `/api/v1/auth`.

### Transactions — `/api/v1/transactions`

| Method | Path   | Auth required | Description                        |
|--------|--------|---------------|------------------------------------|
| POST   | `/`    | Bearer        | Create a transaction               |
| GET    | `/`    | Bearer        | List own transactions (paginated)  |
| GET    | `/:id` | Bearer        | Get own transaction by ID          |
| PATCH  | `/:id` | Bearer        | Update own transaction             |

### Admin — `/api/v1/admin`

| Method | Path               | Auth required  | Description                      |
|--------|--------------------|----------------|----------------------------------|
| GET    | `/transactions`    | Bearer (admin) | List all transactions (all users)|
| PATCH  | `/transactions/:id`| Bearer (admin) | Update any transaction           |
| DELETE | `/transactions/:id`| Bearer (admin) | Delete any transaction           |
| GET    | `/users`           | Bearer (admin) | List all users                   |

---

## Make targets

```
make up              Start all services in dev mode (logs attached)
make up-prod         Start all services in prod mode (detached)
make down            Stop and remove containers
make down-v          Stop containers and wipe all volumes (deletes DB)
make build           Build images without starting

make logs            Follow all service logs
make logs-app        Follow app logs only
make ps              Show running containers

make shell-app       Open a shell in the app container
make shell-db        Open psql in the postgres container

make sqlx-prepare    Regenerate .sqlx/ query cache (run after schema/query changes)
make gen-secrets     Print new random JWT secrets to copy into .env

make migrate         Run pending sqlx migrations
make migrate-add NAME=your_migration   Create a new migration file
make reset           Wipe DB and restart all services from scratch

make lint            Run clippy
make fmt             Format Rust code
make test            Run tests
```

---

## Development workflow

After any change to the database schema or a sqlx query:

```bash
make sqlx-prepare   # regenerates .sqlx/
make up             # rebuilds and restarts
```

To wipe the database and start fresh:

```bash
make reset
```

To inspect the database directly:

```bash
make shell-db
```

---

## TLS (HTTPS)

The nginx config has a placeholder `443` block. To enable HTTPS locally with Firefox support:

```bash
mkcert -install
mkcert localhost 127.0.0.1
```

Place the generated `localhost.pem` and `localhost-key.pem` in `nginx/certs/` and update `nginx/nginx.conf` to reference them. Once HTTPS is active, remove the `Secure` workaround from `make_refresh_cookie` in `app/src/routes/v1/auth.rs`.

---

## Security features

### Authentication & tokens

**In-memory access tokens** — access tokens are never written to `localStorage`, `sessionStorage`, or any persistent browser storage. They live only in JavaScript memory for the lifetime of the tab, eliminating the XSS token-theft vector that plagues cookie-less or `localStorage`-based auth schemes.

**HttpOnly refresh tokens** — refresh tokens are stored exclusively in `HttpOnly; Secure; SameSite=Strict` cookies scoped to `/api/v1/auth`. JavaScript has no API to read them. A successful XSS attack can call endpoints but cannot exfiltrate the refresh token itself.

**Token rotation** — every call to `/refresh` invalidates the presented refresh token and issues a new one. Tokens are stored in the database as SHA-256 hashes, never in plaintext. If a previously-revoked token is ever presented again, the server detects a reuse attack and immediately revokes *all* active tokens for that user.

**Short-lived access tokens** — access tokens expire quickly (configurable via `JWT_ACCESS_EXPIRY_SECS`). The frontend performs a silent refresh on page load and handles 401 responses transparently, so the short lifetime is invisible to the user.

### Passwords

**Argon2id hashing** — passwords are hashed with Argon2id (the [OWASP-recommended](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) algorithm) before any database write. The plaintext password never leaves the handler function.

**Password policy** — registration enforces a minimum length of 8 characters with at least one uppercase letter and one digit, validated server-side before any hashing or database work is done.

**Timing-safe login errors** — the login handler returns the same `InvalidCredentials` error whether the email doesn't exist or the password is wrong, preventing user enumeration via error messages or response timing.

### Authorisation

**Role-based access control (RBAC)** — every user is assigned a role (`user` or `admin`) stored in the database and embedded in the JWT claims. Protected routes extract and verify the role via Axum middleware. The entire `/api/v1/admin` router — covering privileged transaction operations and user listing — rejects non-admin tokens at the middleware layer before any handler runs.

**First-user bootstrap** — the first registered account is automatically promoted to admin inside a database transaction, preventing a race condition between concurrent registrations.

### Transport & infrastructure

**nginx reverse proxy** — the backend is never exposed directly. All traffic enters through nginx, which terminates HTTP, enforces rate limits, and proxies to the internal Docker network. The Axum container has no published ports in production.

**Rate limiting** — nginx applies separate rate-limit zones for auth endpoints (`10 req/min`) and general API endpoints (`30 req/min`), with burst allowances. This limits brute-force and credential-stuffing attacks at the network edge before requests reach Rust.

**Internal Docker network** — all services communicate over a private bridge network (`backend`). Postgres and the app container are not reachable from outside the host; only nginx binds to the host network.

**`server_tokens off`** — nginx does not include its version in response headers, removing a trivial information disclosure.

**Security response headers** — nginx adds `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `X-XSS-Protection`, `Referrer-Policy: no-referrer`, and `Permissions-Policy` on every response.

**TLS-ready** — the nginx config has a `443` block ready for a certificate. Combined with `Secure` on the refresh cookie, the full setup enforces HTTPS in production. See the [TLS section](#tls-https) for local setup with `mkcert`.

### API design

**No sensitive data in responses** — `UserRow` (which contains `password_hash`) is an internal type only. All HTTP responses use `UserPublic`, which omits the hash. The conversion is enforced by the type system via `From<UserRow> for UserPublic` — there is no way to accidentally serialise a password hash.

**Input validation** — all request bodies implement `validator::Validate`. Email format, password policy, field lengths, and asset ticker format are checked before any database interaction. Validation errors return structured 422 responses.

**Structured JSON tracing** — the backend emits structured JSON logs via `tracing` + `tracing-subscriber`. Every sqlx query, HTTP request, and auth event (including token reuse warnings) is logged with context fields. Log level is controlled at runtime via `RUST_LOG`.

---

## Design principles

**RBAC** — permissions are role-scoped at the middleware layer, not scattered across handler logic.

**RESTful API** — resources (`/auth`, `/transactions`) are noun-based; actions are expressed through HTTP verbs. Paginated list responses use a consistent `{ data, total, page, per_page }` envelope.

**Portable & cross-platform** — the entire stack runs in Docker; no host dependencies beyond Docker itself. The Rust binary targets a minimal `slim-bookworm` base and can be built for any target with `cross`.

**Scalable** — the backend is stateless (all session state is in Postgres). Horizontal scaling is a matter of running more `app` replicas behind nginx's `upstream` block. The connection pool (`sqlx`) is sized per-instance.

**Separation of concerns** — DB types (`UserRow`, `TransactionRow`) are strictly internal. API types (`UserPublic`, `TransactionResponse`, `AuthResponse`) are the public contract. Business logic lives in route handlers; data access is isolated in `db.rs`.