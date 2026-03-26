#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  add_etcd_dns_record.sh --fqdn <name> --type <A|AAAA|TXT> --value <value> [options]

Required:
  --fqdn        Fully qualified domain name, e.g. api.example.org
  --type        DNS record type: A, AAAA, or TXT
  --value       Record value:
                - A/AAAA: IP address
                - TXT: text content

Optional:
  --ttl         TTL in seconds (default: 60)
  --endpoint    etcd endpoint(s), comma separated (default: http://127.0.0.1:2379)
  --prefix      etcd key prefix used by CoreDNS etcd plugin (default: /skydns)
  --record-id   Leaf key segment under domain path (default: auto-generated)
  --zone        Expected zone suffix for validation, e.g. example.org
  -h, --help    Show this help message

Examples:
  add_etcd_dns_record.sh --fqdn web.example.org --type A --value 10.10.10.20
  add_etcd_dns_record.sh --fqdn web.example.org --type AAAA --value 2001:db8::20 --ttl 120
  add_etcd_dns_record.sh --fqdn info.example.org --type TXT --value "hello world"
EOF
}

err() {
  echo "Error: $*" >&2
  exit 1
}

json_escape() {
  local s="$1"
  s=${s//\\/\\\\}
  s=${s//\"/\\\"}
  s=${s//$'\n'/\\n}
  s=${s//$'\r'/\\r}
  s=${s//$'\t'/\\t}
  printf '%s' "$s"
}

reverse_domain_to_path() {
  local domain="$1"
  IFS='.' read -r -a labels <<<"$domain"
  local idx
  local out=""
  for ((idx=${#labels[@]}-1; idx>=0; idx--)); do
    if [[ -z "$out" ]]; then
      out="${labels[idx]}"
    else
      out+="/${labels[idx]}"
    fi
  done
  printf '%s' "$out"
}

validate_ipv4() {
  local ip="$1"
  [[ "$ip" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || return 1
  local a b c d
  IFS='.' read -r a b c d <<<"$ip"
  for n in "$a" "$b" "$c" "$d"; do
    ((n >= 0 && n <= 255)) || return 1
  done
}

FQDN=""
TYPE=""
VALUE=""
TTL="60"
ENDPOINT="http://127.0.0.1:2379"
PREFIX="/skydns"
RECORD_ID=""
ZONE=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --fqdn)
      FQDN="${2:-}"
      shift 2
      ;;
    --type)
      TYPE="${2:-}"
      shift 2
      ;;
    --value)
      VALUE="${2:-}"
      shift 2
      ;;
    --ttl)
      TTL="${2:-}"
      shift 2
      ;;
    --endpoint)
      ENDPOINT="${2:-}"
      shift 2
      ;;
    --prefix)
      PREFIX="${2:-}"
      shift 2
      ;;
    --record-id)
      RECORD_ID="${2:-}"
      shift 2
      ;;
    --zone)
      ZONE="${2:-}"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      err "Unknown argument: $1"
      ;;
  esac
done

[[ -n "$FQDN" ]] || err "--fqdn is required"
[[ -n "$TYPE" ]] || err "--type is required"
[[ -n "$VALUE" ]] || err "--value is required"
[[ "$TTL" =~ ^[0-9]+$ ]] || err "--ttl must be a non-negative integer"

FQDN="${FQDN%.}"
ZONE="${ZONE%.}"
TYPE="$(echo "$TYPE" | tr '[:lower:]' '[:upper:]')"
[[ "$TYPE" == "A" || "$TYPE" == "AAAA" || "$TYPE" == "TXT" ]] || err "--type must be A, AAAA, or TXT"

[[ "$FQDN" =~ ^[A-Za-z0-9.-]+$ ]] || err "--fqdn contains invalid characters"
if [[ -n "$ZONE" ]]; then
  [[ "$FQDN" == "$ZONE" || "$FQDN" == *."$ZONE" ]] || err "--fqdn must be inside zone '$ZONE'"
fi

if [[ "$TYPE" == "A" ]]; then
  validate_ipv4 "$VALUE" || err "--value is not a valid IPv4 address"
elif [[ "$TYPE" == "AAAA" ]]; then
  [[ "$VALUE" == *:* ]] || err "--value is not a valid IPv6 address"
fi

command -v etcdctl >/dev/null 2>&1 || err "etcdctl not found in PATH"

DOMAIN_PATH="$(reverse_domain_to_path "$FQDN")"
BASE_KEY="${PREFIX%/}/${DOMAIN_PATH}"
if [[ -z "$RECORD_ID" ]]; then
  RECORD_ID="r$(date +%s)-$RANDOM"
fi
KEY="${BASE_KEY}/${RECORD_ID}"

if [[ "$TYPE" == "TXT" ]]; then
  PAYLOAD="{\"ttl\":${TTL},\"text\":\"$(json_escape "$VALUE")\"}"
else
  PAYLOAD="{\"host\":\"$(json_escape "$VALUE")\",\"ttl\":${TTL}}"
fi

echo "Writing etcd key: ${KEY}"
echo "Payload: ${PAYLOAD}"
ETCDCTL_API=3 etcdctl --endpoints "${ENDPOINT}" put "${KEY}" "${PAYLOAD}"

echo "Done."
echo "Try query:"
echo "  dig +short @<coredns-ip> ${FQDN} ${TYPE}"
