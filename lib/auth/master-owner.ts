/**
 * Server-only owner identity. Compare this to the Auth JWT email from
 * `auth.getUser()`, never to `profiles.email` (that column is user-writable).
 * Do not import this module from client components.
 */
export const MASTER_OWNER_EMAIL = "toryg54@gmail.com";

export function isMasterOwnerEmail(email: string | null | undefined) {
  return (email ?? "").trim().toLowerCase() === MASTER_OWNER_EMAIL;
}
