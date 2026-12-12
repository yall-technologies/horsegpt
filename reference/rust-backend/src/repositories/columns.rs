//! Named PostgREST `select=` column lists (never `*`) — P1-5 / database-rules §3.5.

pub const ORG_MEMBER_SELECT: &str = "org_id,user_id,role,created_at";

pub const ORG_SELECT: &str = "id,name,created_at";

pub const PROFILE_SELECT: &str = "id,kind,status,slug,display_name,owner_org_id,claimed_by,\
auth_user_id,vertical,facts,created_from,created_at,updated_at";

pub const HORSE_SELECT: &str = "id,org_id,profile_id,name,breed,sex,color,foal_date,\
registration_number,registration_body,discipline,main_role,notes,current_location,\
visibility,facts,created_at,updated_at";

pub const CONVERSATION_SELECT: &str =
    "id,org_id,user_id,profile_scope_id,title,created_at,updated_at";

pub const MESSAGE_SELECT: &str =
    "id,org_id,conversation_id,role,content,citations,token_usage,created_at";
