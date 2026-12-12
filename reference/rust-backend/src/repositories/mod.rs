//! Data-access layer — PostgREST over HTTPS with caller JWT (RLS-safe).

mod columns;
mod conversation;
mod horse;
mod org;
mod profile;
mod rest;

pub use columns::{
    CONVERSATION_SELECT, HORSE_SELECT, MESSAGE_SELECT, ORG_MEMBER_SELECT, ORG_SELECT,
    PROFILE_SELECT,
};
pub use conversation::{ConversationRepository, NewConversation, NewMessage};
pub use horse::{HorseRepository, NewHorse};
pub use org::{Org, OrgMembership, OrgRepository};
pub use profile::{NewProfile, ProfileRepository};
pub use rest::RestClient;
