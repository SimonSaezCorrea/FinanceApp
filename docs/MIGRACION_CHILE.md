# Mudanza de AWS Ohio (`us-east-2`) a Chile (`sa-west-1`)

Escrito el 2026-12-27. Se borra (o se resume en `docs/DEPLOY.md`) cuando la mudanza termine. No lleva
identificadores de la cuenta: el repo es público.

**Resultado buscado:** el mismo diseño de hoy (EC2 `t4g.small` + RDS `db.t4g.micro`) en Chile, por
≈ US$34,7/mes en vez de ≈ US$31,5. Landing, app y Cloudflare no se mueven.

**Método:** réplica de RDS entre regiones, que se promueve en el corte. Conserva datos, usuarios y
contraseñas, y deja Ohio intacto para volver atrás. Hay un corte de la API; la meta es menos de 15
minutos y el ensayo de la fase 2 da la cifra real.

## Reglas que no se rompen

1. **Nunca dos API escribiendo a la vez.** La de Ohio se detiene antes de promover.
2. **La API de Chile no arranca con los crons encendidos antes del corte**: enviaría avisos y cerraría
   facturaciones sobre una copia. En el ensayo va `CRONS_ENABLED=false` y sin `RESEND_API_KEY`.
3. **Los secretos se copian tal cual, no se regeneran.** Otro `MFA_ENCRYPTION_KEY` o
   `IDENTIFIER_HASH_SECRET` deja datos ilegibles; otros `JWT_*` cierran todas las sesiones.
4. **Sin despliegues durante el corte**: nada se integra a `main`.
5. **Nada se borra en Ohio** hasta la fase 5.

## Fase 0 · Comprobar la región (gratis)

- [x] `sa-west-1` en estado `ENABLED` (comprobado el 2026-12-27, igual que los tres puntos siguientes).
- [x] VPC por defecto con subredes públicas; si no hay, `aws ec2 create-default-vpc`.
- [x] `t4g.small` en al menos una zona, y RDS `db.t4g.micro` + gp3 + **PostgreSQL 16.15** en esa misma.
- [x] CA `rds-ca-rsa2048-g1` disponible. La raíz de `sa-west-1` ya viene en el bundle global que baja
      `bootstrap-ec2.sh`.
- [x] El plan Free deja crear una réplica entre regiones.

**Si el plan no deja crear la réplica:** `pg_dump | pg_restore` con la API detenida. La base usa menos
de 3 GB. Requiere crear antes los usuarios con `deploy/aws/db-roles.sql`. La alternativa es pasar al
plan pagado.

## Fase 1 · Preparar Chile sin tocar producción

**Hecho el 2026-12-27.** Diferencias con lo escrito abajo:

- **SNS en Chile todavía no admite correo** (`Invalid protocol type: email`). Las alarmas de Chile pasan
  por EventBridge (`fik-alarms-forward` → bus de Ohio → regla `fik-alarms-chile`) al tema `fik-alarms`
  de Ohio, que sí envía el correo. Probado. Por eso **ese tema y esa regla no se borran en la fase 5**.
- En Chile existe `/fik/prod/CRONS_ENABLED=false`, y faltan a propósito `DATABASE_HOST` y
  `RESEND_API_KEY`: sin la primera, la API no puede arrancar por error.
- Los cambios de `deploy.yml` y `deploy.sh` van al repo; el `deploy.sh` de Chile ya los trae.

Empieza a cobrar con el servidor y la IP (≈ US$0,65 al día).

1. **Repo:** la región pasa a ser un dato, no un valor escrito.
   - `deploy.yml`: `AWS_REGION: ${{ vars.AWS_REGION || 'us-east-2' }}`. Así el cambio de región es una
     variable de GitHub y volver atrás también.
   - `render-api-env.sh` y `render-logs-config.sh` ya leen `AWS_REGION`, pero `deploy.sh` hace `source
deploy.env` **sin exportar**: los scripts hijos no la reciben y leerían Ohio. Agregar
     `export AWS_REGION`.
2. **Red:** security groups `fik-api` (443 solo desde Cloudflare, `cloudflare-sg.sh <sg> sa-west-1`) y
   `fik-db` (5432 solo desde `fik-api`).
3. **ECR:** repositorio `fik-api`, scan on push, conservar 10. Copiar la imagen desplegada hoy, con su
   mismo tag.
4. **IAM** (es global, los recursos no): agregar los ARN de `sa-west-1` **junto a** los de Ohio en
   `fik-read-prod-parameters` y en `fik-deploy`. El _Deny_ de `/fik/admin/*` ya cubre toda región.
5. **Parameter Store:** copiar los 26 parámetros por script, sin imprimir valores, con el mismo tipo.
   `DATABASE_HOST` queda para la fase 2. Comparar hashes entre regiones al final.
6. **Servidor:** EC2 AL2023 ARM, 20 GB gp3 cifrado, IMDSv2, sin key pair, rol `fik-api-ec2`, Elastic IP.
   - `RDS_REGION=sa-west-1 bash bootstrap-ec2.sh` (sin eso extrae la raíz de Ohio y fallan las
     migraciones).
   - `/opt/fik` como en `docs/DEPLOY.md` §8, con `deploy.env` apuntando a Chile.
   - **Certificado de origen nuevo** para `api.mifik.cl`: clave y CSR generados en el servidor, firmado
     desde Cloudflare. La clave actual no sale del servidor de Ohio.
   - `certs/origin-pull-mifik.pem` desde el repo. El certificado de cliente es de la zona, sirve igual.
7. **SSM:** documento `fik-deploy`.
8. **Alarmas:** SNS `fik-alarms` (hay que **confirmar el correo** de suscripción) y las 2 de EC2. Las 4 de
   RDS van después de crear la base.

## Fase 2 · Réplica y ensayo

**Ensayo hecho el 2026-12-27, bien.** El plan Free permite la réplica. Crearla: ~15 min. Contenido idéntico
a Ohio (huella md5 por tabla). Promover: ~90 s. `deploy.sh`: 56 s. Corte estimado: ~5 min. Notas:

- `bootstrap-ec2.sh` corrido con `umask 077` deja los `certs/rds-*.pem` solo para root y la API (usuario
  `node`) no los lee: `chmod 644`.
- `mindicador.cl` (respaldo de los tipos de cambio) da timeout también desde Ohio; el Banco Central
  responde bien desde Chile.
- Queda por probar en el corte lo que exige una cuenta real: llave de acceso, movimiento y correo.
- Entre el ensayo y el corte, Chile no tiene `DATABASE_HOST` ni contenedores: se crea en el paso 6b.

1. Crear la réplica `fik-db` en `sa-west-1`: `db.t4g.micro`, gp3, cifrada con la llave `aws/rds` **de
   Chile**, sin acceso público, grupo `fik-db`, misma zona que el servidor, autoescalado hasta 50 GB.
2. **Ensayo:** promoverla y anotar cuánto tarda. Levantar la API contra ella con la regla 2 y comprobar,
   desde dentro del servidor:
   - migraciones "sin pendientes" y `health` 200;
   - conteos de `user`, `transaction`, `bank-account` y suma de `currentBalance`, iguales a los de Ohio
     salvo lo escrito después de promover;
   - un registro cifrado se lee (inicio de sesión con segundo factor, cuenta propia).
3. Detener la API, borrar esa base y **crear la réplica de nuevo**. Quitar `CRONS_ENABLED=false` y
   devolver `RESEND_API_KEY`.
4. Vigilar en Ohio el espacio libre: si la réplica se corta, el slot acumula WAL allá.

## Fase 3 · Corte

**Hecho el 2026-12-27: API sin servicio de 17:24:44 a ~17:29:47 UTC (~5 min).** Pasos 1 a 8 y 11 completos,
variables de GitHub cambiadas. La prueba con cuenta real (9) salió bien. Lección: **detener también el Caddy de Ohio** junto con el cambio de IP;
Cloudflare reutilizó sus conexiones unos 2,5 minutos y devolvía 502 intermitentes.

**Cuándo:** a cualquier hora en que se cumplan estas condiciones (no hay un día ni una hora fijos):

- [ ] Las fases 1 y 2 terminaron y el ensayo salió bien.
- [ ] Los tipos de cambio de hoy ya están guardados. Si el corte se salta una hora, la API los registra
      sola al arrancar.
- [ ] El mantenimiento de las 03:00 corrió hoy sin errores.
- [ ] Ninguna facturación programada cierra esta medianoche, o faltan más de 2 horas para las 00:00.
- [ ] No hay un `Deploy` ni un `Landing rates` en curso. Este último corre a horas variables (GitHub
      atrasa los programados); si falla durante el corte, se lanza a mano después.
- [ ] Nadie más está usando la app: `session.lastUsedAt` sin actividad ajena en los últimos 30 minutos.
      Los logs no bastan, solo registran inicios de sesión.

| #   | Paso                                                                                  | Comprobación                               |
| --- | ------------------------------------------------------------------------------------- | ------------------------------------------ |
| 1   | Pausar monitores de Better Stack; confirmar que no hay despliegue en curso            | —                                          |
| 2   | Snapshot manual de Ohio                                                               | `available`                                |
| 3   | Detener la API de Ohio (`docker compose stop api`). **Empieza el corte**              | `api.mifik.cl` responde error              |
| 4   | Esperar que la réplica alcance a Ohio                                                 | mismo LSN en ambas                         |
| 5   | Promover la réplica                                                                   | `available`, `pg_is_in_recovery()` = false |
| 6   | Comparar conteos y sumas con Ohio                                                     | iguales                                    |
| 6b  | Crear `DATABASE_HOST` y `RESEND_API_KEY` en Chile y borrar `CRONS_ENABLED`            | parámetros iguales a Ohio salvo el host    |
| 7   | `deploy.sh <tag actual>` en Chile                                                     | contenedor `healthy`                       |
| 8   | Cloudflare: registro A `api` → IP nueva (con nube naranja)                            | `health` 200. **Termina el corte**         |
| 9   | Probar: entrar, crear y borrar un movimiento, llave de acceso, correo de recuperación | todo OK                                    |
| 10  | GitHub: `AWS_REGION=sa-west-1` y `AWS_API_INSTANCE_ID` nuevo; desplegar a mano `api`  | Deploy en verde                            |
| 11  | Base nueva: respaldo 1 día, deletion protection, 4 alarmas de RDS                     | `describe-db-instances`                    |
| 12  | Reanudar monitores                                                                    | en verde                                   |

**Volver atrás**

- **Antes del paso 8:** arrancar la API de Ohio. No se pierde nada.
- **Después del paso 8:** lo escrito en Chile no está en Ohio. Se arregla en Chile; volver exigiría
  llevar esos datos de regreso.

## Fase 4 · Documentos y textos

**Hecho el 2026-12-27:** política de privacidad (es/en, versión `2026-12-27`), `.compliance/docs/`, `docs/DEPLOY.md`,
`CLAUDE.md`, ejemplos, políticas JSON y región por defecto de los scripts. Pendiente:

- [ ] Revisar (legal) si AWS, empresa de EE. UU. con los datos en Chile, sigue contando como transferencia.
- [ ] En el PC: certificado de RDS de DBeaver (`sa-west-1-bundle.pem`).

## Fase 5 · Borrar Ohio

**Hecho el 2026-12-27**, adelantado a pedido del dueño después de probar Chile. Borrado en `us-east-2`: la base
con sus respaldos automáticos, el snapshot `fik-db-antes-de-chile-20261227`, el EC2 con su disco, la Elastic
IP, las imágenes de ECR, los 26 parámetros `/fik/*` (antes se comprobó que Chile tenía los mismos), las 6
alarmas, el documento `fik-deploy` y los grupos de seguridad. Las dos políticas de IAM ya no nombran Ohio.
**No queda copia de los datos fuera de Chile en AWS, ni forma de volver atrás.**

**Se conserva, y no se borra:** el tema SNS `fik-alarms` y la regla de EventBridge `fik-alarms-chile`. Por ahí
llegan los correos de las alarmas de Chile.

- [ ] Revisar en Billing, desde el 2026-12-29, que `us-east-2` no cobre nada.

## Costo de la mudanza

Con ambas regiones completas encendidas, ≈ US$1,1 extra al día. Copiar la base cuesta centavos. Los
créditos del plan Free (US$88,56 al 2026-12-27) lo cubren, pero **el plan vence el 2027-04-11**: antes hay
que pasar al plan pagado, con o sin mudanza.
