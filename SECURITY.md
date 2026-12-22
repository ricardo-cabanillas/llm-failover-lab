# Security boundaries and evidence

This is a private, synthetic routing lab. It has no provider keys, real customer records or identity service. Selecting a scenario is not authentication. Anyone with network access can run any predefined scenario and read its metrics.

## What the lab enforces

| Risk | Control | Evidence |
| --- | --- | --- |
| Missing permission silently enables a model | Only explicit boolean true permits model routing. Missing or false yields zero model traffic. Malformed flags throw. | security.test.mjs and the routing matrix |
| Caller overrides the selected policy | Server-owned presets, exact paths, GET only, no request bodies. Query strings are rejected. | Local HTTP tests |
| Request data leaks into observability | Allowlisted event fields and closed metric labels. A synthetic authorization marker never appears in the captured app logs or metrics. | security.test.mjs |
| Excess process privileges | UID 1000, root-owned read-only sources, no effective capabilities, read-only root filesystem and no privilege escalation. | scripts/check-container.sh against the running Docker image |
| Unreviewed build input changes | Action commit references, Node base and Compose Prometheus digests, read-only CI repository permissions. | Static checks for action references and Node base. Review and refresh pins regularly. |

## Reproduce

Run `node --test` at the project root. With Compose running, execute `bash scripts/check-container.sh "$(docker compose ps -q lab)"`. The check reads the Docker configuration, process status and application file metadata. Run it only on a trusted local runner.

Local verification used Node 24 on Windows and Linux, with 11 tests passing on each. The hardened application image was separately built and run with the same restrictions as Compose. A restricted batch returned 25 public cache hits, zero modeled provider calls and 75 retries. The readiness probe returned 200.

## Residual risks

The API binds to loopback by default outside containers. Docker uses its internal interface and Compose publishes to loopback. The Kubernetes service is internal, but cluster peers can still reach it. The failure drill temporarily creates a NodePort. Run only on an isolated local cluster.

Public cache eligibility and permission are model inputs. Real authorization, retention, network isolation, TLS and provider-side residency checks are outside this exercise. Do not send production data. See the [hardened Kubernetes run](docs/hardened/report.md) and [Vault rotation rehearsal](docs/rotation.md) for runtime checks and scope. The hosted workflow has not run.

Report issues privately to the maintainer. Share the affected revision and a sanitized reproduction with synthetic values. Never include live credentials or customer payloads.
