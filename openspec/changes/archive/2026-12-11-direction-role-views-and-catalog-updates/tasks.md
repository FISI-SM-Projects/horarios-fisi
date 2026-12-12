# Tasks

## 1. Mapeo de roles institucionales y redirección de rutas

- [x] 1.1 Actualizar `resolveEffectiveRole` en `src/lib/auth/roles.ts` para eliminar `DIRECTOR_ESCUELA` de modo que únicamente `DEPARTAMENTO` resuelva a `"direccion"`, y actualizar las pruebas unitarias en `src/lib/auth/roles.test.ts` verificando que `bun test src/lib/auth/roles.test.ts` pase.
- [x] 1.2 Agregar redirección de `/teacher` hacia `/direction` cuando el rol efectivo en sesión sea `"direccion"` en `src/proxy.ts` y `src/app/teacher/page.tsx` (manteniendo intactos `docente` y `admin`), y verificar con `bun test src/proxy.test.ts`.
- [x] 1.3 Actualizar `README.md` y documentación de arquitectura/autenticación (`docs/architecture.md`, `docs/adr/0004-institutional-ldap-auth.md`, `docs/adr/0005-keycloak-oidc-auth.md`) reflejando que solo `DEPARTAMENTO` mapea a `direccion`.

## 2. Renombre de escuela Transversal a EEG y migración de datos

- [x] 2.1 Reemplazar `"Transversal"` por `"EEG"` en `SchoolCode`, `courseCatalog` (`src/lib/domain/schedule-data.ts`), `validSchoolCodes` (`src/lib/domain/course-import.ts`) y `normalizeSchoolName` (`src/lib/domain/schedule-courses.ts`), actualizando las pruebas unitarias en `src/lib/domain/course-import.test.ts` y `src/lib/domain/schedule-courses.test.ts` y verificando que `bun test src/lib/domain/` pase.
- [x] 2.2 Crear el script idempotente `scripts/migrate-transversal-to-eeg.ts` que migre en una transacción los cursos con `school = 'Transversal'` e IDs `transversal-*` hacia `EEG` / `eeg-*` preservando las referencias en `teacher_courses` y `teacher_sandbox_courses`, y verificar su ejecución contra la base de datos local o de pruebas.
- [x] 2.3 Actualizar `docs/data-model.md` para documentar `"EEG"` (Escuela de Estudios Generales) en lugar de `"Transversal"`.

## 3. Permisos de configuración, suspensión masiva por escuela y retiro de creación manual

- [x] 3.1 Habilitar acceso de `direccion` en `src/lib/data/schedule-db.ts` cambiando `ensureAdmin` por `ensureDirection` en `setAcademicTerm`, `setPeriodClosed`, `setCourseActive` e `importCourses`, manteniendo `ensureAdmin` en `setUserAccess` y auditoría global.
- [x] 3.2 Implementar `setSchoolCoursesActive(identity, school, active)` en `src/lib/data/schedule-db.ts` (protegida con `ensureDirection`) para suspender/reactivar masivamente los cursos de una escuela registrando un único evento de auditoría consolidado (`catalog.school_courses_status_changed`) sin eliminar cursos ya elegidos en `teacher_courses`, y exponer la acción en `src/lib/api/schedule-action-runner.ts` y `src/lib/api/schedule-action-types.ts`.
- [x] 3.3 Eliminar la creación manual de cursos (`createCourse` / `createCourseAction`) del flujo de configuración y agregar pruebas de integración en `src/lib/data/schedule-db.test.ts` cubriendo: permisos de `direccion` en configuración, suspensión masiva por escuela con evento único de auditoría y preservación de cursos elegidos por docentes (`bun test src/lib/data/schedule-db.test.ts`).

## 4. Interfaz de usuario en /direction y /direction/settings

- [x] 4.1 Actualizar `src/components/schedule-app.tsx` para ocultar el enlace `/teacher` en el sidebar cuando `currentRole === "direccion"`, habilitar la vista `configuracion` (`/direction/settings`) para `canUseDirection` (manteniendo `usuarios` y `auditoria` solo para `canUseAdmin`), y mantener intacto el menú para `admin` y `docente`.
- [x] 4.2 Corregir el scroll vertical de la pestaña `Auditoría` en `DirectorInspectorTabs` y `AuditTrailCard` (`src/components/schedule-app.tsx`), asegurando contenedor flex acotado (`min-h-0`) y visualización desplazable del historial completo del docente.
- [x] 4.3 Retirar el formulario "Nuevo curso" de `ConfigurationView` (`src/components/schedule-app.tsx`), incorporar el control de suspensión/reactivación masiva por escuela (ej. `EEG`) y mapear la etiqueta de auditoría para `catalog.school_courses_status_changed`.

## 5. Verificación integral

- [x] 5.1 Ejecutar la suite completa de pruebas, lint/typecheck y build (`bun test`, `bun run lint` / `bunx tsc --noEmit`) y verificar que todas las validaciones pasen sin errores.
