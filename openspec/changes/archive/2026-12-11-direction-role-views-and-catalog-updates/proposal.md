# Proposal

## Why

El flujo operativo para el rol `direccion` (Departamento Académico) requiere alinear sus permisos, vistas y herramientas de gestión del catálogo con el uso real de la facultad: limitar el mapeo institucional únicamente al rol `DEPARTAMENTO`, restringir el acceso de `direccion` a `/direction` y `/direction/settings` (sin vista `/teacher`), corregir el desplazamiento del panel de auditoría en `/direction`, renombrar la escuela `Transversal` a `EEG` (Escuela de Estudios Generales), retirar la creación manual de cursos en favor del catálogo CSV y permitir la suspensión/reactivación masiva de cursos por escuela.

## What Changes

- **Mapeo de roles institucionales**: Eliminar `DIRECTOR_ESCUELA` de la resolución de rol `direccion`; únicamente `DEPARTAMENTO` se mapea a `direccion` (`ADMIN` -> `admin` y `DOCENTE` -> `docente` permanecen sin cambios). **BREAKING**: Usuarios que únicamente posean el rol `DIRECTOR_ESCUELA` dejarán de tener acceso como `direccion`.
- **Vistas y navegación para rol `direccion`**:
  - Habilitar `/direction/settings` y sus operaciones (periodo académico, cierre de periodo, carga CSV y gestión de estado de cursos) para el rol `direccion` sin alterar las vistas ni permisos de `admin` (`/direction/users`, `/direction/audit`, `/direction`, `/direction/settings`, `/teacher`) ni de `docente` (`/teacher`).
  - Ocultar el enlace `/teacher` en el sidebar para el rol `direccion` y redirigir automáticamente `/teacher` -> `/direction` cuando un usuario con rol `direccion` intente acceder a `/teacher`.
- **Scroll en panel de auditoría (`/direction`)**: Corregir el contenedor de la pestaña `Auditoría` en el inspector de `/direction` para permitir desplazamiento vertical y mostrar el historial completo de eventos del docente.
- **Renombre de escuela `Transversal` a `EEG`**:
  - Reemplazar `Transversal` por `EEG` en `SchoolCode`, `validSchoolCodes`, normalización de escuelas, catálogo semilla, pruebas y visualización en UI (`EEG`).
  - Proveer un script de migración idempotente para actualizar registros existentes (`school = 'Transversal'` e IDs `transversal-*`) a `EEG` en entornos productivos y locales.
- **Eliminación de creación manual de cursos en `/direction/settings`**: Quitar el formulario "Nuevo curso" y su acción asociada, manteniendo la carga masiva por CSV como única fuente del catálogo.
- **Suspensión y reactivación masiva de cursos por escuela**: Añadir en `/direction/settings` la capacidad de suspender o reactivar masivamente todos los cursos de una escuela (ej. `EEG`), registrando únicamente un evento de auditoría masivo por operación y preservando los cursos ya seleccionados por los docentes.

## Capabilities

### New Capabilities
- `direction-workspace`: Define las rutas habilitadas para el rol `direccion` (`/direction` y `/direction/settings`), la redirección desde `/teacher` a `/direction` para ese rol, la preservación intacta de permisos para `admin` y `docente`, y el desplazamiento del panel de auditoría en `/direction`.

### Modified Capabilities
- `institutional-auth`: Elimina el mapeo de `DIRECTOR_ESCUELA` hacia `direccion` (solo `DEPARTAMENTO` -> `direccion`) y actualiza la redirección de rutas para usuarios con rol `direccion` que intenten visitar `/teacher`.
- `course-catalog-management`: Renombra la escuela `Transversal` a `EEG`, retira la creación manual de cursos en `/direction/settings`, y añade la suspensión/reactivación masiva de cursos por escuela con auditoría consolidada sin afectar selecciones previas de docentes.

## Impact

- **Autenticación y autorización**: `src/lib/auth/roles.ts`, `src/lib/auth/roles.test.ts`, `src/proxy.ts`, `src/proxy.test.ts`, `src/app/teacher/page.tsx`, `src/lib/data/schedule-db.ts` (`ensureDirection` vs `ensureAdmin` en acciones de configuración).
- **Dominio e importación CSV**: `src/lib/domain/schedule-data.ts`, `src/lib/domain/schedule-courses.ts`, `src/lib/domain/course-import.ts` y sus pruebas unitarias.
- **UI y acciones**: `src/components/schedule-app.tsx`, `src/lib/api/schedule-action-runner.ts`, `src/lib/api/schedule-action-types.ts`, `src/app/schedule-actions.ts`.
- **Migración de datos**: Nuevo script en `scripts/` (ej. `scripts/migrate-transversal-to-eeg.ts`) ejecutable en producción.
- **Documentación y specs**: `openspec/specs/institutional-auth/spec.md`, `openspec/specs/course-catalog-management/spec.md`, `README.md`, `docs/`.
