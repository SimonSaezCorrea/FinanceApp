# Despliegue de fik en producción

Guía paso a paso para publicar fik en `mifik.cl`. Los archivos que usa viven en `deploy/` y el
despliegue automático en `.github/workflows/deploy.yml`.

## Arquitectura

```
Usuario (Chile)
   │ HTTPS
Cloudflare ─── mifik.cl ─────► Cloudflare Pages (landing, apps/landing)
   │       └── app.mifik.cl ─► Cloudflare Pages (app, apps/web)
   │ HTTPS · certificado de origen · Authenticated Origin Pulls
   ▼ api.mifik.cl
EC2 t4g.small, AWS Chile (sa-west-1)
   Docker: Caddy (TLS) → API NestJS
   │ red privada de AWS, TLS
   ▼
RDS PostgreSQL 16 db.t4g.micro (sa-west-1): 5432 solo para el servidor y las IP admitidas
```

- **Solo Cloudflare llega al servidor:** el security group abre el puerto 443 solo a las IP de
  Cloudflare, y Caddy exige el certificado de cliente de Cloudflare. No hay puerto SSH: al servidor
  se entra con AWS Systems Manager (Session Manager).
- **Sin load balancer ni NAT Gateway** (cada uno sumaría ~US$16–32/mes).
- **ARM (Graviton):** ~20% más barato; GitHub Actions construye la imagen para `linux/arm64`.
- **Costo (precios de AWS, 2026-12-27, 730 h/mes, sin impuestos):** EC2 US$13,5 + disco 20 GB US$1,8 + IP
  pública US$4,0 + RDS US$12,8 + disco RDS 20 GB US$2,5 ≈ **US$35/mes**. Todo se cobra por hora de
  existencia, no por uso. Salida a internet: 100 GB al mes gratis, después US$0,15/GB.
- **Región Chile desde el 2026-12-27.** Se empezó en Ohio (2026-10-11) porque AWS no tenía Chile y São
  Paulo costaba ≈ US$55; Chile cuesta ≈ 10 % más que Ohio. Cómo se hizo la mudanza:
  `docs/MIGRACION_CHILE.md`; en Ohio solo queda el envío de correos de las alarmas. **Latencia real:** el servidor está a ~14 ms de Santiago, pero la API
  pasa por Cloudflare, y una conexión chilena puede entrar por su nodo de Buenos Aires (~150 ms, medido
  el 2026-12-27): una llamada tarda ~180 ms.

## 1. Cuenta de AWS

1. Crear la cuenta con `mifik.general@gmail.com` (Gmail con verificación en dos pasos).
2. **MFA en el usuario raíz** (_Security credentials → Assign MFA device_).
3. Un **usuario administrador** aparte para el día a día (IAM Identity Center o IAM). El raíz
   queda solo para facturación.
4. **Alerta de presupuesto:** _Billing → Budgets_ → US$45/mes, aviso al 80% y al 100% (y al 100%
   proyectado). Es una alarma, no un tope: AWS sigue cobrando.
5. Región arriba a la derecha: **South America (Chile) `sa-west-1`**. Todo va ahí. Es una región
   _opt-in_: se activa una vez en _Account → AWS Regions_ (o `aws account enable-region`) y tarda minutos.

## 2. Red y firewalls (VPC por defecto)

En **EC2 → Security Groups** crear dos grupos en la VPC por defecto:

| Nombre    | Entrada                                               | Para        |
| --------- | ----------------------------------------------------- | ----------- |
| `fik-api` | (vacío por ahora; el paso 6 abre el 443 a Cloudflare) | El servidor |
| `fik-db`  | PostgreSQL (5432) desde el security group `fik-api`   | La base     |

La salida de ambos queda como viene (todo permitido): el servidor necesita descargar imágenes y
consultar mindicador.cl e IPinfo.

## 3. Base de datos (RDS)

**RDS → Create database:**

- Standard create · **PostgreSQL 16** (la misma versión que CI y local).
- Plantilla: **Free tier** o **Dev/Test**, **Single-AZ**.
- Identificador: `fik-db`. Usuario maestro: `fik_admin`, contraseña generada y guardada en un gestor
  de contraseñas.
- Instancia: **db.t4g.micro**. Almacenamiento: **gp3, 20 GB**, autoescalado hasta 50 GB.
- Conectividad: VPC por defecto, security group **`fik-db`** (quitar el `default`). Se creó con
  **Public access: No**. Entre el 2026-10-11 y el 2026-11-04 estuvo en **Yes** para usar DBeaver;
  volvió a **No** y desde un PC se llega por un túnel de Session Manager a través del servidor (ver
  "Ver la base desde un PC" más abajo). El security group solo abre el 5432 a `fik-api`, y RDS exige
  TLS (una conexión sin cifrar se rechaza).
- Nombre inicial de la base: **`fik`**.
- Respaldos automáticos: **1 día**, por decisión (2026-10-11): restauración a cualquier minuto de
  las últimas 24 h; subirlo si hace falta (`aws rds modify-db-instance --db-instance-identifier
fik-db --backup-retention-period 7 --apply-immediately`, requiere el plan pagado de AWS: el
  gratuito lo limita a 1). Cifrado: **activado**. **Deletion protection: activado**. PostgreSQL
  16.15.

Al terminar, copiar el **endpoint** (`fik-db.xxxx.sa-west-1.rds.amazonaws.com`).

**Usuarios de la base** (2026-10-11, `deploy/aws/db-roles.sql`, correrlo una vez como `fik_admin`
con las contraseñas de Parameter Store; volver a correrlo es seguro):

| Usuario       | Lo usa                                         | Puede                                         |
| ------------- | ---------------------------------------------- | --------------------------------------------- |
| `fik_app`     | el API y el seed del catálogo (`DATABASE_URL`) | leer y escribir filas; no crear/borrar tablas |
| `fik_migrate` | las migraciones (`DIRECT_DATABASE_URL`)        | dueño del esquema y de todas las tablas       |
| `fik_admin`   | administración (DBeaver); nunca el servidor    | todo (usuario maestro de RDS)                 |

Las tablas que creen migraciones futuras le dan permisos a `fik_app` solas (default privileges).

## 4. Registro de imágenes (ECR)

**ECR → Create repository:** privado, nombre **`fik-api`**, _Scan on push_ activado.
Luego, en _Lifecycle policy_: conservar solo las **últimas 10 imágenes**.

## 5. Permisos (IAM)

### 5a. Rol del servidor

**IAM → Roles → Create role** → _AWS service_ → **EC2**. Políticas administradas:

- `AmazonSSMManagedInstanceCore` (entrar por Session Manager y recibir los despliegues)
- `AmazonEC2ContainerRegistryReadOnly` (descargar la imagen del API)

Y una política en línea con `deploy/aws/api-ec2-parameters-policy.json` (reemplazando
`ACCOUNT_ID`): leer los parámetros `/fik/prod/*`, de donde sale `api.env`, y **nunca** `/fik/admin/*`.

Nombre: `fik-api-ec2`.

### 5a-bis. Bucket de adjuntos: exclusivo de mifik

El bucket de comprobantes (`S3_BUCKET`) **no se comparte con nada más**: ni backups, ni logs, ni
otro sistema. Cada noche el mantenimiento (`SweepOrphanObjectsCommand`) lista hasta 20.000 objetos y
trata como huérfano —y encola para borrar— todo objeto cuya llave es un UUID, tenga o no fila en
`transaction-attachment` y tenga más de 24 h. Un archivo ajeno con nombre UUID en ese bucket se
borraría. El permiso del servidor sobre el bucket debe ser solo `s3:PutObject`, `s3:GetObject`,
`s3:DeleteObject` y `s3:ListBucket` de ESE bucket. Si hace falta guardar otra cosa, se crea otro bucket.

### 5b. GitHub Actions sin claves (OIDC)

1. **IAM → Identity providers → Add provider:** OpenID Connect,
   URL `https://token.actions.githubusercontent.com`, audience `sts.amazonaws.com`.
2. **IAM → Roles → Create role → Custom trust policy:** pegar
   `deploy/aws/github-deploy-trust-policy.json` reemplazando `ACCOUNT_ID` (12 dígitos, arriba a la
   derecha en la consola). Solo el environment `production` de este repo, corriendo desde `main`,
   puede asumirlo. Para eso el `sub` del token OIDC incluye el `ref` (2026-11-15):
   `gh api -X PUT repos/SimonSaezCorrea/FinanceApp/actions/oidc/customization/sub -F use_default=false -f 'include_claim_keys[]=repo' -f 'include_claim_keys[]=context' -f 'include_claim_keys[]=ref'`
   → `sub` = `repo:SimonSaezCorrea/FinanceApp:environment:production:ref:refs/heads/main`. Si un
   deploy falla con `Not authorized to perform sts:AssumeRoleWithWebIdentity`, revisar que ambos
   lados coincidan; volver atrás = `use_default=true` y la política con el `sub` sin `:ref:…`.
3. Agregar una política en línea con `deploy/aws/github-deploy-permissions-policy.json`,
   reemplazando `ACCOUNT_ID` e `INSTANCE_ID` (este último se conoce en el paso 6; se puede volver a
   editar). Permite subir solo la imagen `fik-api` y enviar el comando de despliegue solo a ese
   servidor.
4. Nombre: `fik-github-deploy`. Copiar su **ARN**.

## 6. Servidor (EC2)

**EC2 → Launch instance:**

- Nombre `fik-api`. AMI **Amazon Linux 2023**, arquitectura **64-bit (Arm)**.
- Tipo **t4g.small** (2 GB de RAM).
- Key pair: **Proceed without a key pair** (no se usa SSH).
- Red: VPC por defecto, subred pública, **auto-assign public IP: Enable**, security group
  **`fik-api`**.
- Disco: **gp3, 20 GB**, cifrado.
- _Advanced → IAM instance profile:_ **`fik-api-ec2`**.

Después:

1. **Elastic IP** (_EC2 → Elastic IPs → Allocate_ → _Associate_ a `fik-api`), para que la IP no
   cambie si el servidor se reinicia. Copiar la IP y el **instance ID** (`i-...`).
2. **Abrir el 443 solo a Cloudflare:** desde **AWS CloudShell** (ícono `>_` arriba), subir
   `deploy/aws/cloudflare-sg.sh` y correr `bash cloudflare-sg.sh <id-del-sg-fik-api>`.
3. **Entrar al servidor:** _EC2 → la instancia → Connect → Session Manager → Connect_.
4. Preparar el servidor: crear `bootstrap-ec2.sh` con el contenido de `deploy/aws/bootstrap-ec2.sh`
   (por ejemplo `sudo tee /tmp/bootstrap-ec2.sh` y pegar) y correr `sudo bash /tmp/bootstrap-ec2.sh`.
   Instala Docker y Compose y descarga a `/opt/fik/certs` los certificados de RDS y de Cloudflare.

## 7. Cloudflare: `api.mifik.cl`

1. **Certificado de origen:** _SSL/TLS → Origin Server → Create Certificate_ → RSA, hostnames
   `api.mifik.cl`, validez 15 años. Guardar el certificado en el servidor como
   `/opt/fik/certs/origin.pem` y la clave como `/opt/fik/certs/origin.key`
   (`sudo chmod 600 /opt/fik/certs/origin.key`). **La clave no se vuelve a mostrar** y nunca va al
   repo.
2. **Authenticated Origin Pulls con certificado PROPIO** (desde 2026-11-12). Con la CA _compartida_
   de Cloudflare, cualquier cuenta de Cloudflare podía llegar al origen saltándose las reglas de la
   zona; ahora Cloudflare presenta un certificado de cliente que es solo de `mifik.cl`, y Caddy confía
   **solo** en él (`trust_pool file /certs/origin-pull-mifik.pem`). El certificado público está en el
   repo (`deploy/origin-pull-mifik.pem`, autofirmado, `extendedKeyUsage=clientAuth`, **vence el
   2029-11-11**) y se copia a `/opt/fik/certs/`; la clave privada solo la tiene Cloudflare.
   Estado en Cloudflare: la configuración de zona `tls_client_auth` = on, y _AOP por zona_ activada
   con ese certificado (API `zones/<zona>/origin_tls_client_auth` y `.../settings` → `enabled: true`).
   **Rotarlo** (antes de que venza, y si la clave pudo filtrarse), sin cortar la API:
   1. Generar el nuevo (fuera del repo):

      ```sh
      openssl req -x509 -newkey rsa:2048 -nodes -keyout aop.key -out aop.pem -days 1095 \
        -subj "/O=mifik/CN=Cloudflare origin pull for mifik.cl" \
        -addext "basicConstraints=critical,CA:FALSE" \
        -addext "keyUsage=critical,digitalSignature,keyEncipherment" \
        -addext "extendedKeyUsage=clientAuth"
      ```

   2. En el servidor, Caddy confía en el viejo Y el nuevo (`trust_pool file <viejo> <nuevo>`) y se
      recarga. **Escribir el Caddyfile con `cat nuevo > Caddyfile`, nunca `sed -i`/`mv`**: el contenedor
      monta ese único archivo por inodo y un archivo nuevo no lo ve (el reload dice "config is
      unchanged"); comprobarlo con `docker exec fik-caddy-1 grep trust_pool /etc/caddy/Caddyfile`.
   3. Subir el nuevo a la zona (POST `origin_tls_client_auth` con certificado y clave), esperar
      `status: active`. Cloudflare usa el más reciente.
   4. Verificar `https://api.mifik.cl/api/v1/health` = 200 varias veces, dejar solo el nuevo en
      Caddy, verificar otra vez, borrar el viejo de Cloudflare y la clave local.

   **No** desactivar la AOP por zona dejando un certificado subido: el 2026-11-12 eso dio 520 durante
   minutos.

3. **DNS:** registro **A** `api` → la Elastic IP, con la nube **naranja** (proxied).
4. El modo SSL/TLS ya está en **Completo (Estricto)** y "Usar siempre HTTPS" activado.

## 8. Archivos del servidor (`/opt/fik`)

Con Session Manager (o `aws ssm send-command`), crear en `/opt/fik`:

| Archivo                 | Desde                       | Notas                               |
| ----------------------- | --------------------------- | ----------------------------------- |
| `docker-compose.yml`    | `deploy/docker-compose.yml` | tal cual                            |
| `Caddyfile`             | `deploy/Caddyfile`          | tal cual                            |
| `deploy.sh`             | `deploy/deploy.sh`          | `sudo chmod 700 /opt/fik/deploy.sh` |
| `deploy.env`            | `deploy/deploy.env.example` | con el registry de ECR              |
| `render-api-env.sh`     | `deploy/aws/`               | escribe `api.env` (ver abajo)       |
| `render-logs-config.sh` | `deploy/aws/`               | prepara el envío de logs (abajo)    |
| `vector.yaml`           | `deploy/vector.yaml`        | plantilla del recolector de logs    |

**`api.env` no se escribe a mano.** Las variables del API viven en **Parameter Store**
(Systems Manager → Parameter Store → Chile, gratis): **cada parámetro `/fik/prod/<NOMBRE>` es una
variable del API con ese nombre**: _SecureString_ para secretos, _String_ para el resto.
`render-api-env.sh` las lee todas y escribe `/opt/fik/api.env` (chmod 600); `deploy.sh` lo corre
antes de cada despliegue, así que **agregar o cambiar una variable = crear o editar el parámetro y
desplegar**. Si falta una obligatoria, aborta sin tocar el archivo ni el API en marcha.

- El grupo `DATABASE_*` no se copia tal cual: arma las conexiones. `DATABASE_HOST` (endpoint de RDS),
  `DATABASE_APP_PASSWORD` (`fik_app`), `DATABASE_MIGRATE_PASSWORD` (`fik_migrate`) y
  la del maestro, que vive **fuera** de esta ruta: `/fik/admin/DATABASE_ADMIN_PASSWORD`. El rol del
  servidor tiene un _Deny_ explícito sobre `/fik/admin/*` (la política administrada
  `AmazonSSMManagedInstanceCore` le deja leer cualquier parámetro de la cuenta, y un Deny explícito
  gana).
- Secretos (cada uno `openssl rand -base64 48`; `MFA_ENCRYPTION_KEY` con `openssl rand -hex 32`),
  **distintos a los de desarrollo**: los de `deploy/api.env.example`. Parameter Store es su
  respaldo: perder `MFA_ENCRYPTION_KEY` o `IDENTIFIER_HASH_SECRET` deja ilegibles datos guardados.
- Configuración (_String_): `CORS_ORIGIN`, `PASSKEY_RP_ID`, `TRUST_PROXY_HOPS`, `PUBLIC_SITE_URL`,
  `JWT_ACCESS_EXPIRES`, `JWT_REFRESH_EXPIRES`, `EMAIL_FROM`, `EMAIL_REPLY_TO`.
- `IPINFO_TOKEN` (opcional) si se quiere el país de cada sesión.
- `RESEND_API_KEY`: una clave **Sending access** restringida al dominio `mifik.cl` (nunca Full
  access). Sin ella el API arranca igual, pero no envía correos: verificar el correo y recuperar la
  contraseña responden `503 EMAIL_UNAVAILABLE`.
- `PUBLIC_SITE_URL=https://mifik.cl`: los enlaces de los correos abren páginas del sitio público
  (`/es/verify-email/`, `/es/reset-password/`). `EMAIL_FROM`/`EMAIL_REPLY_TO`: hoy ambos
  `contacto@mifik.cl` (sin el parámetro, el API usa `fik <no-reply@mifik.cl>` / `contacto@mifik.cl`).

## 9. Despliegue automático (GitHub Actions)

**Ramas:** se trabaja en **`dev`** (el CI corre en cada push, nunca despliega) y se integra a
**`main`** con merge: eso es lo único que publica. `.github/workflows/deploy.yml` corre cuando el
**CI pasa en `main`** y despliega **solo lo que cambió** desde el último despliegue exitoso:

| Destino | Se despliega si cambia                            | Cómo                                                      |
| ------- | ------------------------------------------------- | --------------------------------------------------------- |
| API     | `apps/api/`, `packages/{contracts,money,config}/` | imagen ARM → ECR → `deploy.sh` en EC2 por SSM             |
| App     | `apps/web/`, `packages/`                          | build en GitHub → `wrangler pages deploy` a `fik-app`     |
| Landing | `apps/landing/`, `packages/`                      | build en GitHub → `wrangler pages deploy` a `fik-landing` |

`package.json`, `pnpm-lock.yaml`, `turbo.json` o el propio workflow despliegan los tres. A mano:
_Actions → Deploy → Run workflow_ con `changed` / `all` / `api` / `web` / `landing`. **No despliega
`deploy/`**: los archivos del servidor (`/opt/fik`) se copian aparte (sección 8).

1. _Settings → Environments → New environment_: **`production`**, y en _Deployment branches and
   tags_ → **Selected branches and tags** → solo `main`. Es obligatorio: así ni un despliegue manual
   desde otra rama ni código ajeno llegan a producción (el rol de AWS solo confía en este
   environment). Opcional: _Required reviewers_, para aprobar cada despliegue a mano.
2. _Settings → Secrets and variables → Actions_:
   - Variables: `AWS_DEPLOY_ROLE_ARN` (ARN de `fik-github-deploy`), `AWS_API_INSTANCE_ID` (`i-...`),
     `AWS_REGION` (`sa-west-1`), `CLOUDFLARE_ACCOUNT_ID`.
   - Secret: `CLOUDFLARE_API_TOKEN`, un token de cuenta con **Cloudflare Pages · Edit** y nada más.
3. La primera imagen del API tarda ~15 min (emulación ARM); después usa caché.
4. **Documento SSM propio** (recomendado, 2026-11-12): con `AWS-RunShellScript` el rol de GitHub
   puede correr _cualquier_ comando como root en el servidor. `deploy/aws/fik-deploy-document.json`
   solo ejecuta `/opt/fik/deploy.sh <tag>`, y el tag debe tener 12 caracteres hex. En este orden,
   para no cortar ningún despliegue:
   1. Crear el documento (Chile):
      `aws ssm create-document --name fik-deploy --document-type Command --document-format JSON --content file://deploy/aws/fik-deploy-document.json --region sa-west-1`
   2. En el rol `fik-github-deploy`, permitir `ssm:SendCommand` también sobre
      `arn:aws:ssm:sa-west-1:<cuenta>:document/fik-deploy` (dejando por ahora `AWS-RunShellScript`).
   3. Crear la variable de Actions **`AWS_DEPLOY_DOCUMENT`** = `fik-deploy`. Desde ahí el workflow
      usa el documento.
   4. Después de un despliegue que funcione, quitar `AWS-RunShellScript` de la política. Queda como
      en `deploy/aws/github-deploy-permissions-policy.json`.

**Versiones de Novedades** (spec 038): cuando el despliegue termina bien y publicó novedades que
ningún tag tiene todavía (`packages/release-notes/releases/<slug>/`), el job `release-tag` crea el tag
anotado **`v1.N`** en el commit desplegado, con el día de Chile en su asunto
(`fik v1.2 · 2026-11-02`), y lo sube con el `GITHUB_TOKEN` (`contents: write`, solo ese job). Ese tag
**es** la versión: los builds de la app y del landing leen los tags (checkout con
`fetch-depth: 0`) para saber qué versión trajo cada novedad y su fecha; nadie escribe versión ni
fecha a mano. v1.0 es el lanzamiento (10 oct 2026, sin novedades), así que la primera es v1.1. Un
despliegue manual de una sola parte (`api`, `web`, `landing`) no crea tag. Si el tag falla, el
siguiente despliegue vuelve a intentarlo con su propia fecha. Ver las versiones:
`pnpm release-notes:versions`.

## 10. Landing y app (Cloudflare Pages)

Dos proyectos, **`fik-landing`** (_Custom domains_ → `mifik.cl`) y **`fik-app`** (`app.mifik.cl`),
rama de producción `main`. Están conectados al repo, pero con **los builds automáticos de Cloudflare
apagados**: los construye y sube el workflow de la sección 9, solo con el CI en verde. Las variables
de build (`VITE_*`, `PUBLIC_*`) están en `deploy.yml`, no en Cloudflare.

- **Rebuild programado del landing** (spec 033, `.github/workflows/landing-rates.yml`): dos veces
  al día (00:20 y 12:20 UTC, después de los registros de las 08:00 y 20:00 de Chile) construye el
  landing desde `main` y lo sube a `fik-landing`, para que el HTML de `/es/valor-uf/`,
  `/es/dolar-observado/` (y sus pares en inglés) y el bloque del home lleven el valor del día que
  leen los buscadores. Corre con `EXCHANGE_RATES_REQUIRED=true`: si la API no responde, el build
  **falla** y queda publicado el sitio anterior (un deploy normal, en cambio, construye sin valores y
  la página los pide al abrirse). Comparte el grupo de concurrencia `deploy` y es un workflow aparte
  para no mover la línea base de `deploy.yml`. Usa las mismas variables y secreto. Se puede correr a
  mano desde Actions → "Landing rates".
- La app es una SPA: sin `404.html` en su salida, Pages sirve `index.html` para cualquier ruta.
- Las URL **no llevan** `/api/v1` ni barra final.
- `public/_headers` agrega cabeceras de seguridad en ambos sitios.

## 11. Verificación

1. `https://api.mifik.cl/api/v1/health` responde `{"status":"ok"}`.
2. Llamar directo a la IP del servidor no responde (solo pasa Cloudflare).
3. En `https://mifik.cl`: crear una cuenta, iniciar sesión, llegar a `app.mifik.cl`.
4. En el navegador, las cookies `access_token`/`refresh_token` dicen **Secure** y **HttpOnly**.
5. Perfil → Seguridad muestra la sesión con su país (si hay `IPINFO_TOKEN`).
6. Registrarse con un correo propio: llega "Confirma tu correo" desde `no-reply@mifik.cl` y su
   enlace abre `mifik.cl/es/verify-email/` y confirma la dirección.
7. _Tipos de cambio_ tiene datos (el API los registra al arrancar y a las 8/12/16/20 h).

### Logs en Better Stack

El servicio `logs` de `docker-compose.yml` (Vector, `timberio/vector:0.64.0-alpine`, tope de 128 MB)
lee de solo lectura los archivos que Docker ya escribe por contenedor (`/var/lib/docker/containers`,
cada línea con el nombre del contenedor por la opción `tag`) y manda a Better Stack las de `api`,
`caddy` y `migrate`. No usa el socket de Docker ni toca el API. El API escribe en producción una
línea JSON por mensaje (`main.ts`), así que `level`, `context` y `message` llegan como campos.

- Parámetros, **fuera de `/fik/prod/`** para que el API nunca reciba el token:
  `/fik/logs/INGESTING_HOST` (_String_, el host de ingesta de la fuente) y
  `/fik/logs/SOURCE_TOKEN` (_SecureString_, el token de la fuente). El rol del servidor lee
  `/fik/logs/*` (`api-ec2-parameters-policy.json`).
- `render-logs-config.sh` (lo corre `deploy.sh`) escribe `/opt/fik/logs/vector.yaml` con el host y
  `/opt/fik/logs/secrets/source_token` (chmod 600). Sin los dos parámetros los borra y `deploy.sh`
  deja el recolector detenido: ningún log sale del servidor.
- La opción `tag` solo aplica a contenedores creados después: Caddy se recrea a mano una vez
  (`sudo docker compose up -d --force-recreate caddy`, unos segundos sin servicio); el API la toma en
  el siguiente despliegue.
- Ver si funciona: `sudo docker compose --profile logs logs --tail 50 logs`.

### Alarmas de CloudWatch

Seis alarmas (2026-11-04, nivel gratuito: hasta 10) avisan por correo con el tema SNS **`fik-alarms`**
(suscripción de `mifik.general@gmail.com`, confirmada desde el correo). Cada una avisa también cuando
vuelve a OK. **SNS en la región Chile no admite correo** (2026-12-27), así que las alarmas de Chile viajan por
EventBridge: regla `fik-alarms-forward` (Chile, rol `fik-alarms-forward`) → bus de Ohio → regla
`fik-alarms-chile` → el tema `fik-alarms` de **Ohio**, que envía el correo. No borrar esas piezas.

| Alarma                   | Condición                                               | Acción además del aviso |
| ------------------------ | ------------------------------------------------------- | ----------------------- |
| `fik-api-system-check`   | EC2: falla el chequeo de sistema 2 min seguidos         | **recover** (otro host) |
| `fik-api-instance-check` | EC2: falla el chequeo de la instancia 3 min seguidos    | **reboot**              |
| `fik-db-low-storage`     | RDS: menos de 2 GB libres (el disco autoescala a 50 GB) | —                       |
| `fik-db-low-memory`      | RDS: menos de 100 MB de memoria libre por 15 min        | —                       |
| `fik-db-high-cpu`        | RDS: CPU sobre 80 % por 15 min                          | —                       |
| `fik-db-low-cpu-credits` | RDS: menos de 20 créditos de CPU (t4g, ráfagas)         | —                       |

`recover` conserva el ID, la IP elástica, los volúmenes y el rol: el servidor vuelve tal cual. La
disponibilidad vista desde fuera (API, sitio, app) y los errores del API los vigila Better Stack.
Lo normal hoy (2026-11-04): ~200 MB de memoria libre, CPU ~4 %, 288 créditos, 18 GB libres.

## Dónde ver cada cosa

| Qué                              | Dónde                                                                                                |
| -------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Estado de la base (CPU, espacio) | AWS → RDS → Chile → `fik-db`                                                                         |
| Datos de la base                 | DBeaver/psql desde un PC (sección siguiente)                                                         |
| Variables del API                | AWS → Systems Manager → Parameter Store → Chile → `/fik/prod/*`                                      |
| `api.env` en uso                 | EC2 → `fik-api` → Connect → Session Manager → `sudo cat /opt/fik/api.env` (se genera, no se edita)   |
| Despliegues (API, app, landing)  | GitHub → Actions → Deploy                                                                            |
| Versiones publicadas de Pages    | Cloudflare → Workers & Pages → `fik-landing` / `fik-app` → Deployments                               |
| Logs del API                     | Better Stack → Telemetry → la fuente de fik; en el servidor, Session Manager → Mantenimiento (Logs)  |
| Costos                           | AWS → Billing → Bills (y el presupuesto `fik-monthly`, US$45, que avisa a `mifik.general@gmail.com`) |
| Alarmas (servidor y base)        | AWS → CloudWatch → Chile → Alarms (`fik-*`); avisan a `mifik.general@gmail.com` vía SNS de Ohio      |

## Ver la base desde un PC

La base no tiene dirección pública: se llega con un túnel de **Session Manager** que pasa por el
servidor `fik-api` (sin SSH ni puertos abiertos; queda registrado en CloudTrail).

1. Una vez por PC: instalar el **Session Manager plugin** (Windows: `winget install
Amazon.SessionManagerPlugin`, luego abrir una terminal nueva) y tener el AWS CLI con sesión
   (`aws login --profile claude`).
2. Abrir el túnel y dejar la terminal abierta mientras se usa (Ctrl+C lo cierra):
   `AWS_PROFILE=claude bash deploy/aws/db-tunnel.sh` → `localhost:15432` llega a la base (15432 para no
   chocar con el Postgres local de desarrollo en 5432; otro puerto: `db-tunnel.sh 25432`).
3. Certificado de la región: `https://truststore.pki.rds.amazonaws.com/sa-west-1/sa-west-1-bundle.pem`.
4. DBeaver → PostgreSQL: host `localhost`, puerto `15432`, base `fik`, usuario **`fik_readonly`**
   (contraseña: Parameter Store `/fik/admin/DATABASE_READONLY_PASSWORD`). Pestaña **SSL**: _Use SSL_,
   _Root certificate_ = el archivo del paso 3, _SSL mode_ = **`verify-ca`** (el certificado nombra el
   host de RDS, no `localhost`, así que `verify-full` falla; `verify-ca` igual comprueba que es RDS).
5. `fik_readonly` solo mira: toda transacción suya es de solo lectura y no tiene permiso de
   escritura sobre ninguna tabla. Para corregir algo a propósito, una **segunda conexión** con
   `fik_admin` (`/fik/admin/DATABASE_ADMIN_PASSWORD`): lo que se modifique o borre ahí es real.
6. **Nada del repo se conecta a producción desde un PC:** el API, el CLI de Prisma (toda migración,
   incluido `migrate dev`) y el seed se niegan a arrancar si la URL apunta a RDS y
   `NODE_ENV` no es `production` (`apps/api/src/infra/config/production-database.ts`). Para hacer
   algo deliberado contra producción hay que escribir `NODE_ENV=production` a propósito.

## Mantenimiento

- **Logs:** EC2 → `fik-api` → Conectar → **Administrador de sesiones de SSM** (no "Conexión de la
  instancia EC2": esa usa SSH y el puerto 22 está cerrado a propósito) →
  `sudo docker logs -f --tail 200 $(sudo docker ps -qf label=com.docker.compose.service=api)`.
  El contenedor se busca por etiqueta porque su nombre cambia en cada despliegue (`fik-api-1`,
  `-2`…), y `docker compose logs` no sirve sin exportar `API_IMAGE`. Caddy: `sudo docker logs --tail
100 fik-caddy-1`. En producción el API registra `log`/`warn`/`error`, no el `debug` de cada
  petición; para verlo un rato, el parámetro `/fik/prod/LOG_LEVEL` = `debug` y desplegar.
- **Despliegue sin corte (2026-10-11):** `deploy.sh` arranca el API nuevo junto al viejo, espera a
  que esté sano y recién entonces apaga el viejo (SIGTERM, hasta 30 s para terminar lo que tiene en
  curso). Si el nuevo no queda sano, lo borra y el viejo sigue atendiendo. Caddy reparte entre todos
  los contenedores `api` y reintenta en otro una conexión rechazada. Medido: 1.322 de 1.322 consultas
  bien durante un despliegue. **Dos reglas que lo hacen posible:** (1) una migración corre antes del
  cambio, así que no puede borrar ni renombrar algo que la versión anterior usa (primero agregar,
  quitar en un despliegue siguiente); (2) la app se publica antes que el API, así que un cambio de
  contrato debe aceptar clientes viejos y nuevos. Cambios al Caddyfile: `deploy.sh` lo recarga sin
  reiniciar Caddy. Durante ~1 minuto corren los dos contenedores: evitar desplegar justo a las 00:00
  (hora de Chile), cuando corre el cierre de facturaciones programadas.
- **Desplegar a mano o volver a una versión anterior:** `sudo /opt/fik/deploy.sh <tag>` (los tags
  son el commit corto; ver ECR). Ojo: una migración ya aplicada no se deshace sola.
- **Respaldos:** RDS guarda 1 día con restauración a cualquier minuto. Antes de una migración
  riesgosa, tomar un _snapshot_ manual.
- **IP de Cloudflare:** volver a correr `cloudflare-sg.sh` cada pocos meses.
- **`security.txt` vence el 2027-10-11:** antes de esa fecha, correr `Expires` un año más en
  `apps/landing/public/.well-known/security.txt` (el test de build falla si está vencido). La política
  de seguridad para reportar vulnerabilidades es `SECURITY.md`, en la raíz del repo.
- **Si `prisma migrate deploy` rechaza el certificado de RDS:** `DIRECT_DATABASE_URL` verifica la
  cadena (`sslcert=/certs/rds-ca.pem&sslaccept=strict`). Prisma lee solo el **primer** certificado
  de ese archivo: con el paquete global de RDS fallaba (`P1011 ... self-signed certificate in
certificate chain`, 2026-10-11), por eso `bootstrap-ec2.sh` extrae la raíz de la región a `rds-ca.pem`. No bajarlo a
  `accept_invalid_certs` sin entender por qué falla (ruta del certificado, versión de Prisma).
- **Agregar o cambiar una variable del API:** crear/editar `/fik/prod/<NOMBRE>` en Parameter Store
  (consola o `aws ssm put-parameter --name /fik/prod/<NOMBRE> --type SecureString --overwrite
--value ...`) y desplegar el API (_Actions → Deploy → api_), o en el servidor
  `sudo bash /opt/fik/render-api-env.sh && cd /opt/fik && sudo docker compose up -d api`.
- **Resend (dominio `mifik.cl`, Configuration), 2026-10-11:** _Open tracking_ encendido con el
  subdominio `links.mifik.cl` (CNAME → `links2.resend-dns.com`, nube gris en Cloudflare);
  **_Click tracking_ apagado a propósito**: reescribiría los enlaces de verificar correo y recuperar
  contraseña para pasar por Resend, dejando su token en un tercero (las páginas de la landing borran el
  token y usan `no-referrer` justamente para que no salga). _TLS_: **Enforced**. _Enable Receiving_
  apagado: el correo entrante de `@mifik.cl` lo recibe Cloudflare Email Routing (MX).
- **Ley 21.719:** los datos se guardan en Chile desde el 2026-12-27, pero AWS es una empresa de EE. UU.: antes de tener usuarios reales, aceptar con AWS el
  mecanismo de transferencia (cláusulas contractuales modelo) y declararlo en la política de
  privacidad (`.compliance/docs/21719-anexo-transferencias.md`). Lo mismo con Resend.
- **Mudarse de región:** seguir `docs/MIGRACION_CHILE.md` (réplica entre regiones, ensayo, promover, IP de
  `api` en Cloudflare): el corte de 2026-12-27 duró ~5 minutos.
