#!/usr/bin/env bash
# =====================================================================
# demo-autoscaling.sh - Genera carga contra el Load Balancer para mostrar el Auto Scaling
#   (la política escala cuando el CPU promedio supera 60 %; con t3.micro puede tardar varios minutos).
# Uso:  ./infra/aws/demo-autoscaling.sh qa [segundos=300] [concurrencia=40]
# Solo contra TU propio stack de pruebas.
# =====================================================================
set -euo pipefail
AMB="${1:-}"; DUR="${2:-300}"; CONC="${3:-40}"
[[ "$AMB" == "qa" || "$AMB" == "prod" ]] || { echo "Uso: $0 <qa|prod> [segundos] [concurrencia]" >&2; exit 1; }
REGION="${AWS_REGION:-$(aws configure get region || true)}"; [[ -n "$REGION" ]] || { echo "Define AWS_REGION" >&2; exit 1; }
STACK="carta-digital-${AMB}"
out() { aws cloudformation describe-stacks --region "$REGION" --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
ALB="$(out AlbDnsName)"; ASG="$(out AutoScalingGroup)"
URL="http://${ALB}/api/restaurantes"
estado() { aws autoscaling describe-auto-scaling-groups --region "$REGION" --auto-scaling-group-names "$ASG" \
  --query 'AutoScalingGroups[0].[DesiredCapacity,length(Instances)]' --output text; }

echo "Objetivo: $URL | ${DUR}s | ${CONC} conexiones en paralelo"
echo "Capacidad inicial (deseada / instancias): $(estado)"
FIN=$(( $(date +%s) + DUR ))
carga() { while [[ $(date +%s) -lt $FIN ]]; do curl -s -o /dev/null -m 5 "$URL" || true; done; }
for _ in $(seq "$CONC"); do carga & done
while [[ $(date +%s) -lt $FIN ]]; do sleep 30; echo "$(date +%T)  capacidad (deseada / instancias): $(estado)"; done
wait
echo "Fin de la carga. Espera unos minutos y vuelve a mirar: el grupo reducirá instancias solo."
echo "Capacidad actual: $(estado)"
