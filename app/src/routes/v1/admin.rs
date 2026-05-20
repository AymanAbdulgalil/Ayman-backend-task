use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::IntoResponse,
    routing::{delete, get, patch},
    Json, Router,
};
use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    db,
    errors::AppError,
    middleware::AdminUser,
    models::{
        PaginatedResponse, TransactionQuery, TransactionResponse, UpdateTransactionRequest,
        UserPublic,
    },
    AppState,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/transactions", get(admin_list_all))
        .route("/users", get(admin_list_users))
        .route("/transactions/:id", patch(admin_update_transaction))
        .route("/transactions/:id", delete(admin_delete_transaction))
}

async fn admin_list_all(
    State(pool): State<PgPool>,
    auth: AdminUser,
    Query(query): Query<TransactionQuery>,
) -> Result<Json<PaginatedResponse<TransactionResponse>>, AppError> {
    let page = query.page.unwrap_or(1).max(1);
    let per_page = query.per_page.unwrap_or(20).clamp(1, 100);

    let (rows, total) = db::list_all_transactions(&pool, &query).await?;

    tracing::debug!(admin_id = %auth.0.user_id, total, "admin listed all transactions");

    Ok(Json(PaginatedResponse {
        data: rows.into_iter().map(TransactionResponse::from).collect(),
        total,
        page,
        per_page,
    }))
}

async fn admin_list_users(
    State(pool): State<PgPool>,
    auth: AdminUser,
    Query(query): Query<TransactionQuery>,
) -> Result<Json<PaginatedResponse<UserPublic>>, AppError> {
    let page = query.page.unwrap_or(1).max(1);
    let per_page = query.per_page.unwrap_or(20).clamp(1, 100);

    let rows = db::list_all_users(&pool).await?;
    let total = rows.len() as i64;
    let offset = ((page - 1) * per_page) as usize;
    let paginated_rows = rows
        .into_iter()
        .skip(offset)
        .take(per_page as usize)
        .map(UserPublic::from)
        .collect::<Vec<UserPublic>>();

    tracing::debug!(admin_id = %auth.0.user_id, "admin listed all users");

    Ok(Json(PaginatedResponse {
        data: paginated_rows,
        total,
        page,
        per_page,
    }))
}

async fn admin_update_transaction(
    State(pool): State<PgPool>,
    auth: AdminUser,
    Path(id): Path<Uuid>,
    Json(body): Json<UpdateTransactionRequest>,
) -> Result<Json<TransactionResponse>, AppError> {
    let row = db::update_transaction_status(&pool, id, None, &body.status)
        .await?
        .ok_or(AppError::NotFound)?;

    tracing::info!(
        admin_id = %auth.0.user_id,
        tx_id    = %id,
        status   = ?body.status,
        "admin updated transaction status"
    );

    Ok(Json(TransactionResponse::from(row)))
}

async fn admin_delete_transaction(
    State(pool): State<PgPool>,
    auth: AdminUser,
    Path(id): Path<Uuid>,
) -> Result<impl IntoResponse, AppError> {
    let deleted = db::delete_transaction(&pool, id).await?;

    if !deleted {
        return Err(AppError::NotFound);
    }

    tracing::warn!(
        admin_id = %auth.0.user_id,
        tx_id    = %id,
        "admin deleted transaction"
    );

    Ok(StatusCode::NO_CONTENT)
}
