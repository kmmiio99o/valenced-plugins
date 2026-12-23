import { getAssetIdByName } from '@valenced/assets'
import { ActionSheetActionCreators } from '@valenced/discord/actions'
import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { lookupModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { React } from '@valenced/react'
import { afterJSX } from '@valenced/react/jsx-runtime'
import { useState } from 'react'
import { View } from 'react-native'
import { findComponent } from './componentFinder'
import type { ComponentType, ReactElement, ReactNode } from 'react'

const EDIT_ICON = getAssetIdByName('PencilIcon')!

interface UploadItem {
	filename?: string | null
	[key: string]: unknown
}

interface Upload {
	id: string
	filename?: string | null
	item: UploadItem
	[key: string]: unknown
}

interface UploadTileProps {
	channelId?: string
	upload?: Upload
	[key: string]: unknown
}

interface UploadAttachmentActionCreatorsModule {
	default: {
		update(
			channelId: string,
			id: string,
			draftType: unknown,
			updates: { filename: string },
		): void
	}
}

interface DraftStoreModule {
	DraftType: { ChannelMessage: unknown }
}

interface UploadAttachmentStoreModule {
	default: {
		getUpload(
			channelId: string,
			id: string,
			draftType: unknown,
		): Upload | undefined
	}
}

function EditFilenameSheet({
	filename,
	onSave,
	reportError,
}: {
	filename: string
	onSave: (filename: string) => void
	reportError: (error: unknown) => void
}) {
	const { ActionSheet, BottomSheetTitleHeader, Button, Stack, TextInput } =
		Design
	const [value, setValue] = useState(filename)
	const hasValue = value.trim().length > 0

	const save = () => {
		if (!hasValue) return
		try {
			onSave(value)
			ActionSheetActionCreators.hideActionSheet()
		} catch (error) {
			reportError(error)
		}
	}

	return (
		<ActionSheet
			scrollable
			keyboardShouldPersistTaps="handled"
			header={<BottomSheetTitleHeader title="Edit file name" />}
		>
			<View style={{ padding: Tokens.default.space.PX_16 }}>
				<Stack spacing={Tokens.default.space.PX_16}>
					<TextInput label="File name" value={value} onChange={setValue} />
					<Button
						variant="primary"
						text="Save"
						disabled={!hasValue}
						onPress={save}
					/>
				</Stack>
			</View>
		</ActionSheet>
	)
}

function openEditFilenameSheet(
	filename: string,
	onSave: (filename: string) => void,
	reportError: (error: unknown) => void,
) {
	ActionSheetActionCreators.openLazy(
		Promise.resolve({
			default: () => (
				<EditFilenameSheet
					filename={filename}
					onSave={onSave}
					reportError={reportError}
				/>
			),
		}),
		'zaveqo-utils-edit-upload-filename',
		{},
		'stack',
	)
}

function UploadTileWithFilenameButton({
	component: Tile,
	props,
	reportError,
}: {
	component: ComponentType<UploadTileProps>
	props: UploadTileProps
	reportError: (error: unknown) => void
}) {
	const { IconButton } = Design
	const upload = props.upload
	const channelId = props.channelId

	if (!upload || !channelId) return <Tile {...props} />

	const filename = upload.filename ?? upload.item.filename ?? ''
	const displayUpload =
		filename !== upload.item.filename
			? {
					...upload,
					item: { ...upload.item, filename },
				}
			: upload

	return (
		<View
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: Tokens.default.space.PX_8,
			}}
		>
			<Tile {...props} upload={displayUpload} />
			<IconButton
				size="sm"
				variant="secondary"
				icon={EDIT_ICON}
				accessibilityLabel="Edit file name"
				onPress={() => {
					try {
						openEditFilenameSheet(
							filename,
							nextFilename => {
								const [uploadActions] =
									lookupModuleWithImportedPath<UploadAttachmentActionCreatorsModule>(
										'actions/UploadAttachmentActionCreators.tsx',
									)
								const [draftStore] =
									lookupModuleWithImportedPath<DraftStoreModule>(
										'stores/DraftStore.tsx',
									)
								const [uploadStore] =
									lookupModuleWithImportedPath<UploadAttachmentStoreModule>(
										'stores/UploadAttachmentStore.tsx',
									)
								if (!uploadActions || !draftStore || !uploadStore)
									throw new Error(
										'Discord upload filename update modules are unavailable',
									)
								const draftType = draftStore.DraftType.ChannelMessage
								uploadActions.default.update(channelId, upload.id, draftType, {
									filename: nextFilename,
								})
								const updatedUpload = uploadStore.default.getUpload(
									channelId,
									upload.id,
									draftType,
								)
								if (!updatedUpload)
									throw new Error(
										'Discord upload was unavailable after updating its filename',
									)
								// The multipart uploader reads the filename from the item itself.
								updatedUpload.item.filename = nextFilename
							},
							reportError,
						)
					} catch (error) {
						reportError(error)
					}
				}}
			/>
		</View>
	)
}

function addFilenameButtons(
	node: ReactNode,
	reportError: (error: unknown) => void,
): ReactNode {
	if (Array.isArray(node))
		return node.map(child => addFilenameButtons(child, reportError))
	if (!React.isValidElement(node)) return node

	const element = node as ReactElement<
		UploadTileProps & { children?: ReactNode }
	>
	const props = element.props
	if (
		props.upload?.item &&
		typeof props.upload.id === 'string' &&
		typeof props.channelId === 'string' &&
		props.channelId.length > 0
	) {
		return React.createElement(UploadTileWithFilenameButton, {
			key: element.key ?? props.upload.id,
			component: element.type as ComponentType<UploadTileProps>,
			props,
			reportError,
		})
	}

	if (props.children == null) return node
	const children = React.Children.map(props.children, child =>
		addFilenameButtons(child, reportError),
	)
	return React.cloneElement(element, { ...props, children })
}

export function patchUploadFilename(
	reportError: (error: unknown) => void,
): () => void {
	return findComponent('ImageCarouselRow', component =>
		afterJSX(component, element => {
			const updated = addFilenameButtons(element, reportError)
			if (!React.isValidElement(updated))
				throw new Error(
					'Discord ImageCarouselRow did not render a valid element',
				)
			return updated
		}),
	)
}
