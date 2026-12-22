#!/usr/bin/env bash
set -euo pipefail
cluster=${LAB_KIND_CLUSTER:-lab}
[[ $(kubectl config current-context) == "kind-$cluster" ]] || exit 2
ns=${LAB_NAMESPACE:-default}
pods=$(kubectl -n "$ns" get pods -l app=failover-lab --field-selector=status.phase=Running \
  -o go-template='{{range .items}}{{if not .metadata.deletionTimestamp}}{{.metadata.name}}{{"\n"}}{{end}}{{end}}')
[[ -n "$pods" && $(wc -l <<<"$pods") == 2 ]] || exit 3
while read -r pod; do
  kubectl -n "$ns" exec "$pod" -- sh -ec '
    test "$(id -u)" = 1000
    test ! -w /app
    test ! -e /var/run/secrets/kubernetes.io/serviceaccount/token
    grep -Eq "^CapEff:[[:space:]]+0+$" /proc/1/status
    grep -Eq "^NoNewPrivs:[[:space:]]+1$" /proc/1/status
    grep -Eq "^Seccomp:[[:space:]]+2$" /proc/1/status
  '
  echo "$pod passed runtime checks"
done <<<"$pods"
