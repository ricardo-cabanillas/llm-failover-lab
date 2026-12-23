# SupportFastBurn · on-call procedure

**Impact** — the support endpoint is returning errors. A healthy readiness check only says that this process accepts traffic. It does not make a call to the provider.

1. Open the Support availability dashboard. Compare failed and successful rates, both burn windows and the number of reporting instances. Check k6 independently. If the collector goes silent, treat the state as unknown.
2. Check the deployment and last rollout in the disposable context with `kubectl --context kind-rc-observe -n rc-lab get pods -o wide`. Look for restarts, lost endpoints and changes. Avoid restarting healthy replicas as a reflex.
3. In Loki filter `{service_name="support"} |= "upstream_error"`. Open a trace ID in Tempo. Compare the server and provider spans. Check for a provider error, timeout or network issue. A slow client request alone cannot prove a provider outage.
4. For this drill, remove only the injected marker with `docker exec rc-fixture rm -f /tmp/degraded`. Outside the lab, confirm upstream status, review recent releases and seek owner approval for any routing change. Check fallback capacity, data policy and retry limits first.
5. Confirm request success from the caller, latency near baseline, fresh telemetry from two instances, and a resolved webhook. A single HTTP 200 is insufficient. In production extend the observation period through normal demand and track pending requests separately.
6. Record the fault interval, impact, evidence, mitigation and any gap between recovery and resolution. Escalate if data is absent, failures persist or the fallback saturates.

## Alert semantics

The illustrative 99.9% request success objective permits 0.1% failed requests. Burn = observed failure fraction / 0.001. Both 15 s and 60 s rolling rates must exceed 14.4× with at least 50 estimated requests in 15 s for 6 s. Short windows accelerate the experiment. Recalibrate for actual traffic, error budget period and paging cost. This does not measure monthly compliance.

Alertmanager groups by service and severity, waits 2 s, checks changes every 4 s and repeats after 30 minutes. The local sink records transitions only. A missing stream gets a separate warning. A complete monitoring outage requires independent monitoring. The app counter measures completed handler decisions, so use an external probe to capture connection and ingress failures too.
