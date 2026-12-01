# Design

## Context

Actualmente `contractRules` en `src/lib/domain/schedule-data.ts` define `maxCourses` (`3` para `full`, `2` para `partial20`, `1` para `partial10`). Esta restricción se propaga a:
- `src/lib/domain/schedule-rules.ts`: validación (`countedCourses <= rule.maxCourses`), cálculo porcentual (`countedCourses / maxCourses * 10`) y estado de asignación (`limitReached`).
- `src/lib/data/schedule-db.ts`: `addCourseToTeacher` (verificación en memoria + filtro SQL `where (select count(*) from teacher_courses where teacher_id = $1) < $3`) y `addCourseToSandbox`.
- `src/components/schedule-app.tsx`: bloqueos al seleccionar/asignar cursos, badges con fracción `X/maxCourses`, resúmenes de contrato y mensajes de corrección.

Ver `proposal.md` para la motivación y `specs/teacher-schedule-rules/spec.md` para los requisitos observables.

## Goals / Non-Goals

**Goals:**
- Eliminar `maxCourses` de `contractRules` y de toda lógica de validación, persistencia y UI.
- Conservar la regla mínima `countedCourses > 0` (al menos 1 curso distinto de Tesis) para completar el horario y para pintar en verde el indicador de cursos en la UI.
- Simplificar `completionForRules` otorgando el 10% de cursos de forma binaria (`countedCourses >= 1 ? 10 : 0`).

**Non-Goals:**
- Modificar las reglas de horas totales (`requiredHours`), horas diarias (`requiredDailyHours`) o bloques de 4 horas (`requiredDailyBlockCount`, `requiredBlockDays`).
- Cambiar el esquema de base de datos (`teacher_courses` o `teacher_profiles`).
- Eliminar el campo `isThesis` del modelo `Course`, ya que sigue determinando `countedCourses`.

## Decisions

1. **Eliminar `maxCourses` de `contractRules` en lugar de usar `Infinity`**
   - *Decisión*: Remover la propiedad `maxCourses` del tipo y objeto `contractRules` en `schedule-data.ts`, y actualizar `text` en los 3 contratos para describir solo horas y bloques diarios.
   - *Alternativa considerada*: Dejar `maxCourses: Number.POSITIVE_INFINITY`. Descartada porque mantendría código muerto en UI (`X/Infinity`), divisiones inválidas en `completionForRules` y parámetros innecesarios en SQL.

2. **Mantener `limitReached: false` en `courseAssignmentState` vs. eliminar el campo**
   - *Decisión*: Mantener la forma de `CourseAssignmentState` con `limitReached: false` (o simplificar `canAssign: Boolean(course && !alreadyAssigned)`), evitando romper consumidores existentes mientras se elimina el bloqueo. En `schedule-app.tsx` y `schedule-db.ts` se remueven los `if (assignment.limitReached)` y guardias de UI equivalentes.

3. **Cálculo de `completionForRules`**
   - *Decisión*: Reemplazar `(validation.countedCourses / maxCourses) * 10` por `validation.countedCourses >= 1 ? 10 : 0`. Mantiene el peso 70/20/10 sin depender de una cota superior.

4. **Persistencia en `schedule-db.ts`**
   - *Decisión*: En `addCourseToTeacher`, eliminar el parámetro `$3` (`maxCourses`) y la cláusula `where (select count(*) from teacher_courses where teacher_id = $1) < $3`, conservando `on conflict (teacher_id, course_id) do nothing` para idempotencia ante duplicados. En `addCourseToSandbox`, eliminar el chequeo de `assignment.limitReached`.

5. **Indicador de cursos en UI (`schedule-app.tsx`)**
   - *Decisión*: Mostrar únicamente `${validation.countedCourses}` (o etiqueta equivalente sin `/maxCourses`) en los resúmenes y tarjetas de reglas, evaluando `complete: validation.countedCourses > 0` para el estado verde, y eliminando la rama `validation.countedCourses > rule.maxCourses` en `scheduleCorrectionMessage`.

## Risks / Trade-offs

- **Pruebas existentes ligadas a `maxCourses`**: `src/lib/domain/schedule-rules.test.ts` y `src/lib/data/schedule-db.test.ts` prueban explícitamente el rechazo al superar `maxCourses` → *Mitigación*: Actualizar esas pruebas para verificar que múltiples cursos no-Tesis por encima de los antiguos límites son aceptados, manteniendo la validación de duplicados y el requisito mínimo de 1 curso no-Tesis.
- **Textos de UI y tooltips**: Existen múltiples referencias dispersas en `src/components/schedule-app.tsx` → *Mitigación*: Verificar con búsqueda estática y `typecheck`/tests que no quede ninguna referencia a `maxCourses` ni textos de cuota máxima.
