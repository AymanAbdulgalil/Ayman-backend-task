use axum::{
    extract::State,
    http::{header, StatusCode},
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use axum_extra::extract::CookieJar;
use chrono::Utc;
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use validator::Validate;

use crate::{
    config::Config,
    db,
    errors::{map_db_error, AppError},
    middleware::{issue_access_token, issue_refresh_token, verify_refresh_token, AuthUser},
    models::{AuthResponse, LoginRequest, RegisterRequest, UserPublic},
    AppState,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/register", post(register))
        .route("/login", post(login))
        .route("/refresh", post(refresh))
        .route("/logout", post(logout))
        .route("/me", get(me))
}

async fn register(
    State(pool): State<PgPool>,
    State(config): State<Config>,
    Json(body): Json<RegisterRequest>,
) -> Result<impl IntoResponse, AppError> {
    body.validate()?;

    let hash = hash_password(&body.password)?;

    let role = if db::user_count(&pool).await? == 0 {
        Role::Admin
    } else {
        Role::User
    };

    let user = db::create_user(&pool, &body.email, &hash, role)
        .await
        .map_err(|e| map_db_error(e, "An account with this email already exists"))?;
    let access_token = issue_access_token(user.id, user.role.as_str(), &config)
        .map_err(|e| AppError::Internal(e.into()))?;

    let (refresh_raw, cookie) = make_refresh_cookie(user.id, &config)?;
    store_refresh_token(&pool, user.id, &refresh_raw, &config).await?;

    let _ = db::purge_expired_tokens(&pool, user.id).await;

    let response = AuthResponse {
        access_token,
        token_type: "Bearer".into(),
        expires_in: config.jwt_access_expiry_secs.into(),
        user: UserPublic::from(user),
    };

    Ok((
        StatusCode::CREATED,
        [(header::SET_COOKIE, cookie)],
        Json(response),
    ))
}

async fn login(
    State(pool): State<PgPool>,
    State(config): State<Config>,
    Json(body): Json<LoginRequest>,
) -> Result<impl IntoResponse, AppError> {
    body.validate()?;

    let user = db::get_user_by_email(&pool, &body.email)
        .await?
        .ok_or(AppError::InvalidCredentials)?;

    verify_password(&body.password, &user.password_hash)?;

    let access_token = issue_access_token(user.id, user.role.as_str(), &config)
        .map_err(|e| AppError::Internal(e.into()))?;

    let (refresh_raw, cookie) = make_refresh_cookie(user.id, &config)?;
    store_refresh_token(&pool, user.id, &refresh_raw, &config).await?;

    let _ = db::purge_expired_tokens(&pool, user.id).await;

    let response = AuthResponse {
        access_token,
        token_type: "Bearer".into(),
        expires_in: config.jwt_access_expiry_secs.into(),
        user: UserPublic::from(user),
    };

    Ok(([(header::SET_COOKIE, cookie)], Json(response)))
}

async fn refresh(
    State(pool): State<PgPool>,
    State(config): State<Config>,
    jar: CookieJar,
) -> Result<impl IntoResponse, AppError> {
    let raw_token = jar
        .get("refresh_token")
        .map(|c| c.value().to_string())
        .ok_or_else(|| AppError::BadRequest("refresh_token cookie is missing".into()))?;

    let claims =
        verify_refresh_token(&raw_token, &config).map_err(|_| AppError::InvalidCredentials)?;

    let token_hash = sha256_hex(&raw_token);
    let stored = db::get_refresh_token_by_hash(&pool, &token_hash)
        .await?
        .ok_or(AppError::InvalidCredentials)?;

    if stored.revoked {
        tracing::warn!(user_id = %stored.user_id, "revoked refresh token reuse detected");
        let _ = db::revoke_all_user_tokens(&pool, stored.user_id).await;
        return Err(AppError::InvalidCredentials);
    }

    if stored.expires_at < Utc::now() {
        return Err(AppError::InvalidCredentials);
    }

    db::revoke_refresh_token(&pool, stored.id).await?;

    let user = db::get_user_by_id(&pool, claims.sub)
        .await?
        .ok_or(AppError::InvalidCredentials)?;

    let access_token = issue_access_token(user.id, user.role.as_str(), &config)
        .map_err(|e| AppError::Internal(e.into()))?;

    let (refresh_raw, cookie) = make_refresh_cookie(user.id, &config)?;
    store_refresh_token(&pool, user.id, &refresh_raw, &config).await?;

    let response = AuthResponse {
        access_token,
        token_type: "Bearer".into(),
        expires_in: config.jwt_access_expiry_secs.into(),
        user: UserPublic::from(user),
    };

    Ok(([(header::SET_COOKIE, cookie)], Json(response)))
}

async fn logout(
    State(pool): State<PgPool>,
    auth: AuthUser,
    jar: CookieJar,
) -> Result<impl IntoResponse, AppError> {
    if let Some(raw) = jar.get("refresh_token").map(|c| c.value().to_string()) {
        let token_hash = sha256_hex(&raw);
        if let Ok(Some(stored)) = db::get_refresh_token_by_hash(&pool, &token_hash).await {
            let _ = db::revoke_refresh_token(&pool, stored.id).await;
        }
    }

    let clear_cookie =
        format!("refresh_token=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0");

    tracing::debug!(user_id = %auth.user_id, "logout");

    Ok((StatusCode::NO_CONTENT, [(header::SET_COOKIE, clear_cookie)]))
}

async fn me(State(pool): State<PgPool>, auth: AuthUser) -> Result<Json<UserPublic>, AppError> {
    let user = db::get_user_by_id(&pool, auth.user_id)
        .await?
        .ok_or(AppError::NotFound)?;

    Ok(Json(UserPublic::from(user)))
}

fn hash_password(password: &str) -> Result<String, AppError> {
    use argon2::{
        password_hash::{rand_core::OsRng, PasswordHasher, SaltString},
        Argon2,
    };

    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| AppError::Internal(anyhow::anyhow!("password hash failed: {e}")))
}

fn verify_password(password: &str, hash: &str) -> Result<(), AppError> {
    use argon2::{
        password_hash::{PasswordHash, PasswordVerifier},
        Argon2,
    };

    let parsed = PasswordHash::new(hash)
        .map_err(|e| AppError::Internal(anyhow::anyhow!("invalid hash format: {e}")))?;

    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .map_err(|_| AppError::InvalidCredentials)
}

fn sha256_hex(input: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(input.as_bytes());
    hex::encode(hasher.finalize())
}

fn make_refresh_cookie(user_id: uuid::Uuid, config: &Config) -> Result<(String, String), AppError> {
    let raw = issue_refresh_token(user_id, config).map_err(|e| AppError::Internal(e.into()))?;

    let max_age = config.jwt_refresh_expiry_secs;
    let cookie = if config.is_dev {
        format!("refresh_token={raw}; HttpOnly; SameSite=Lax; Path=/api/v1/auth; Max-Age={max_age}")
    } else {
        format!("refresh_token={raw}; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth; Max-Age={max_age}")
    };

    Ok((raw, cookie))
}

async fn store_refresh_token(
    pool: &PgPool,
    user_id: uuid::Uuid,
    raw_token: &str,
    config: &Config,
) -> Result<(), AppError> {
    let token_hash = sha256_hex(raw_token);
    let expires_at = Utc::now() + chrono::Duration::seconds(config.jwt_refresh_expiry_secs as i64);

    db::create_refresh_token(pool, user_id, &token_hash, expires_at).await?;

    Ok(())
}

use crate::models::Role;

trait RoleAsStr {
    fn as_str(&self) -> &'static str;
}

impl RoleAsStr for Role {
    fn as_str(&self) -> &'static str {
        match self {
            Role::User => "user",
            Role::Admin => "admin",
        }
    }
}
