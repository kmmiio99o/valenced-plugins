#!/usr/bin/env bash
# Publishes the Zaveqo and legacy ID families to their separate pool branches.

set -euo pipefail
# shellcheck source=.github/scripts/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

publish_plan() {
    local checkout="$1"
    local branch="$2"
    local plan="$3"
    local base="$4"
    local prefix="$5"
    local name="$6"
    local description="$7"
    local count
    local plan_tsv

    count="$(jq 'length' "$plan")"
    if [ "$count" = 0 ]; then
        echo "No releases to publish to ${branch}."
        return 0
    fi

    echo "Publishing ${count} release(s) to ${branch} at ${base}."
    plan_tsv="$(mktemp)"
    jq -r '.[] | [.zip, .file] | @tsv' "$plan" > "$plan_tsv"
    while IFS=$'\t' read -r zip _; do
        [ -f "$zip" ] || { echo "::error::missing artifact ${zip}"; return 1; }
    done < "$plan_tsv"

    for attempt in 1 2 3; do
        mkdir -p "$checkout/pool"
        while IFS=$'\t' read -r zip file; do
            cp "$zip" "$checkout/pool/${file}" || return 1
        done < "$plan_tsv"

        .github/scripts/generate-filtered-index.sh \
            "$checkout/pool" \
            "$base" \
            "$checkout/index.json" \
            "$prefix" \
            "$name" \
            "$description" || return 1

        git -C "$checkout" add pool index.json || return 1
        if commit_pool_to \
            "$checkout" \
            "$branch" \
            "Pool already matches ${prefix}." \
            "Publish ${count} ${prefix} plugin release(s)"; then
            rm -f "$plan_tsv"
            return 0
        fi

        echo "Publish attempt ${attempt} to ${branch} failed. Syncing with ${branch}."
        git -C "$checkout" fetch origin "$branch" || break
        git -C "$checkout" reset --hard "origin/${branch}" || break
    done

    rm -f "$plan_tsv"
    echo "::error::could not publish to ${branch} after 3 attempts"
    return 1
}

legacy_plan="${LEGACY_PLAN:-${PLAN}.legacy}"
publish_plan \
    "$POOL_CHECKOUT" \
    "$POOL_BRANCH" \
    "$PLAN" \
    "$(pages_base_url)" \
    'dev.zaveqo.' \
    'Zaveqo Plugins Repository' \
    'Zaveqo plugin repository for Valenced.'
publish_plan \
    "$LEGACY_POOL_CHECKOUT" \
    "$LEGACY_POOL_BRANCH" \
    "$legacy_plan" \
    "$(legacy_pages_base_url)" \
    'dev.kmmiio99o.' \
    'kmmiio99o Plugins Repository' \
    'Compatibility releases for existing Valenced plugin installs.'
