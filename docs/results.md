# One local recovery rehearsal

**Question.** Can a two-replica service continue answering while Kubernetes replaces a pod? How quickly does it respond again after an intentional shutdown?

![Measured request outcomes over 100 seconds](recovery.svg)

## Findings

One controlled pod deletion produced no observed failures in the 364 completions before the next intervention. Kubernetes reported the replacement available after 6.200 seconds. The surviving pod served during that period. This was a graceful deletion on a healthy node.

Scaling to zero interrupted the service. From the restore command, the first HTTP 200 arrived after **4.736 s**. Kubernetes reported both replicas available after **9.654 s**, including a configured five-second minimum readiness period. The interval from the first failed completion to the first restored success was **14.600 s**, including the intentional hold. In-flight requests can still time out after the first success.

| Phase by completion time | Completed | Failed | Successful HTTP p95 |
| --- | ---: | ---: | ---: |
| Baseline | 303 | 0 | 0.762 ms |
| One pod removed through next command | 364 | 0 | 0.829 ms |
| Scale to zero through restore command | 182 | 179 | 0.634 ms (3 successes) |
| Restore through full rollout | 212 | 113 | 0.742 ms |
| Both available until end | 939 | 0 | 0.693 ms |
| Total | 2,000 | 292 | 0.744 ms |

The total failure rate was 14.6% during a deliberately disruptive run. The successful-only p95 excludes failures, connection setup and waiting for a free connection. It cannot describe user experience during the outage. Completion counts can vary from the arrival rate because failed requests may wait up to a second. The final 46.994 seconds contained no failed completions.

## Conditions and evidence

- Ubuntu 22.04 on WSL2, Docker 28.3.3, kind 0.29.0, Kubernetes 1.33.1, Node.js 24.24.0, k6 1.0.0. One control-plane node, two application pods, image already loaded.
- 20 HTTP requests/s for 100 seconds, one request per iteration, no connection reuse. Zero dropped iterations and zero invalid HTTP 200 payloads.
- Each successful /v1/scenarios/restricted call models 100 decisions. A backup outside the allowed region received zero modeled requests. The 75% modeled retry fraction is independent of HTTP failure rate.
- Grafana 12.2.0 loaded four provisioned panels. All four queries succeeded through the datasource API. Two scrape targets were healthy after recovery. Prometheus 3.5.0 reported SimulatedCapacityShortfall firing for the restricted scenario. The 30-second down alert is deliberately slower than this interruption. The missing-target condition was added after the run and validated separately.
- Grafana initially installed bundled optional plugins. Automatic preinstallation was subsequently disabled, the monitor was restarted and its API and both scrape targets were checked again.
- The first report parser rejected nanosecond timestamps. Reprocessing the same k6 output with microsecond normalization produced these figures. No rerun or exclusion of errors.

[Phase aggregates](measurements.json) · [Per-second counts](traffic.csv) · [k6 counters](k6-summary.txt) · [Reproduction](rehearsal.md)

## Limits and next decision

One run establishes behavior for this lab only. It does not establish an availability SLO, a production RTO, regional resilience or inference latency. No prompt, model, payment or customer data was used. Before relying on these numbers, repeat with cold starts, multiple nodes, connection reuse and representative downstream latency. Keep explicit scale-to-zero restricted to disposable test environments.
