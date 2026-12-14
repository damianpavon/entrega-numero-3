# Carta Digital — PNK Security

Trabajo de Desarrollo Seguro (INACAP La Serena) — 3ª y 4ª entrega. Autores: Carlos Araya y Matías Puelles.

Carta digital de restaurantes: **frontend** estático (Nginx) + **API REST** (Node.js 22 + Express) + **PostgreSQL 16**, en dos contenedores Docker más la base de datos, con tres ambientes y despliegue en AWS como código.

```
frontend/   Sitio multipágina con el diseño original (Bootstrap) + panel admin + Nginx + Dockerfile
backend/    API REST (MVC: models, controllers, routes) + Dockerfile + pruebas
docker/     docker-compose dev / qa / prod y env/*.env.example
infra/      deploy.sh, aws/carta-digital.yml (cuenta normal), carta-digital-academy.yml (Learner Lab), verificar.sh, demo-autoscaling.sh
jenkins/    Jenkins en Docker (Dockerfile, compose, plugins) · Jenkinsfile en la raíz
docs/       Manual_de_Implementacion.pdf, JENKINS.md, Seguridad_OWASP_MITRE.md y diagrama
```

## Inicio rápido (desarrollo)

```bash
cp docker/env/dev.env.example docker/env/dev.env
docker compose --env-file docker/env/dev.env -f docker/docker-compose.dev.yml up --build
# http://localhost:8080   usuario demo (solo desarrollo): demo@carta.cl / Demo#Dev2026
```

QA: `docker-compose.qa.yml` (puerto 8081). Producción / AWS: `./infra/deploy.sh prod --aws` (AWS Academy: `./infra/deploy.sh qa --aws --academy`; verificar con `./infra/aws/verificar.sh qa`). Jenkins (4ª entrega): `Jenkinsfile` y `docs/JENKINS.md`. Cloudflare es el único paso manual. Todo el detalle está en **docs/Manual_de_Implementacion.pdf**.

## Panel de administración

`/admin.html` (solo rol `admin`): crear, editar y eliminar restaurantes, cartas, categorías y productos, y moderar comentarios. En desarrollo el usuario demo es admin. Crear un admin real:

```bash
node backend/scripts/crear-usuario.js "Nombre" correo@dominio.cl 'ClaveSegura' admin
```

La API se documenta sola en `GET /api` y todos los errores tienen el formato `{error, codigo, detalles?}`.

## Pruebas

```bash
cd backend && npm test          # Node 22, sin dependencias de prueba
cd frontend && node --test test/*.test.js
```

Los secretos nunca se suben: solo existen archivos `*.env.example` en `docker/env/`.
