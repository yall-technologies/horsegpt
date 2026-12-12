//! Thin binary entry — load config, init tracing, build client, serve.

use horsegpt_api::{config::Config, db, routes, AppState};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // Single ownership of dotenv load (Config::from_env does not call dotenvy).
    let _ = dotenvy::dotenv();

    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| {
                // Sensible default when RUST_LOG is unset.
                "horsegpt_api=debug,tower_http=info,info".into()
            }),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let config = Config::from_env()?;
    let bind_addr = config.bind_addr.clone();

    let (ollama_primary, ollama_secondary) = config.ollama_key_status();
    tracing::info!(
        env = config.env.as_str(),
        bind = %bind_addr,
        supabase_configured = config.supabase_configured(),
        ollama_configured = config.ollama_configured(),
        ollama_primary_key_set = ollama_primary,
        ollama_secondary_key_set = ollama_secondary,
        "HorseGPT API starting"
    );

    let db = db::create_client(&config)?;
    let state = AppState::new(config, db)?;
    let app = routes::build_router(state).map_err(|e| anyhow::anyhow!("router: {e}"))?;

    let listener = tokio::net::TcpListener::bind(&bind_addr).await?;
    tracing::info!(%bind_addr, "listening");
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;
    Ok(())
}

async fn shutdown_signal() {
    let ctrl_c = async {
        tokio::signal::ctrl_c()
            .await
            .expect("failed to install Ctrl+C handler");
    };

    #[cfg(unix)]
    let terminate = async {
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("failed to install SIGTERM handler")
            .recv()
            .await;
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }

    tracing::info!("shutdown signal received");
}
