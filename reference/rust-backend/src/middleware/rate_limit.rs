//! Per-user rate limiting for expensive routes (P0-4 / Epic 0 §10).
//!
//! ADR (horizontal scale): this limiter is **per-process**. A second instance doubles the
//! effective allowance. Acceptable at n=1. Before horizontal scaling, replace with a
//! Redis-backed store (or equivalent shared limiter). Do not add more app replicas until then.

use crate::error::AppError;
use crate::middleware::AuthUser;
use axum::extract::{Request, State};
use axum::middleware::Next;
use axum::response::Response;
use governor::{clock::DefaultClock, state::keyed::DefaultKeyedStateStore, Quota, RateLimiter};
use std::num::NonZeroU32;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use uuid::Uuid;

/// ~20 chat requests per user per minute (keyed in-process).
const CHAT_PER_MINUTE: u32 = 20;
/// How often to evict idle keyed entries (`retain_recent`).
const EVICTION_INTERVAL_SECS: u64 = 60;

type KeyedLimiter = RateLimiter<Uuid, DefaultKeyedStateStore<Uuid>, DefaultClock>;

#[derive(Clone)]
pub struct ChatRateLimit {
    limiter: Arc<KeyedLimiter>,
    last_sweep_secs: Arc<AtomicU64>,
}

impl ChatRateLimit {
    pub fn new() -> Self {
        // Literal NonZero — fail-fast at construction if the constant is ever zeroed by mistake.
        let per_min = NonZeroU32::new(CHAT_PER_MINUTE).unwrap_or(NonZeroU32::MIN);
        let quota = Quota::per_minute(per_min);
        Self {
            limiter: Arc::new(RateLimiter::keyed(quota)),
            last_sweep_secs: Arc::new(AtomicU64::new(unix_secs())),
        }
    }

    pub fn check(&self, user_id: Uuid) -> Result<(), AppError> {
        self.maybe_evict();
        self.limiter
            .check_key(&user_id)
            .map_err(|_| AppError::RateLimited)
    }

    fn maybe_evict(&self) {
        let now = unix_secs();
        let last = self.last_sweep_secs.load(Ordering::Relaxed);
        if now.saturating_sub(last) < EVICTION_INTERVAL_SECS {
            return;
        }
        if self
            .last_sweep_secs
            .compare_exchange(last, now, Ordering::Relaxed, Ordering::Relaxed)
            .is_ok()
        {
            self.limiter.retain_recent();
        }
    }
}

impl Default for ChatRateLimit {
    fn default() -> Self {
        Self::new()
    }
}

fn unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or(Duration::ZERO)
        .as_secs()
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
