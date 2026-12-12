# Spec Delta

## MODIFIED Requirements

### Requirement: Multi-file CSV Ingestion and Column Validation
El sistema SHALL permitir la carga simultánea de uno o varios archivos CSV para poblar el catálogo de cursos, verificando que cada archivo contenga obligatoriamente las columnas: `name`, `school`, `is_thesis`, `code`, `cycle`, `credits`, `course_type` y `curriculum`. Asimismo, el campo `school` SHALL pertenecer al conjunto admitido de escuelas (`EPIS`, `EPISW`, `EPCC`, `EPIA`, `EEG`) y el nombre (`name`) SHALL ser normalizado a mayúsculas sin tildes ni acentos.

#### Scenario: Valid multi-file CSV upload
- **WHEN** el usuario autorizado selecciona múltiples archivos CSV que cumplen con todas las columnas requeridas
- **THEN** el sistema procesa y combina las filas de todos los archivos sin errores de estructura

#### Scenario: Normalization of course name to uppercase without diacritics
- **WHEN** una fila contiene un nombre como `Redacción y Técnicas de Comunicación Efectiva I` o `Cálculo I`
- **THEN** el sistema almacena el nombre normalizado como `REDACCION Y TECNICAS DE COMUNICACION EFECTIVA I` y `CALCULO I`

#### Scenario: Invalid school code in row
- **WHEN** una fila contiene un valor de escuela fuera del catálogo admitido (`EPIS`, `EPISW`, `EPCC`, `EPIA`, `EEG`)
- **THEN** el sistema rechaza la fila emitiendo una observación de validación indicando la escuela no reconocida

#### Scenario: Missing required column in one of the files
- **WHEN** alguno de los archivos CSV cargados carece de una o más columnas obligatorias
- **THEN** el sistema rechaza el archivo indicando el nombre de la columna faltante y el archivo infractor

#### Scenario: Invalid data type in row
- **WHEN** una fila contiene valores no parseables como booleanos en `is_thesis` o enteros fuera de rango en `cycle` o `credits`
- **THEN** el sistema registra una observación de error especificando el archivo, número de fila y campo inválido

### Requirement: Deterministic Lowercase ID Construction
El sistema SHALL generar el identificador único (`id`) de cada curso combinando la escuela y el código en minúsculas bajo el formato `<school>-<code>` (por ejemplo: `eeg-ino101` o `epis-201230301`).

#### Scenario: Generating standard course ID
- **WHEN** se procesa un curso con escuela `EEG` y código `INO101`
- **THEN** el sistema genera el identificador canónico `eeg-ino101`

#### Scenario: Normalization of whitespace and diacritics in ID
- **WHEN** la escuela o el código contienen espacios superfluos o caracteres con mayúsculas
- **THEN** el sistema normaliza el texto a minúsculas y produce un identificador alfanumérico coherente sin espacios

## ADDED Requirements

### Requirement: Exclusividad del catálogo CSV en /direction/settings
El sistema SHALL eliminar la creación manual de cursos individuales en `/direction/settings`, manteniendo la carga de archivos CSV como único mecanismo para registrar o actualizar cursos en el catálogo.

#### Scenario: Ausencia de formulario de creación manual en configuración
- **WHEN** un usuario con rol `direccion` o `admin` accede a `/direction/settings`
- **THEN** la interfaz muestra la carga de cursos por CSV y la tabla de configuración de catálogo, sin formulario para crear cursos manualmente

### Requirement: Suspensión y reactivación masiva de cursos por escuela
El sistema SHALL permitir en `/direction/settings` suspender o reactivar masivamente todos los cursos pertenecientes a una escuela seleccionada (por ejemplo `EEG`), además de mantener la suspensión y reactivación individual por curso.

#### Scenario: Suspensión masiva de cursos de una escuela
- **WHEN** un usuario con rol `direccion` o `admin` ejecuta la acción masiva de suspender para una escuela (ej. `EEG`)
- **THEN** todos los cursos de dicha escuela pasan a estado inactivo (`active = false`) y dejan de estar disponibles para nuevas selecciones

#### Scenario: Reactivación masiva de cursos de una escuela
- **WHEN** un usuario con rol `direccion` o `admin` ejecuta la acción masiva de reactivar para una escuela
- **THEN** todos los cursos de dicha escuela pasan a estado activo (`active = true`) y vuelven a estar disponibles para selección

#### Scenario: Auditoría consolidada por operación masiva
- **WHEN** se ejecuta una suspensión o reactivación masiva de cursos de una escuela
- **THEN** el sistema registra únicamente un evento de auditoría consolidado indicando la escuela, el estado aplicado y la cantidad de cursos afectados, sin generar eventos individuales por cada curso

#### Scenario: Preservación de cursos previamente seleccionados por docentes
- **WHEN** uno o más cursos son suspendidos (individualmente o de forma masiva por escuela)
- **THEN** los docentes que habían elegido previamente esos cursos los conservan en su perfil y asignación sin ser eliminados
