#!/usr/bin/env bash
# Shared helpers for pool workflows.

# Branch holding the pool and the index. Set the POOL_BRANCH repository variable to move it.
POOL_BRANCH="${POOL_BRANCH:-gh-pages}"
# Working copy of that branch.
POOL_CHECKOUT="${POOL_CHECKOUT:-published}"
LEGACY_POOL_BRANCH="${LEGACY_POOL_BRANCH:-gh-pages-legacy}"
LEGACY_POOL_CHECKOUT="${LEGACY_POOL_CHECKOUT:-published-legacy}"

# Prints the URL the pool is served from without a trailing slash.
pages_base_url() {
    if [ -n "${PAGES_BASE_URL:-}" ]; then
        printf '%s' "${PAGES_BASE_URL%/}"
        return
    fi

    printf '%s' 'https://plugins.val.zaveqo.zip'
}

# Prints the legacy domain root without a trailing slash.
legacy_pages_base_url() {
    if [ -n "${LEGACY_PAGES_BASE_URL:-}" ]; then
        printf '%s' "${LEGACY_PAGES_BASE_URL%/}"
        return
    fi

    printf '%s' 'https://plugins.val.kmmiio99o.dev'
}

# Commits staged pool changes and pushes them. Skips if nothing is staged.
commit_pool() {
    commit_pool_to "$POOL_CHECKOUT" "$POOL_BRANCH" "$1" "$2"
}

commit_pool_to() {
    local checkout="$1"
    local branch="$2"
    local unchanged_message="$3"
    local commit_message="$4"

    if git -C "$checkout" diff --cached --quiet; then
        echo "$unchanged_message"
        return 0
    fi

    git -C "$checkout" commit -m "$commit_message" || return 1
    git -C "$checkout" push origin "$branch" || return 1
}
