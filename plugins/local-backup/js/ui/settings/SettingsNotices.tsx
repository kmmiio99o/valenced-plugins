import { Design } from '@valenced/discord/design'

export function DeveloperModeNotice({
	checking,
	onCheck,
}: {
	checking: boolean
	onCheck: () => void
}) {
	const { Button, Card, Text } = Design
	return (
		<Card variant="secondary" style={{ padding: 12 }}>
			<Text variant="text-sm/semibold">Developer Mode is required</Text>
			<Text variant="text-sm/normal" style={{ marginTop: 6 }}>
				Local Backup uses Valenced’s hidden plugin and repository APIs. Enable
				Developer Mode in Valenced settings, then check again.
			</Text>
			<Button
				variant="secondary"
				text={checking ? 'Checking…' : 'Check again'}
				disabled={checking}
				onPress={onCheck}
				style={{ marginTop: 12 }}
			/>
		</Card>
	)
}

export function PortabilityNotes({
	title,
	notes,
}: {
	title: string
	notes: string[]
}) {
	const { Card, Stack, Text } = Design
	if (notes.length === 0) return null
	return (
		<Card variant="secondary" style={{ padding: 12 }}>
			<Text variant="text-sm/semibold">{title}</Text>
			<Stack spacing={6}>
				{notes.map((note, index) => (
					<Text key={`${index}-${note}`} variant="text-sm/normal">
						{note}
					</Text>
				))}
			</Stack>
		</Card>
	)
}
