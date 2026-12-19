import { AlertActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'

export function openConfirmAction({
	key,
	title,
	content,
	confirmLabel,
	onConfirm,
}: {
	key: string
	title: string
	content: string
	confirmLabel: string
	onConfirm(): void
}) {
	AlertActionCreators.openAlert(
		key,
		<Design.AlertModal
			title={title}
			content={content}
			actions={
				<Design.Stack direction="horizontal" spacing={8}>
					<Design.AlertActionButton
						text="Cancel"
						variant="secondary"
						onPress={() => AlertActionCreators.dismissAlert(key)}
					/>
					<Design.AlertActionButton
						text={confirmLabel}
						variant="destructive"
						onPress={() => {
							AlertActionCreators.dismissAlert(key)
							onConfirm()
						}}
					/>
				</Design.Stack>
			}
		/>,
	)
}
