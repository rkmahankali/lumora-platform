export const ADMIN_GROUP = 'admins';

/**
 * Reads Cognito's `cognito:groups` claim. API Gateway's JWT authorizer flattens array claims
 * into a string like "[admins editors]", so accept that as well as a real array.
 */
export function groupsFromClaim(claim: unknown): string[] {
  if (Array.isArray(claim)) return claim.map(String);
  if (typeof claim !== 'string') return [];
  return claim.replace(/^\[|\]$/g, '').split(/[\s,]+/).filter(Boolean);
}
