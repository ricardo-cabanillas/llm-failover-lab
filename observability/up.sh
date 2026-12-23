#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $(kubectl config current-context) == kind-rc-observe ]]
[[ $(docker inspect -f '{{.Config.Labels}}' rc-observe-control-plane) == *rc-observe* ]]
if [[ ${PREBUILT:-0} != 1 ]]; then
  tar cf - lab.mjs server.mjs routing.mjs observability/{Dockerfile,probe.mjs} | DOCKER_BUILDKIT=0 docker build -t rc-observe:local -f observability/Dockerfile -
  kind load docker-image rc-observe:local --name rc-observe
fi
cd observability
run(){ docker run -d --label rc.drill=observe --network kind --name "rc-$1" "${@:2}"; }
run fixture --user 1000:1000 --read-only --tmpfs /tmp -v "$PWD/fixture.mjs:/fixture.mjs:ro" node:24-alpine node /fixture.mjs
run loki grafana/loki:3.5.5 -config.file=/etc/loki/local-config.yaml -reporting.enabled=false
run tempo -v "$PWD/tempo.yaml:/tempo.yaml:ro" grafana/tempo:2.8.2 -config.file=/tempo.yaml -reporting.enabled=false
run otel -v "$PWD/collector.yaml:/etc/otelcol-contrib/config.yaml:ro" otel/opentelemetry-collector-contrib:0.136.0
run am -v "$PWD/alertmanager.yml:/etc/alertmanager/alertmanager.yml:ro" prom/alertmanager:v0.28.1 --config.file=/etc/alertmanager/alertmanager.yml --cluster.listen-address=
run prom -v "$PWD/prometheus.yml:/etc/prometheus/prometheus.yml:ro" -v "$PWD/burn.yml:/etc/prometheus/burn.yml:ro" prom/prometheus:v3.5.0
run grafana -p 127.0.0.1:3301:3000 -e GF_SECURITY_ADMIN_PASSWORD="$(openssl rand -hex 24)" -e GF_AUTH_ANONYMOUS_ENABLED=true -e GF_AUTH_ANONYMOUS_ORG_ROLE=Viewer -e GF_ANALYTICS_REPORTING_ENABLED=false -v "$PWD/sources.yml:/etc/grafana/provisioning/datasources/sources.yml:ro" -v "$PWD/provider.yml:/etc/grafana/provisioning/dashboards/provider.yml:ro" -v "$PWD/support.json:/dashboards/support.json:ro" grafana/grafana:12.2.0
ip(){ docker inspect -f '{{.NetworkSettings.Networks.kind.IPAddress}}' "rc-$1"; }
kubectl create ns rc-lab
sed '/^---/,$d' ../k8s/lab.yaml | kubectl -n rc-lab set env --local -f - --output=yaml PROVIDER_URL="http://$(ip fixture):8090/model" OTEL_ENDPOINT="http://$(ip otel):4318" | sed 's/llm-failover-lab:local/rc-observe:local/' | kubectl -n rc-lab apply -f -
sed -n '/^---/,$p' ../k8s/lab.yaml | kubectl -n rc-lab apply -f -
kubectl -n rc-lab patch svc failover-lab -p '{"spec":{"type":"NodePort","ports":[{"port":8080,"targetPort":"http","nodePort":30081}]}}'
kubectl -n rc-lab rollout status deployment/failover-lab --timeout=90s
