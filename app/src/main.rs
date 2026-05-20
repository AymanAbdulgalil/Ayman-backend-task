mod config;
mod db;
mod errors;
mod middleware;
mod models;
mod routes;

use axum::{extract::FromRef, Router};
use sqlx::PgPool;
use tower_http::{cors::CorsLayer, trace::TraceLayer};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

use config::Config;

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub config: Config,
}

impl FromRef<AppState> for PgPool {
    fn from_ref(state: &AppState) -> Self {
        state.pool.clone()
    }
}

impl FromRef<AppState> for Config {
    fn from_ref(state: &AppState) -> Self {
        state.config.clone()
    }
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // ── Load .env ────────────────────────────────────────────────────────────
    dotenvy::dotenv().ok();

    // ── Tracing (structured JSON in prod, pretty in dev) ─────────────────────
    tracing_subscriber::registry()
        .with(EnvFilter::from_default_env())
        .with(tracing_subscriber::fmt::layer().json())
        .init();

    // ── Config ───────────────────────────────────────────────────────────────
    let config = Config::from_env()?;
    tracing::info!(host = %config.server_host, port = config.server_port, "starting");

    // ── Database pool ────────────────────────────────────────────────────────
    let pool = db::create_pool(&config.database_url).await?;

    // ── Bind address (before state is moved) ─────────────────────────────────
    let addr = format!("{}:{}", config.server_host, config.server_port);

    // ── State ─────────────────────────────────────────────────────────────────
    let state = AppState { pool, config };

    // ── Router ───────────────────────────────────────────────────────────────
    let app = Router::new()
        .nest("/api", routes::api_router())
        .layer(TraceLayer::new_for_http())
        .layer(CorsLayer::permissive()) // tighten origins in prod
        .with_state(state);

    // ── Serve ─────────────────────────────────────────────────────────────────
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    tracing::info!(addr = %addr, "listening");

    axum::serve(listener, app).await?;
    Ok(())
}
