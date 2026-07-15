//! Domain types aligned with the Supabase schema.

pub mod conversation;
pub mod horse;
pub mod profile;
pub mod relationship;

pub use conversation::{Conversation, Message};
pub use horse::Horse;
pub use profile::Profile;
pub use relationship::HorseRelationship;
