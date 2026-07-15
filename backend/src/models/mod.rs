//! Domain types aligned with the Supabase schema.

pub mod conversation;
pub mod enums;
pub mod horse;
pub mod profile;
pub mod relationship;

pub use conversation::{Conversation, Message};
pub use enums::{MessageRole, ProfileKind, ProfileStatus, Visibility};
pub use horse::Horse;
pub use profile::Profile;
pub use relationship::HorseRelationship;
