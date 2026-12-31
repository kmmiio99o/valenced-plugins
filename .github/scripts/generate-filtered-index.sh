#!/usr/bin/env bash
# Generates an index containing only IDs with the requested prefix.

set -euo pipefail

if [ "$#" -ne 6 ]; then
    echo "Usage: $0 <pool> <base-url> <out> <id-prefix> <name> <description>" >&2
    exit 2
fi

dist="$1"
base_url="${2%/}"
out="$3"
prefix="$4"
name="$5"
description="$6"
all_index="$(mktemp)"
trap 'rm -f "$all_index"' EXIT

bun run generate-index \
    --dist "$dist" \
    --base-url "${base_url}/pool" \
    --out "$all_index"

jq \
    --arg prefix "$prefix" \
    --arg name "$name" \
    --arg description "$description" \
    '.name = $name
    | .description = $description
    | .plugins |= with_entries(select(.key | startswith($prefix)))' \
    "$all_index" > "$out"
