use anyhow::{Context, Result};
use std::env;

#[derive(Debug, Clone)]
pub struct Config {
    pub is_dev: bool,

    pub database_url: String,

    pub jwt_access_secret: String,
    pub jwt_refresh_secret: String,
    pub jwt_access_expiry_secs: u16,
    pub jwt_refresh_expiry_secs: u32,

    pub server_host: String,
    pub server_port: u16,
}

impl Config {
    pub fn from_env() -> Result<Self> {
        let cfg: Config = Self {
            is_dev: require("IS_DEV")?.to_lowercase() == "true",

            database_url: require("DATABASE_URL")?,

            jwt_access_secret: require("JWT_ACCESS_SECRET")?,
            jwt_refresh_secret: require("JWT_REFRESH_SECRET")?,
            jwt_access_expiry_secs: parse_u16("JWT_ACCESS_EXPIRY_SECS", 900)?,
            jwt_refresh_expiry_secs: parse_u32("JWT_REFRESH_EXPIRY_SECS", 604_800)?,

            server_host: env::var("SERVER_HOST").unwrap_or_else(|_| "0.0.0.0".into()),
            server_port: parse_u16("SERVER_PORT", 8080)?,
        };

        cfg.validate()?;
        Ok(cfg)
    }

    fn validate(&self) -> Result<()> {
        for (name, val) in [
            ("JWT_ACCESS_SECRET", &self.jwt_access_secret),
            ("JWT_REFRESH_SECRET", &self.jwt_refresh_secret),
        ] {
            if val.contains("replace") {
                anyhow::bail!(
                    "{name} is still the placeholder value. \
                     Run `make gen-secrets` and update your .env."
                );
            }

            if val.len() < 64 {
                anyhow::bail!(
                    "{name} is too short ({} chars). \
                     Use at least 64 hex characters (32 bytes).",
                    val.len()
                );
            }
        }

        if self.jwt_access_expiry_secs == 0 {
            anyhow::bail!("JWT_ACCESS_EXPIRY_SECS must be > 0");
        }
        if self.jwt_refresh_expiry_secs <= self.jwt_access_expiry_secs.into() {
            anyhow::bail!(
                "JWT_REFRESH_EXPIRY_SECS ({}) must be greater than \
                 JWT_ACCESS_EXPIRY_SECS ({})",
                self.jwt_refresh_expiry_secs,
                self.jwt_access_expiry_secs
            );
        }

        Ok(())
    }
}

fn require(key: &str) -> Result<String> {
    env::var(key).with_context(|| format!("missing required env var: {key}"))
}

fn parse_u32(key: &str, default: u32) -> Result<u32> {
    match env::var(key) {
        Ok(v) => v
            .parse::<u32>()
            .with_context(|| format!("{key} must be a positive integer, got: {v:?}")),
        Err(_) => Ok(default),
    }
}

fn parse_u16(key: &str, default: u16) -> Result<u16> {
    match env::var(key) {
        Ok(v) => v
            .parse::<u16>()
            .with_context(|| format!("{key} must be a valid port (1-65535), got: {v:?}")),
        Err(_) => Ok(default),
    }
}
