// Per-app email aliasing so the same real email can have independent accounts
// across Online Hub, Rider, and Entry/Owner panels.
//
// We use plus-addressing on the local-part: foo@bar.com -> foo+rider@bar.com.
// Most email providers ignore the +tag for delivery, so password-reset emails
// still reach the real inbox.
//
// The user only ever sees / types their real email; the alias is applied
// transparently right before calling Supabase auth.

export type AppNamespace = 'online' | 'rider' | 'entry';

const ALIAS_RE = /\+(online|rider|entry)$/i;

/** Normalize and apply the per-app alias to an email. Idempotent. */
export function toAuthEmail(email: string, app: AppNamespace): string {
  const clean = (email || '').trim().toLowerCase();
  const at = clean.lastIndexOf('@');
  if (at < 0) return clean;
  const local = clean.slice(0, at).replace(ALIAS_RE, '');
  const domain = clean.slice(at + 1);
  return `${local}+${app}@${domain}`;
}

/** Strip any per-app alias back to the display email. */
export function fromAuthEmail(authEmail: string | null | undefined): string {
  if (!authEmail) return '';
  const clean = authEmail.trim();
  const at = clean.lastIndexOf('@');
  if (at < 0) return clean;
  const local = clean.slice(0, at).replace(ALIAS_RE, '');
  return `${local}@${clean.slice(at + 1)}`;
}

/** True if the email already carries one of our app aliases. */
export function isAliased(email: string): boolean {
  const at = email.lastIndexOf('@');
  if (at < 0) return false;
  return ALIAS_RE.test(email.slice(0, at));
}
