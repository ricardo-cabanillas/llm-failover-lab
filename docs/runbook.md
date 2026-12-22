# Operations runbook

Use a disposable lab. All demand and decisions are synthetic. One successful scenario call adds 100 decisions, even though it is only one HTTP request.

## Reproduce a capacity shortfall

1. Start the stack with `docker compose up -d --build --wait`. Check `docker compose ps` and open [Prometheus targets](http://127.0.0.1:9090/targets). Wait for the first successful scrape.
2. Run `node scripts/traffic.mjs restricted`. It sends one scenario call per second for about two minutes. The backup is ineligible. Expect 25 public answers and 75 retry decisions per batch.
3. Graph `lab:retry_fraction:rate2m{scenario="restricted"}` in Prometheus. Expect 0.75 once two usable samples exist. The demonstration alert requires at least 500 decisions in the window and a ratio above 0.20 for one minute. Check [Alerts](http://127.0.0.1:9090/alerts). No external notifications are configured.
4. Stop the generator or wait for it to finish. Run `node scripts/traffic.mjs recovered`. This is a separate scenario series with zero retries. The restricted alert clears as old samples age out. No traffic means no usable ratio, not proof of recovery.
5. Stop the disposable stack with `docker compose down -v` if local telemetry may be discarded. Omit `-v` to avoid deleting volumes.

## Diagnose a failed check

| Signal | First check | Response |
| --- | --- | --- |
| Target down | Compare /livez, /readyz and Prometheus targets | Inspect container logs and service discovery before restarting |
| Ready returns 503 during termination | Check the draining log event | Expect three seconds of drain before listener shutdown |
| Wrong retry split | Check the selected scenario and counter resets | Compare with the decision table and rerun tests |
| Rollout stalls | Inspect pods, events, image availability and quota | Keep the previous healthy pods serving. Roll back to a known revision |

## Kubernetes rehearsal

Use an isolated kind cluster named lab. Review the active context first. The Kubernetes manifests contain the app only. Compose supplies Prometheus separately.

```sh
kind create cluster --name lab
docker build -t llm-failover-lab:local .
kind load docker-image llm-failover-lab:local --name lab
kubectl --context kind-lab apply -f k8s/lab.yaml
kubectl --context kind-lab rollout status deployment/failover-lab --timeout=150s
kubectl --context kind-lab port-forward service/failover-lab 8080:8080
```

Stop Compose first to free port 8080. Run `node scripts/smoke.mjs` in another terminal. Port forwarding targets one pod, so reconnect after a rollout. The two replicas share no counters. Scrape each pod separately when integrating cluster monitoring.

For an image update, tag and load a distinct version before setting the image. Never overwrite the local tag and assume a restart picked up new bytes.

```sh
kubectl --context kind-lab rollout history deployment/failover-lab
kubectl --context kind-lab get pods -l app=failover-lab
kubectl --context kind-lab get events --sort-by=.metadata.creationTimestamp
```

If there is a previous healthy revision, use `kubectl --context kind-lab rollout undo deployment/failover-lab --to-revision=N` with its actual number. Verify rollout status, readiness and the smoke test again. A first deployment has no rollback revision. A single-node cluster tests rollout mechanics only.
