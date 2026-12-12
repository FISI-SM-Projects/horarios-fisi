# direction-workspace Specification

## Purpose

Define las vistas habilitadas, restricciones de navegación y comportamiento del panel de auditoría para los usuarios con rol efectivo `direccion` en el portal de gestión académica, preservando sin cambios los accesos de `admin` y `docente`.

## Requirements

### Requirement: Vistas habilitadas para el rol direccion
El sistema SHALL habilitar para los usuarios con rol efectivo `direccion` únicamente las vistas `/direction` y `/direction/settings`, ocultando en la barra lateral los enlaces a `/teacher`, `/direction/users` y `/direction/audit`.

#### Scenario: Navegación lateral para usuario direccion
- **WHEN** un usuario autenticado con rol efectivo `direccion` visualiza el menú lateral
- **THEN** solo se muestran las opciones "Dirección" (`/direction`) y "Configuración" (`/direction/settings`), sin mostrar "Docente", "Usuarios" ni "Auditoría"

#### Scenario: Acceso de direccion a /direction/settings
- **WHEN** un usuario con rol efectivo `direccion` navega a `/direction/settings`
- **THEN** el sistema muestra la vista de configuración institucional y catálogo de cursos con capacidad de guardar periodo académico, cerrar/reabrir periodo, importar CSV y suspender o reactivar cursos

#### Scenario: Preservación de vistas para admin y docente
- **WHEN** un usuario con rol efectivo `admin` o `docente` accede al sistema
- **THEN** el sistema mantiene intactos sus permisos y vistas actuales (`admin` conserva `/teacher`, `/direction`, `/direction/users`, `/direction/audit` y `/direction/settings`; `docente` conserva `/teacher`)

### Requirement: Redirección de /teacher para usuarios direccion
El sistema SHALL impedir el acceso del rol `direccion` a la vista `/teacher`, redirigiendo automáticamente hacia `/direction`.

#### Scenario: Usuario direccion intenta acceder directamente a /teacher
- **WHEN** un usuario autenticado con rol efectivo `direccion` navega a `/teacher`
- **THEN** el sistema lo redirige automáticamente a `/direction`

### Requirement: Desplazamiento vertical en el panel de auditoría de /direction
El sistema SHALL permitir el desplazamiento vertical dentro de la pestaña "Auditoría" del panel de inspección en `/direction` cuando la cantidad de eventos exceda el alto visible del contenedor.

#### Scenario: Scroll en el historial de auditoría de un docente
- **WHEN** un usuario en `/direction` selecciona la pestaña "Auditoría" para un docente con múltiples eventos registrados que superan el alto del panel
- **THEN** el panel de auditoría permite desplazarse verticalmente hacia abajo para revisar todo el historial de eventos sin quedar recortado
