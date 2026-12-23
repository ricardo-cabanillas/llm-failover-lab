#!/usr/bin/env bash
set -eu
[[ $(kubectl config current-context) == kind-rc-observe ]]
for component in grafana prom am otel tempo loki fixture; do
  name=rc-$component
  if [[ $(docker inspect -f '{{index .Config.Labels "rc.drill"}}' "$name" 2>/dev/null) == observe ]]; then
    docker rm -fv "$name"
  fi
done
kind delete cluster --name rc-observe
