/** One email per alert: trying the same alert again is safe, and a new alert on the same ride (a later due_at) is a new email. */
export const reminderKey = (id: string, dueAt: string) => `reminder-${id}-${dueAt}`;
