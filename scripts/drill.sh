#!/usr/bin/env bash
set -euo pipefail
[[ $(kubectl config current-context) == kind-rc-failover ]] || exit 2
k() { kubectl -n rc-lab "$@"; }
[[ $(k get deploy failover-lab -o jsonpath='{.status.readyReplicas}') == 2 ]] || exit 3
out=$(mktemp -d)
echo "Results: $out"
stamp() { printf '%s %s\n' "$(date +%s%3N)" "$1" | tee -a "$out/events"; }
node=$(docker inspect -f '{{.NetworkSettings.Networks.kind.IPAddress}}' rc-failover-control-plane)
[[ -n "$node" ]]
k expose deployment failover-lab --name=drill-only --port=8080 --target-port=8080 --type=NodePort
cleanup(){
  if [[ -n ${pid:-} ]]; then kill "$pid" 2>/dev/null || true; fi
  k scale deployment/failover-lab --replicas=2
  k delete service drill-only --ignore-not-found
}
trap cleanup EXIT
port=$(k get svc drill-only -o jsonpath='{.spec.ports[0].nodePort}')
export LAB_URL="http://$node:$port"
curl --noproxy '*' --retry 4 --retry-connrefused -fsS "$LAB_URL/readyz"
export NO_PROXY="$node" K6_NO_USAGE_REPORT=true
stamp start
k6 run --quiet --log-output=none --address 127.0.0.1:6565 --out "json=$out/k6.json" scripts/load.js >"$out/k6.log" 2>&1 &
pid=$!
sleep 15
kill -0 "$pid"
pod=$(k get pods -l app=failover-lab -o jsonpath='{.items[0].metadata.name}')
stamp delete_one
k delete pod "$pod" --wait=false
sleep 3
k rollout status deployment/failover-lab --timeout=45s
stamp rollout_ready
sleep 12
stamp scale_zero
k scale deployment/failover-lab --replicas=0
k wait --for=delete pods -l app=failover-lab --timeout=60s
stamp zero_confirmed
sleep 6
stamp restore
k scale deployment/failover-lab --replicas=2
k rollout status deployment/failover-lab --timeout=60s
stamp both_available
wait "$pid"
pid=
stamp end
tail -25 "$out/k6.log"
python3 scripts/report.py "$out"
