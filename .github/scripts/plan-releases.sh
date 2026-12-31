#!/usr/bin/env bash
# Plans releases against the pool and outputs how many there are.

set -euo pipefail
# shellcheck source=.github/scripts/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

current_plugins="$(mktemp -d)"
current_themes="$(mktemp -d)"
legacy_sources="$(mktemp -d)"
legacy_plan="${LEGACY_PLAN:-${PLAN}.legacy}"
trap 'rm -rf "$current_plugins" "$current_themes" "$legacy_sources"' EXIT

for plugin_dir in plugins/*; do
    [ -f "$plugin_dir/manifest.json" ] || continue
    plugin_id="$(jq -r '.id // ""' "$plugin_dir/manifest.json")"
    [ "${plugin_id#dev.zaveqo.}" != "$plugin_id" ] || continue
    ln -s "$PWD/$plugin_dir" "$current_plugins/${plugin_dir##*/}"
done

for theme_dir in themes/*; do
    [ -f "$theme_dir/manifest.json" ] || continue
    theme_id="$(jq -r '.id // ""' "$theme_dir/manifest.json")"
    [ "${theme_id#dev.zaveqo.}" != "$theme_id" ] || continue
    ln -s "$PWD/$theme_dir" "$current_themes/${theme_dir##*/}"
done

bun run valenced-plugin plan-releases \
    --pool "$POOL_CHECKOUT/pool" \
    --plugins-dir "$current_plugins" \
    --plugins-dir "$current_themes" \
    --out "$PLAN"

echo "count=$(jq 'length' "$PLAN")" >> "$GITHUB_OUTPUT"

for plugin_dir in plugins/legacy-migration-*; do
    [ -d "$plugin_dir" ] || continue
    ln -s "$PWD/$plugin_dir" "$legacy_sources/${plugin_dir##*/}"
done

bun run valenced-plugin plan-releases \
    --pool "$LEGACY_POOL_CHECKOUT/pool" \
    --plugins-dir "$legacy_sources" \
    --out "$legacy_plan"

echo "legacy_count=$(jq 'length' "$legacy_plan")" >> "$GITHUB_OUTPUT"
