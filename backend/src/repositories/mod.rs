//! Data-access layer — PostgREST over HTTPS with caller JWT (RLS-safe).

mod horse;
mod profile;
mod rest;

pub use horse::{HorseRepository, NewHorse};
pub use profile::{NewProfile, ProfileRepository};
pub use rest::RestClient;
