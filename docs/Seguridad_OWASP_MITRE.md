# Seguridad en el pipeline: OWASP y MITRE (4ª entrega)

La pizarra de la 4ª entrega pide **Jenkins como orquestador con plugins de seguridad (OWASP, MITRE…)**.
Este documento explica qué se integró y cómo se relaciona cada control con los estándares.

## Qué es cada estándar y dónde aparece

| Estándar | Qué es | Dónde se usa en el proyecto |
|---|---|---|
| **OWASP Top 10 (2021)** | Los 10 riesgos más comunes en aplicaciones web | Guía de los controles del backend/frontend y de lo que busca ZAP |
| **OWASP Dependency-Check** | Herramienta SCA: cruza las librerías del proyecto con la base de vulnerabilidades (NVD/CVE) | Etapa *OWASP Dependency-Check* del `Jenkinsfile` + plugin `dependency-check-jenkins-plugin` |
| **OWASP ZAP** | Escáner dinámico (DAST): ataca la app en ejecución | Etapa *Seguridad: DAST (OWASP ZAP)* + plugin `htmlpublisher` para ver el informe |
| **MITRE CVE** | Catálogo de vulnerabilidades conocidas (CVE-AAAA-NNNN), mantenido por MITRE | Dependency-Check reporta cada hallazgo con su CVE |
| **MITRE CWE** | Catálogo de tipos de debilidad (p. ej. CWE-89 inyección SQL) | Columna CWE de la tabla de abajo |
| **MITRE ATT&CK** | Tácticas y técnicas que usa un atacante | Columna ATT&CK: qué técnica dificulta cada control |

> Nota: la pizarra dice "Mitre…" sin más detalle. Aquí se interpretó como CVE/CWE/ATT&CK (todos de MITRE).
> Conviene confirmar con el profesor si esperaba un plugin concreto.

## Etapas de seguridad en el pipeline

| Etapa | Cuándo corre | Resultado |
|---|---|---|
| `npm audit` (backend) | Automático en cada commit | Marca el build *UNSTABLE* si hay vulnerabilidades altas |
| OWASP Dependency-Check | Automático en cada commit | Informe HTML/XML, tendencia en Jenkins; marca *UNSTABLE* (falla con CVSS ≥ 9) |
| OWASP ZAP baseline | Después de desplegar (botón manual) | Informe HTML publicado en el build |

Los informes quedan archivados en cada ejecución (carpeta `reports/`) como evidencia para la entrega.

## Controles del proyecto vs. estándares

| Control implementado | OWASP Top 10 (2021) | CWE | Técnica ATT&CK relacionada | Cómo se verifica |
|---|---|---|---|---|
| Consultas SQL parametrizadas | A03 Inyección | CWE-89 | T1190 Exploit Public-Facing Application | Pruebas del backend; ZAP |
| DOM con `textContent` y CSP estricta | A03 Inyección (XSS) | CWE-79 | T1539 Steal Web Session Cookie (impacto del XSS) | ZAP; revisión de CSP |
| Token CSRF + cookie `SameSite=Lax` | A01 Control de acceso roto | CWE-352 | — (sin equivalente directo) | Pruebas `csrf.test.js` |
| Límite de intentos de login | A07 Fallas de autenticación | CWE-307 | T1110 Brute Force | Pruebas; ZAP |
| Contraseñas con bcrypt | A02 Fallas criptográficas | CWE-916 | T1110.002 Password Cracking | Revisión de código |
| Sesión nueva al iniciar sesión | A07 Fallas de autenticación | CWE-384 | T1539 Steal Web Session Cookie | Pruebas de controladores |
| Secretos fuera de Git (`.env` ignorados, credenciales de Jenkins) | A05 Configuración insegura | CWE-798 | T1552.001 Credentials In Files | `.gitignore`; script rechaza `CAMBIAR` |
| Dependencias sin vulnerabilidades conocidas | A06 Componentes vulnerables | CWE-1104 | T1195.001 Compromise Software Dependencies and Development Tools | `npm audit`, Dependency-Check, `package-lock.json` |
| Contenedores sin root, solo lectura, `cap_drop ALL` | A05 Configuración insegura | CWE-250 | T1611 Escape to Host | Revisión de `docker-compose` y user-data |
| BD en RDS privada y cifrada; grupos de seguridad encadenados | A05 Configuración insegura | CWE-284 | T1190 Exploit Public-Facing Application | Plantilla CloudFormation (`cfn-lint`) |
| HTTPS en Cloudflare (y ALB con certificado en producción) | A02 Fallas criptográficas | CWE-319 | T1040 Network Sniffing | Verificación manual de Cloudflare |
| Escaneo de imágenes al subir a ECR (`scanOnPush`) | A06 Componentes vulnerables | CWE-1104 | T1195 Supply Chain Compromise | Consola de ECR |

## Límites conocidos (honestidad para la defensa)

- **A09 Registro y monitoreo:** la app registra errores, pero no hay alertas ni CloudWatch Alarms configuradas.
- ZAP en modo *baseline* es pasivo: no ejecuta ataques activos. Para un análisis activo se usaría `zap-full-scan.py` (solo contra QA).
- Dependency-Check necesita una **clave gratuita de la NVD** para actualizar su base a velocidad razonable.
- La app se conecta a RDS con el usuario administrador; un usuario con privilegios mínimos queda como mejora.
