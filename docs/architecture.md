# Architecture

## Overview

Disponibilidad Docente FISI - UNMSM is a teacher availability registration system for the Faculty of Systems Engineering and Computer Science (FISI) at UNMSM. It lets each teacher declare their time slots and the courses they can teach, automatically validates rules by contract type, and enables the Direction office to review, flag, and approve each profile before the academic period closes.

## Principles

- **Extensibility over scalability**: the expected load is the FISI community, not tens of thousands of concurrent users. Design decisions prioritize ease of modification and code readability.
- **Logical layer separation in a single repository**: the UI, domain logic, and data access live in the same repository but in clearly bounded modules. The layer boundary is maintained by convention, not by distributed infrastructure.
- **Testable domain without a framework**: `src/lib/schedule-rules.ts` and `src/lib/schedule-data.ts` have no dependency on Next.js, auth services, or external database services. Their functions are pure and have test coverage that runs without starting the server.

## Layers

```mermaid
flowchart TB
    subgraph Front["Presentation"]
        A["src/app (Next.js routes)"]
        B["src/components/schedule-app.tsx\n(single client component)"]
    end

    subgraph API["API / Mutations"]
        C["src/app/schedule-actions.ts\n(Server Actions)"]
        D["PATCH /api/schedule\n(REST API (GET payload, PATCH mutations))"]
        E["src/lib/schedule-action-runner.ts\n(mutation dispatcher)"]
    end

    subgraph Domain["Domain"]
        F["schedule-rules.ts\n(contract rule validation)"]
        G["schedule-data.ts\n(constants and types)"]
        H["schedule-identity.ts\n(BFF session identity resolution)"]
    end

    subgraph Data["Data"]
        I["schedule-db.ts\n(parameterized SQL + ensureScheduleSchema)"]
        J[("PostgreSQL 18 (Docker)")]
    end

    subgraph Auth["Authentication"]
        K["Keycloak 26 + OpenLDAP\n(Institutional OIDC)"]
        L["src/proxy.ts\n(Next.js 16 middleware)"]
        M["POST /api/auth/login\n(JIT syncs app_users)"]
    end

    A --> B
    B --> C
    B --> D
    C --> E
    D --> E
    E --> F
    E --> H
    E --> I
    I --> J
    K --> M
    M --> I
    L --> A
```

## Authentication and role flow

**Keycloak 26.8.2** (integrated with the UNMSM **OpenLDAP** directory) acts as the central institutional identity provider via OIDC (`realm: aula-virtual-fisi-pregrado`, confidential client `sagd-horario-docentes`).

Authentication and session lifecycle are managed using a Next.js Backend-For-Frontend (BFF) approach:

1. The browser submits institutional credentials (`username`, `password`) to Next.js route `/api/auth/login`.
2. Next.js normalizes the LDAP username and calls Keycloak `POST /realms/{realm}/protocol/openid-connect/token` (`grant_type=password`, `scope=openid profile email`).
3. Next.js decodes the OIDC claims, verifies the required client role `sagd-horario-docentes:ACCESS` in `resource_access`, and maps institutional roles into an effective application role (`admin`, `direccion`, `docente`).
4. Next.js executes Just-In-Time (JIT) synchronization into `app_users` (keyed by `ldap_uid`) and links matching records in `teacher_profiles`.
5. An encrypted HTTP-only session cookie (`horarios_session`) is sealed using AES-GCM and `AUTH_SESSION_SECRET`, and refreshed silently via `grant_type=refresh_token`. The client browser never touches JWT tokens.

The three roles and their permissions:

| Role | Institutional Source | Can do |
| --- | --- | --- |
| `docente` | `DOCENTE` | Register their own availability and courses, submit their profile for review |
| `direccion` | `DEPARTAMENTO` | View all teacher profiles, approve them, flag them, configure the catalog, and close/reopen the period |
| `admin` | `ADMIN` | Everything `direccion` can do, plus user management, schools, course catalog, and audit |

## Design decisions

Summarized here; details in each ADR:

- **Next.js full-stack** (`docs/adr/0001-nextjs-fullstack.md`): one repository, short feedback loop, Server Components; a separate Spring Boot backend was ruled out because the need was extensibility, not horizontal scale.
- **Postgres with raw SQL** (`docs/adr/0002-postgres-raw-sql.md`): Local PostgreSQL 18 with standard `pg` driver, connection pooling, and parameterized SQL; no ORM to keep SQL transparent and didactic.
- **Keycloak OIDC via BFF** (`docs/adr/0005-keycloak-oidc-auth.md`): Keycloak 26 + OpenLDAP for OIDC authentication with encrypted Next.js BFF session cookies. (Supersedes `0004-institutional-ldap-auth.md` and `0003-clerk-roles.md`).

## Operations

```bash
bun run check
```

Runs Biome (lint and format), TypeScript checks, unit tests, and a production build. Requires environment variables; in CI placeholder values are used:

```bash
export NEXT_PUBLIC_APP_URL=https://aulavirtualsistemas.unmsm.edu.pe/sagd-horario-docentes
export KEYCLOAK_URL=http://localhost:8080/auth
export KEYCLOAK_REALM=aula-virtual-fisi-pregrado-dev
export KEYCLOAK_CLIENT_ID=sagd-horario-docentes
export KEYCLOAK_CLIENT_SECRET=ci-test-keycloak-client-secret
export AUTH_SESSION_SECRET=ci_test_session_secret_fisi_32_chars
bun run check
```

```bash
bun run smoke https://aulavirtualsistemas.unmsm.edu.pe/sagd-horario-docentes
```

Validates protected routes and authentication state of the deployment.

```bash
bun run ops:verify
```

Operational verification against production: checks public routes, critical env vars, schema, database counts, and availability and slot invariants. See README for the full command with its parameters.

The `/api/health` endpoint returns a JSON status object and requires no authentication.

## Naming conventions

URL paths, route folders, file names, code identifiers, and documentation are in English. Persisted domain values are frozen in Spanish and must not be renamed:

- Role values in `app_users.role`: `docente`, `direccion`, `admin`
- Profile status values in `teacher_profiles.status` and `teacher_sandboxes.status`: `borrador`, `enviado`, `observado`, `aprobado`
- Schedule event types in `schedule_events.event_type`
- End-user UI copy (toasts, labels, headings visible to FISI community members)

Test: does the string appear in a URL or file system path? Rename it to English. Does it get stored in the database, compared against stored data, or shown to the end user? Keep it in Spanish.

Old URLs (`/docente`, `/direccion`, `/direccion/auditoria`, `/direccion/usuarios`, `/direccion/configuracion`) redirect permanently with HTTP 308 to their English equivalents (`/teacher`, `/direction`, `/direction/audit`, `/direction/users`, `/direction/settings`) via `next.config.ts`.

## Use as a template

This repository is designed to be replicable in future faculty projects. What stays when you clone it:

- The layer structure (presentation / API / domain / data).
- The Biome, Bun, and Tailwind CSS 4 configuration.
- The institutional authentication wiring (BFF middleware, session cookie, role resolution).
- The CI pipeline (`bun run check`).

What you replace for the new project's domain:

- The domain modules (`schedule-rules.ts`, `schedule-data.ts`).
- The database schema (`ensureScheduleSchema` in `schedule-db.ts`).
- The data seeds (`scripts/seed-courses.ts`).
- The UI components (`src/components/schedule-app.tsx`).
