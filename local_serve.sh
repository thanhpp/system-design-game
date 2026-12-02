#!/usr/bin/env zsh
set -eu

script_dir=${0:A:h}
public_dir=$script_dir/public
port=${1:-${PORT:-8080}}

if [[ -n ${BIND:-} ]]; then
  ip=$BIND
else
  if ! command -v tailscale >/dev/null 2>&1; then
    print -u2 "local_serve.sh: tailscale not found. Set BIND=<address> to bind elsewhere."
    exit 1
  fi
  ip=$(tailscale ip -4 2>/dev/null | head -n 1)
  if [[ -z $ip ]]; then
    print -u2 "local_serve.sh: no Tailscale IPv4 address. Set BIND=<address> to bind elsewhere."
    exit 1
  fi
fi

print "Serving $public_dir"
print "Open http://$ip:$port/"

if [[ -z ${BIND:-} ]]; then
  dns_name=$(tailscale status --json 2>/dev/null | python3 -c 'import json, sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))' 2>/dev/null) || dns_name=""
  if [[ -n $dns_name ]]; then
    print "MagicDNS http://$dns_name:$port/"
  fi
fi

exec python3 -m http.server "$port" --bind "$ip" --directory "$public_dir"
