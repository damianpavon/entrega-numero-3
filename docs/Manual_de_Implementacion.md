---
title: "Carta Digital PNK Security — Manual de implementación (3ª y 4ª entrega)"
author: "Carlos Araya · Matías Puelles — Desarrollo Seguro, INACAP La Serena"
lang: es
---

# 1. Objetivo y alcance

Esta entrega reconstruye la carta digital como **Front-End + Back-End separados**, con **Node.js + Express + PostgreSQL**, patrón **MVC**, **Docker** (un contenedor para el frontend y otro para el backend), **tres ambientes** (desarrollo, QA, producción), publicación con **Git** y despliegue en **AWS** (RDS PostgreSQL, Auto Scaling, Load Balancer) detrás de **Cloudflare**. El paso de Cloudflare es manual; todo lo demás es código.

# 2. Stack

| Capa | Tecnología |
|---|---|
| Frontend | HTML + CSS + JavaScript (módulos ES, sin compilar) servido por Nginx |
| Backend | Node.js 22 + Express 4 (API REST JSON) |
| Base de datos | PostgreSQL 16 (RDS en AWS) |
| Contenedores | Docker, docker compose (dev, qa, prod) |
| Infraestructura | CloudFormation (`infra/aws/carta-digital.yml`) y `infra/deploy.sh` |

# 3. Arquitectura

![Arquitectura](arquitectura.png)

**MVC.** *Modelos*: `backend/src/models` (SQL parametrizado). *Controladores*: `backend/src/controllers`, rutas en `backend/src/routes` (`publicas.js`, `admin.js`). *Vista*: el sitio de `frontend/public` con el diseño original (Bootstrap): `index.html`, `carta.html`, `pedido.html` y `admin.html`, con módulos JS que consumen la API.

**Sesiones en PostgreSQL** (`connect-pg-simple`): así varias instancias detrás del Load Balancer comparten el inicio de sesión.

## 3.1 API REST

| Método y ruta | Descripción | Auth |
|---|---|---|
| `GET /api/live` | Liveness (lo usa el Load Balancer; no consulta la BD) | no |
| `GET /api/health` | Estado y conexión a la BD | no |
| `GET /api/sesion` | Usuario actual y token CSRF | no |
| `POST /api/login` · `POST /api/logout` | Iniciar / cerrar sesión | CSRF |
| `GET /api/restaurantes` · `/:id` | Listado y detalle | no |
| `GET /api/restaurantes/:id/carta` | Cartas, categorías, productos y destacados | no |
| `GET /api/restaurantes/:id/items?ids=1,2` | Precios vigentes de productos (para el pedido) | no |
| `GET /api/restaurantes/:id/comentarios` | Comentarios | no |
| `POST /api/restaurantes/:id/comentarios` | Publicar comentario | sesión + CSRF |
| `GET /api` | Índice de endpoints (documentación) | no |

**Errores:** siempre `{ "error": "mensaje", "codigo": "...", "detalles": {campo: mensaje} }` con el estado HTTP correcto (400, 401, 403, 404, 429, 503).

## 3.1.1 Panel de administración (rol `admin`)

Página `/admin.html`. Endpoints bajo `/api/admin` (exigen sesión, rol admin y CSRF): CRUD de restaurantes (con dirección), cartas, categorías y productos (borrado lógico), estructura completa de un restaurante y eliminación de comentarios. Los datos se validan en el servidor (largos, precio 0–10.000.000, puntuación 0–5).

Crear un administrador: `node backend/scripts/crear-usuario.js "Nombre" correo clave admin`. En desarrollo, el usuario demo es admin; en producción no existe.

## 3.2 Tres ambientes

| Ambiente | Archivo | Puerto | Notas |
|---|---|---|---|
| Desarrollo | `docker/docker-compose.dev.yml` | 8080 | Código montado, backend con `--watch`, datos y usuario demo |
| QA | `docker/docker-compose.qa.yml` | 8081 | Imágenes como producción; secretos propios |
| Producción | `docker/docker-compose.prod.yml` | 80 | Solo lectura, sin privilegios, sin datos demo; BD = RDS |

# 4. Procedimiento (solo local, sin AWS)

Requisitos: Docker con Compose v2 y Git.

```bash
git clone https://github.com/damianpavon/entrega-numero-3.git
cd entrega-numero-3

# Desarrollo
cp docker/env/dev.env.example docker/env/dev.env
docker compose --env-file docker/env/dev.env -f docker/docker-compose.dev.yml up --build
# http://localhost:8080   usuario demo: demo@carta.cl / Demo#Dev2026

# QA
cp docker/env/qa.env.example docker/env/qa.env      # cambiar DB_PASSWORD y SESSION_SECRET
docker compose --env-file docker/env/qa.env -f docker/docker-compose.qa.yml up -d --build
# http://localhost:8081
```

Genera secretos con `openssl rand -hex 32`. Para crear un usuario en QA/producción:
`docker compose ... exec backend node scripts/crear-usuario.js "Nombre" correo@dominio.cl "Clave larga"`.

Pruebas automáticas (Node 22, sin dependencias): `cd backend && npm test` y `cd frontend && node --test test/*.test.js`.

# 5. Despliegue en AWS

El script **`infra/deploy.sh`** crea los contenedores, publica las imágenes en ECR, crea la base de datos y toda la infraestructura (CloudFormation). Requiere AWS CLI con credenciales, Docker y una región.

```bash
export AWS_REGION=us-east-1
./infra/deploy.sh qa   --aws                      # QA
CERTIFICATE_ARN=arn:aws:acm:... ./infra/deploy.sh prod --aws   # Producción (exige HTTPS)
./infra/deploy.sh qa --aws --destroy              # eliminar el stack
```

Qué crea el stack: RDS PostgreSQL 16 cifrado (clave en Secrets Manager), Application Load Balancer, Auto Scaling Group (1–3 instancias, escala por CPU 60 %) con plantilla que arranca los dos contenedores, roles IAM mínimos, acceso por SSM (sin SSH) y grupos de seguridad encadenados: Internet → ALB → Nginx (8080) → backend (3000, solo red interna) → RDS (5432).

**Rollback:** `IMAGE_TAG=<etiqueta anterior> ./infra/deploy.sh prod --aws`.

**AWS Learner Lab (AWS Academy):** no permite crear roles IAM; use la opción `--academy` (sección 5.2).

**CSP:** la única excepción externa es Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`), necesaria para las tipografías del tema original.

## 5.1 Cloudflare (paso manual)

1. Cloudflare → dominio → **DNS** → agregar **CNAME** `carta` apuntando al `AlbDnsName` que imprime el script, con proxy activado.
2. **SSL/TLS** → modo **Full (strict)** si se desplegó con `CERTIFICATE_ARN`; si no, *Flexible* (solo QA).
3. **Edge Certificates** → activar *Always Use HTTPS*.
4. Verificar `https://carta.tudominio.cl/api/health` → `{"status":"ok"}`.

## 5.2 AWS Academy (Learner Lab): paso a paso

El Learner Lab usa la plantilla `infra/aws/carta-digital-academy.yml` (reutiliza `LabInstanceProfile`; las claves entran como parámetros ocultos). El script lo resuelve con `--academy`.

```bash
# 1) Credenciales: Start Lab > AWS Details > AWS CLI > Show; pegar en ~/.aws/credentials (incluye aws_session_token)
export AWS_REGION=us-east-1
aws sts get-caller-identity                 # comprueba que funcionan

# 2) Un solo comando: construye las imágenes, las sube a ECR, crea RDS + Auto Scaling + Load Balancer
./infra/deploy.sh qa --aws --academy        # 10 a 15 minutos (la base de datos es lo más lento)

# 3) Verificar todo lo creado
./infra/aws/verificar.sh qa
```

`deploy.sh --academy` genera `DB_PASSWORD` y `SESSION_SECRET` una sola vez y los guarda en `infra/aws/.secretos-qa.env` (ignorado por Git). **Conserve ese archivo:** actualizar el stack exige la misma clave de base de datos. Para actualizar la aplicación basta volver a ejecutar el mismo comando (nueva etiqueta de imagen = actualización progresiva, una instancia a la vez). Rollback: `IMAGE_TAG=<etiqueta anterior> ./infra/deploy.sh qa --aws --academy`. Para eliminar todo y no gastar crédito del laboratorio: `./infra/deploy.sh qa --aws --academy --destroy`.

## 5.3 Balanceador de carga y Auto Scaling

Ya están definidos como código en la plantilla (no hay que crearlos a mano):

| Recurso | Configuración |
|---|---|
| Application Load Balancer | Internet-facing, escucha en 80 (y 443 si hay certificado ACM) |
| Target Group | Puerto 8080, *health check* en `/api/live` cada 20 s (2 aciertos = sano, 3 fallos = fuera) |
| Auto Scaling Group | 1 a 3 instancias (`MIN_SIZE`/`MAX_SIZE`), `HealthCheckType: ELB`, actualización progresiva |
| Política de escalado | Seguimiento de objetivo: CPU promedio 60 % |
| RDS PostgreSQL 16 | Cifrado, privado, Multi-AZ solo en producción |

Para demostrarlo: `./infra/aws/demo-autoscaling.sh qa 300 40` genera carga durante 5 minutos y muestra cómo cambia la cantidad de instancias. También puede forzarse con `aws autoscaling set-desired-capacity --auto-scaling-group-name <grupo> --desired-capacity 2`.

# 6. Variables de entorno

| Variable | Descripción |
|---|---|
| `NODE_ENV` | `development` o `production` |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL` | Conexión a PostgreSQL (`DB_SSL=true` en RDS) |
| `SESSION_SECRET` | Obligatorio (≥ 32 caracteres) fuera de desarrollo |
| `COOKIE_SECURE` | `true` si se llega por HTTPS |
| `TRUST_PROXY` | Proxies delante del backend: 1 local, 3 en AWS (Cloudflare + ALB + Nginx). Es parámetro `TrustProxy` del stack |
| `RUN_MIGRATIONS` | Aplica el esquema al iniciar (con bloqueo, seguro con varias instancias) |
| `SEED_DEMO` | Carga restaurantes de ejemplo; el usuario demo solo existe si se define `DEMO_USER_PASSWORD` |

# 7. Seguridad

| Riesgo | Control aplicado |
|---|---|
| Inyección SQL | Consultas parametrizadas en todos los modelos |
| XSS | El frontend construye el DOM con `textContent`; CSP estricta (`script-src 'self'`, sin estilos ni scripts inline) |
| CSRF | Token por sesión en cabecera `X-CSRF-Token`; cookie `SameSite=Lax` |
| Contraseñas | bcrypt; comparación con hash falso si el usuario no existe (mismo tiempo de respuesta) |
| Fijación de sesión | Sesión nueva al iniciar sesión |
| Fuerza bruta | Límite de 10 intentos / 15 min en login y 300 / min en la API |
| Manipulación de precios | El carrito guarda solo ids; los precios se consultan al servidor |
| Suplantación en comentarios | El autor sale de la sesión, no del formulario |
| Secretos | Nunca en Git (`.gitignore`); en AWS: Secrets Manager; sin `set -x` en el arranque |
| Contenedores | Usuario sin privilegios, sistema de archivos de solo lectura, `cap_drop ALL`, `no-new-privileges` |
| Red | Backend y BD no son públicos; RDS cifrada |

# 8. Verificaciones realizadas y límites

Realizado en el entorno de desarrollo del trabajo:

- 33 pruebas del backend y 9 del frontend (todas pasan).
- Las consultas SQL reales de los modelos se ejecutaron contra PostgreSQL 16 (incluido un intento de inyección guardado como texto).
- Prueba en navegador (Chromium) del sitio contra los routers, controladores y modelos reales (SQL real en PostgreSQL): listado, carta, pedido, login, comentarios, panel admin completo (crear, validar, editar, ocultar, moderar y eliminar), vista móvil y ausencia de violaciones de CSP.
- `docker compose config` de los tres ambientes, validación de la plantilla CloudFormation y `bash -n` del script.

**No se pudo ejecutar** (el entorno no tenía acceso a Docker en ejecución, a `npm install` ni a AWS): el arranque real con Express instalado, `docker build`, `nginx -t` y el despliegue en AWS. Se recomienda ejecutar primero el ambiente de desarrollo local y QA antes de AWS. El repositorio ya incluye `backend/package-lock.json` (compilaciones reproducibles con `npm ci`) y `npm audit` no reporta vulnerabilidades en las dependencias de producción. `deploy.sh` y los scripts de `infra/aws` pasan `shellcheck`, y las dos plantillas pasan `cfn-lint` (la de Academy solo avisa que las claves van como parámetros).

Recomendación para producción: limitar el Security Group del ALB a los rangos IP de Cloudflare (https://www.cloudflare.com/ips/), porque con `TRUST_PROXY=3` un acceso directo al ALB podría falsificar `X-Forwarded-For` y esquivar el límite de intentos. La app se conecta a RDS con el usuario administrador generado por Secrets Manager; un usuario de aplicación con privilegios mínimos queda como mejora.

# 9. Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| `SESSION_SECRET debe definirse…` | Falta el secreto en el `.env` |
| No se mantiene la sesión por HTTP local | `COOKIE_SECURE=true` sin HTTPS: ponerlo en `false` |
| 502 en `/api/` | El backend no está sano: `docker compose logs backend` |
| El script rechaza el `.env` | Aún contiene valores `CAMBIAR` |

# 10. 4ª entrega: Jenkins como orquestador

El archivo `Jenkinsfile` define el *pipeline*; Jenkins se levanta con `docker compose -f jenkins/docker-compose.jenkins.yml up -d --build` (http://localhost:8090). Guía completa en `docs/JENKINS.md`.

| Etapa | Automática / manual | Herramienta |
|---|---|---|
| Pruebas backend y frontend | Automática (cada commit) | `node --test` |
| Dependencias vulnerables | Automática | `npm audit` y **OWASP Dependency-Check** (plugin de Jenkins) |
| Construcción de imágenes | Automática | `docker build` |
| **Aprobación** | **Manual: botón "Desplegar"** | `input` de Jenkins |
| Despliegue (local o AWS) | Tras la aprobación | `infra/deploy.sh` |
| Verificación | Tras el despliegue | `docker compose ps` / `infra/aws/verificar.sh` |
| Análisis dinámico | Tras el despliegue | **OWASP ZAP** (informe publicado) |

Los secretos nunca están en Git: viven en las credenciales de Jenkins. La relación de cada control con OWASP Top 10 y MITRE (CVE, CWE, ATT&CK) está en `docs/Seguridad_OWASP_MITRE.md`.
