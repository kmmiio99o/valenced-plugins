# Plugin repository migration

The five `legacy-migration-*` packages are temporary updates under the existing
plugin IDs. They reuse the canonical plugin sources so existing installs keep
working while the migration action sheet is available. The regular manifests use
`dev.zaveqo.*`.

The action sheet previews affected plugin IDs and repository changes. Each
plugin row opens a stacked detail sheet with its IDs, saved JSON field names,
enabled state, and update-hold state; stored values are not displayed. It adds
and refreshes `https://plugins.val.zaveqo.zip/index.json`, installs the matching
new IDs, copies plugin settings, and preserves enabled status and update-hold
preferences. It also updates already-`dev.zaveqo.*` plugins and themes in place
when their installed source is the old repository. It removes old-ID plugin
installs only after their replacements are installed. The old repository is
removed only when no other installed plugins or themes still use it.

The compatibility packages declare `valenced.api.hidden` as an optional
dependency so existing installs can start even when Developer Mode is off. The
migration bootstrap explicitly enables it and reloads Discord once; after a
successful migration, it disables Developer Mode unless it was already enabled
or another plugin still depends on it. If migration is postponed, it remains
enabled so the compatibility package can resume the move.

Before removing old plugin IDs, migration copies each installed plugin's
persisted JSON storage to its replacement ID. This includes user data stored
alongside settings, such as custom icons and saved tokens.

To reach existing users, publish the compatibility packages and canonical
plugins while the old URL is still serving the updated index and artifacts. Keep
that endpoint available until users have migrated. The code cannot deliver a
prompt to an old-only install if the old repository stops serving its
compatibility update.

After the migration window, remove the compatibility packages and their native
source mappings from `build.gradle.kts`, then remove this directory.

## Publishing the two repositories

The release workflow publishes `dev.zaveqo.*` packages and themes to
`gh-pages`, with an index rooted at `https://plugins.val.zaveqo.zip`. It
publishes only `dev.kmmiio99o.*` compatibility packages to `gh-pages-legacy`,
with an index rooted at `https://plugins.val.kmmiio99o.dev`. The index generator
filters by ID prefix, and each repository's artifact pool is separate.

The URL defaults can be overridden with the `PAGES_BASE_URL` and
`LEGACY_PAGES_BASE_URL` Actions variables. The branch defaults can be overridden
with `POOL_BRANCH` and `LEGACY_POOL_BRANCH`. Configure hosting so each domain
serves its corresponding branch; the workflow creates the legacy branch on its
first successful publish.
