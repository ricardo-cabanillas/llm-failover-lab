#!/usr/bin/env bash
set -euo pipefail
cluster=${LAB_KIND_CLUSTER:-lab}
[[ $(kubectl config current-context) == "kind-$cluster" ]] || exit 2
kind load docker-image llm-failover-lab:local --name "$cluster"
kubectl apply --dry-run=server -f k8s/monitor.yaml
kubectl apply --dry-run=server -f k8s/lab.yaml
kubectl apply -f k8s/lab.yaml
kubectl rollout status deployment/failover-lab --timeout=150s
kubectl port-forward service/failover-lab 8080:8080 &
pid=$!
trap 'kill "$pid" || true' EXIT
curl --retry 6 --retry-connrefused -fsS http://127.0.0.1:8080/readyz
node scripts/smoke.mjs
kill "$pid"
trap - EXIT
kubectl rollout restart deployment/failover-lab
kubectl rollout status deployment/failover-lab --timeout=150s
bash scripts/verify-pods.sh
