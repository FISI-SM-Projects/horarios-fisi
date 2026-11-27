import { cookies } from "next/headers";
import { refreshInstitutionalTokens } from "@/lib/auth/auth-service-client";
import { isAppRole } from "@/lib/auth/roles";
import {
  getSessionCookieOptions,
  isTokenExpiringSoon,
  SESSION_COOKIE_NAME,
  sealSession,
  unsealSession,
} from "@/lib/auth/session";
import type { ScheduleIdentity } from "@/lib/domain/types";

export { isAppRole };

export async function resolveScheduleIdentity(): Promise<ScheduleIdentity | null> {
  try {
    const cookieStore = await cookies();
    const rawSession = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!rawSession) {
      return null;
    }

    const session = await unsealSession(rawSession);
    if (!session) {
      return null;
    }

    // Proactive silent refresh if expiring within 120 seconds
    if (isTokenExpiringSoon(session.expiresAt) && session.refreshToken) {
      try {
        const refreshData = await refreshInstitutionalTokens({
          refreshToken: session.refreshToken,
        });
        session.accessToken = refreshData.accessToken;
        session.refreshToken =
          refreshData.refreshToken || session.refreshToken;
        session.expiresAt =
          Math.floor(Date.now() / 1000) + (refreshData.expiresIn || 900);
        const sealedToken = await sealSession(session);
        try {
          cookieStore.set(
            SESSION_COOKIE_NAME,
            sealedToken,
            getSessionCookieOptions(),
          );
        } catch {
          // Setting cookies might be restricted in pure Server Components (read-only);
          // Server Actions or Route Handlers will persist it.
        }
      } catch {
        // If refresh fails, check if the access token has completely expired
        if (session.expiresAt < Math.floor(Date.now() / 1000)) {
          return null;
        }
      }
    } else if (session.expiresAt < Math.floor(Date.now() / 1000)) {
      return null;
    }

    return {
      ldapUid: session.user.ldapUid,
      clerkUserId: session.user.ldapUid,
      email: session.user.email,
      name: session.user.name,
      role: session.user.role,
      institutionalRoles: session.user.institutionalRoles,
    };
  } catch {
    return null;
  }
}
