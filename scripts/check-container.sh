#!/usr/bin/env bash
set -euo pipefail
id=${1:?Supply a running lab container ID}
test "$(docker inspect -f '{{.HostConfig.ReadonlyRootfs}}' "$id")" = true
docker exec "$id" node -e '
const fs=require("node:fs"), assert=require("node:assert/strict")
assert.equal(process.getuid(),1000)
const status=fs.readFileSync("/proc/self/status","utf8")
assert.match(status,/^CapEff:\s+0+$/m)
assert.match(status,/^NoNewPrivs:\s+1$/m)
for(const name of ["lab","routing","server"]){
  const file=fs.statSync("/app/"+name+".mjs")
  assert.equal(file.uid,0)
  assert.equal(file.mode & 0o222,0)
}
console.log("UID 1000, read-only root, immutable app files, no effective capabilities, no new privileges")
'
