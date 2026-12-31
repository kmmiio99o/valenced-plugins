import { AlertActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'

/**
 * Confirmation dialog built from Discord's own `AlertModal` (the one its
 * settings screens use), opened through the alert store. Everything is
 * resolved at call time — `Design`/`AlertActionCreators` are phase-gated
 * proxies that must not be touched while the plugin module is preparing.
 */
export function openConfirm({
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

/** Informational Discord alert modal with a single acknowledgement button. */
export function openMessage({
	key,
	title,
	content,
	buttonLabel,
}: {
	key: string
	title: string
	content: string
	buttonLabel: string
}) {
	AlertActionCreators.openAlert(
		key,
		<Design.AlertModal
			title={title}
			content={content}
			actions={
				<Design.Stack direction="horizontal" spacing={8}>
					<Design.AlertActionButton
						text={buttonLabel}
						variant="primary"
						onPress={() => AlertActionCreators.dismissAlert(key)}
					/>
				</Design.Stack>
			}
		/>,
	)
}
