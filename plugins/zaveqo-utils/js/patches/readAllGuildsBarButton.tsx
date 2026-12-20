import { getAssetIdByName } from '@valenced/assets'
import { Design } from '@valenced/discord/design'
import { View } from 'react-native'
import { markAllChannelsAsRead } from './readAllChannels'

export default function ReadAllGuildsBarButton() {
	const { IconButton } = Design

	return (
		<View style={{ alignItems: 'center', marginTop: 6, marginBottom: 2 }}>
			<IconButton
				accessibilityLabel="Mark all as read"
				variant="secondary"
				size="md"
				icon={getAssetIdByName('ChatCheckIcon')!}
				onPress={markAllChannelsAsRead}
			/>
		</View>
	)
}
