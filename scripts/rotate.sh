#!/usr/bin/env bash
# Disposable proof only. No connection to a shared Vault.
set -euo pipefail
set +x
[[ $(kubectl config current-context) == kind-rc-failover ]] || exit 2
export VAULT_DEV_ROOT_TOKEN_ID=$(openssl rand -hex 32)
image=hashicorp/vault@sha256:268bb80aa9c6d13d65fcfa05c0c268caca068952240a8087291a6ce0b66e3a10
id=$(docker run --rm -d --log-driver none -e VAULT_DEV_ROOT_TOKEN_ID -p 127.0.0.1::8200 "$image" server -dev -dev-listen-address=0.0.0.0:8200)
cleanup(){
  if [[ -n ${pid:-} ]]; then kill "$pid" 2>/dev/null || true; fi
  docker stop "$id" >/dev/null
}
trap cleanup EXIT
export VAULT_LOCAL="http://$(docker port "$id" 8200/tcp)"
[[ "$VAULT_LOCAL" == http://127.0.0.1:* ]]
kubectl -n rc-lab port-forward deployment/lab-monitor 13002:3000 >/dev/null &
pid=$!
for i in {1..40}; do
  kill -0 "$pid"
  if curl -fs "$VAULT_LOCAL/v1/sys/health" >/dev/null && curl -fs http://127.0.0.1:13002/api/health >/dev/null; then break; fi
  sleep 1
done
kill -0 "$pid"
kubectl -n rc-lab get secret lab-admin -o jsonpath='{.data.password}' | base64 -d | python3 scripts/rotation.py
