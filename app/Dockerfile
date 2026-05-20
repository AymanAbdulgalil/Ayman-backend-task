# ─── Stage 1: build ──────────────────────────────────────────────────────────
FROM rust:1.88-slim-bookworm AS builder

RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# This binary is used at container startup to run `sqlx prepare` or migrations,
# NOT at image-build time, so we don't need a live DB during `docker build`.
RUN cargo install sqlx-cli \
    --no-default-features \
    --features rustls,postgres \
    --locked

# ── Dependency cache layer ────────────────────────────────────────────────────
COPY Cargo.toml Cargo.lock ./
RUN mkdir src && echo "fn main() {}" > src/main.rs

# SQLX_OFFLINE=true lets sqlx compile against the committed .sqlx/ query cache
# instead of a live database.
ENV SQLX_OFFLINE=true

# Copy the query cache before the first cargo build (dummy or real).
COPY .sqlx ./.sqlx

RUN cargo build --release && rm -rf src

# ── Real build ────────────────────────────────────────────────────────────────
COPY src ./src
RUN touch src/main.rs && cargo build --release

# ─── Stage 2: runtime ────────────────────────────────────────────────────────
FROM debian:bookworm-slim AS runtime

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    libssl3 \
    && rm -rf /var/lib/apt/lists/*

RUN useradd --no-create-home --shell /bin/false appuser

WORKDIR /app

COPY --from=builder /app/target/release/app .
# Bring sqlx-cli into the runtime image so the entrypoint can run migrations.
COPY --from=builder /usr/local/cargo/bin/sqlx /usr/local/bin/sqlx
COPY entrypoint.sh .

RUN chmod +x entrypoint.sh && chown -R appuser:appuser /app
USER appuser

EXPOSE 8080

# entrypoint.sh waits for postgres, runs migrations, then execs the app.
ENTRYPOINT ["./entrypoint.sh"]