export function getAllowedDomain() {
  return (
    process.env.NEXT_PUBLIC_ALLOWED_EMAIL_DOMAIN?.toLowerCase().trim() ??
    "@gmail.com"
  );
}

export function isAllowedEmail(email: string) {
  const domain = getAllowedDomain();
  if (!domain) {
    return true;
  }
  return email.toLowerCase().trim().endsWith(domain);
}
