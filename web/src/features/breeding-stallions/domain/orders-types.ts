export type OrderState = "asked" | "accepted" | "shipped" | "arrived" | "declined" | "cancelled";
export type SemenOrder = {
  id: string; breeding_id: string; side: "mare" | "stallion"; stallion_animal_id: string; stallion_name: string | null; mare_name: string | null; kind: "fresh_cooled" | "frozen"; doses: number; needed_on: string;
  ship_name: string; ship_address: string; ship_phone: string | null; note: string | null; state: OrderState; answer: string | null; courier: string | null; tracking: string | null; shipped_on: string | null; arrived_on: string | null;
  container_due_on: string | null; container_back_on: string | null; asker: string | null; created_at: string; stock: number | null; note_ok: boolean;
};
