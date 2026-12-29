import { getAssetIdByName } from '@valenced/assets'
import { Constants } from '@valenced/discord/common/constants'
import { Design } from '@valenced/discord/design'
import { lookupModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { React } from '@valenced/react'
import { afterJSX } from '@valenced/react/jsx-runtime'
import { useState } from 'react'
import { ActivityIndicator, Alert, View } from 'react-native'
import { convertMp4ToGif } from '../native'
import { findComponent } from './componentFinder'
import type { ReactElement, ReactNode } from 'react'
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

function errorMessage(error: unknown): string {
	if (error instanceof Error && error.message.trim()) return error.message
	if (typeof error === 'string' && error.trim()) return error
	return 'The video could not be converted. Try a shorter clip or a smaller preset.'
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null
}

function isUpload(value: unknown): value is Upload {
	return isRecord(value) && typeof value.id === 'string' && isRecord(value.item)
}

function isUploadTileProps(
	value: unknown,
): value is UploadTileProps & { channelId: string; upload: Upload } {
	return (
		isRecord(value) &&
		typeof value.channelId === 'string' &&
		isUpload(value.upload)
	)
}

function hasMp4Extension(value: string | null | undefined): boolean {
	return (
		typeof value === 'string' &&
		value.split(/[?#]/, 1)[0].toLowerCase().endsWith('.mp4')
	)
}

function isMp4Upload(upload: Upload): boolean {
	const mimeType =
		typeof upload.item.mimeType === 'string'
			? upload.item.mimeType.split(';', 1)[0].trim().toLowerCase()
			: undefined
	return (
		mimeType === 'video/mp4' ||
		hasMp4Extension(upload.item.uri) ||
		(upload.isVideo === true &&
			(hasMp4Extension(upload.filename) ||
				hasMp4Extension(upload.item.filename)))
	)
}

function UploadTileWithGifButton({
	tile,
	upload,
	channelId,
	options,
}: {
	tile: ReactNode
	upload: Upload
	channelId: string
	options: Mp4ToGifConfig
}) {
	const { IconButton } = Design
	const [converting, setConverting] = useState(false)
	const uri = upload?.item.uri
	const filename = upload?.filename ?? upload?.item.filename ?? 'video.mp4'

	return (
		<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
			{tile}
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
						let stage = "checking Discord's attachment-size limit"
						try {
							const uploadLimitBytes = Constants?.MAX_ATTACHMENT_SIZE
							if (
								typeof uploadLimitBytes !== 'number' ||
								!Number.isFinite(uploadLimitBytes) ||
								uploadLimitBytes < 1024 * 1024
							)
								throw new Error(
									`Discord's base attachment-size limit is invalid (${String(uploadLimitBytes)} bytes).`,
								)
							const uploadLimitMb = Math.floor(uploadLimitBytes / (1024 * 1024))
							stage = 'converting the MP4 to GIF'
							const converted = await convertMp4ToGif(uri, filename, {
								...options,
								maxFileSizeMb: Math.min(options.maxFileSizeMb, uploadLimitMb),
							})
							stage = 'replacing the MP4 upload with the converted GIF'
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
							Alert.alert('MP4 to GIF', `${stage}: ${errorMessage(error)}`)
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
	// The filename editor wraps the tile and stores Discord's original props here.
	const nestedProps = isUploadTileProps(props.props) ? props.props : undefined
	const uploadProps = isUploadTileProps(props) ? props : nestedProps
	const upload = uploadProps?.upload
	if (
		uploadProps &&
		upload &&
		isMp4Upload(upload) &&
		typeof upload.item.uri === 'string'
	) {
		return React.createElement(UploadTileWithGifButton, {
			key: element.key ?? upload.id,
			tile: element,
			upload,
			channelId: uploadProps.channelId,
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
