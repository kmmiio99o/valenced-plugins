import {
	ActionSheetActionCreators,
	AlertActionCreators,
} from '@valenced/discord/actions'
import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { View } from 'react-native'
import MigrationActionSheet from './action-sheet'
import {
	disableTemporaryDeveloperMode,
	getLegacyPlugins,
	getMigrationApis,
	getSameIdPlugins,
	HIDDEN_API_PLUGIN_ID,
	normalizeUrl,
} from './api'
import {
	clearDeveloperModeBootstrap,
	enableDeveloperModeForMigration,
	resetDeveloperModeBootstrap,
	wasDeveloperModeEnabledBeforeBootstrap,
} from './developer-mode'
import { executeMigration } from './execute'
import { prepareMigration } from './plan'
import { OLD_REPOSITORY_URL } from './types'
import type {
	PluginApi,
	PluginApiExtensionsOptions,
} from '@valenced/plugins/types'
import type { ReactNode } from 'react'

const ALERT_KEY = 'zaveqo-plugin-repository-migration'
const ACTION_SHEET_KEY = 'zaveqo-plugin-repository-migration-sheet'
type PromptState =
	'checking' | 'bootstrapping' | 'open' | 'running' | 'done' | 'unsupported'
const { Text } = Design

const runtime = globalThis as typeof globalThis & {
	__zaveqoRepositoryMigrationState?: PromptState
}

function dismissAlert(): void {
	AlertActionCreators.dismissAlert(ALERT_KEY)
}

function showAlert(
	title: string,
	content: ReactNode,
	actions: ReactNode,
): void {
	AlertActionCreators.openAlert(
		ALERT_KEY,
		<Design.AlertModal title={title} content={content} actions={actions} />,
		undefined,
		{ dismissable: true },
	)
}

function showMigrationActionSheet<O extends PluginApiExtensionsOptions>(
	api: PluginApi<O>,
	props: {
		apis: NonNullable<ReturnType<typeof getMigrationApis>>
		oldRepositoryConfigured: boolean
		legacyPlugins: ReturnType<typeof getLegacyPlugins>
		sameIdPlugins: ReturnType<typeof getSameIdPlugins>
	},
): void {
	try {
		ActionSheetActionCreators.openLazy(
			Promise.resolve({
				default: () => (
					<MigrationActionSheet
						{...props}
						actionSheetActions={ActionSheetActionCreators}
						onMigrate={() => void runMigration(api, ActionSheetActionCreators)}
					/>
				),
			}),
			ACTION_SHEET_KEY,
			{},
			'stack',
		)
	} catch (error) {
		runtime.__zaveqoRepositoryMigrationState = 'unsupported'
		const message = error instanceof Error ? error.message : String(error)
		showAlert(
			'Could not open migration menu',
			<Text variant="body-sm/normal" color="text-default">
				{message}
			</Text>,
			<Design.AlertActionButton
				variant="secondary"
				text="Close"
				onPress={dismissAlert}
			/>,
		)
		api.plugin.reportError(error)
	}
}

function MigrationCompleteContent({
	migrated,
	pending,
	repositoryKeptFor,
	oldRepositoryRemoved,
	developerMode,
}: {
	migrated: string[]
	pending: string[]
	repositoryKeptFor: string[]
	oldRepositoryRemoved: boolean
	developerMode: 'disabled' | 'preserved' | 'required' | 'error'
}) {
	return (
		<View style={{ gap: Tokens.default.space.PX_12 }}>
			<Text variant="body-md/normal" color="text-default">
				{migrated.length
					? `Migrated: ${migrated.join(', ')}.`
					: 'The new repository is configured.'}
			</Text>
			<Text variant="body-sm/normal" color="text-muted">
				{repositoryKeptFor.length
					? `The old repository remains because these installed plugins or themes still use it: ${repositoryKeptFor.join(', ')}.`
					: oldRepositoryRemoved
						? 'The old repository has been removed.'
						: 'The new repository is configured.'}
			</Text>
			{pending.length > 0 ? (
				<Text variant="body-sm/normal" color="text-muted">
					Restart Discord to finish installing: {pending.join(', ')}.
				</Text>
			) : null}
			{developerMode !== 'disabled' ? (
				<Text variant="body-sm/normal" color="text-muted">
					{developerMode === 'preserved'
						? 'Developer Mode was already enabled and remains on.'
						: developerMode === 'required'
							? 'Developer Mode remains on because another installed plugin still requires it.'
							: 'Migration finished, but Developer Mode could not be disabled. You can turn it off in Settings > Valenced if you do not use it.'}
				</Text>
			) : null}
		</View>
	)
}

async function hasLegacyRepository(
	apis: NonNullable<ReturnType<typeof getMigrationApis>>,
) {
	return (await apis.repositories.listRepos()).some(
		repo => normalizeUrl(repo.url) === OLD_REPOSITORY_URL,
	)
}

async function runMigration<O extends PluginApiExtensionsOptions>(
	api: PluginApi<O>,
	actionSheetActions: typeof ActionSheetActionCreators,
): Promise<void> {
	if (runtime.__zaveqoRepositoryMigrationState === 'running') return
	runtime.__zaveqoRepositoryMigrationState = 'running'
	actionSheetActions.hideActionSheet(ACTION_SHEET_KEY)
	showAlert(
		'Migrating plugins',
		<Text variant="body-md/normal" color="text-default">
			Adding the new repository and moving your installed plugins and themes.
			Keep Discord open until this finishes. Dismissing this notice will not
			cancel the migration.
		</Text>,
		<Design.AlertActionButton
			variant="secondary"
			text="Close"
			onPress={dismissAlert}
		/>,
	)

	try {
		const apis = getMigrationApis(api)
		if (!apis) throw new Error('Valenced Developer Mode API is unavailable.')
		const hiddenPlugin = apis.internal.pList.get(HIDDEN_API_PLUGIN_ID)
		const preserveDeveloperMode =
			(await wasDeveloperModeEnabledBeforeBootstrap()) ||
			(hiddenPlugin !== undefined &&
				(apis.internal.isPluginRequiredByUserInActiveSlot(hiddenPlugin) ||
					apis.internal.isPluginEnabledByDefault(hiddenPlugin)))
		const targets = await prepareMigration(apis)
		const result = await executeMigration(apis, targets)

		let developerMode: 'disabled' | 'preserved' | 'required' | 'error'
		try {
			developerMode = await disableTemporaryDeveloperMode(
				apis,
				preserveDeveloperMode,
			)
		} catch (error) {
			developerMode = 'error'
			api.plugin.reportError(error)
		}
		try {
			await clearDeveloperModeBootstrap()
		} catch (error) {
			api.plugin.reportError(error)
		}

		runtime.__zaveqoRepositoryMigrationState = 'done'
		showAlert(
			'Migration complete',
			<MigrationCompleteContent
				migrated={result.migrated}
				pending={result.pending}
				repositoryKeptFor={result.repositoryKeptFor}
				oldRepositoryRemoved={result.oldRepositoryRemoved}
				developerMode={developerMode}
			/>,
			<Design.AlertActionButton
				variant="primary"
				text="Done"
				onPress={dismissAlert}
			/>,
		)
	} catch (error) {
		runtime.__zaveqoRepositoryMigrationState = 'open'
		const message = error instanceof Error ? error.message : String(error)
		showAlert(
			'Migration did not finish',
			<Text variant="body-sm/normal" color="text-default">
				{message}
				{' You can retry after resolving the issue.'}
			</Text>,
			<>
				<Design.AlertActionButton
					variant="primary"
					text="Retry"
					onPress={() => {
						void runMigration(api, actionSheetActions)
					}}
				/>
				<Design.AlertActionButton
					variant="secondary"
					text="Close"
					onPress={dismissAlert}
				/>
			</>,
		)
		api.plugin.reportError(error)
	}
}

function retryCheck<O extends PluginApiExtensionsOptions>(
	api: PluginApi<O>,
): void {
	void resetDeveloperModeBootstrap()
		.then(() => {
			runtime.__zaveqoRepositoryMigrationState = undefined
			return maybePromptPluginMigration(api)
		})
		.catch(error => {
			runtime.__zaveqoRepositoryMigrationState = 'unsupported'
			api.plugin.reportError(error)
			showAlert(
				'Could not retry migration setup',
				<Text variant="body-sm/normal" color="text-default">
					{error instanceof Error ? error.message : String(error)}
				</Text>,
				<Design.AlertActionButton
					variant="secondary"
					text="Close"
					onPress={dismissAlert}
				/>,
			)
		})
}

export async function maybePromptPluginMigration<
	O extends PluginApiExtensionsOptions,
>(api: PluginApi<O>): Promise<void> {
	if (runtime.__zaveqoRepositoryMigrationState) return
	if (!api.plugin.manifest.id.startsWith('dev.kmmiio99o.')) return

	runtime.__zaveqoRepositoryMigrationState = 'checking'
	try {
		const apis = getMigrationApis(api)
		if (!apis) {
			const bootstrap = await enableDeveloperModeForMigration()
			if (bootstrap === 'reload') {
				runtime.__zaveqoRepositoryMigrationState = 'bootstrapping'
				showAlert(
					'Preparing your plugin move',
					<Text variant="body-sm/normal" color="text-default">
						The migration is enabling Developer Mode automatically. Discord will
						restart once, then this prompt will appear again. No settings
						changes are needed.
					</Text>,
					<Design.AlertActionButton
						variant="secondary"
						text="Close"
						onPress={dismissAlert}
					/>,
				)
				api.unscoped.modules.native.app.reloadApp()
				return
			}

			runtime.__zaveqoRepositoryMigrationState = 'unsupported'
			const description =
				bootstrap === 'recovery'
					? 'Plugin migration is unavailable in Recovery Mode. Return to normal mode, then retry.'
					: 'Valenced could not finish setting up migration access. Tap Retry to try again; you do not need to change Developer Mode yourself.'
			showAlert(
				'Migration setup needs attention',
				<Text variant="body-sm/normal" color="text-default">
					{description}
				</Text>,
				<>
					<Design.AlertActionButton
						variant="primary"
						text="Retry"
						onPress={() => retryCheck(api)}
					/>
					<Design.AlertActionButton
						variant="secondary"
						text="Close"
						onPress={dismissAlert}
					/>
				</>,
			)
			return
		}

		dismissAlert()

		const oldRepositoryConfigured = await hasLegacyRepository(apis)
		const legacyPlugins = getLegacyPlugins(apis)
		const sameIdPlugins = getSameIdPlugins(
			apis,
			new Set(legacyPlugins.map(({ mapping }) => mapping.newId)),
		)
		if (
			!oldRepositoryConfigured &&
			legacyPlugins.length === 0 &&
			sameIdPlugins.length === 0
		) {
			runtime.__zaveqoRepositoryMigrationState = 'done'
			return
		}

		runtime.__zaveqoRepositoryMigrationState = 'open'
		showMigrationActionSheet(api, {
			apis,
			oldRepositoryConfigured,
			legacyPlugins,
			sameIdPlugins,
		})
	} catch (error) {
		runtime.__zaveqoRepositoryMigrationState = 'unsupported'
		const message = error instanceof Error ? error.message : String(error)
		showAlert(
			'Could not check migration status',
			<Text variant="body-sm/normal" color="text-default">
				{message}
			</Text>,
			<>
				<Design.AlertActionButton
					variant="primary"
					text="Retry"
					onPress={() => retryCheck(api)}
				/>
				<Design.AlertActionButton
					variant="secondary"
					text="Close"
					onPress={dismissAlert}
				/>
			</>,
		)
		api.plugin.reportError(error)
	}
}
