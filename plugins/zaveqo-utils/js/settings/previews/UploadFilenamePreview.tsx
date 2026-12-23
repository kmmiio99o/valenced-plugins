import { getAssetIdByName } from '@valenced/assets'
import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { useEffect, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { findComponent } from '../../patches/componentFinder'
import { DiscordTokenProvider } from '../../utils/discordTokens'
import type { ComponentType, ReactNode } from 'react'
import type { Settings } from '../types'

interface NativeImageCarouselTileProps {
	itemKey: string
	uri: string
	fileName: string
	isImage: boolean
	isVideo: boolean
	isHighlighted: boolean
	accessibilityLabel: string
	accessibilityHint: string
	removeAccessibilityLabel: string
	onPress?: () => void
	onRemove: () => void
}

interface NativeImageCarouselRowProps {
	visible: boolean
	children: ReactNode
}

function UploadFilenamePreviewContent({ enabled }: { enabled: boolean }) {
	const { IconButton } = Design
	const attachments = [
		{ itemKey: 'preview-photo', fileName: 'vacation-photo.jpg' },
		{ itemKey: 'preview-report', fileName: 'annual-report.pdf' },
		{ itemKey: 'preview-archive', fileName: 'project-files.zip' },
	]
	const [AttachmentTile, setAttachmentTile] =
		useState<ComponentType<NativeImageCarouselTileProps>>()
	const [AttachmentRow, setAttachmentRow] =
		useState<ComponentType<NativeImageCarouselRowProps>>()

	useEffect(() => {
		const cancelTileLookup = findComponent('ImageCarouselTile', component =>
			setAttachmentTile(() => component),
		)
		const cancelRowLookup = findComponent('ImageCarouselRow', component =>
			setAttachmentRow(() => component),
		)

		return () => {
			cancelTileLookup()
			cancelRowLookup()
		}
	}, [])

	const renderAttachment = ({
		itemKey,
		fileName,
	}: (typeof attachments)[number]) => (
		<View
			key={itemKey}
			pointerEvents="none"
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: Tokens.default.space.PX_8,
			}}
		>
			{AttachmentTile ? (
				<AttachmentTile
					itemKey={itemKey}
					uri={`file:///${fileName}`}
					fileName={fileName}
					isImage={false}
					isVideo={false}
					isHighlighted={false}
					accessibilityLabel={fileName}
					accessibilityHint=""
					removeAccessibilityLabel={`Remove ${fileName}`}
					onRemove={() => {}}
				/>
			) : null}
			<View style={{ opacity: enabled ? 1 : 0.45 }}>
				<IconButton
					size="sm"
					variant="secondary"
					icon={getAssetIdByName('PencilIcon')!}
					accessibilityLabel={`Edit ${fileName}`}
					onPress={() => {}}
				/>
			</View>
		</View>
	)

	return (
		<View>
			{AttachmentRow ? (
				<AttachmentRow visible>
					{attachments.map(renderAttachment)}
				</AttachmentRow>
			) : (
				<ScrollView
					horizontal
					keyboardShouldPersistTaps="always"
					showsHorizontalScrollIndicator={false}
					contentContainerStyle={{
						alignItems: 'center',
						gap: Tokens.default.space.PX_8,
					}}
				>
					{attachments.map(renderAttachment)}
				</ScrollView>
			)}
		</View>
	)
}

export default function UploadFilenamePreview({
	settings,
}: {
	settings: Settings
}) {
	return (
		<DiscordTokenProvider>
			<UploadFilenamePreviewContent enabled={settings.editUploadFilename} />
		</DiscordTokenProvider>
	)
}
