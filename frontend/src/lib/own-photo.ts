/**
 * The signed-in member's photo, for the header. The account itself has none, so
 * it is noted whenever their own profile is read or saved, which also keeps the
 * header right after they change it. Kept in memory for this tab only.
 */
type OwnPhoto = { glowId: string; accessUrl: string | null };

const OWN_PROFILE = /^\/api\/v1\/(?:clients|professionals)\/me$/;
let photo: OwnPhoto | undefined;
const listeners = new Set<() => void>();

function set(next: OwnPhoto | undefined) {
  if (photo?.glowId === next?.glowId && photo?.accessUrl === next?.accessUrl)
    return;
  photo = next;
  for (const listener of listeners) listener();
}

/** Called with every API answer; only a member's own profile counts. */
export function noteOwnPhoto(path: string, body: unknown) {
  // Never on the server, where memory is shared between visitors.
  if (typeof window === "undefined" || !OWN_PROFILE.test(path)) return;
  const profile = (
    body as {
      data?: { glowId?: string; avatar?: { accessUrl: string } | null };
    }
  ).data;
  if (profile?.glowId)
    set({
      glowId: profile.glowId,
      accessUrl: profile.avatar?.accessUrl ?? null,
    });
}

export const forgetOwnPhoto = () => set(undefined);

export const ownPhoto = () => photo;

export function onOwnPhoto(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
