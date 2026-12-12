import { lookupModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { React } from '@valenced/react'
import MessageContextMenu from '../components/MessageContextMenu'
import { getLongPressOrigin } from './patches/longPressOrigin'
import type { ComponentType, ReactElement, ReactNode } from 'react'
import type {
	ActionSheetContextModule,
	ActionSheetModule,
	ActionSheetProps,
	ElementProps,
	MessageContextMenuProps,
} from '../types'

const ACTION_SHEET_PATH =
	'design/components/Sheet/native/ActionSheet.native.tsx'
const ACTION_SHEET_CONTEXT_PATH =
	'modules/action_sheet/native/ActionSheetContext.tsx'
function describeNodeType(node: ReactNode): string {
	if (!React.isValidElement(node)) return node == null ? 'empty' : typeof node
	if (typeof node.type === 'string') return node.type
	if (typeof node.type === 'function') return node.type.name || 'component'
	return 'component'
}

function describeChildren(children: ReactNode) {
	const nodes = Array.isArray(children) ? children : [children]
	const presentNodes = nodes.filter(node => node != null)
	return {
		count: presentNodes.length,
		types: presentNodes.slice(0, 8).map(describeNodeType),
	}
}

const LOG_PREFIX = '[MessageContextMenu]'

function replaceInTree(
	node: ReactNode,
	actionSheetType: ComponentType<ActionSheetProps>,
	props: Omit<MessageContextMenuProps, 'children' | 'header'>,
	onMatch: () => void,
): ReactNode {
	if (Array.isArray(node))
		return node.map(child =>
			replaceInTree(child, actionSheetType, props, onMatch),
		)
	if (!React.isValidElement<ElementProps>(node)) return node

	if (node.type === actionSheetType) {
		onMatch()
		const sheet = node as ReactElement<ActionSheetProps>
		console.log(LOG_PREFIX, 'action sheet replaced', {
			headerPresent: sheet.props.header != null,
			children: describeChildren(sheet.props.children),
		})
		return React.createElement(MessageContextMenu, {
			...props,
			children: sheet.props.children,
			header: sheet.props.header,
		})
	}

	if (node.props.children == null) return node
	return React.cloneElement(node, {
		...node.props,
		children: replaceInTree(
			node.props.children,
			actionSheetType,
			props,
			onMatch,
		),
	})
}

export function replaceActionSheetTree(
	result: unknown,
	originalProps: unknown,
): ReactNode {
	const [actionSheetModule] =
		lookupModuleWithImportedPath<ActionSheetModule>(ACTION_SHEET_PATH)
	const [actionSheetContext] =
		lookupModuleWithImportedPath<ActionSheetContextModule>(
			ACTION_SHEET_CONTEXT_PATH,
		)
	if (!actionSheetModule?.ActionSheet) {
		console.warn(LOG_PREFIX, 'ActionSheet module not found')
		return result as ReactNode
	}
	if (!actionSheetContext?.default) {
		console.warn(LOG_PREFIX, 'ActionSheet transition context not found')
		return result as ReactNode
	}

	const longPressProps = originalProps as {
		message?: { id?: string }
		analyticsLocation?: { message?: { id?: string } }
	}
	const messageId =
		longPressProps.message?.id ?? longPressProps.analyticsLocation?.message?.id
	const origin = getLongPressOrigin(messageId)
	let matchCount = 0
	const replaced = replaceInTree(
		result as ReactNode,
		actionSheetModule.ActionSheet,
		{ origin, actionSheetTransitionContext: actionSheetContext.default },
		() => {
			matchCount++
		},
	)
	if (matchCount === 0)
		console.warn(LOG_PREFIX, 'ActionSheet element not found in rendered tree', {
			messageIdAvailable: typeof messageId === 'string',
		})
	return replaced
}

function DeferredActionSheetTreeReplacement({
	children,
	originalProps,
}: {
	children?: ReactNode
	originalProps: unknown
}) {
	return replaceActionSheetTree(children, originalProps)
}

export function deferActionSheetTreeReplacement(
	result: unknown,
	originalProps: unknown,
) {
	return React.createElement(
		DeferredActionSheetTreeReplacement,
		{ originalProps },
		result as ReactNode,
	)
}
