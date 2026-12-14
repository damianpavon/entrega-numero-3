// =====================================================================
// Pipeline de la Carta Digital (Jenkins)  - 4ª entrega
//
//  AUTOMÁTICO (cada commit): pruebas -> seguridad (OWASP) -> construcción de imágenes
//  MANUAL (botón "Desplegar"): despliegue local o en AWS -> verificación -> DAST (OWASP ZAP)
//
//  Seguridad integrada:
//    - npm audit ............... vulnerabilidades conocidas en dependencias (nivel alto)
//    - OWASP Dependency-Check .. análisis de composición (SCA): cruza las librerías con CVE/NVD
//    - OWASP ZAP (baseline) .... análisis dinámico (DAST) contra el ambiente ya desplegado
//  Mapeo de controles a OWASP Top 10 y MITRE (ATT&CK / CWE): docs/Seguridad_OWASP_MITRE.md
// =====================================================================
pipeline {
  agent any

  options {
    timestamps()
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '15'))
    timeout(time: 60, unit: 'MINUTES')
  }

  triggers { pollSCM('H/2 * * * *') }   // o usa un webhook de GitHub y quita esta línea

  parameters {
    choice(name: 'AMBIENTE', choices: ['qa', 'prod', 'dev'], description: 'Ambiente al que se desplegará')
    booleanParam(name: 'DESPLEGAR', defaultValue: false, description: 'Desplegar sin esperar el botón de aprobación')
    booleanParam(name: 'USAR_AWS', defaultValue: false, description: 'Desplegar en AWS (infra/deploy.sh --aws) en vez de local')
    booleanParam(name: 'AWS_ACADEMY', defaultValue: true, description: 'Cuenta AWS Academy / Learner Lab (plantilla carta-digital-academy.yml)')
    string(name: 'AWS_REGION', defaultValue: 'us-east-1', description: 'Región de AWS')
    booleanParam(name: 'ESCANEO_SEGURIDAD', defaultValue: true, description: 'Ejecutar OWASP Dependency-Check y ZAP')
    string(name: 'ZAP_URL', defaultValue: '', description: 'URL a escanear con ZAP (vacío = el ambiente local recién desplegado)')
  }

  stages {
    stage('Checkout') {
      steps { checkout scm }
    }

    stage('Pruebas') {
      parallel {
        stage('Backend') {
          steps { dir('backend') { sh 'npm ci' ; sh 'npm test' } }
        }
        stage('Frontend') {
          steps { dir('frontend') { sh 'node --test test/*.test.js' } }
        }
      }
    }

    stage('Seguridad: dependencias') {
      when { expression { params.ESCANEO_SEGURIDAD } }
      parallel {
        stage('npm audit') {
          steps {
            catchError(buildResult: 'SUCCESS', stageResult: 'UNSTABLE') {
              dir('backend') { sh 'npm audit --omit=dev --audit-level=high' }
            }
          }
        }
        stage('OWASP Dependency-Check') {
          steps {
            catchError(buildResult: 'SUCCESS', stageResult: 'UNSTABLE') {
              // Credencial opcional pero recomendada: clave gratuita de la NVD (Secret text, id nvd-api-key)
              withCredentials([string(credentialsId: 'nvd-api-key', variable: 'NVD_API_KEY')]) {
                sh '''
                  mkdir -p reports/dependency-check
                  # --volumes-from: el contenedor del escaneo ve el mismo workspace que Jenkins
                  docker run --rm -u 0 --volumes-from "$(hostname)" -w "$WORKSPACE" \
                    -v odc-data:/usr/share/dependency-check/data \
                    owasp/dependency-check:latest \
                    --scan backend --project carta-digital --format HTML --format XML \
                    --out reports/dependency-check --nvdApiKey "$NVD_API_KEY" --failOnCVSS 9
                '''
              }
            }
          }
          post {
            always {
              dependencyCheckPublisher pattern: 'reports/dependency-check/dependency-check-report.xml'
            }
          }
        }
      }
    }

    stage('Construir imágenes') {
      steps {
        sh 'docker build -t carta-backend:${BUILD_NUMBER} backend'
        sh 'docker build -t carta-frontend:${BUILD_NUMBER} frontend'
      }
    }

    // ---------------- BOTÓN MANUAL ----------------
    stage('Aprobación manual') {
      when { expression { !params.DESPLEGAR } }
      steps {
        timeout(time: 15, unit: 'MINUTES') {
          input message: "¿Desplegar build #${env.BUILD_NUMBER} en ${params.AMBIENTE}${params.USAR_AWS ? ' (AWS)' : ' (local)'}?",
                ok: 'Desplegar'
        }
      }
    }

    stage('Desplegar') {
      steps {
        script {
          def amb = params.AMBIENTE
          if (params.USAR_AWS) {
            if (amb == 'dev') { error 'dev es solo local: elige qa o prod para AWS' }
            conAws {
              if (params.AWS_ACADEMY) {
                // Claves de la BD y de sesión (2 líneas: DB_PASSWORD=... y SESSION_SECRET=...), guardadas como Secret file
                withCredentials([file(credentialsId: "carta-${amb}-aws-secretos", variable: 'SEC')]) {
                  sh "mkdir -p infra/aws && cp \"\$SEC\" infra/aws/.secretos-${amb}.env"
                }
                sh "./infra/deploy.sh ${amb} --aws --academy"
              } else {
                sh "./infra/deploy.sh ${amb} --aws"
              }
            }
          } else {
            if (amb != 'dev') {
              // Los secretos viven en Jenkins (Credentials > Secret file), nunca en Git
              withCredentials([file(credentialsId: "carta-${amb}-env", variable: 'ENV_FILE')]) {
                sh "cp \"\$ENV_FILE\" docker/env/${amb}.env"
              }
            }
            sh "./infra/deploy.sh ${amb}"
          }
        }
      }
    }

    stage('Verificar') {
      steps {
        script {
          def amb = params.AMBIENTE
          if (params.USAR_AWS) {
            conAws { sh "./infra/aws/verificar.sh ${amb}" }
          } else {
            def c = "docker compose --env-file docker/env/${amb}.env -f docker/docker-compose.${amb}.yml"
            sh "${c} ps"
            // Falla si algún contenedor quedó caído
            sh "test -z \"\$(${c} ps --status exited -q)\""
          }
        }
      }
    }

    stage('Seguridad: DAST (OWASP ZAP)') {
      when { expression { params.ESCANEO_SEGURIDAD && (!params.USAR_AWS || params.ZAP_URL?.trim()) } }
      steps {
        script {
          def puertos = [dev: 8080, qa: 8081, prod: 80]
          def objetivo = params.ZAP_URL?.trim() ?: "http://host.docker.internal:${puertos[params.AMBIENTE]}"
          catchError(buildResult: 'SUCCESS', stageResult: 'UNSTABLE') {
            sh """
              mkdir -p reports/zap
              docker rm -f zap-${env.BUILD_NUMBER} >/dev/null 2>&1 || true
              # -I: los avisos no hacen fallar el análisis; el informe queda como evidencia
              docker run --name zap-${env.BUILD_NUMBER} --add-host=host.docker.internal:host-gateway \
                ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t ${objetivo} -r zap-informe.html -I || true
              docker cp zap-${env.BUILD_NUMBER}:/zap/wrk/zap-informe.html reports/zap/zap-informe.html
              docker rm -f zap-${env.BUILD_NUMBER} >/dev/null 2>&1 || true
            """
          }
          publishHTML(target: [reportDir: 'reports/zap', reportFiles: 'zap-informe.html', reportName: 'OWASP ZAP',
                               keepAll: true, allowMissing: true, alwaysLinkToLastBuild: true])
        }
      }
    }
  }

  post {
    always {
      archiveArtifacts artifacts: 'reports/**', allowEmptyArchive: true
      sh 'rm -f docker/env/dev.env docker/env/qa.env docker/env/prod.env infra/aws/.secretos-*.env || true'
    }
    success { echo 'Pipeline OK' }
    failure { echo 'Pipeline FALLÓ: revisa el log de la etapa en rojo' }
  }
}

// Credenciales de AWS: Learner Lab (3 textos secretos que caducan con cada sesión del lab) o cuenta normal
def conAws(Closure cuerpo) {
  if (params.AWS_ACADEMY) {
    withCredentials([
      string(credentialsId: 'aws-academy-access-key',    variable: 'AWS_ACCESS_KEY_ID'),
      string(credentialsId: 'aws-academy-secret-key',    variable: 'AWS_SECRET_ACCESS_KEY'),
      string(credentialsId: 'aws-academy-session-token', variable: 'AWS_SESSION_TOKEN')
    ]) {
      withEnv(["AWS_REGION=${params.AWS_REGION}", "AWS_DEFAULT_REGION=${params.AWS_REGION}"]) { cuerpo() }
    }
  } else {
    withCredentials([[$class: 'AmazonWebServicesCredentialsBinding', credentialsId: 'aws-carta']]) {
      withEnv(["AWS_REGION=${params.AWS_REGION}", "AWS_DEFAULT_REGION=${params.AWS_REGION}"]) { cuerpo() }
    }
  }
}
