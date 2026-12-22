#!/usr/bin/env bash
set -euo pipefail
[[ $(kubectl config current-context) == kind-rc-failover ]] || exit 2
k() { kubectl -n rc-lab "$@"; }
if ! k get secret lab-admin >/dev/null 2>&1; then
  openssl rand -hex 24 | tr -d '\n' | k create secret generic lab-admin --from-file=password=/dev/stdin
fi
k create configmap lab-monitor --from-file=prometheus.yml=monitoring/cluster.yml --from-file=monitoring/rules.yml --from-file=monitoring/provider.yaml --from-file=monitoring/datasource.yaml --from-file=monitoring/lab.json --dry-run=client -o yaml | k apply -f -
k apply -f k8s/monitor.yaml
k rollout status deployment/lab-monitor --timeout=120s
