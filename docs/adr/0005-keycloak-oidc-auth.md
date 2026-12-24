# ADR 0005: Centralized Institutional Authentication via Keycloak OIDC and Next.js BFF

## Context

The system previously relied on Clerk (ADR 0003) and subsequently on a custom self-hosted microservice `av-auth-microservice` (ADR 0004) to authenticate faculty members against the UNMSM LDAP directory. As the faculty standardized its on-premise identity infrastructure around **Keycloak 26.8.2** integrated with **OpenLDAP**, maintaining a separate custom authentication microservice introduced unnecessary operational overhead and duplicated user/role administration.

## Decision

Migrate authentication from `av-auth-microservice` to **Keycloak 26.8.2** using standard OpenID Connect (OIDC) endpoints while preserving the Next.js Backend-For-Frontend (BFF) session pattern:

1. **Keycloak OIDC Integration (`src/lib/auth/auth-service-client.ts`)**:
   - Next.js server endpoints (`/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout`) communicate directly with Keycloak (`KEYCLOAK_URL`, `KEYCLOAK_REALM`, `KEYCLOAK_CLIENT_ID`, `KEYCLOAK_CLIENT_SECRET`) over standard OIDC endpoints (`/protocol/openid-connect/token`, `/logout`, `/userinfo`).
   - User identifiers (bare username or `@unmsm.edu.pe` email) are normalized to the LDAP username before requesting `grant_type=password`.

2. **Client Access & Hierarchical Role Resolution (`src/lib/auth/roles.ts`)**:
   - Access to Disponibilidad Docente FISI - UNMSM requires both the client role `ACCESS` inside `resource_access["sagd-horario-docentes"].roles` and a supported institutional role in `roles` / `realm_access.roles`:
     - `ADMIN` $\rightarrow$ `admin`
     - `DEPARTAMENTO` $\rightarrow$ `direccion` (previously also `DIRECTOR_ESCUELA`)
     - `DOCENTE` $\rightarrow$ `docente`
   - Users lacking `ACCESS` or holding only unsupported roles (e.g. `ALUMNO`) are rejected with HTTP `403 Forbidden`.
   - Public user self-registration (`/sign-up`) is disabled; all user provisioning and role assignments are managed centrally in Keycloak / OpenLDAP.

3. **BFF Encrypted Session & Silent Token Refresh (`src/lib/auth/session.ts`, `src/lib/auth/schedule-identity.ts`)**:
   - OIDC tokens (`accessToken`, `refreshToken`, `expiresAt`) and user claims (`sub`, `ldapUid`, `email`, `role`, `institutionalRoles`, `code`, `department`) are sealed into an `HttpOnly`, `SameSite=Lax` cookie (`horarios_session`) encrypted with AES-GCM (256-bit) derived from `AUTH_SESSION_SECRET`.
   - When the access token is within 120 seconds of expiry, the BFF transparently refreshes tokens via `grant_type=refresh_token`.

4. **Just-In-Time (JIT) User Synchronization (`src/lib/data/schedule-db.ts`)**:
   - Upon login, `syncInstitutionalUser()` upserts the user in `app_users` keyed by `ldap_uid` and links matching preloaded records in `teacher_profiles`.

## Consequences

- Eliminates the custom `av-auth-microservice` codebase and its legacy environment variables (`AUTH_SERVICE_URL`, `AUTH_SYSTEM_CODE`).
- Centralizes institutional SSO, password policies, token lifecycles, and per-application authorization (`sagd-horario-docentes:ACCESS`) in Keycloak 26.
- Keeps raw OIDC JWT tokens strictly server-side inside the Next.js BFF, minimizing XSS exposure on the client.
- Aligns on-premise deployments cleanly with internal Docker networks (`aula_virtual_net`).
