# Rehearsal: rotate a Grafana viewer token using Vault

A dashboard reader needs to keep working during a credential change. Changing a value in a secret store alone leaves the old credential valid at the issuer. This exercise checks both systems.

## Scope

Run `bash scripts/rotate.sh` after the monitoring deployment is ready in the isolated kind-rc-failover context. Requires Docker, kubectl, Bash, OpenSSL, curl, base64 and Python 3.10+. Keep port 13002 free. No GitHub credentials, cloud accounts or model keys are involved.

Vault runs in development mode with ephemeral storage and loopback port publishing. The test harness bootstraps a random Vault administrator token, reads the lab Grafana bootstrap password via a pipe and creates a disposable Viewer account. The privileged harness, rotator and reader share one process. The reader token itself has read permission on one KV v2 path for three minutes. This tests permissions, not process isolation. Local Docker administrators can inspect the bootstrap environment. Do not use on a shared runner.

## Observed checks

| Operation | Result |
| --- | --- |
| Reader attempts to write and read another path | Both denied, HTTP 403 |
| Store the first five-minute token with create-only CAS | Dashboard read succeeds |
| Issue a replacement and verify it directly in Grafana | HTTP 200 |
| Write KV version 2 only if version 1 is still current | Consumer reload succeeds |
| Attempt stale overwrite using version 1 | HTTP 400 |
| Revoke the original token in Grafana | Old request returns HTTP 401 |
| Destroy the first Vault version and reload the replacement | HTTP 200 |

The script removes the test account and reader token and stops the Vault container. No token values belong in evidence. The successful reads are discrete probes, not a measurement of uninterrupted traffic.

## If a step fails

Before revocation, keep the previous credential active while investigating a failed candidate. If another writer changes the version, re-read the current state and investigate before retrying. After revocation, issue a fresh credential rather than restoring the revoked one. The disposable rehearsal tears down the test account on failure instead of maintaining a live deployment.

## Production boundary

This is an on-demand API credential rotation, not rotation of Vault's root encryption keys. A real deployment needs an authenticated workload identity, a separately scoped rotator, TLS, audit storage, renewal monitoring and rollback rehearsals. No permanent Vault service or scheduled rotation is installed.
