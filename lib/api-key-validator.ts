import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getIronSession } from 'iron-session';
import {
  sessionOptions,
  SessionData,
  getPrimaryRole,
  getRoles,
} from '@/lib/session';
import { ApiKeyService } from '@/services/api-key-service';
import { ApiKeyScope } from '@/interfaces/api-key.interface';
import {
  API_KEY_ROLE_SCOPES,
  SESSION_ONLY_ROLE_SCOPES,
} from '@/constants/api-key-scopes';

export interface AuthResult {
  authenticated: boolean;
  source: 'session' | 'api-key' | 'none';
  userId?: string;
  role?: string;
  scopes?: ApiKeyScope[];
}

/**
 * Extract raw API key from request headers.
 * Supports: x-api-key header or Authorization: Bearer wawa_... header.
 */
function extractApiKey(request: NextRequest): string | null {
  const xApiKey = request.headers.get('x-api-key');
  if (xApiKey) return xApiKey;

  const authHeader = request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer wawa_')) {
    return authHeader.slice('Bearer '.length);
  }

  return null;
}

/**
 * REQ-136 (#1022) — the scopes a signed-in session holds, from its role.
 * Fails closed: an unknown or missing role holds none. A manager holds the
 * session-only manager scopes (#976 review).
 */
export function scopesForSessionRole(role: string | undefined): ApiKeyScope[] {
  if (!role) return [];
  if (Object.prototype.hasOwnProperty.call(API_KEY_ROLE_SCOPES, role)) {
    return API_KEY_ROLE_SCOPES[role as keyof typeof API_KEY_ROLE_SCOPES];
  }
  if (Object.prototype.hasOwnProperty.call(SESSION_ONLY_ROLE_SCOPES, role)) {
    return SESSION_ONLY_ROLE_SCOPES[role];
  }
  return [];
}

/**
 * #976 review — a session with several roles (csr and manager, say) holds
 * the union of its roles' scopes, not only those of its highest role.
 */
export function scopesForSessionRoles(roles: readonly string[]): ApiKeyScope[] {
  const all = new Set<ApiKeyScope>();
  for (const role of roles) {
    for (const scope of scopesForSessionRole(role)) all.add(scope);
  }
  return [...all];
}

/**
 * Authenticate a request via session OR API key.
 * Use in route handlers that should accept both auth methods.
 *
 * @param request - The incoming NextRequest
 * @param requiredScopes - scopes required: checked against the key's scopes, or against the session role's scopes
 */
export async function authenticateRequest(
  request: NextRequest,
  requiredScopes?: ApiKeyScope[]
): Promise<AuthResult> {
  // Try API key first (stateless, preferred for external clients)
  const rawKey = extractApiKey(request);

  if (rawKey) {
    const { valid, scopes, apiKey } = await ApiKeyService.validateKey(rawKey);

    if (!valid || !scopes) {
      return { authenticated: false, source: 'none' };
    }

    // Check required scopes
    if (requiredScopes?.length) {
      const hasAllScopes = requiredScopes.every((s) => scopes.includes(s));
      if (!hasAllScopes) {
        return { authenticated: false, source: 'none' };
      }
    }

    return {
      authenticated: true,
      source: 'api-key',
      scopes,
      role: apiKey?.role,
      // REQ-120 — customer-role keys are bound to the customer they act for.
      userId: apiKey?.userId?.toString(),
    };
  }

  // Fall back to session auth
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      sessionOptions
    );

    if (session.isLoggedIn && session.userId) {
      const role = getPrimaryRole(session);
      const scopes = scopesForSessionRoles(getRoles(session));
      // REQ-136 (#1022): a session holds the scopes of its roles, the same
      // table API keys of those roles use (plus the session-only manager
      // entry), as a union across all of its roles. A role with no entry
      // (for example kitchen) holds none.
      if (
        requiredScopes?.length &&
        !requiredScopes.every((s) => scopes.includes(s))
      ) {
        return { authenticated: false, source: 'session', role };
      }
      return {
        authenticated: true,
        source: 'session',
        userId: session.userId,
        role,
        scopes,
      };
    }
  } catch {
    // Session read failed — treat as unauthenticated
  }

  return { authenticated: false, source: 'none' };
}

/**
 * Convenience: return a 401 JSON response.
 */
export function unauthorizedResponse(message = 'Unauthorized'): NextResponse {
  return NextResponse.json({ error: message }, { status: 401 });
}

/**
 * Convenience: return a 403 JSON response.
 */
export function forbiddenResponse(
  message = 'Forbidden — insufficient scope'
): NextResponse {
  return NextResponse.json({ error: message }, { status: 403 });
}
