/**
 * REQ-143 (AC14): the name an audit log entry records for the acting staff
 * member. An email is optional for staff accounts, so the identity falls back
 * to the display name, then the phone number, then the user id. It is never
 * empty, so an audit write cannot fail for want of an email.
 */
export interface AuditIdentitySource {
  email?: string | null;
  name?: string | null;
  phone?: string | null;
  userId?: string | null;
}

const clean = (value?: string | null): string => (value ?? '').trim();

export function auditIdentity(source: AuditIdentitySource): string {
  return (
    clean(source.email) ||
    clean(source.name) ||
    clean(source.phone) ||
    (clean(source.userId) ? `user:${clean(source.userId)}` : 'unknown')
  );
}
