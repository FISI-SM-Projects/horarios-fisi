# Tasks

## 1. Dominio y reglas de horario

- [x] 1.1 Eliminar `maxCourses` del tipo y diccionario `contractRules` en `src/lib/domain/schedule-data.ts` y actualizar las descripciones `text` de los contratos para omitir el límite de cursos; verificar con `bunx tsc --noEmit` (esperando errores solo en los consumidores aún no actualizados).
- [x] 1.2 Actualizar `validateTeacherRules`, `completionForRules` (`countedCourses >= 1 ? 10 : 0`) y `courseAssignmentState` (`limitReached: false`, `canAssign` sin tope) en `src/lib/domain/schedule-rules.ts`.
- [x] 1.3 Actualizar `src/lib/domain/schedule-rules.test.ts` para cubrir asignación ilimitada de cursos no-Tesis en todos los contratos, cálculo binario del 10% en `completionForRules` y rechazo de horario completo con cero cursos no-Tesis; verificar ejecutando `bun test src/lib/domain/schedule-rules.test.ts`.

## 2. Persistencia en base de datos

- [x] 2.1 Eliminar la validación de `assignment.limitReached` y la condición SQL `count(*) < $3` con `maxCourses` en `addCourseToTeacher` y `addCourseToSandbox` dentro de `src/lib/data/schedule-db.ts`, manteniendo la idempotencia ante cursos duplicados.
- [x] 2.2 Actualizar la prueba en `src/lib/data/schedule-db.test.ts` para verificar que `addCourse` permite agregar múltiples cursos más allá del antiguo límite de `partial10` sin lanzar error de cuota; verificar ejecutando `bun test src/lib/data/schedule-db.test.ts`.

## 3. Interfaz de usuario

- [x] 3.1 Actualizar `src/components/schedule-app.tsx` para eliminar las guardias y mensajes de error por cuota máxima al asignar cursos (docente y director), actualizar `scheduleCorrectionMessage` y textos de resumen de contrato sin `maxCourses`.
- [x] 3.2 Actualizar los indicadores de conteo de cursos en `src/components/schedule-app.tsx` para mostrar únicamente el número de cursos (sin `/maxCourses`) y aplicar estado completado (verde) cuando `validation.countedCourses > 0`.

## 4. Verificación integral

- [x] 4.1 Verificar que no queden referencias a `maxCourses` en `src/` mediante búsqueda estática y ejecutar `bunx tsc --noEmit` y `bun test` completos sin errores.
