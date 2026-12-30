#!/usr/bin/env bash
set -euo pipefail

sha="${1:?commit SHA required}"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]]
name=vouch-handover
previous=vouch-handover-previous
image="vouch-handover:$sha"
env_args=()
network_args=()
if [[ -r /etc/vouch-handover.env ]]; then
  env_args=(--env-file /etc/vouch-handover.env)
fi
if docker network inspect vouch-handover >/dev/null 2>&1; then
  network_args=(--network vouch-handover)
fi

docker image inspect "$image" >/dev/null
if ((${#env_args[@]})); then
  docker run --rm "${network_args[@]}" "${env_args[@]}" "$image" node scripts/db.mjs migrate
fi
docker rm -f "$previous" >/dev/null 2>&1 || true
if docker container inspect "$name" >/dev/null 2>&1; then
  docker stop "$name" >/dev/null
  docker rename "$name" "$previous"
fi

restore_previous() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  if docker container inspect "$previous" >/dev/null 2>&1; then
    docker rename "$previous" "$name"
    docker start "$name" >/dev/null
  fi
}

if ! docker run -d --name "$name" --restart unless-stopped \
  --publish "127.0.0.1:${VOUCH_HOST_PORT:-4393}:3000" \
  "${network_args[@]}" "${env_args[@]}" --env TRUST_PROXY=1 "$image"; then
  restore_previous
  exit 1
fi
for _ in {1..20}; do
  if docker exec "$name" node -e "fetch('http://127.0.0.1:3000/healthz').then(r => {if (!r.ok) process.exit(1)}).catch(() => process.exit(1))"; then
    printf '%s\n' "Deployed $sha"
    exit 0
  fi
  sleep 1
done
restore_previous
exit 1
