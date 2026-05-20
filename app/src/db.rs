use chrono::{DateTime, Utc};
use rust_decimal::Decimal;
use sqlx::{postgres::PgPoolOptions, PgPool};
use std::str::FromStr;
use uuid::Uuid;

use crate::{
    errors::AppError,
    models::{RefreshTokenRow, Role, TransactionQuery, TransactionRow, TxStatus, TxType, UserRow},
};

pub async fn create_pool(database_url: &str) -> anyhow::Result<PgPool> {
    let pool = PgPoolOptions::new()
        .max_connections(20)
        .min_connections(2)
        .acquire_timeout(std::time::Duration::from_secs(5))
        .connect(database_url)
        .await?;

    sqlx::query("SELECT 1").execute(&pool).await?;

    tracing::info!("database pool established");
    Ok(pool)
}

pub async fn user_count(pool: &PgPool) -> Result<i64, AppError> {
    let row = sqlx::query_scalar!("SELECT COUNT(*) FROM users")
        .fetch_one(pool)
        .await
        .map_err(AppError::Database)?;

    Ok(row.unwrap_or(0))
}

pub async fn create_user(
    pool: &PgPool,
    email: &str,
    password_hash: &str,
    role: Role,
) -> Result<UserRow, sqlx::Error> {
    sqlx::query_as!(
        UserRow,
        r#"INSERT INTO users (email, password_hash, role)
           VALUES ($1, $2, $3)
           RETURNING id, email, password_hash, role AS "role: Role", created_at, updated_at"#,
        email,
        password_hash,
        role as Role,
    )
    .fetch_one(pool)
    .await
}

pub async fn get_user_by_email(pool: &PgPool, email: &str) -> sqlx::Result<Option<UserRow>> {
    sqlx::query_as!(
        UserRow,
        r#"
        SELECT
            id,
            email,
            password_hash,
            role AS "role: _",
            created_at,
            updated_at
        FROM users
        WHERE email = $1
        "#,
        email,
    )
    .fetch_optional(pool)
    .await
}

pub async fn get_user_by_id(pool: &PgPool, id: Uuid) -> sqlx::Result<Option<UserRow>> {
    sqlx::query_as!(
        UserRow,
        r#"
        SELECT
            id,
            email,
            password_hash,
            role AS "role: _",
            created_at,
            updated_at
        FROM users
        WHERE id = $1
        "#,
        id,
    )
    .fetch_optional(pool)
    .await
}

pub async fn list_all_users(pool: &PgPool) -> sqlx::Result<Vec<UserRow>> {
    sqlx::query_as!(
        UserRow,
        r#"
        SELECT
            id,
            email,
            password_hash,
            role AS "role: _",
            created_at,
            updated_at
        FROM users
        ORDER BY created_at DESC
        "#,
    )
    .fetch_all(pool)
    .await
}

pub async fn create_refresh_token(
    pool: &PgPool,
    user_id: Uuid,
    token_hash: &str,
    expires_at: DateTime<Utc>,
) -> sqlx::Result<RefreshTokenRow> {
    sqlx::query_as!(
        RefreshTokenRow,
        r#"
        INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
        VALUES ($1, $2, $3)
        RETURNING id, user_id, token_hash, expires_at, revoked, created_at
        "#,
        user_id,
        token_hash,
        expires_at,
    )
    .fetch_one(pool)
    .await
}

pub async fn get_refresh_token_by_hash(
    pool: &PgPool,
    token_hash: &str,
) -> sqlx::Result<Option<RefreshTokenRow>> {
    sqlx::query_as!(
        RefreshTokenRow,
        r#"
        SELECT id, user_id, token_hash, expires_at, revoked, created_at
        FROM refresh_tokens
        WHERE token_hash = $1
        "#,
        token_hash,
    )
    .fetch_optional(pool)
    .await
}

pub async fn revoke_refresh_token(pool: &PgPool, id: Uuid) -> sqlx::Result<()> {
    sqlx::query!("UPDATE refresh_tokens SET revoked = TRUE WHERE id = $1", id,)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn revoke_all_user_tokens(pool: &PgPool, user_id: Uuid) -> sqlx::Result<u64> {
    let result = sqlx::query!(
        "UPDATE refresh_tokens SET revoked = TRUE WHERE user_id = $1 AND revoked = FALSE",
        user_id,
    )
    .execute(pool)
    .await?;
    Ok(result.rows_affected())
}

pub async fn purge_expired_tokens(pool: &PgPool, user_id: Uuid) -> sqlx::Result<()> {
    sqlx::query!(
        "DELETE FROM refresh_tokens WHERE user_id = $1 AND expires_at < NOW()",
        user_id,
    )
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn create_transaction(
    pool: &PgPool,
    user_id: Uuid,
    tx_type: &TxType,
    amount: &str,
    asset: &str,
    note: Option<&str>,
) -> Result<TransactionRow, CreateTxError> {
    let amount_dec =
        Decimal::from_str(amount).map_err(|_| CreateTxError::InvalidAmount(amount.to_string()))?;

    if amount_dec <= Decimal::ZERO {
        return Err(CreateTxError::InvalidAmount(
            "amount must be greater than zero".into(),
        ));
    }

    let row = sqlx::query_as!(
        TransactionRow,
        r#"
        INSERT INTO transactions (user_id, type, amount, asset, note)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING
            id,
            user_id,
            type AS "tx_type: _",
            amount,
            asset,
            status AS "status: _",
            note,
            created_at,
            updated_at
        "#,
        user_id,
        tx_type as &TxType,
        amount_dec,
        asset.to_uppercase(),
        note,
    )
    .fetch_one(pool)
    .await
    .map_err(CreateTxError::Db)?;

    Ok(row)
}

#[derive(Debug, thiserror::Error)]
pub enum CreateTxError {
    #[error("invalid amount: {0}")]
    InvalidAmount(String),
    #[error("database error: {0}")]
    Db(#[from] sqlx::Error),
}

pub async fn get_transaction_by_id(
    pool: &PgPool,
    id: Uuid,
) -> sqlx::Result<Option<TransactionRow>> {
    sqlx::query_as!(
        TransactionRow,
        r#"
        SELECT
            id,
            user_id,
            type AS "tx_type: _",
            amount,
            asset,
            status AS "status: _",
            note,
            created_at,
            updated_at
        FROM transactions
        WHERE id = $1
        "#,
        id,
    )
    .fetch_optional(pool)
    .await
}

pub async fn list_transactions(
    pool: &PgPool,
    user_id: Uuid,
    query: &TransactionQuery,
) -> sqlx::Result<(Vec<TransactionRow>, i64)> {
    let page = query.page.unwrap_or(1).max(1);
    let per_page = query.per_page.unwrap_or(20).clamp(1, 100);
    let offset = (page - 1) * per_page;

    let total: i64 = sqlx::query_scalar!(
        r#"
        SELECT COUNT(*) FROM transactions
        WHERE user_id = $1
          AND ($2::tx_status_enum IS NULL OR status = $2)
          AND ($3::tx_type_enum   IS NULL OR type   = $3)
        "#,
        user_id,
        query.status.as_ref() as Option<&TxStatus>,
        query.tx_type.as_ref() as Option<&TxType>,
    )
    .fetch_one(pool)
    .await?
    .unwrap_or(0);

    let rows = sqlx::query_as!(
        TransactionRow,
        r#"
        SELECT
            id,
            user_id,
            type       AS "tx_type: _",
            amount,
            asset,
            status     AS "status: _",
            note,
            created_at,
            updated_at
        FROM transactions
        WHERE user_id = $1
          AND ($2::tx_status_enum IS NULL OR status = $2)
          AND ($3::tx_type_enum   IS NULL OR type   = $3)
        ORDER BY created_at DESC
        LIMIT  $4
        OFFSET $5
        "#,
        user_id,
        query.status.as_ref() as Option<&TxStatus>,
        query.tx_type.as_ref() as Option<&TxType>,
        per_page,
        offset,
    )
    .fetch_all(pool)
    .await?;

    Ok((rows, total))
}

pub async fn list_all_transactions(
    pool: &PgPool,
    query: &TransactionQuery,
) -> sqlx::Result<(Vec<TransactionRow>, i64)> {
    let page = query.page.unwrap_or(1).max(1);
    let per_page = query.per_page.unwrap_or(20).clamp(1, 100);
    let offset = (page - 1) * per_page;

    let total: i64 = sqlx::query_scalar!(
        r#"
        SELECT COUNT(*) FROM transactions
        WHERE ($1::tx_status_enum IS NULL OR status = $1)
          AND ($2::tx_type_enum   IS NULL OR type   = $2)
        "#,
        query.status.as_ref() as Option<&TxStatus>,
        query.tx_type.as_ref() as Option<&TxType>,
    )
    .fetch_one(pool)
    .await?
    .unwrap_or(0);

    let rows = sqlx::query_as!(
        TransactionRow,
        r#"
        SELECT
            id,
            user_id,
            type   AS "tx_type: _",
            amount,
            asset,
            status AS "status: _",
            note,
            created_at,
            updated_at
        FROM transactions
        WHERE ($1::tx_status_enum IS NULL OR status = $1)
          AND ($2::tx_type_enum   IS NULL OR type   = $2)
        ORDER BY created_at DESC
        LIMIT  $3
        OFFSET $4
        "#,
        query.status.as_ref() as Option<&TxStatus>,
        query.tx_type.as_ref() as Option<&TxType>,
        per_page,
        offset,
    )
    .fetch_all(pool)
    .await?;

    Ok((rows, total))
}

pub async fn update_transaction_status(
    pool: &PgPool,
    id: Uuid,
    user_id: Option<Uuid>,
    status: &TxStatus,
) -> sqlx::Result<Option<TransactionRow>> {
    sqlx::query_as!(
        TransactionRow,
        r#"
        UPDATE transactions
        SET    status = $1
        WHERE  id      = $2
          AND  ($3::uuid IS NULL OR user_id = $3)
        RETURNING
            id,
            user_id,
            type   AS "tx_type: _",
            amount,
            asset,
            status AS "status: _",
            note,
            created_at,
            updated_at
        "#,
        status as &TxStatus,
        id,
        user_id,
    )
    .fetch_optional(pool)
    .await
}

pub async fn delete_transaction(pool: &PgPool, id: Uuid) -> sqlx::Result<bool> {
    let result = sqlx::query!("DELETE FROM transactions WHERE id = $1", id,)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}
