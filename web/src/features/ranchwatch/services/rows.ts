// The columns each RanchWatch screen reads. The database's access rules decide which rows come back.
export type Device = {
  id: string; owner_id: string; farm_id: string | null; parcel_id: string | null; camera_id: string | null; kind: string; name: string; unit: string | null; low_at: number | null; high_at: number | null;
  quiet_hours: number | null; state_wanted: string | null; holds: number | null; supplier: string | null; supplier_phone: string | null; lat: number | null; lng: number | null; notes: string | null;
  last_value: number | null; last_state: string | null; last_at: string | null; key_made_at: string | null; status: string;
};
export type Reading = { id: string; value: number | null; state: string | null; read_at: string; came_from: string; note: string | null };
export type Alert = {
  id: string; owner_id: string; farm_id: string | null; device_id: string | null; kind: string; title: string; status: string; created_at: string;
  assigned_to: string | null; handled_at: string | null; handled_by: string | null; handled_note: string | null;
};
export type Named = { id: string; name: string };
export const COLS = {
  device: "id,owner_id,farm_id,parcel_id,camera_id,kind,name,unit,low_at,high_at,quiet_hours,state_wanted,holds,supplier,supplier_phone,lat,lng,notes,last_value,last_state,last_at,key_made_at,status",
  reading: "id,value,state,read_at,came_from,note",
  alert: "id,owner_id,farm_id,device_id,kind,title,status,created_at,assigned_to,handled_at,handled_by,handled_note",
} as const;
