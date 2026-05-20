use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::IntoResponse,
    routing::{get, patch, post},
    Json, Router,
};
use sqlx::PgPool;
use uuid::Uuid;
use validator::Validate;

use crate::{
    db,
    errors::AppError,
    middleware::AuthUser,
    models::{
        CreateTransactionRequest, PaginatedResponse, TransactionQuery, TransactionResponse,
        TxStatus, UpdateTransactionRequest,
    },
    AppState,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", post(create_transaction))
        .route("/", get(list_my_transactions))
        .route("/:id", get(get_transaction))
        .route("/:id", patch(update_my_transaction))
}

async fn create_transaction(
    State(pool): State<PgPool>,
    auth: AuthUser,
    Json(body): Json<CreateTransactionRequest>,
) -> Result<impl IntoResponse, AppError> {
    body.validate()?;

    let row = db::create_transaction(
        &pool,
        auth.user_id,
        &body.tx_type,
        &body.amount,
        &body.asset,
        body.note.as_deref(),
    )
    .await?;

    tracing::info!(
        user_id  = %auth.user_id,
        tx_id    = %row.id,
        tx_type  = ?row.tx_type,
        asset    = %row.asset,
        "transaction created"
    );

    Ok((StatusCode::CREATED, Json(TransactionResponse::from(row))))
}

async fn list_my_transactions(
    State(pool): State<PgPool>,
    auth: AuthUser,
    Query(query): Query<TransactionQuery>,
) -> Result<Json<PaginatedResponse<TransactionResponse>>, AppError> {
    let page = query.page.unwrap_or(1).max(1);
    let per_page = query.per_page.unwrap_or(20).clamp(1, 100);

    let (rows, total) = db::list_transactions(&pool, auth.user_id, &query).await?;

    Ok(Json(PaginatedResponse {
        data: rows.into_iter().map(TransactionResponse::from).collect(),
        total,
        page,
        per_page,
    }))
}

async fn get_transaction(
    State(pool): State<PgPool>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> Result<Json<TransactionResponse>, AppError> {
    let row = db::get_transaction_by_id(&pool, id)
        .await?
        .ok_or(AppError::NotFound)?;

    if row.user_id != auth.user_id {
        return Err(AppError::NotFound);
    }

    Ok(Json(TransactionResponse::from(row)))
}

async fn update_my_transaction(
    State(pool): State<PgPool>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(body): Json<UpdateTransactionRequest>,
) -> Result<Json<TransactionResponse>, AppError> {
    if body.status != TxStatus::Cancelled {
        return Err(AppError::Forbidden);
    }

    let existing = db::get_transaction_by_id(&pool, id)
        .await?
        .ok_or(AppError::NotFound)?;

    if existing.user_id != auth.user_id {
        return Err(AppError::NotFound);
    }

    if existing.status != TxStatus::Pending {
        return Err(AppError::Unprocessable(
            "only pending transactions can be cancelled".into(),
        ));
    }

    let row = db::update_transaction_status(&pool, id, Some(auth.user_id), &TxStatus::Cancelled)
        .await?
        .ok_or(AppError::NotFound)?;

    Ok(Json(TransactionResponse::from(row)))
}
