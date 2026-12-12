# Spec Delta

## REMOVED Requirements

### Requirement: Hierarchical Role Resolution for Horarios FISI
**Reason**: Se elimina el mapeo de `DIRECTOR_ESCUELA` hacia `direccion`; únicamente `DEPARTAMENTO` debe mapearse a `direccion`.
**Migration**: Usar el requerimiento actualizado `Hierarchical Role Resolution` donde `DEPARTAMENTO` $\rightarrow$ `direccion`.

## ADDED Requirements

### Requirement: Hierarchical Role Resolution
El sistema SHALL evaluar el arreglo de roles provisto en los claims del token de Keycloak (`roles` o `realm_access.roles`) junto con el rol de cliente `sagd-horario-docentes:ACCESS`, mapeándolos al rol efectivo de la aplicación siguiendo una jerarquía estricta: `ADMIN` $\rightarrow$ `admin`, `DEPARTAMENTO` $\rightarrow$ `direccion`, y `DOCENTE` $\rightarrow$ `docente`.

#### Scenario: User with ADMIN role resolves to admin
- **WHEN** los roles del usuario en Keycloak incluyen `ADMIN` y posee el rol de cliente `ACCESS`
- **THEN** el sistema asigna el rol efectivo `admin` otorgando acceso a la administración global de horarios y usuarios

#### Scenario: User with DEPARTAMENTO resolves to direccion
- **WHEN** los roles del usuario incluyen `DEPARTAMENTO` y no incluyen `ADMIN`
- **THEN** el sistema asigna el rol efectivo `direccion` permitiendo la revisión y aprobación de horarios y la configuración del catálogo

#### Scenario: User with only DIRECTOR_ESCUELA is denied access
- **WHEN** los roles del usuario incluyen únicamente `DIRECTOR_ESCUELA` (sin `ADMIN`, `DEPARTAMENTO` ni `DOCENTE`)
- **THEN** el sistema no asigna ningún rol efectivo y deniega el acceso con error HTTP 403 Forbidden

#### Scenario: User with DOCENTE role resolves to docente
- **WHEN** los roles del usuario incluyen exclusivamente `DOCENTE` y posee el rol de cliente `ACCESS`
- **THEN** el sistema asigna el rol efectivo `docente` permitiendo el registro y envío de disponibilidad horaria

#### Scenario: User with multiple roles resolves to highest privilege
- **WHEN** un usuario posee múltiples roles en Keycloak (ej. `["DOCENTE", "DEPARTAMENTO"]`)
- **THEN** el sistema asigna el rol efectivo de mayor privilegio (`direccion`), vinculando simultáneamente su departamento y perfil docente si está registrado

## MODIFIED Requirements

### Requirement: Route Protection and Access Redirection
El middleware de Next.js SHALL verificar la validez de la sesión BFF en cada solicitud a rutas protegidas, redirigiendo solicitudes no autenticadas a `/sign-in`, canalizando a los usuarios autenticados a la vista correspondiente según su rol efectivo y redirigiendo a `/direction` cuando un usuario con rol `direccion` intente acceder a `/teacher`.

#### Scenario: Unauthenticated request to protected route
- **WHEN** un usuario sin sesión activa intenta acceder a `/teacher`, `/direction` o `/onboarding`
- **THEN** el middleware intercepta la solicitud y redirige inmediatamente al usuario a `/sign-in`

#### Scenario: Authenticated docente visiting root redirects to teacher portal
- **WHEN** un usuario autenticado con rol efectivo `docente` visita la ruta raíz `/`
- **THEN** el sistema lo redirige automáticamente a `/teacher`

#### Scenario: Authenticated direccion or admin visiting root redirects to direction portal
- **WHEN** un usuario autenticado con rol efectivo `direccion` o `admin` visita la ruta raíz `/`
- **THEN** el sistema lo redirige automáticamente a `/direction`

#### Scenario: Authenticated direccion visiting /teacher redirects to /direction
- **WHEN** un usuario autenticado con rol efectivo `direccion` navega a `/teacher`
- **THEN** el sistema lo redirige automáticamente a `/direction`

#### Scenario: Authenticated user visiting sign-in page
- **WHEN** un usuario con sesión activa navega a `/sign-in`
- **THEN** el sistema lo redirige a la ruta principal que corresponde a su rol efectivo sin mostrar el formulario de login
