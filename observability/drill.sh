#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
[[ $(kubectl config current-context) == kind-rc-observe ]]
[[ $(docker inspect -f '{{index .Config.Labels "rc.drill"}}' rc-fixture) == observe ]]
d=$(mktemp -d)
echo "$d"
ip(){ docker inspect -f '{{.NetworkSettings.Networks.kind.IPAddress}}' "rc-$1"; }
export URL="http://$(ip observe-control-plane):30081"
curl --retry 12 --retry-delay 2 --retry-connrefused -fsS "$URL/readyz"
curl --retry 12 --retry-delay 2 --retry-connrefused -fsS "http://$(ip loki):3100/ready"
curl --retry 12 --retry-delay 2 --retry-connrefused -fsS "http://$(ip tempo):3200/ready"
curl --retry 12 --retry-delay 2 --retry-connrefused -fsS http://127.0.0.1:3301/api/dashboards/uid/support >/dev/null
trap 'docker exec rc-fixture rm -f /tmp/degraded' EXIT
start=$(date +%s)
k6 run --no-usage-report --quiet --log-format raw --log-output file="$d/http.csv" load.js >"$d/k6.txt" &
load=$!
until [[ -s "$d/http.csv" ]]; do kill -0 "$load"; sleep .1; done
(
  sleep 25
  docker exec rc-fixture touch /tmp/degraded
  date +%s%3N >"$d/start"
  sleep 30
  docker exec rc-fixture rm -f /tmp/degraded
  date +%s%3N >"$d/end"
) &
fault=$!
while kill -0 "$load" 2>/dev/null; do
  echo "$(date +%s%3N) $(kubectl -n rc-lab get deploy failover-lab -o jsonpath='{.status.readyReplicas}')" >>"$d/ready"
  sleep 1
done
wait "$fault"
wait "$load"
docker logs --since "$start" rc-fixture >"$d/alerts"
cat "$d/alerts"
tail -20 "$d/k6.txt"
