# Disponibilidad Docente FISI - UNMSM

Open-source app for recording teacher availability, validating rules by contract type, and enabling administrative review with PDF/XLSX export.

## Stack

- Next.js 16
- React 19
- Keycloak 26.8.2 (OIDC integrado con OpenLDAP UNMSM)
- PostgreSQL 18 (Docker: postgres:18-alpine)
- shadcn/ui
- Tailwind CSS 4
- Bun
- Biome

## Documentation

- [docs/architecture.md](docs/architecture.md) - Overview, layers, authentication flow, naming conventions, and use as a template.
- [docs/data-model.md](docs/data-model.md) - Entity-relationship diagram, table dictionary, and domain invariants.
- [docs/adr/0001-nextjs-fullstack.md](docs/adr/0001-nextjs-fullstack.md) - Why Next.js full-stack instead of a separate backend.
- [docs/adr/0002-postgres-raw-sql.md](docs/adr/0002-postgres-raw-sql.md) - Why raw parameterized SQL instead of an ORM.
- [docs/adr/0005-keycloak-oidc-auth.md](docs/adr/0005-keycloak-oidc-auth.md) - Centralized institutional authentication via Keycloak OIDC and Next.js BFF (supersedes ADR 0004).

## Development

1. Start the PostgreSQL container (default port 5432):

   ```bash
   docker compose -f docker-compose.dev.yml up -d
   ```

1. Configure `.env.local` from `.env.example`:

   ```bash
   cp .env.example .env.local
   ```

1. Install dependencies and load the database schema:

   ```bash
   bun install
   bun run db:migrate
   bun dev
   ```

The migration creates the relational schema and verifies tables and critical constraints. To include demo data, run `bun run db:migrate --demo`.

## Quality

```bash
bun run check
```

### Database tests

The integration and characterization tests in `src/lib/data/schedule-db.test.ts` are run locally against the test database in Docker (`horarios_fisi_test`):

```bash
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/horarios_fisi_test bun test
```

Without `TEST DATABASE_URL`, tests that require a database connection are automatically skipped (`describe.skip`), and the rest of the suite remains passing.

## On-Premise Deployment (Production)

To deploy the application and the database independently on local servers:

```bash
docker compose pull
docker compose up -d
docker compose exec app node migrate.mjs
```

## Roles

Effective roles are determined based on the institutional roles issued by Keycloak (realm `aula-virtual-fisi-pregrado`, client `sagd-horario-docentes` with the required client role `ACCESS`) and are synchronized in `app_users`:

- `docente`: assigned via `DOCENTE` institutional role. Allows for the registration of personal availability and courses.
- `direccion`: assigned via `DEPARTAMENTO` role. Enables the configuration of semesters, course catalog, as well as the review and approval of schedules.
- `admin`: assigned via `ADMIN` role. Provides full access to administration, user management, auditing, and system configuration.

Institutional users and roles are managed centrally in Keycloak / OpenLDAP.

## Features

- Institutional authentication using UNMSM LDAP credentials (`@unmsm.edu.pe`).
- Just-In-Time (JIT) synchronization of user and faculty profiles upon login.
- Secure, encrypted sessions managed via a Next.js BFF (Backend-for-Frontend) with proactive token renewal.
- Registration of faculty availability by time slots.
- Rule validation based on contract type (full-time, part-time 20h, and part-time 10h).
- Catalog of schools and courses, editable via the administration interface.
- Course search and filtering by school and status.
- Administrative view for reviewing faculty availability.
- Administrative search and filtering by faculty member, email, and status.
- Management of users and schools via the administration interface.
- User filtering by role and onboarding/induction status.
- Opening and closing of academic periods, with the ability to freeze availability data.
- Administrative notes and event history.
- Institutional audit log with CSV export functionality.
- Export of faculty availability schedules to PDF and Excel formats.

## License

MIT
