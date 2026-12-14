pipeline {
  agent any

  options {
    timestamps()
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '15'))
    timeout(time: 45, unit: 'MINUTES')
  }

  triggers {
    pollSCM('H/2 * * * *')
  }

  parameters {
    choice(name: 'AMBIENTE', choices: ['prod', 'qa', 'dev'], description: 'Ambiente de despliegue')
    booleanParam(name: 'DESPLEGAR_AWS', defaultValue: true, description: 'Ejecutar despliegue en AWS (./infra/deploy.sh)')
    booleanParam(name: 'AWS_ACADEMY', defaultValue: true, description: 'Usar credenciales temporales de AWS Academy')
    string(name: 'AWS_REGION', defaultValue: 'us-east-1', description: 'Región de AWS')
    booleanParam(name: 'APROBACION_MANUAL', defaultValue: true, description: 'Pedir confirmación manual antes de desplegar')
    string(name: 'ZAP_URL', defaultValue: 'https://carta-digital-prod.carlos-araya121.workers.dev', description: 'URL para análisis dinámico ZAP')
  }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
      }
    }

    stage('Pruebas') {
      parallel {
        stage('Backend') {
          steps {
            dir('backend') {
              sh 'npm ci && npm test'
            }
          }
        }
        stage('Frontend') {
          steps {
            dir('frontend') {
              sh 'node --test test/*.test.js'
            }
          }
        }
      }
    }

    stage('Seguridad: Dependencias') {
      steps {
        sh 'mkdir -p reports/security'
        dir('backend') {
          sh 'npm audit --omit=dev --audit-level=high --json > ../reports/security/npm-audit.json || true'
          sh 'npm audit --omit=dev --audit-level=high'
        }
      }
    }

    stage('Construir Imágenes') {
      steps {
        sh 'docker build -t carta-backend:${BUILD_NUMBER} backend'
        sh 'docker build -t carta-frontend:${BUILD_NUMBER} frontend'
      }
    }

    stage('Aprobación Manual') {
      when {
        expression { params.APROBACION_MANUAL && params.DESPLEGAR_AWS }
      }
      steps {
        timeout(time: 15, unit: 'MINUTES') {
          input message: "Confirmar despliegue del build #${env.BUILD_NUMBER} en ${params.AMBIENTE} (AWS)", ok: 'Desplegar'
        }
      }
    }

    stage('Desplegar y Verificar AWS') {
      when {
        expression { params.DESPLEGAR_AWS }
      }
      steps {
        script {
          if (params.AMBIENTE == 'dev') {
            error 'El ambiente dev es solo local; selecciona qa o prod para AWS.'
          }
          if (params.AWS_ACADEMY) {
            withCredentials([
              string(credentialsId: 'aws-academy-access-key', variable: 'AWS_ACCESS_KEY_ID'),
              string(credentialsId: 'aws-academy-secret-key', variable: 'AWS_SECRET_ACCESS_KEY'),
              string(credentialsId: 'aws-academy-session-token', variable: 'AWS_SESSION_TOKEN'),
              file(credentialsId: "carta-${params.AMBIENTE}-aws-secretos", variable: 'SEC')
            ]) {
              withEnv(["AWS_REGION=${params.AWS_REGION}", "AWS_DEFAULT_REGION=${params.AWS_REGION}"]) {
                sh '''
                  mkdir -p infra/aws
                  cp "$SEC" "infra/aws/.secretos-${AMBIENTE}.env"
                  ./infra/deploy.sh "${AMBIENTE}" --aws --academy
                  ./infra/aws/verificar.sh "${AMBIENTE}"
                '''
              }
            }
          } else {
            withCredentials([[$class: 'AmazonWebServicesCredentialsBinding', credentialsId: 'aws-carta']]) {
              withEnv(["AWS_REGION=${params.AWS_REGION}", "AWS_DEFAULT_REGION=${params.AWS_REGION}"]) {
                sh '''
                  ./infra/deploy.sh "${AMBIENTE}" --aws
                  ./infra/aws/verificar.sh "${AMBIENTE}"
                '''
              }
            }
          }
        }
      }
    }

    stage('OWASP ZAP') {
      when {
        expression { params.ZAP_URL?.trim() }
      }
      steps {
        sh '''
          mkdir -p reports/zap
          docker rm -f "zap-${BUILD_NUMBER}" >/dev/null 2>&1 || true
          docker run --rm -v "$(pwd)/reports/zap:/zap/wrk:rw" \
            ghcr.io/zaproxy/zaproxy:stable \
            zap-baseline.py -t "${ZAP_URL}" -r zap-informe.html -I || true
        '''
        publishHTML(target: [
          reportDir: 'reports/zap',
          reportFiles: 'zap-informe.html',
          reportName: 'OWASP ZAP',
          keepAll: true,
          allowMissing: true,
          alwaysLinkToLastBuild: true
        ])
      }
    }
  }

  post {
    always {
      archiveArtifacts artifacts: 'reports/**', allowEmptyArchive: true
      sh 'rm -f infra/aws/.secretos-*.env || true'
    }
  }
}
