# LLM Failover Lab

**Ricardo Cabanillas** · Cloud architecture and production operations

A support application receives 100 requests per second. Its primary AI provider fails. The backup can serve 60. What happens to the other 40?

This executable capacity model separates approved FAQ hits, eligible model traffic and requests that must wait. It runs locally without an API key. Each batch represents one second of hypothetical demand.

![Three routing outcomes during a primary outage](LLM-Infrastructure.png)

## Failure rehearsal

[When readiness misses an outage](observability/README.md) follows a failed HTTP request from a Kubernetes load test through Prometheus, Alertmanager, Loki and Tempo. Includes a Grafana dashboard, reproducible fault injection and a recovery runbook.

[Hardened Kubernetes run](docs/hardened/report.md) · [Vault token rotation](docs/rotation.md)

[Original run](docs/results.md) · [Reproduce with kind, k6 and Grafana](docs/rehearsal.md) · [Dashboard JSON](monitoring/lab.json)

The rehearsal sends real HTTP traffic through Kubernetes while changing replica availability. A 200 response can contain synthetic retry decisions. k6 measures HTTP outcomes independently of those decisions.

## Try it in one minute

Use Node.js 24. No package installation is required.

```sh
node demo.mjs
node --test
node server.mjs
```

In another terminal run `node scripts/smoke.mjs`. Open [the outage scenario](http://127.0.0.1:8080/v1/scenarios/outage) or call any route below with GET.

| Route | Public FAQ | Model | Retry |
| --- | ---: | ---: | ---: |
| /v1/scenarios/outage | 25 | 60 | 15 |
| /v1/scenarios/restricted | 25 | 0 | 75 |
| /v1/scenarios/cold | 0 | 60 | 40 |
| /v1/scenarios/recovered | 25 | 75 | 0 |

A successful simulation returns HTTP 200 even when it models rejected requests. In a real gateway, temporary overload could return HTTP 503 with Retry-After. An authorization failure needs a separate policy decision.

## Run the stack

```sh
docker compose up -d --build --wait
node scripts/smoke.mjs
node scripts/traffic.mjs restricted
```

[Prometheus](http://127.0.0.1:9090) scrapes every five seconds. The [operations runbook](docs/runbook.md) covers alert reproduction, troubleshooting, kind deployment and rollback.

| Component | Design decision |
| --- | --- |
| HTTP service | Fixed scenarios bound metric cardinality. Structured logs omit request bodies and query strings. |
| Container | Non-root user, explicit file allowlist and health check. Compose binds ports to loopback. |
| Kubernetes | Two replicas, internal service, resource limits, rolling updates and a voluntary disruption budget. |
| Monitoring | Separate process readiness, target health and simulated retry ratios. |
| Delivery | Pull requests and pushes to main run Node tests, Compose checks and a temporary kind deployment. Manual runs on main can export the same image and checksum for seven days. |

## Trade-offs and boundaries

The server exposes /livez, /readyz and /metrics. It binds to loopback locally. The image sets LAB_CONTAINER=1 to listen inside the container network. Run it on a trusted machine and keep it private. It has no authentication or public ingress.

An approved FAQ answer is assumed to be public and current. Never cache a customer’s payment status in this path. A real implementation needs authenticated lookups, tenant isolation, residency checks, deadlines and bounded retries. The model assumes fixed capacity and a single policy cohort. It makes no inference calls and does not benchmark provider throughput.

See [Security controls and limits](SECURITY.md). Before using this outside the lab, pin every remaining cluster image, define network access, validate capacity under load and integrate cluster monitoring. The workflow contains no publishing credentials and targets no external cluster.

[Interactive portfolio](https://ricardo-cabanillas.pages.dev/#aiNav) · Select LLM Infrastructure.
