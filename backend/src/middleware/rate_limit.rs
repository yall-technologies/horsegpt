//! Per-user rate limiting for expensive routes (P0-4).

use crate::error::AppError;
use crate::middleware::AuthUser;
use axum::extract::{Request, State};
use axum::middleware::Next;
use axum::response::Response;
use governor::{
    clock::DefaultClock,
    state::{InMemoryState, NotKeyed},
    Quota, RateLimiter,
};
use std::collections::HashMap;
use std::num::NonZeroU32;
use std::sync::{Arc, Mutex};
use uuid::Uuid;

/// ~20 chat requests per user per minute (keyed in-process).
const CHAT_PER_MINUTE: u32 = 20;

type UserLimiter = RateLimiter<NotKeyed, InMemoryState, DefaultClock>;

#[derive(Clone)]
pub struct ChatRateLimit {
    limiters: Arc<Mutex<HashMap<Uuid, Arc<UserLimiter>>>>,
}

impl ChatRateLimit {
    pub fn new() -> Self {
        Self {
            limiters: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    fn limiter_for(&self, user_id: Uuid) -> Arc<UserLimiter> {
        let mut map = self.limiters.lock().expect("chat rate limit mutex");
        map.entry(user_id)
            .or_insert_with(|| {
                let quota = Quota::per_minute(NonZeroU32::new(CHAT_PER_MINUTE).expect("nonzero"));
                Arc::new(RateLimiter::direct(quota))
            })
            .clone()
    }

    pub fn check(&self, user_id: Uuid) -> Result<(), AppError> {
        self.limiter_for(user_id)
            .check()
            .map_err(|_| AppError::RateLimited)
    }
}

impl Default for ChatRateLimit {
    fn default() -> Self {
        Self::new()
    }
}

/// Axum middleware: AuthUser must already be present (inner of auth layer).
pub async fn enforce_chat_rate_limit(
    State(limit): State<ChatRateLimit>,
    req: Request,
    next: Next,
) -> Result<Response, AppError> {
    let user = req
        .extensions()
        .get::<AuthUser>()
        .ok_or(AppError::Unauthorized)?;
    limit.check(user.user_id)?;
    Ok(next.run(req).await)
}
