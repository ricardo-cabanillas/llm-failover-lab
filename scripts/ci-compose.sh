#!/usr/bin/env bash
set -euo pipefail
docker compose config -q
docker compose run --rm --no-deps --entrypoint /bin/promtool prometheus check config /etc/prometheus/prometheus.yml
docker compose run --rm --no-deps --entrypoint /bin/promtool prometheus test rules /etc/prometheus/test.yml
docker compose up -d --wait --wait-timeout 90 --build
node scripts/smoke.mjs
bash scripts/check-container.sh $(docker compose ps -q lab)
curl --retry 10 --retry-connrefused -fsS http://127.0.0.1:9090/-/ready
