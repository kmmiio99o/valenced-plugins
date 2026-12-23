import { ActionSheetActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import {
	getModuleWithImportedPath,
	lookupModuleWithImportedPath,
} from '@valenced/discord/utils/modules/finders'
import { Clipboard } from '@valenced/externals/react-native-clipboard'
import { instead } from '@valenced/patcher'
import { React } from '@valenced/react'
import { showToast } from './spotify/discord'
import type { ReactElement, ReactNode } from 'react'

const EXECUTED_COMMAND_POPOUT_PATH =
	'modules/application_commands/native/ExecutedApplicationCommandPopout.tsx'
const TABLE_ROW_GROUP_PATH =
	'design/components/TableRow/native/TableRowGroup.native.tsx'
const COMMAND_ACTIONS_COMPONENT = 'CommandActionsContainer'

interface CommandData {
	id?: string
	name?: string
	application_command?: {
		name?: string
	}
}

interface CommandActionsProps {
	children?: ReactNode
	data?: CommandData
	[key: string]: unknown
}

interface CommandActionsScopeProps extends CommandActionsProps {
	component: (props: CommandActionsProps) => ReactNode
	isChatInputCommand: boolean
}

interface CommandPopoutMessageTypes {
	MessageTypes: {
		CHAT_INPUT_COMMAND: unknown
	}
}

interface TableRowGroupProps {
	children?: ReactNode
	[key: string]: unknown
}

interface TableRowGroupModule {
	TableRowGroup: (props: TableRowGroupProps) => ReactNode
}

interface CommandCopyInfo {
	id: string
	name?: string
}

interface CommandPopoutSettings {
	copyMention: boolean
	copyId: boolean
}

const CommandCopyContext = React.createContext<CommandCopyInfo | undefined>(
	undefined,
)

function commandCopyInfo(
	data: CommandData | undefined,
): CommandCopyInfo | undefined {
	const id = data?.id
	const name = data?.application_command?.name ?? data?.name
	if (typeof id !== 'string') return
	return {
		id,
		name: typeof name === 'string' && name ? name : undefined,
	}
}

function CommandActionsScope({
	component: Component,
	data,
	isChatInputCommand,
	...props
}: CommandActionsScopeProps) {
	const copyInfo = isChatInputCommand ? commandCopyInfo(data) : undefined
	return (
		<CommandCopyContext.Provider value={copyInfo}>
			<Component data={data} {...props} />
		</CommandCopyContext.Provider>
	)
}

function addCommandActionsScope(
	node: ReactNode,
	isChatInputCommand: boolean,
): ReactNode {
	if (Array.isArray(node))
		return node.map(child => addCommandActionsScope(child, isChatInputCommand))
	if (!React.isValidElement(node)) return node

	const element = node as ReactElement<CommandActionsProps>
	const props = element.props
	const isCommandActions =
		typeof element.type === 'function' &&
		(element.type.name === COMMAND_ACTIONS_COMPONENT ||
			('chatInputRef' in props && 'data' in props && 'channelId' in props))

	if (isCommandActions) {
		return React.createElement(CommandActionsScope, {
			...props,
			component: element.type as (props: CommandActionsProps) => ReactNode,
			isChatInputCommand,
			key: element.key ?? undefined,
		})
	}

	if (props.children == null) return node
	const children = addCommandActionsScope(props.children, isChatInputCommand)
	if (children === props.children) return node
	return React.cloneElement(element, { ...props, children })
}

function copyCommandValue(value: string, label: string) {
	ActionSheetActionCreators.hideActionSheet()
	try {
		Clipboard.setString(value)
		showToast({ content: `Copied ${label}`, variant: 'success' })
	} catch (error) {
		showToast({
			content: `Could not copy ${label}: ${String(error)}`,
			variant: 'critical',
		})
	}
}

export function patchCommandPopout(
	settings: CommandPopoutSettings,
	reportError: (error: unknown) => void,
): () => void {
	const cleanups: (() => void)[] = []

	cleanups.push(
		getModuleWithImportedPath<TableRowGroupModule>(
			TABLE_ROW_GROUP_PATH,
			module => {
				cleanups.push(
					instead(
						module as Record<
							'TableRowGroup',
							TableRowGroupModule['TableRowGroup']
						>,
						'TableRowGroup',
						(args, original) => {
							const props = args[0] as TableRowGroupProps
							const copyInfo = React.useContext(CommandCopyContext)
							if (!copyInfo) return React.createElement(original, props)

							const rows: ReactNode[] = []
							if (settings.copyMention && copyInfo.name)
								rows.push(
									<Design.TableRow
										key="zaveqo-copy-command-mention"
										label="Copy Command Mention"
										onPress={() =>
											copyCommandValue(
												`</${copyInfo.name}:${copyInfo.id}>`,
												'command mention',
											)
										}
									/>,
								)
							if (settings.copyId)
								rows.push(
									<Design.TableRow
										key="zaveqo-copy-command-id"
										label="Copy Command ID"
										onPress={() => copyCommandValue(copyInfo.id, 'command ID')}
									/>,
								)
							const children = React.Children.toArray(props.children)
							return React.createElement(original, {
								...props,
								children: [...rows, ...children],
							})
						},
					),
				)
			},
		),
	)

	cleanups.push(
		getModuleWithImportedPath<{ default: (...args: unknown[]) => unknown }>(
			EXECUTED_COMMAND_POPOUT_PATH,
			module => {
				cleanups.push(
					instead(
						module as Record<'default', (...args: unknown[]) => unknown>,
						'default',
						function (args, original) {
							try {
								const result = Reflect.apply(original, this, args)
								const [constants] =
									lookupModuleWithImportedPath<CommandPopoutMessageTypes>(
										'Constants.tsx',
									)
								const messageType = (
									args[0] as { messageType?: unknown } | undefined
								)?.messageType
								const isChatInputCommand =
									messageType === constants?.MessageTypes.CHAT_INPUT_COMMAND
								return addCommandActionsScope(
									result as ReactNode,
									isChatInputCommand,
								)
							} catch (error) {
								reportError(error)
								throw error
							}
						},
					),
				)
			},
		),
	)

	return () => cleanups.forEach(cleanup => cleanup())
}
