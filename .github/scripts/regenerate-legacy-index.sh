#!/usr/bin/env bash
# Regenerates the legacy index from its pool and publishes it to the legacy branch.

set -euo pipefail
# shellcheck source=.github/scripts/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

base="$(legacy_pages_base_url)"
.github/scripts/generate-filtered-index.sh \
    "$LEGACY_POOL_CHECKOUT/pool" \
    "$base" \
    "$LEGACY_POOL_CHECKOUT/index.json" \
    'dev.kmmiio99o.' \
    'kmmiio99o Plugins Repository' \
    'Compatibility releases for existing Valenced plugin installs.'

git -C "$LEGACY_POOL_CHECKOUT" add pool index.json
commit_pool_to \
    "$LEGACY_POOL_CHECKOUT" \
    "$LEGACY_POOL_BRANCH" \
    "${UNCHANGED_MESSAGE:-Legacy index already matches the compatibility pool.}" \
    "${COMMIT_MESSAGE:-Regenerate legacy compatibility index}"
