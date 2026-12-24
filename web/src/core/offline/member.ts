// Whose phone this is right now, so something saved without signal is only ever sent by the member who saved it.
let current: string | null = null;

export const setOfflineMember = (id: string) => { current = id; };
export const getOfflineMember = () => current;
