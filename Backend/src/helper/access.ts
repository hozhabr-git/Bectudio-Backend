export const BRAND_OWNER_ROLE = 'brand_owner';
export const BRAND_MEMBER_ROLE = 'brand_member';

export function isSuperAdminEmail(email: string, configured: string | undefined) {
  const expected = configured?.trim().toLowerCase() ?? '';
  return expected.length > 0 && email.trim().toLowerCase() === expected;
}

export function isBrandOwnerRole(role: string | null | undefined) {
  return role === BRAND_OWNER_ROLE || role === 'OWNER';
}
