//! Shared helpers — truncation and placeholder detection.

/// Character-safe truncate for error snippets (never panic on multibyte).
/// P0-5: never byte-slice at a fixed index — equine names use accents.
pub fn truncate_chars(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        s.to_owned()
    } else {
        format!("{}…", s.chars().take(max).collect::<String>())
    }
}

pub fn is_placeholder_key(key: &str) -> bool {
    matches!(
        key.trim(),
        "" | "anon-key-placeholder" | "your-anon-or-service-role-key" | "changeme"
    )
}

pub fn is_placeholder_jwt_secret(secret: &str) -> bool {
    matches!(
        secret.trim(),
        "" | "jwt-secret-placeholder" | "your-supabase-jwt-secret" | "changeme"
    )
}

pub fn is_placeholder_ollama_key(key: &str) -> bool {
    matches!(
        key.trim(),
        "" | "your-ollama-cloud-api-key"
            | "your-ollama-cloud-api-key-2"
            | "changeme"
            | "ollama-api-key-placeholder"
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn truncate_multibyte_at_split_index_no_panic() {
        // "Épona" — É is 2 bytes; bit-slicing at index 1 would panic.
        let s = "Épona Señorita";
        let out = truncate_chars(s, 1);
        assert_eq!(out, "É…");
        let mid = truncate_chars(s, 6);
        assert!(mid.ends_with('…'));
        assert!(!mid.contains("Señorita"));
    }
}
