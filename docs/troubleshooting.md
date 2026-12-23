# Guía de Troubleshooting en Producción

Este documento recopila los problemas más frecuentes al desplegar **Disponibilidad Docente FISI - UNMSM** con Docker Compose junto a Keycloak y PostgreSQL, junto con los comandos de diagnóstico y sus soluciones.

---

## 1. Error `503` en `POST /sagd-horario-docentes/api/auth/login`

### Síntoma
Al intentar iniciar sesión, el endpoint `/api/auth/login` responde HTTP `503` con el mensaje:
> `"No se pudo conectar con el servicio de autenticación institucional."`

### Diagnóstico
Ejecuta una prueba de conexión desde **dentro** del contenedor `app` (que funcione en el navegador o en el host no garantiza que funcione dentro de Docker):

```bash
docker compose exec app node -e "
  const url = process.env.KEYCLOAK_URL?.replace(/\/+$/, '');
  const realm = process.env.KEYCLOAK_REALM;
  const endpoint = url + '/realms/' + realm + '/protocol/openid-connect/token';
  console.log('Endpoint:', endpoint);
  fetch(endpoint, { method: 'POST' })
    .then(async r => console.log('HTTP Status:', r.status, await r.text()))
    .catch(e => console.error('ERROR:', e.message, '\nCAUSE:', e.cause));
"
```

*Resultado esperado si hay conectividad:* `HTTP Status: 400` (`invalid_request`, normal porque el `POST` va sin cuerpo).

### Causas y soluciones

- **`ECONNREFUSED 127.0.0.1:443` (o `127.0.0.1:80`):**
  - **Causa:** El dominio público configurado en `KEYCLOAK_URL` se resuelve a `127.0.0.1` dentro del contenedor, o `KEYCLOAK_URL` usa `localhost`. Dentro de Docker, `127.0.0.1` apunta al propio contenedor `app`.
  - **Solución (si Keycloak corre en el mismo servidor Docker):** Conecta el servicio `app` a la red Docker de Keycloak (ej. `fisi_keycloak_net`) y usa la URL interna del contenedor:
    ```yaml
    # docker-compose.yml
    services:
      app:
        networks:
          - default
          - fisi_keycloak_net

    networks:
      fisi_keycloak_net:
        external: true
    ```
    ```env
    # .env
    KEYCLOAK_URL=http://fisi-keycloak:8080/auth
    ```
    *(Además evita chocar con reglas `allow/deny` de Nginx sobre `/auth`.)*

- **`ENOTFOUND` / `ETIMEDOUT`:**
  - **Causa:** El contenedor no resuelve el DNS o el firewall bloquea el *hairpin NAT* hacia la IP pública del mismo servidor.
  - **Solución:** Conectar por red interna Docker (opción recomendada arriba) o mapear el dominio con `extra_hosts` en `docker-compose.yml`.

- **`UNABLE_TO_VERIFY_LEAF_SIGNATURE` / `SELF_SIGNED_CERT_IN_CHAIN`:**
  - **Causa:** Certificado TLS autofirmado o cadena intermedia incompleta en el proxy de Keycloak.
  - **Solución:** Corregir la cadena TLS en Nginx o usar la red interna HTTP entre contenedores.

---

## 2. Error `500`: `"Error inesperado al iniciar sesión institucional."`

### Síntoma
Keycloak sí recibe la petición y emite el token (se ven logs en `fisi-keycloak`), pero `/api/auth/login` responde HTTP `500`.

### Causa
Ocurre después de autenticar en Keycloak, generalmente al sincronizar el usuario en PostgreSQL (`syncInstitutionalUser`) o porque falta ejecutar la migración del esquema.

### Diagnóstico y solución
1. Revisa el detalle exacto en los logs de la aplicación:
   ```bash
   docker compose logs --tail=50 app
   ```
2. Verifica el estado del esquema mediante el endpoint de salud:
   ```bash
   curl -i http://127.0.0.1:3000/sagd-horario-docentes/api/health
   ```
3. Si faltan tablas (ej. `relation "app_users" does not exist`), ejecuta la migración:
   ```bash
   docker compose exec app node migrate.mjs
   ```

---

## 3. Error `password authentication failed for user "..."` (`28P01`)

### Síntoma
Al ejecutar `docker compose exec app node migrate.mjs` o al iniciar sesión falla la autenticación contra PostgreSQL con código `28P01`.

### Diagnóstico
Verifica qué IP resuelve el hostname `postgres` dentro de `app` y si los intentos llegan realmente al contenedor `horarios-fisi-postgres`:

```bash
docker compose exec app node -e "
  console.log('DATABASE_URL:', JSON.stringify(process.env.DATABASE_URL));
  require('dns').lookup('postgres', { all: true }, (e, addrs) => console.log('DNS postgres:', e, addrs));
"
docker compose logs --tail=20 postgres
```

### Causas y soluciones

- **Colisión de alias DNS `postgres` en redes Docker compartidas (la más común si `app` está en `fisi_keycloak_net`):**
  - **Causa:** Si otro stack conectado a `fisi_keycloak_net` (como `fisi-keycloak-db`) también tiene su servicio nombrado `postgres`, Docker DNS puede resolver `postgres` hacia la base de datos equivocada y en los logs de `horarios-fisi-postgres` no aparecerá ningún intento fallido.
  - **Solución:** Usar el `container_name` único (`horarios-fisi-postgres`) en `DATABASE_URL` dentro de `docker-compose.yml`:
    ```yaml
    DATABASE_URL: postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@horarios-fisi-postgres:5432/${POSTGRES_DB:-horarios_fisi}
    ```
    Luego recrear el contenedor:
    ```bash
    docker compose up -d
    docker compose exec app node migrate.mjs
    ```

- **Volumen `postgres_data` inicializado con credenciales anteriores:**
  - **Causa:** PostgreSQL solo crea `POSTGRES_USER` y `POSTGRES_PASSWORD` la primera vez que el volumen está vacío.
  - **Solución (si no hay datos que conservar):**
    ```bash
    docker compose down -v
    docker compose up -d
    docker compose exec app node migrate.mjs
    ```
  - *(Si ya existen datos, actualizar la contraseña manualmente dentro de `postgres` con `ALTER USER ... WITH PASSWORD '...';`.)*

- **Caracteres especiales en `POSTGRES_PASSWORD`:**
  - **Causa:** Caracteres como `@`, `:`, `/`, `#`, `?`, `%` o `&` rompen el parseo de la URI `postgresql://user:pass@host:5432/db`.
  - **Solución:** Usar contraseña alfanumérica o codificarla en URL-encoding.

---

## 4. La sesión no se guarda en el navegador en producción

### Causa
Con `NODE_ENV=production`, la cookie de sesión (`horarios_session`) se emite con `secure: true`. Si se accede al contenedor directamente por HTTP plano (`http://IP:3000`), el navegador rechazará la cookie.

### Solución
Asegurar que el acceso en producción pase siempre por un reverse proxy (Nginx) con **HTTPS/TLS** habilitado hacia el puerto `3000` del contenedor.

---

## 5. Checklist rápido de verificación

```bash
# 1. Levantar servicios
docker compose up -d

# 2. Aplicar esquema inicial en PostgreSQL
docker compose exec app node migrate.mjs

# 3. Verificar salud de app + DB
curl -i http://127.0.0.1:3000/sagd-horario-docentes/api/health

# 4. Monitorear logs en tiempo real
docker compose logs -f app
```
