#!/usr/bin/env bash
# =====================================================================
# verificar.sh - Comprueba que lo creado en AWS está sano
#   Load Balancer, Target Group (salud de cada instancia), Auto Scaling, RDS y /api/health
# Uso:  ./infra/aws/verificar.sh qa|prod
# =====================================================================
set -euo pipefail
AMB="${1:-}"; [[ "$AMB" == "qa" || "$AMB" == "prod" ]] || { echo "Uso: $0 <qa|prod>" >&2; exit 1; }
REGION="${AWS_REGION:-$(aws configure get region || true)}"; [[ -n "$REGION" ]] || { echo "Define AWS_REGION" >&2; exit 1; }
STACK="carta-digital-${AMB}"
q() { aws cloudformation describe-stacks --region "$REGION" --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }

echo "== Stack"
aws cloudformation describe-stacks --region "$REGION" --stack-name "$STACK" --query 'Stacks[0].StackStatus' --output text
ALB="$(q AlbDnsName)"; ASG="$(q AutoScalingGroup)"; DB="$(q DbEndpoint)"
echo "ALB: $ALB | ASG: $ASG | RDS: $DB"

echo; echo "== Load Balancer"
aws elbv2 describe-load-balancers --region "$REGION" --query "LoadBalancers[?DNSName=='$ALB'].[LoadBalancerName,State.Code,Scheme]" --output table

echo; echo "== Salud de las instancias en el Target Group"
TG="$(aws elbv2 describe-target-groups --region "$REGION" --load-balancer-arn \
  "$(aws elbv2 describe-load-balancers --region "$REGION" --query "LoadBalancers[?DNSName=='$ALB'].LoadBalancerArn" --output text)" \
  --query 'TargetGroups[0].TargetGroupArn' --output text)"
aws elbv2 describe-target-health --region "$REGION" --target-group-arn "$TG" \
  --query 'TargetHealthDescriptions[].[Target.Id,TargetHealth.State,TargetHealth.Reason]' --output table

echo; echo "== Auto Scaling (mínimo / deseado / máximo e instancias)"
aws autoscaling describe-auto-scaling-groups --region "$REGION" --auto-scaling-group-names "$ASG" \
  --query 'AutoScalingGroups[0].[MinSize,DesiredCapacity,MaxSize,length(Instances)]' --output text
aws autoscaling describe-policies --region "$REGION" --auto-scaling-group-name "$ASG" \
  --query 'ScalingPolicies[].[PolicyName,PolicyType]' --output table

echo; echo "== Base de datos RDS"
aws rds describe-db-instances --region "$REGION" \
  --query "DBInstances[?Endpoint.Address=='$DB'].[DBInstanceIdentifier,DBInstanceStatus,Engine,EngineVersion,MultiAZ,StorageEncrypted,PubliclyAccessible]" --output table

echo; echo "== Aplicación (a través del Load Balancer)"
for ruta in /api/live /api/health; do
  printf '%s -> ' "$ruta"; curl -s -m 10 -o /dev/null -w '%{http_code}\n' "http://${ALB}${ruta}" || echo "sin respuesta"
done
echo "Sitio: http://${ALB}/"
