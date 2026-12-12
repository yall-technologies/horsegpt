//! Pure + async org membership authorization (never trust client `org_id` alone).

use crate::error::AppError;
use crate::repositories::{OrgMembership, OrgRepository};
use uuid::Uuid;

/// Fail closed if the membership list does not include `org_id`.
pub fn require_org_member(
    memberships: &[OrgMembership],
    org_id: Uuid,
) -> Result<&OrgMembership, AppError> {
    memberships
        .iter()
        .find(|m| m.org_id == org_id)
        .ok_or(AppError::Forbidden)
}

/// Fail closed unless the user is an org writer for `org_id`.
pub fn require_org_writer(
    memberships: &[OrgMembership],
    org_id: Uuid,
) -> Result<&OrgMembership, AppError> {
    let m = require_org_member(memberships, org_id)?;
    if !m.role.is_writer() {
        return Err(AppError::Forbidden);
    }
    Ok(m)
}

pub async fn ensure_member(
    orgs: &OrgRepository,
    access_token: &str,
    user_id: Uuid,
    org_id: Uuid,
) -> Result<OrgMembership, AppError> {
    orgs.membership_for_org(access_token, user_id, org_id)
        .await?
        .ok_or(AppError::Forbidden)
}

pub async fn ensure_writer(
    orgs: &OrgRepository,
    access_token: &str,
    user_id: Uuid,
    org_id: Uuid,
) -> Result<OrgMembership, AppError> {
    let m = ensure_member(orgs, access_token, user_id, org_id).await?;
    if !m.role.is_writer() {
        return Err(AppError::Forbidden);
    }
    Ok(m)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::OrgRole;
    use chrono::Utc;

    fn member(org: Uuid, role: OrgRole) -> OrgMembership {
        OrgMembership {
            org_id: org,
            user_id: Uuid::new_v4(),
            role,
            created_at: Some(Utc::now()),
        }
    }

    #[test]
    fn rejects_mismatched_org() {
        let a = Uuid::new_v4();
        let b = Uuid::new_v4();
        let list = vec![member(a, OrgRole::Member)];
        assert!(matches!(
            require_org_member(&list, b),
            Err(AppError::Forbidden)
        ));
        assert!(require_org_member(&list, a).is_ok());
    }

    #[test]
    fn viewer_cannot_write() {
        let org = Uuid::new_v4();
        let list = vec![member(org, OrgRole::Viewer)];
        assert!(matches!(
            require_org_writer(&list, org),
            Err(AppError::Forbidden)
        ));
    }

    #[test]
    fn writer_roles_pass() {
        let org = Uuid::new_v4();
        for role in [OrgRole::Owner, OrgRole::Admin, OrgRole::Member] {
            let list = vec![member(org, role)];
            assert!(require_org_writer(&list, org).is_ok());
        }
    }
}
