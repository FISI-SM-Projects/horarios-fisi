# Proposal

## Why

Los contratos docentes (`full`, `partial20`, `partial10`) actualmente imponen un tope máximo de cursos no-Tesis (`maxCourses`: 3, 2 y 1 respectivamente) tanto en la validación de reglas como en la asignación de cursos en base de datos y en la interfaz. Se requiere eliminar este límite superior para todos los contratos, permitiendo asignar cualquier cantidad de cursos mientras se mantiene la exigencia de contar con al menos un curso distinto de Tesis para completar el horario.

## What Changes

- **BREAKING**: Eliminar la propiedad `maxCourses` del tipo y diccionario `contractRules` en `src/lib/domain/schedule-data.ts`, y actualizar los textos descriptivos de cada contrato para reflejar únicamente las reglas de horas y bloques diarios.
- Eliminar la restricción superior `countedCourses <= rule.maxCourses` en `validateTeacherRules` (`src/lib/domain/schedule-rules.ts`), manteniendo `countedCourses > 0` (al menos un curso no-Tesis).
- Actualizar `completionForRules` (`src/lib/domain/schedule-rules.ts`) para otorgar el 10% correspondiente a cursos cuando `countedCourses >= 1` (`countedCourses >= 1 ? 10 : 0`).
- Eliminar el bloqueo por cuota máxima en `courseAssignmentState` (`limitReached` pasa a ser `false` o se remueve según el contrato de estado, manteniendo la prevención de duplicados `alreadyAssigned`).
- Eliminar la verificación de cuota máxima y la condición SQL `count(*) < $3` en `addCourseToTeacher` y `addCourseToSandbox` (`src/lib/data/schedule-db.ts`).
- Actualizar la interfaz en `src/components/schedule-app.tsx` para remover mensajes de límite máximo, mostrar únicamente el número de cursos asignados (sin denominador `/maxCourses`) y marcarlo en verde cuando exista al menos un curso distinto de Tesis (`countedCourses > 0`).
- Actualizar las pruebas unitarias e integración en `src/lib/domain/schedule-rules.test.ts` y `src/lib/data/schedule-db.test.ts`.

## Capabilities

### New Capabilities
- `teacher-schedule-rules`: Reglas de validación de horario docente, cálculo de completitud, asignación ilimitada de cursos sin cuota máxima por contrato, requisito mínimo de al menos un curso no-Tesis y visualización de conteo de cursos en la UI.

### Modified Capabilities

## Impact

- Dominio: `src/lib/domain/schedule-data.ts`, `src/lib/domain/schedule-rules.ts`
- Persistencia: `src/lib/data/schedule-db.ts` (`addCourseToTeacher`, `addCourseToSandbox`)
- Interfaz de usuario: `src/components/schedule-app.tsx`
- Pruebas: `src/lib/domain/schedule-rules.test.ts`, `src/lib/data/schedule-db.test.ts`
