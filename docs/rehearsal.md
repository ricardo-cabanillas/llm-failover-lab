# Reproduce the local failure rehearsal

Use a disposable Linux or WSL environment with Docker, kind, kubectl, k6, Bash, curl, OpenSSL and Python 3.10+. The load generator must be able to reach the kind node's private Docker IP. Docker Desktop host routing may differ. Use a new kubeconfig. Do not reuse a production context.

## Bootstrap

Run from the repository root. Use a fresh cluster name as shown. The rehearsal scripts guard the context and target only rc-lab.

```bash
export KUBECONFIG="$(mktemp -d)/config"
kind create cluster --name rc-failover --image kindest/node:v1.33.1 --wait 90s
docker build -t llm-failover-lab:local .
docker pull prom/prometheus:v3.5.0
docker pull grafana/grafana:12.2.0
kind load docker-image llm-failover-lab:local prom/prometheus:v3.5.0 grafana/grafana:12.2.0 --name rc-failover
kubectl create namespace rc-lab
kubectl -n rc-lab apply -f k8s/lab.yaml
kubectl -n rc-lab rollout status deploy/failover-lab
bash scripts/monitor.sh
bash scripts/verify-monitor.sh
```

Allow two scrapes after startup. Grafana and Prometheus run together in a separate monitoring pod, without persistent storage. Headless DNS discovery tracks ready application endpoints. No traffic can produce NaN for unused scenarios. A missing target and a zero retry rate have different meanings.

For the hardened rehearsal, run these commands after bootstrap. Use a separate terminal for dashboard checks during load.

```bash
bash scripts/rotate.sh
DRILL_DURATION=150s bash scripts/drill.sh
LAB_KIND_CLUSTER=rc-failover LAB_NAMESPACE=rc-lab bash scripts/verify-pods.sh
```

The temporary results directory contains raw telemetry. Keep it private. Copy only the aggregated traffic CSV and report JSON to a new evidence directory. To redraw the archived hardened chart, run python3 scripts/chart.py --hardened from the repository root.

## Inspect

Forward only to loopback in another terminal with the same kubeconfig.

```bash
kubectl -n rc-lab port-forward deployment/lab-monitor 3000:3000 9090:9090
```

Open [Grafana](http://127.0.0.1:3000/d/rc-failover) with the local admin account. Retrieve its generated password privately from the password key of the lab-admin Secret. Never commit or paste it into a report. The verification script uses the same credential without printing it. Inspect [Prometheus alerts](http://127.0.0.1:9090/alerts).

## Inject failures

```bash
bash scripts/drill.sh
```

The script creates a temporary NodePort on the kind network, deletes one application pod gracefully, waits for replacement, then intentionally scales the deployment to zero. Scaling bypasses the voluntary eviction budget. It waits six seconds after pod deletion before requesting two replicas. An exit trap restores the replica count and removes the temporary Service. If interrupted, check both manually.

The generator attempts 20 HTTP requests per second for 100 seconds by default (use DRILL_DURATION=150s for the hardened run) with new connections and a one-second timeout. It uses the restricted scenario so a successful response must never route to the model. It requires zero dropped iterations and zero invalid 200 payloads. The report requires more than 100 completions and zero failures in the final phase. Expected HTTP failures during the deliberate outage remain visible.

The printed temporary directory contains events, k6.log and k6.json. Re-run python3 scripts/report.py with the directory path. Export only aggregate evidence. Check results before cleanup.

## Cleanup

Stop port forwarding. Verify the current context is kind-rc-failover, then run `kind delete cluster --name rc-failover`. This removes all resources and monitoring history in that disposable cluster.
The report also creates traffic.csv next to the raw results. For a new chart, use a separate copy of the repository, redirect the report JSON to docs/measurements.json, copy the matching traffic.csv to docs and run python3 scripts/chart.py. Keep the original evidence together.
