# Design

## Context

El sistema usa Next.js App Router con una interfaz unificada en `ScheduleApp` (`src/components/schedule-app.tsx`) respaldada por Server Actions (`src/app/schedule-actions.ts`), API routes (`/api/schedule`) y PostgreSQL local (`src/lib/data/schedule-db.ts`). Actualmente `canUseDirection` habilita `/direction`, mientras `canUseAdmin` controla `/direction/settings`, `/direction/users` y `/direction/audit`. Ver `proposal.md` para la motivación completa.

## Goals / Non-Goals

**Goals:**
- Habilitar `/direction` y `/direction/settings` para el rol `direccion`, bloqueando y ocultando `/teacher` para ese rol sin afectar a `admin` ni `docente`.
- Corregir el scroll vertical del panel de auditoría en `/direction`.
- Restringir el mapeo al rol `direccion` exclusivamente a `DEPARTAMENTO` (retirando `DIRECTOR_ESCUELA`).
- Renombrar `Transversal` a `EEG` en el dominio, UI, pruebas y base de datos mediante un script de migración ejecutable en producción.
- Retirar la creación manual de cursos en `/direction/settings` y añadir suspensión/reactivación masiva por escuela con un único evento de auditoría consolidado.

**Non-Goals:**
- Modificar vistas, rutas o permisos de los roles `admin` y `docente`.
- Eliminar o desasignar cursos previamente seleccionados por los docentes cuando un curso sea suspendido.
- Cambiar la estructura de columnas del CSV de importación de cursos.

## Decisions

### 1. Separación de permisos entre Settings (`direccion` + `admin`) y Users/Audit (`admin`)
- **Decisión**: En `ScheduleApp`, habilitar `view === "configuracion"` cuando `canUseDirection` sea verdadero (que incluye tanto a `direccion` como a `admin`). Mantener `view === "usuarios"` y `view === "auditoria"` restringidos a `canUseAdmin`. En `src/lib/data/schedule-db.ts`, cambiar `ensureAdmin(identity)` por `ensureDirection(identity)` en `setAcademicTerm`, `setPeriodClosed`, `setCourseActive`, `importCourses` y la nueva función `setSchoolCoursesActive`.
- **Alternativa considerada**: Crear un nuevo flag `canUseSettings` en `SchedulePayload`. No es necesario porque exactamente `admin` y `direccion` comparten acceso a `/direction` y `/direction/settings` (`canUseDirection`).

### 2. Bloqueo y redirección de `/teacher` para `direccion`
- **Decisión**:
  - En el sidebar de `ScheduleApp`, renderizar el ítem "Docente" (`/teacher`) solo cuando `currentRole !== "direccion"` (así `docente` y `admin` lo conservan).
  - En `src/proxy.ts` y como respaldo en `src/app/teacher/page.tsx` (o `ScheduleRoute`), si el usuario autenticado tiene rol efectivo `"direccion"` y solicita `/teacher`, redirigir a `/direction`.
- **Alternativa considerada**: Hacer la redirección solo en cliente. Se prefiere servidor (`proxy.ts` + server component) para evitar parpadeos y garantizar el cumplimiento de la ruta.

### 3. Scroll en el panel de auditoría de `/direction`
- **Decisión**: En `DirectorInspectorTabs` (`src/components/schedule-app.tsx`), cambiar `TabsContent value="auditoria"` a un contenedor flex/grid acotado (`className="flex min-h-0 flex-col overflow-hidden"` o similar) y asegurar que `AuditTrailCard` tenga `className="flex min-h-0 flex-1 flex-col overflow-hidden"` para que `<ScrollArea>` reciba una altura definida y permita scroll vertical. Retirar o ampliar el recorte fijo `events.slice(0, 12)` para que el usuario pueda desplazarse por todo el historial del docente.
- **Alternativa considerada**: Usar `overflow-y-auto` directo en `TabsContent`. Mantener `Card` fijo con `ScrollArea` interno conserva el encabezado de `AuditTrailCard` visible mientras se desplaza la lista.

### 4. Mapeo de roles institucionales
- **Decisión**: En `src/lib/auth/roles.ts`, eliminar `normalized.includes("DIRECTOR_ESCUELA")` de `resolveEffectiveRole`, dejando `ADMIN -> "admin"`, `DEPARTAMENTO -> "direccion"` y `DOCENTE -> "docente"`.

### 5. Renombre de `Transversal` a `EEG` y migración en PostgreSQL
- **Decisión**:
  - Actualizar `SchoolCode` en `src/lib/domain/schedule-data.ts` (`"EPIS" | "EPISW" | "EPCC" | "EPIA" | "EEG"`), `validSchoolCodes` en `src/lib/domain/course-import.ts`, `normalizeSchoolName` en `src/lib/domain/schedule-courses.ts` (aceptando `"eeg"`, `"escuela de estudios generales"` y `"estudios generales"` devolviendo `"EEG"`), y el curso semilla `tesis` (`school: "EEG"`).
  - Crear `scripts/migrate-transversal-to-eeg.ts` (ejecutable con `bun run scripts/migrate-transversal-to-eeg.ts`) dentro de una transacción SQL:
    1. Actualizar filas con `lower(school) = 'transversal'` a `school = 'EEG'`.
    2. Para cursos cuyo `id` comience con `transversal-`, calcular el nuevo `id` (`eeg-...`): insertar el registro destino si no existe, reasignar referencias en `teacher_courses` y `teacher_sandbox_courses` (evitando duplicados con `ON CONFLICT DO NOTHING`) y eliminar el `id` antiguo `transversal-*`.
    3. Actualizar `teacher_profiles` / `app_users` si existiera alguna referencia textual residual, aunque las escuelas de perfil usan códigos `SW`/`CC`/`NA`.
- **Alternativa considerada**: Cambiar solo `school` y dejar `id = 'transversal-...'`. Reemplazar también el prefijo de `id` evita colisiones cuando se reimporte el CSV oficial con `school = EEG` (que generará `eeg-<code>`).

### 6. Eliminación de creación manual y suspensión masiva por escuela
- **Decisión**:
  - Quitar el bloque "Nuevo curso" y el estado asociado en `ConfigurationView`, junto con la acción `createCourse` / `createCourseAction` si ya no tiene consumidores.
  - En `ConfigurationView`, añadir un control de acción masiva por escuela (selector de escuela del catálogo + botones "Suspender escuela" y "Reactivar escuela" con confirmación o feedback claro).
  - Implementar `setSchoolCoursesActive(identity, school, active)` en `schedule-db.ts` (protegida con `ensureDirection`) que ejecute `UPDATE courses SET active = $2 WHERE school = $1 RETURNING id` y registre **un único** evento `catalog.school_courses_status_changed` con `{ school, active, affectedCount }`.
  - No tocar `teacher_courses` ni `teacher_sandbox_courses`; `readTeachers` ya consulta `teacher_courses JOIN courses` sin filtrar `active = true`, preservando las selecciones previas de los docentes.

## Risks / Trade-offs

- **[Acceso denegado a cuentas con solo `DIRECTOR_ESCUELA`]** → Comunicar el cambio operativo previo al despliegue; usuarios que también tengan `DOCENTE` pasarán a entrar como `docente`.
- **[Integridad referencial al migrar `transversal-*` a `eeg-*`]** → Ejecutar la migración en una transacción atómica creando primero el registro `eeg-*`, migrando `teacher_courses` y `teacher_sandbox_courses`, y eliminando después `transversal-*`.
- **[CSVs existentes con columna `school = Transversal`]** → Al dejar de aceptar `Transversal` en `validSchoolCodes`, los CSVs deberán usar `EEG`. Esto es intencional según el requerimiento.

## Migration Plan

1. Desplegar el código actualizado.
2. Ejecutar en producción el script `bun run scripts/migrate-transversal-to-eeg.ts` (idempotente, seguro ante re-ejecuciones).
3. Verificar en `/direction/settings` que los cursos migrados aparecen bajo la escuela `EEG` y que los docentes conservan sus asignaciones previas.
