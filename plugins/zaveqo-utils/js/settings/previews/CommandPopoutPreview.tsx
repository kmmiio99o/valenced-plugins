import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { View } from 'react-native'
import {
	DiscordTokenProvider,
	useDiscordToken,
} from '../../utils/discordTokens'
import type { Settings } from '../types'

function CommandPopoutPreviewContent({ settings }: { settings: Settings }) {
	const { Card, Stack, TableRow, TableRowGroup, Text } = Design
	const sheetBackground = useDiscordToken(
		Tokens.default.colors.MOBILE_ACTIONSHEET_BACKGROUND,
	)
	const handleColor = useDiscordToken(
		Tokens.default.colors.BACKGROUND_MOD_STRONG,
	)
	const handleWidth = Tokens.default.modules.mobile.SHEET_HANDLE_WIDTH
	const handleHeight = Tokens.default.modules.mobile.SHEET_HANDLE_HEIGHT

	return (
		<View
			pointerEvents="none"
			style={{
				backgroundColor: sheetBackground,
				paddingHorizontal: Tokens.default.space.PX_16,
				paddingBottom: Tokens.default.space.PX_8,
			}}
		>
			<View
				style={{
					alignItems: 'center',
					paddingTop: Tokens.default.modules.mobile.SHEET_HANDLE_MARGIN_TOP,
					marginBottom:
						Tokens.default.modules.mobile.SHEET_HANDLE_MARGIN_BOTTOM,
				}}
			>
				<View
					style={{
						width: handleWidth,
						height: handleHeight,
						borderRadius: Tokens.default.radii.sm,
						backgroundColor: handleColor,
					}}
				/>
			</View>
			<Stack spacing={Tokens.default.space.PX_16}>
				<Card>
					<Text variant="body-md/semibold" color="text-default">
						{'a user used /help with\nSapphire'}
					</Text>
					<Text
						variant="body-md/medium"
						color="text-default"
						style={{ marginTop: Tokens.default.space.PX_12 }}
					>
						/help
					</Text>
				</Card>
				<Stack spacing={Tokens.default.space.PX_8}>
					<Text variant="body-sm/semibold" color="text-subtle">
						Slash Command
					</Text>
					<TableRowGroup hasIcons={false}>
						<TableRow
							label="Copy Command Mention"
							disabled={!settings.commandPopoutCopyMention}
						/>
						<TableRow
							label="Copy Command ID"
							disabled={!settings.commandPopoutCopyId}
						/>
						<TableRow label="Copy Command" />
						<TableRow label="Open Command" />
					</TableRowGroup>
				</Stack>
			</Stack>
			<View
				style={{
					alignItems: 'center',
					marginTop: Tokens.default.space.PX_16,
				}}
			>
				<View
					style={{
						width: handleWidth,
						height: handleHeight,
						borderRadius: Tokens.default.radii.sm,
						backgroundColor: handleColor,
					}}
				/>
			</View>
		</View>
	)
}

export default function CommandPopoutPreview({
	settings,
}: {
	settings: Settings
}) {
	return (
		<DiscordTokenProvider>
			<CommandPopoutPreviewContent settings={settings} />
		</DiscordTokenProvider>
	)
}
