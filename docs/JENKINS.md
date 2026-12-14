# Jenkins — guía rápida

## 1. Levantar Jenkins
```bash
docker compose -f jenkins/docker-compose.jenkins.yml up -d --build
docker exec jenkins-jenkins-1 cat /var/jenkins_home/secrets/initialAdminPassword
```
Abrir http://localhost:8090, pegar la clave y crear el usuario admin (los plugins ya vienen instalados).

## 2. Credenciales (Manage Jenkins > Credentials > Global > Add)
| ID | Tipo | Contenido |
|----|------|-----------|
| `carta-qa-env`   | Secret file | tu `qa.env` con secretos reales |
| `carta-prod-env` | Secret file | tu `prod.env` con secretos reales |
| `carta-dev-env`  | Secret file | tu `dev.env` |
| `aws-carta`      | AWS Credentials | solo si despliegas con `USAR_AWS` |

## 3. Crear el job
New Item > **Pipeline** > "Pipeline script from SCM" > Git >
`https://github.com/damianpavon/entrega-numero-3.git` > Branch `*/main` > Script Path `Jenkinsfile`.
(Si el repo es privado, agrega credenciales de GitHub con un token.)

## 4. Usar el botón manual
- Cada push ejecuta pruebas + build y **se detiene** en "Aprobación manual".
- Para desplegar: entrar al build > botón **Desplegar** (o "Abort" para cancelar).
- También: **Build with Parameters**, elegir ambiente y marcar `DESPLEGAR`.
