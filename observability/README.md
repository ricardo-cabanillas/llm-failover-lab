# When readiness misses an outage

[Evidence](results.json) · [Response procedure](runbook.md) · [Dashboard definition](support.json)

In the recorded run, 602 of 1,801 requests returned HTTP 503. Both API replicas were ready in all 80 samples. The local webhook received the alert 13.64 seconds after injection and the resolution 15.58 seconds after removal. All 554 requests started in the recovery window succeeded.

[k6 output](k6-summary.txt) · [Local notifications](alerts.jsonl) · [Alert rule tests](burn.test.yml)

![Dependency outage and telemetry paths](observability.svg)

This optional experiment adds a real HTTP dependency to the existing service at GET /v1/answer. The original scenario routes still model routing decisions. The new route makes one HTTP call to a controlled fixture per request. It does not run inference, fallback or payment transactions.

## Reproduce

Use disposable Linux or WSL with Docker Engine, kind, kubectl, Python 3.10+, Bash, OpenSSL, curl and k6. Use a dedicated Docker engine with no other workloads. The load generator needs direct access to the kind bridge. Reserve port 3301 on loopback. From the repository root:

```bash
export KUBECONFIG="$(mktemp -d)/config"
kind create cluster --name rc-observe --image kindest/node:v1.33.1 --wait 110s
bash observability/up.sh
docker run --rm -v "$PWD/observability:/checks:ro" -w /checks --entrypoint promtool prom/prometheus:v3.5.0 test rules burn.test.yml
bash observability/drill.sh
# Substitute the temporary directory printed by drill.sh before the run.
python3 observability/report.py /tmp/REPLACE_ME
# After review, dispose of this dedicated cluster and its labeled containers.
bash observability/down.sh
```

Open [Grafana](http://127.0.0.1:3301/d/support) during the drill. Its anonymous viewer is local to this test. Only the API runs inside Kubernetes. The collector, mock provider, local notification receiver and monitoring containers share the private kind bridge. Do not expose that network or use real customer traffic. The fixture doubles as a notification sink for convenience, so its process must stay alive.

## Method

- One kind node, two restricted API pods. k6 targets the NodePort at 20 requests/s for 90 s. Probe results come from the Kubernetes deployment status roughly once per second. This sampling cannot exclude a shorter readiness change.
- The injector waits 25 s after the first buffered output reaches disk. The recorded baseline lasted about 32 s. A marker changes the fixture response from HTTP 200 after 15 ms to HTTP 503 after 350 ms for about 30 s. This combines latency and failure. It does not isolate the effect of latency alone.
- Phase boundaries use observed marker command completion times and request start times. Edge requests can cross boundaries. p95 is nearest rank on k6 HTTP duration. Reported webhook times include collection, rule evaluation, pending time and grouping. No external messages are sent.
- The Node handler sends OTLP/HTTP JSON directly. Trace IDs appear in logs, never metric labels. The report checks one failed request in both Loki and Tempo through Grafana, a burn-rate series in Prometheus and a single firing/resolved pair. Inspect the raw k6 summary for dropped iterations. The temporary folder contains request samples, readiness, marker timestamps and local notifications.
- The 99.9% objective, compressed windows and traffic shape are experiment settings. A 90-second test cannot establish monthly reliability. Telemetry is best effort with bounded concurrency. For larger workloads use a batching SDK, sampling, authenticated transport and persistent storage. The collector is a single point of failure here.
