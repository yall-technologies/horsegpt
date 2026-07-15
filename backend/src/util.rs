//! Shared helpers — truncation, pagination, placeholders.

use crate::error::AppError;
use serde::Deserialize;

pub const DEFAULT_PAGE_LIMIT: u32 = 50;
pub const MAX_PAGE_LIMIT: u32 = 100;

#[derive(Debug, Clone, Copy, Deserialize)]
pub struct PageParams {
    #[serde(default = "default_limit")]
    pub limit: u32,
    #[serde(default)]
    pub offset: u32,
}

fn default_limit() -> u32 {
    DEFAULT_PAGE_LIMIT
}

impl Default for PageParams {
    fn default() -> Self {
        Self {
            limit: DEFAULT_PAGE_LIMIT,
            offset: 0,
        }
    }
}

impl PageParams {
    /// Reject zero; reject over-cap (do not silently clamp — P1-5 acceptance).
    pub fn validated(self) -> Result<Self, AppError> {
        if self.limit == 0 {
            return Err(AppError::BadRequest("limit must be >= 1".into()));
        }
        if self.limit > MAX_PAGE_LIMIT {
            return Err(AppError::BadRequest(format!(
                "limit must be <= {MAX_PAGE_LIMIT}"
            )));
        }
        Ok(self)
    }

    pub fn limit_str(self) -> String {
        self.limit.to_string()
    }

    pub fn offset_str(self) -> String {
        self.offset.to_string()
    }
}

/// Character-safe truncate for error snippets (never panic on multibyte).
/// P0-5: never byte-slice at a fixed index — equine names use accents.
pub fn truncate_chars(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        s.to_owned()
    } else {
        format!("{}…", s.chars().take(max).collect::<String>())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn truncate_multibyte_at_split_index_no_panic() {
        let s = "Épona Señorita";
        let out = truncate_chars(s, 1);
        assert_eq!(out, "É…");
        let mid = truncate_chars(s, 6);
        assert!(mid.ends_with('…'));
        assert!(!mid.contains("Señorita"));
    }

    #[test]
    fn page_rejects_over_cap() {
        assert!(PageParams {
            limit: 0,
            offset: 0
        }
        .validated()
        .is_err());
        assert!(PageParams {
            limit: 101,
            offset: 0
        }
        .validated()
        .is_err());
        assert!(PageParams {
            limit: 50,
            offset: 0
        }
        .validated()
        .is_ok());
    }
}
