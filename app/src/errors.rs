use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;
use validator::ValidationErrors;

use crate::db::CreateTxError;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("validation error")]
    Validation(#[from] ValidationErrors),

    #[error("bad request: {0}")]
    BadRequest(String),

    #[error("invalid credentials")]
    InvalidCredentials,

    #[error("forbidden")]
    Forbidden,

    #[error("not found")]
    NotFound,

    #[error("conflict: {0}")]
    Conflict(String),

    #[error("unprocessable: {0}")]
    Unprocessable(String),

    #[error("database error: {0}")]
    Database(#[from] sqlx::Error),

    #[error("internal error: {0}")]
    Internal(#[from] anyhow::Error),
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        match &self {
            AppError::Database(e) => tracing::error!(err = %e, "database error"),
            AppError::Internal(e) => tracing::error!(err = %e, "internal error"),
            other => tracing::debug!(err = %other, "request error"),
        }

        let (status, code, message, details) = match self {
            AppError::Validation(errs) => (
                StatusCode::BAD_REQUEST,
                "VALIDATION_ERROR",
                "Request validation failed".to_string(),
                Some(flatten_validation_errors(&errs)),
            ),

            AppError::BadRequest(msg) => (StatusCode::BAD_REQUEST, "BAD_REQUEST", msg, None),

            AppError::InvalidCredentials => (
                StatusCode::UNAUTHORIZED,
                "INVALID_CREDENTIALS",
                "Email or password is incorrect".to_string(),
                None,
            ),

            AppError::Forbidden => (
                StatusCode::FORBIDDEN,
                "FORBIDDEN",
                "You do not have permission to perform this action".to_string(),
                None,
            ),

            AppError::NotFound => (
                StatusCode::NOT_FOUND,
                "NOT_FOUND",
                "The requested resource was not found".to_string(),
                None,
            ),

            AppError::Conflict(msg) => (StatusCode::CONFLICT, "CONFLICT", msg, None),

            AppError::Unprocessable(msg) => {
                (StatusCode::UNPROCESSABLE_ENTITY, "UNPROCESSABLE", msg, None)
            }

            AppError::Database(_) | AppError::Internal(_) => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "INTERNAL_ERROR",
                "An unexpected error occurred".to_string(),
                None,
            ),
        };

        let mut body = json!({
            "error": {
                "code":    code,
                "message": message,
            }
        });

        if let Some(d) = details {
            body["error"]["details"] = d;
        }

        (status, Json(body)).into_response()
    }
}

impl From<CreateTxError> for AppError {
    fn from(e: CreateTxError) -> Self {
        match e {
            CreateTxError::InvalidAmount(msg) => AppError::Unprocessable(msg),
            CreateTxError::Db(e) => AppError::Database(e),
        }
    }
}

pub fn map_db_error(e: sqlx::Error, conflict_msg: &str) -> AppError {
    if let sqlx::Error::Database(ref db_err) = e {
        if db_err.code().as_deref() == Some("23505") {
            return AppError::Conflict(conflict_msg.to_string());
        }
    }
    AppError::Database(e)
}

fn flatten_validation_errors(errs: &ValidationErrors) -> serde_json::Value {
    let mut map = serde_json::Map::new();

    for (field, field_errors) in errs.field_errors() {
        let messages: Vec<String> = field_errors
            .iter()
            .map(|e| {
                e.message
                    .as_ref()
                    .map(|m| m.to_string())
                    .unwrap_or_else(|| e.code.to_string())
            })
            .collect();
        map.insert(field.to_string(), json!(messages));
    }

    serde_json::Value::Object(map)
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::to_bytes;

    async fn body_json(res: Response) -> serde_json::Value {
        let bytes = to_bytes(res.into_body(), usize::MAX).await.unwrap();
        serde_json::from_slice(&bytes).unwrap()
    }

    #[tokio::test]
    async fn not_found_returns_404() {
        let res = AppError::NotFound.into_response();
        assert_eq!(res.status(), StatusCode::NOT_FOUND);
        let json = body_json(res).await;
        assert_eq!(json["error"]["code"], "NOT_FOUND");
    }

    #[tokio::test]
    async fn invalid_credentials_is_vague() {
        let res = AppError::InvalidCredentials.into_response();
        assert_eq!(res.status(), StatusCode::UNAUTHORIZED);
        let json = body_json(res).await;

        let msg = json["error"]["message"].as_str().unwrap();
        assert!(msg.contains("Email or password"), "got: {msg}");
    }

    #[tokio::test]
    async fn internal_error_hides_details() {
        let res = AppError::Internal(anyhow::anyhow!("secret db host")).into_response();
        assert_eq!(res.status(), StatusCode::INTERNAL_SERVER_ERROR);
        let json = body_json(res).await;
        let msg = json["error"]["message"].as_str().unwrap();

        assert!(!msg.contains("secret"), "internal detail leaked: {msg}");
    }

    #[tokio::test]
    async fn conflict_returns_409() {
        let res = AppError::Conflict("email already registered".into()).into_response();
        assert_eq!(res.status(), StatusCode::CONFLICT);
        let json = body_json(res).await;
        assert_eq!(json["error"]["code"], "CONFLICT");
    }
}
