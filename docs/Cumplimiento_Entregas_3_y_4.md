# Cumplimiento de las pizarras (3ª y 4ª entrega)

| Requisito de la pizarra | Estado | Dónde está |
|---|---|---|
| Front-end y Back-end = Carta Digital | Cumple | `frontend/`, `backend/` |
| Stack: Node.js, Express, PostgreSQL | Cumple | `backend/package.json`, `docker/` |
| MVC | Cumple | `backend/src/models`, `controllers`, `routes`; vista en `frontend/public` |
| Docker (un contenedor por componente) | Cumple | `backend/Dockerfile`, `frontend/Dockerfile` |
| 3 ambientes: desarrollo, QA, producción | Cumple | `docker/docker-compose.{dev,qa,prod}.yml`, `docker/env/*.example` |
| Publicación: Git | Cumple (rama nueva: `entrega-4`) | GitHub |
| Publicación: AWS con RDS (Postgres), Autoscaling, Load Balancer | Cumple (como código) | `infra/aws/carta-digital*.yml` |
| Publicación: Cloudflare, DNS (HTTPS) | Manual, documentado | Manual sección 5.1 |
| Documentación PDF: manual/procedimiento de implementación | Cumple | `docs/Manual_de_Implementacion.pdf` |
| Script que crea contenedores, despliegue, base de datos y AWS (todo como código); Cloudflare manual | Cumple | `infra/deploy.sh` (`--aws`, `--academy`) |
| 4ª: Orquestador Jenkins | Cumple | `Jenkinsfile`, `jenkins/`, `docs/JENKINS.md` |
| 4ª: Plugins de seguridad OWASP | Cumple | Dependency-Check (plugin), ZAP, `npm audit` |
| 4ª: MITRE | Cumple por mapeo (CVE/CWE/ATT&CK) | `docs/Seguridad_OWASP_MITRE.md` |
| Botón manual para desplegar | Cumple | Etapa *Aprobación manual* del `Jenkinsfile` |
| "[IA]" junto a los 3 ambientes | **Sin confirmar** | Preguntar al profesor qué significa |
