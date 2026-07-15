//! Shared domain enums aligned with Postgres CHECKs / ENUM types.

use serde::{Deserialize, Serialize};

/// Row visibility (`public` / `org` / `private`) — horses, relationships, edges.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum Visibility {
    Public,
    #[default]
    Org,
    Private,
}

/// `public.profile_kind`
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProfileKind {
    Person,
    Business,
    Animal,
}

/// `public.profile_status`
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProfileStatus {
    Ghost,
    Claimed,
    Verified,
    Merged,
    Suspended,
}

/// `public.messages.role`
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MessageRole {
    User,
    Assistant,
    System,
    Tool,
}

/// `public.org_members.role`
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OrgRole {
    Owner,
    Admin,
    Member,
    Viewer,
}

impl OrgRole {
    /// Matches `public.is_org_writer` — owner / admin / member (not viewer).
    pub fn is_writer(self) -> bool {
        matches!(self, Self::Owner | Self::Admin | Self::Member)
    }
}

/// Horse sex CHECK in `public.horses`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HorseSex {
    Stallion,
    Mare,
    Gelding,
    Colt,
    Filly,
    Unknown,
}

/// `public.horse_relationships.relationship_type`
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RelationshipType {
    SiredBy,
    DamOf,
    SiblingOf,
    OwnedByHorseLink,
    Produced,
}

/// Chat model tier request value.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum ChatTier {
    #[default]
    Fast,
    Deep,
}

/// Which Ollama API key slot to use.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum ChatKeySlot {
    #[default]
    Primary,
    Secondary,
    #[serde(rename = "2")]
    SecondaryAlias,
}

impl ChatKeySlot {
    pub fn as_slot(self) -> crate::services::ApiKeySlot {
        match self {
            Self::Primary => crate::services::ApiKeySlot::Primary,
            Self::Secondary | Self::SecondaryAlias => crate::services::ApiKeySlot::Secondary,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writer_roles() {
        assert!(OrgRole::Owner.is_writer());
        assert!(OrgRole::Admin.is_writer());
        assert!(OrgRole::Member.is_writer());
        assert!(!OrgRole::Viewer.is_writer());
    }

    #[test]
    fn horse_sex_roundtrip() {
        let s = serde_json::to_string(&HorseSex::Gelding).unwrap();
        assert_eq!(s, "\"gelding\"");
        let back: HorseSex = serde_json::from_str(&s).unwrap();
        assert_eq!(back, HorseSex::Gelding);
    }
}
