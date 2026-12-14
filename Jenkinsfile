// =====================================================================
// Pipeline de la Carta Digital (Jenkins)
//  - Automático (en cada push/commit): pruebas + construcción de imágenes
//  - MANUAL: el despliegue solo ocurre cuando alguien aprueba el botón
//    "Desplegar" (paso input) o ejecuta "Build with Parameters".
// =====================================================================
pipeline {
  agent any

  options {
    timestamps()
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '15'))
    timeout(time: 30, unit: 'MINUTES')
  }

  // Revisa el repositorio cada 2 minutos (si no usas webhook de GitHub)
  triggers { pollSCM('H/2 * * * *') }

  parameters {
    choice(name: 'AMBIENTE', choices: ['qa', 'prod', 'dev'], description: 'Ambiente al que se desplegará')
    booleanParam(name: 'DESPLEGAR', defaultValue: false, description: 'Marcar para desplegar sin esperar el botón de aprobación')
    booleanParam(name: 'USAR_AWS', defaultValue: false, description: 'Desplegar en AWS (infra/deploy.sh --aws) en vez de local')
  }

  stages {
    stage('Checkout') {
      steps { checkout scm }
    }

    stage('Pruebas') {
      parallel {
        stage('Backend') {
          steps { dir('backend') { sh 'npm ci || npm install' ; sh 'npm test' } }
        }
        stage('Frontend') {
          steps { dir('frontend') { sh 'node --test test/*.test.js' } }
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
          input message: "¿Desplegar build #${env.BUILD_NUMBER} en ${params.AMBIENTE}?",
                ok: 'Desplegar'
        }
      }
    }

    stage('Desplegar') {
      steps {
        script {
          def amb = params.AMBIENTE
          // Los secretos viven en Jenkins (Credentials > Secret file), nunca en Git
          withCredentials([file(credentialsId: "carta-${amb}-env", variable: 'ENV_FILE')]) {
            sh 'cp "$ENV_FILE" docker/env/' + amb + '.env'
          }
          if (params.USAR_AWS) {
            withCredentials([[$class: 'AmazonWebServicesCredentialsBinding', credentialsId: 'aws-carta']]) {
              sh "./infra/deploy.sh ${amb} --aws"
            }
          } else {
            sh "./infra/deploy.sh ${amb}"
          }
        }
      }
    }

    stage('Verificar') {
      when { expression { !params.USAR_AWS } }
      steps {
        script {
          def amb = params.AMBIENTE
          sh "docker compose --env-file docker/env/${amb}.env -f docker/docker-compose.${amb}.yml ps"
          // Falla el pipeline si algún contenedor quedó caído
          sh "test -z \"\$(docker compose --env-file docker/env/${amb}.env -f docker/docker-compose.${amb}.yml ps --status exited -q)\""
        }
      }
    }
  }

  post {
    always  { sh 'rm -f docker/env/dev.env docker/env/qa.env docker/env/prod.env || true' }
    success { echo 'Pipeline OK' }
    failure { echo 'Pipeline FALLÓ: revisa el log de la etapa en rojo' }
  }
}
