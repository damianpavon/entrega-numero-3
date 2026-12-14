# Jenkins (4ª entrega) — orquestador con seguridad

## 1. Levantar Jenkins
```bash
docker compose -f jenkins/docker-compose.jenkins.yml up -d --build
docker exec jenkins-jenkins-1 cat /var/jenkins_home/secrets/initialAdminPassword
```
Abrir http://localhost:8090, pegar la clave y crear el usuario admin (los plugins ya vienen instalados:
pipeline, git, credenciales, **OWASP Dependency-Check** y **HTML Publisher**).

## 2. Credenciales (Manage Jenkins > Credentials > Global > Add)

| ID | Tipo | Contenido | Para qué |
|---|---|---|---|
| `carta-qa-env`, `carta-prod-env` | Secret file | tu `qa.env` / `prod.env` con secretos reales | Despliegue local |
| `nvd-api-key` | Secret text | clave gratuita de https://nvd.nist.gov/developers/request-an-api-key | OWASP Dependency-Check |
| `aws-academy-access-key` | Secret text | `aws_access_key_id` del Learner Lab | Despliegue en AWS Academy |
| `aws-academy-secret-key` | Secret text | `aws_secret_access_key` | idem |
| `aws-academy-session-token` | Secret text | `aws_session_token` | idem (caduca con cada sesión del lab) |
| `carta-qa-aws-secretos`, `carta-prod-aws-secretos` | Secret file | 2 líneas: `DB_PASSWORD=...` y `SESSION_SECRET=...` (alfanuméricos, 16+ y 32+ caracteres) | Claves del stack en AWS Academy |
| `aws-carta` | AWS Credentials | usuario IAM | Solo si NO es Academy (`AWS_ACADEMY` desmarcado) |

## 3. Crear el job
New Item > **Pipeline** > "Pipeline script from SCM" > Git >
`https://github.com/damianpavon/entrega-numero-3.git` > rama `*/main` (o `*/entrega-4`) > Script Path `Jenkinsfile`.
Repo privado: agrega credenciales de GitHub (usuario + token).

## 4. Qué hace
1. **Automático** en cada commit: pruebas (backend y frontend) → `npm audit` y **OWASP Dependency-Check** → construcción de imágenes.
2. **Botón manual "Desplegar"**: el pipeline espera aprobación (o marca `DESPLEGAR` en *Build with Parameters*).
3. Despliegue local (`deploy.sh`) o AWS (`USAR_AWS`) → verificación → **OWASP ZAP** contra el ambiente desplegado.
4. Los informes quedan en el build: *Dependency-Check Results*, *OWASP ZAP* y artefactos en `reports/`.

## 5. Notas
- La primera ejecución de Dependency-Check descarga la base de vulnerabilidades (varios minutos); queda en el volumen `odc-data`.
- El informe de ZAP puede verse sin estilos por la política CSP de Jenkins; descárgalo desde *Artifacts*.
- Las credenciales del Learner Lab **caducan**: actualiza los tres secretos cada vez que inicies el lab.
- Jenkins usa el socket de Docker del equipo (necesario para construir imágenes); es aceptable en un entorno de curso.
