# Recovery with the hardened image

On December 22, 2026, k6 sent 3,001 HTTP requests over 150 seconds to a single-node kind cluster running Kubernetes 1.33.1. Removing one pod caused no observed errors. Removing both interrupted service.

![Completed requests per second during the drill](recovery.svg)

| Phase by completion time | Requests | Failures | Successful p95 |
| --- | ---: | ---: | ---: |
| Baseline | 302 | 0 | 0.802 ms |
| Delete one pod through replacement | 371 | 0 | 0.805 ms |
| Scale to zero until restore command | 180 | 177 | 0.630 ms |
| Restore until both replicas available | 140 | 40 | 0.824 ms |
| Both replicas available | 2,008 | 0 | 0.708 ms |

The first HTTP 200 arrived 1.075 seconds after the restore command. Kubernetes reported both replicas available after 6.036 seconds. The first success alone cannot establish full recovery. Some requests were still failing during startup. Across all phases 217 requests failed (7.23%). k6 dropped no iterations and found no invalid HTTP 200 payloads.

The target was 20 requests/s with a one-second timeout. Every successful restricted batch modeled 25 public cache hits, zero provider calls and 75 retries. The HTTP load was real. Provider routing was simulated. These measurements cover a single local run and exclude model inference, zone loss and external network latency.

An initial attempt stopped at the pod deletion timeout. Its measurements are excluded. The script now allows 60 seconds for deletion and stops the generator on early exit. The [earlier baseline](../results.md) ran for 100 seconds, so the aggregate error rates are unsuitable for a performance comparison.

## Runtime evidence

The Compose build had image ID `sha256:fe1e35f54fbff4ccd3b56d7cfcf208134020f9a8458d6b172aab5f23463bc376`. Both replacement pods passed [runtime checks](../../scripts/verify-pods.sh) for UID 1000, zero effective capabilities, disabled privilege escalation, seccomp filtering, a non-writable application directory and no default service account token.

Grafana returned two healthy scrape targets and data for all four dashboard queries. The simulated capacity alert fired at the expected 75% modeled retry ratio. This is independent of HTTP availability.

## Local pipeline coverage

Local checks covered actionlint, 11 Node tests, Compose build and smoke checks, Prometheus configuration and rule tests, Kubernetes server validation, application rollout, smoke checks, rolling restart and local image export with SHA-256 verification. The runtime check added after the rollout ran separately against both recovered pods. GitHub-hosted execution, upload and external deployment remain untested.

[Repeat the drill](../rehearsal.md) · [Vault rehearsal](../rotation.md) · [Measurements](measurements.json) · [Per-second counts](traffic.csv) · [k6 counters](k6-summary.txt)
