import { getAssetIdByName } from '@valenced/assets'
import { Design } from '@valenced/discord/design'
import { lookupModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { React } from '@valenced/react'
import { afterJSX } from '@valenced/react/jsx-runtime'
import { useState } from 'react'
import { ActivityIndicator, Alert, View } from 'react-native'
import { convertMp4ToGif } from '../native'
import { findComponent } from './componentFinder'
import type { ComponentType, ReactElement, ReactNode } from 'react'
import type { Mp4ToGifConfig } from '../settings/types'

interface UploadItem {
	uri?: string
	filename?: string | null
	mimeType?: string
	[key: string]: unknown
}

interface Upload {
	id: string
	filename?: string | null
	isVideo?: boolean
	allowOptimization?: boolean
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
		setFile(args: {
			file: {
				id: string
				uri: string
				originalUri: string
				filename: string
				mimeType: string
				platform: number
				origin: number
				channelId: string
				width: number
				height: number
			}
			channelId: string
			id: string
			draftType: unknown
			allowOptimization?: boolean
		}): void
	}
}

interface DraftStoreModule {
	DraftType: { ChannelMessage: unknown }
}

interface UploadPlatformModule {
	UploadPlatform: { REACT_NATIVE: number }
}

interface UploadOriginModule {
	UploadOrigin: { FILE_ATTACHMENT: number }
}

interface FileUtilsModule {
	maxFileSize(guildId?: string | null): number
}

function errorMessage(error: unknown): string {
	if (error instanceof Error && error.message.trim()) return error.message
	if (typeof error === 'string' && error.trim()) return error
	return 'The video could not be converted. Try a shorter clip or a smaller preset.'
}

function UploadTileWithGifButton({
	Tile,
	props,
	options,
}: {
	Tile: ComponentType<UploadTileProps>
	props: UploadTileProps
	options: Mp4ToGifConfig
}) {
	const { IconButton } = Design
	const [converting, setConverting] = useState(false)
	const upload = props.upload
	const channelId = props.channelId
	const uri = upload?.item.uri
	const filename = upload?.filename ?? upload?.item.filename ?? 'video.mp4'

	return (
		<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
			<Tile {...props} />
			{converting ? (
				<ActivityIndicator accessibilityLabel="Converting video to GIF" />
			) : (
				<IconButton
					size="sm"
					variant="secondary"
					icon={getAssetIdByName('ImageIcon')!}
					accessibilityLabel="Convert MP4 to GIF"
					onPress={async () => {
						if (!upload || !channelId || !uri || converting) return
						setConverting(true)
						try {
							const [fileUtils] = lookupModuleWithImportedPath<FileUtilsModule>(
								'utils/FileUtils.tsx',
							)
							if (!fileUtils || typeof fileUtils.maxFileSize !== 'function')
								throw new Error('Discord upload limits are unavailable')
							const uploadLimitMb = Math.floor(
								fileUtils.maxFileSize(null) / (1024 * 1024),
							)
							if (!Number.isFinite(uploadLimitMb) || uploadLimitMb < 1)
								throw new Error('Discord upload limit is too small for a GIF')
							const converted = await convertMp4ToGif(uri, filename, {
								...options,
								maxFileSizeMb: Math.min(options.maxFileSizeMb, uploadLimitMb),
							})
							const [uploadActions] =
								lookupModuleWithImportedPath<UploadAttachmentActionCreatorsModule>(
									'actions/UploadAttachmentActionCreators.tsx',
								)
							const [draftStore] =
								lookupModuleWithImportedPath<DraftStoreModule>(
									'stores/DraftStore.tsx',
								)
							const [uploadPlatform] =
								lookupModuleWithImportedPath<UploadPlatformModule>(
									'modules/media_uploads/UploadPlatform.tsx',
								)
							const [uploadModule] =
								lookupModuleWithImportedPath<UploadOriginModule>(
									'lib/uploader/Upload.tsx',
								)
							if (
								!uploadActions ||
								!draftStore ||
								!uploadPlatform ||
								!uploadModule
							)
								throw new Error(
									'Discord upload replacement modules are unavailable',
								)
							uploadActions.default.setFile({
								file: {
									id: converted.uri,
									uri: converted.uri,
									originalUri: converted.uri,
									filename: converted.filename,
									mimeType: 'image/gif',
									platform: uploadPlatform.UploadPlatform.REACT_NATIVE,
									origin: uploadModule.UploadOrigin.FILE_ATTACHMENT,
									channelId,
									width: converted.width,
									height: converted.height,
								},
								channelId,
								id: upload.id,
								draftType: draftStore.DraftType.ChannelMessage,
								allowOptimization: upload.allowOptimization,
							})
						} catch (error) {
							Alert.alert('MP4 to GIF', errorMessage(error))
						} finally {
							setConverting(false)
						}
					}}
				/>
			)}
		</View>
	)
}

function addGifButtons(node: ReactNode, options: Mp4ToGifConfig): ReactNode {
	if (Array.isArray(node))
		return node.map(child => addGifButtons(child, options))
	if (!React.isValidElement(node)) return node

	const element = node as ReactElement<
		UploadTileProps & { children?: ReactNode }
	>
	const props = element.props
	const upload = props.upload
	const filename = upload?.filename ?? upload?.item.filename ?? ''
	if (
		upload?.isVideo === true &&
		typeof props.channelId === 'string' &&
		typeof upload.item.uri === 'string' &&
		filename.toLowerCase().endsWith('.mp4')
	) {
		return React.createElement(UploadTileWithGifButton, {
			key: element.key ?? upload.id,
			Tile: element.type as ComponentType<UploadTileProps>,
			props,
			options,
		})
	}

	if (props.children == null) return node
	const children = React.Children.map(props.children, child =>
		addGifButtons(child, options),
	)
	return React.cloneElement(element, { ...props, children })
}

export function patchMp4ToGif(options: Mp4ToGifConfig): () => void {
	return findComponent('ImageCarouselRow', component =>
		afterJSX(component, element => {
			const updated = addGifButtons(element, options)
			if (!React.isValidElement(updated))
				throw new Error(
					'Discord ImageCarouselRow did not render a valid element',
				)
			return updated
		}),
	)
}
