# teacher-schedule-rules Specification

## Purpose

Define las reglas de validación de disponibilidad y asignación de cursos para los perfiles docentes según su tipo de contrato, permitiendo asignar cursos sin límite máximo mientras se mantiene el requisito mínimo de al menos un curso distinto de Tesis.

## Requirements

### Requirement: Unrestricted Maximum Course Assignment Across Contracts
El sistema SHALL permitir asignar cualquier cantidad de cursos (regulares y de Tesis) a un docente o sandbox, independientemente de su tipo de contrato (`full`, `partial20`, `partial10`), impidiendo únicamente la asignación duplicada del mismo curso.

#### Scenario: Assigning multiple non-thesis courses on any contract
- **WHEN** un docente o director intenta asignar múltiples cursos distintos de Tesis a un perfil con contrato `full`, `partial20` o `partial10`
- **THEN** el sistema acepta todas las asignaciones sin bloquear por cuota máxima

#### Scenario: Rejecting duplicate course assignment
- **WHEN** se intenta asignar un curso que ya se encuentra asignado al perfil docente
- **THEN** el sistema evita la duplicación y mantiene la lista de cursos sin cambios

### Requirement: Minimum Non-Thesis Course Requirement for Schedule Completion
El sistema SHALL exigir que el perfil docente tenga al menos un curso distinto de Tesis asignado, además de cumplir con las horas totales y bloques diarios requeridos por su contrato, para considerar completo el horario.

#### Scenario: Schedule with only thesis courses is incomplete
- **WHEN** un docente cumple las horas y días válidos de su contrato pero solo tiene asignados cursos marcados como Tesis
- **THEN** el sistema marca la validación del horario como incompleta e indica que falta seleccionar al menos un curso no Tesis

#### Scenario: Schedule with at least one non-thesis course and required hours is complete
- **WHEN** un docente cumple las horas y días válidos de su contrato y tiene uno o más cursos distintos de Tesis asignados
- **THEN** el sistema marca la validación del horario como completa sin importar cuántos cursos adicionales tenga asignados

### Requirement: Binary Course Weight in Completion Percentage
El sistema SHALL calcular el porcentaje de avance del horario asignando 70% al cumplimiento de horas requeridas, 20% a los días con bloques válidos y 10% completo cuando exista al menos un curso distinto de Tesis asignado.

#### Scenario: Teacher has zero non-thesis courses
- **WHEN** se calcula el porcentaje de avance de un docente sin cursos distintos de Tesis
- **THEN** el componente de cursos aporta 0 puntos al porcentaje total

#### Scenario: Teacher has one or more non-thesis courses
- **WHEN** se calcula el porcentaje de avance de un docente con al menos un curso distinto de Tesis
- **THEN** el componente de cursos aporta 10 puntos al porcentaje total, con un tope máximo total de 100%

### Requirement: Course Count Display Without Upper Limit in UI
La interfaz de usuario SHALL mostrar únicamente el número de cursos asignados (sin formato de fracción ni textos de límite máximo por contrato), destacando el indicador en estado completado (verde) cuando exista al menos un curso distinto de Tesis.

#### Scenario: Displaying course count with at least one non-thesis course
- **WHEN** un docente tiene al menos un curso distinto de Tesis asignado
- **THEN** la interfaz muestra el conteo numérico de cursos sin denominador y con estilo visual de regla completada (verde)

#### Scenario: Displaying course count without non-thesis courses
- **WHEN** un docente tiene cero cursos distintos de Tesis asignados
- **THEN** la interfaz muestra el conteo numérico de cursos sin denominador y sin estado completado
