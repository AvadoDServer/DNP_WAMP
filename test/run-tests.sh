#!/bin/bash
# Tests the WAMP router image with the kinds of clients AVADO boxes have:
#  1. who may open a session, by Origin (test/clients/origins.js)
#  2. programs without an Origin: autobahn 18, 20 and 22, Node's WebSocket on
#     Node 22 and 24, and a standard-library Python client
#  3. the long-lived ones reconnect by themselves after the router restarts
#     and docker stop ends it within 10 seconds
#  4. the package keeps the fixed address every client uses
#
# Usage: test/run-tests.sh [<image>]   (default: builds ./build)
# Needs Docker and internet access (npm packages of the test clients).
set -eu
cd "$(dirname "$0")/.."

IMAGE=${1:-}
RUN=wamp-test-$$
NET=$RUN
ROUTER=$RUN-router
PROGRAMS=$RUN-programs
NODES="node:22-alpine node:24-alpine"
PYTHON=python:3-alpine
LOGS=$(mktemp -d)
FAILED=0

cleanup() {
    rm -rf "$LOGS"
    docker rm -fv "$ROUTER" "$PROGRAMS" >/dev/null 2>&1 || true
    docker network rm "$NET" >/dev/null 2>&1 || true
}
trap cleanup EXIT

if [ -z "$IMAGE" ]; then
    IMAGE=wamp-test:build
    docker build --platform linux/amd64 -t "$IMAGE" build
fi
echo "== $IMAGE"

if [ ! -d test/clients/node_modules ]; then
    docker run --rm -v "$PWD/test/clients:/t" -w /t node:22-alpine npm install --no-audit --no-fund --no-package-lock --omit=optional --ignore-scripts
fi

client() { docker run --rm --network "$NET" -v "$PWD/test/clients:/t:ro" "$@"; }
wait_router() {
    for _ in $(seq 1 60); do
        client "$PYTHON" python3 /t/python_client.py router >/dev/null 2>&1 && return 0
        sleep 1
    done
    client "$PYTHON" python3 /t/python_client.py router || true
    docker logs --tail 40 "$ROUTER"
    echo "the router does not answer"
    exit 1
}
# start <log> <title> <command...>: these run at the same time
PIDS=""
start() {
    local log=$LOGS/$1
    echo "-- $2" >"$log"
    shift 2
    "$@" >>"$log" 2>&1 &
    PIDS="$PIDS $!"
}
finish() {
    for pid in $PIDS; do wait "$pid" || FAILED=1; done
    PIDS=""
    cat "$LOGS"/*
    rm -f "$LOGS"/*
}

# Without it the DAPPMANAGER gives the router a random address on an update
grep -q '"ipv4_address": "172.33.1.8"' dappnode_package.json && grep -q 'ipv4_address: 172.33.1.8' docker-compose.yml \
    || { echo "the package must keep the address 172.33.1.8"; exit 1; }

# With a * the IPFS gateway (ipfs.my.ava.do:8080) or a name anybody can buy gets in
grep -A100 '"allowed_origins"' build/node/.crossbar/config.json | sed '/\]/q' | grep -n '[*+([]' | grep -v allowed_origins \
    && { echo "allowed_origins must be exact addresses"; exit 1; }

docker network create "$NET" >/dev/null
docker run -d --platform linux/amd64 --name "$ROUTER" --network "$NET" --network-alias router "$IMAGE" >/dev/null
wait_router

start 1 "Origins" client node:22-alpine node /t/origins.js router
start 2 "Python" client "$PYTHON" python3 /t/python_client.py router
for node in $NODES; do
    start "3-$node" "Programs on $node" client "$node" node /t/programs.js router
done
finish

restart() {
    docker run -d --name "$PROGRAMS" --network "$NET" -v "$PWD/test/clients:/t:ro" node:22-alpine node /t/programs.js router restart >/dev/null
    for _ in $(seq 1 60); do
        docker logs "$PROGRAMS" 2>&1 | grep -q READY && break
        sleep 1
    done
    start=$(date +%s)
    docker stop -t 60 "$ROUTER" >/dev/null
    took=$(($(date +%s) - start))
    echo "     stopped in $took s, exit code $(docker inspect -f '{{.State.ExitCode}}' "$ROUTER")"
    docker start "$ROUTER" >/dev/null
    code=$(docker wait "$PROGRAMS")
    docker logs "$PROGRAMS"
    [ "$code" = 0 ] && [ "$took" -lt 10 ]
}
start 4 "Reconnect after a router restart" restart
finish

[ "$FAILED" = 0 ] && echo "== all tests passed" || { echo "== FAILED"; exit 1; }
