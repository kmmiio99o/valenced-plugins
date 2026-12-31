import Page from '@valenced/components/Page'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { Design } from '@valenced/discord/design'
import { useEffect, useState } from 'react'
import { ScrollView } from 'react-native'
import { CustomIconRow } from '../components/CustomIconsSection'
import {
	addCustomIcon,
	applyCustomIcon,
	ICON_ID_PREFIX,
	removeCustomIcon,
	syncWithLauncher,
} from '../state'
import { openConfirm } from '../ui/openConfirm'
import { showToast } from '../ui/toasts'
import { isImagePickerAvailable, pickImage } from '../utils/imagePicker'
import { readSettings } from './types'
import type { PluginApi } from '@valenced/plugins/types'
import type { PickedImage } from '../utils/imagePicker'
import type { Settings } from './types'

type Props = { api: PluginApi<{ jsonStorage: Settings }> }

const MIME_PREFIX: Record<string, string> = {
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	gif: 'image/gif',
	webp: 'image/webp',
}

function mimeOf(type: string, fileName?: string): string {
	if (type) return type
	const ext = (fileName?.split('.').pop() ?? '').toLowerCase()
	return MIME_PREFIX[ext] ?? 'image/png'
}

/**
 * `openImagePicker` hands back `base64` that is already a data URI, while the
 * raw picker returns a bare payload. Normalise both into a data URI.
 */
function toDataUri(base64: string, mime: string): string {
	return base64.startsWith('data:') ? base64 : `data:${mime};base64,${base64}`
}

function nameFrom(picked: PickedImage, count: number): string {
	const uri = typeof picked.uri === 'string' ? picked.uri : picked.uri?.uri
	const fromUri = uri?.split('/').pop()?.split('?')[0]
	const base = (picked.fileName ?? fromUri ?? '').replace(/\.[^.]+$/, '').trim()
	return (base || `Custom icon ${count + 1}`).slice(0, 40)
}

/**
 * Mirrors Discord's own App Icon screen: icon rows you tap to apply and
 * long-press to remove, plus an add row.
 */
export default function SettingsPage({ api }: Props) {
	const { TableRow, TableRowGroup, Text } = Design
	const settings = readSettings(api.jsonStorage.use() ?? {})
	const [busy, setBusy] = useState(false)
	const entries = Object.entries(settings.icons)

	// The shortcut can be deleted straight from the home screen; re-check on
	// mount so the radio reflects what is actually pinned.
	useEffect(() => {
		void syncWithLauncher()
	}, [])

	// Selection is derived from the stored active id, so a failed apply needs
	// no rollback — the radio simply never moves.
	const handleSelect = async (id: string) => {
		if (busy) return
		setBusy(true)
		try {
			await applyCustomIcon(id)
		} finally {
			setBusy(false)
		}
	}

	const handleAdd = async () => {
		if (busy) return
		if (!isImagePickerAvailable()) {
			showToast('Image picker unavailable')
			return
		}
		const picked = await pickImage(512)
		if (!picked) return
		const base64 = picked.base64 ?? picked.data
		if (!base64) {
			showToast('No image selected')
			return
		}
		const mime = mimeOf(picked.type ?? picked.mimeType ?? '', picked.fileName)
		await addCustomIcon(
			toDataUri(base64, mime),
			nameFrom(picked, entries.length),
		)
		showToast('Icon added')
	}

	const handleRemove = (key: string, name: string) => {
		openConfirm({
			key: `custom-app-icons-remove-${key}-${Date.now().toString(36)}`,
			title: `Remove “${name}”?`,
			content: 'The icon is removed from this list and from your home screen.',
			confirmLabel: 'Remove',
			onConfirm: () => {
				void removeCustomIcon(key)
			},
		})
	}

	return (
		<ScrollView
			style={{ flex: 1 }}
			contentContainerStyle={{ paddingBottom: 24 }}
		>
			<Page>
				{entries.length > 0 ? (
					<TableRowGroup title="Custom icons" hasIcons>
						{entries.map(([key, icon]) => {
							const id = ICON_ID_PREFIX + key
							return (
								<CustomIconRow
									key={key}
									name={icon.name}
									uri={icon.dataUri}
									selected={settings.activeId === id}
									onPress={() => void handleSelect(id)}
									onLongPress={() => handleRemove(key, icon.name)}
								/>
							)
						})}
					</TableRowGroup>
				) : null}

				<TableRowGroup title="Add">
					<TableRow
						label="Add icon"
						subLabel="Pick an image from your gallery"
						icon={<TableRowAssetIcon name="PlusLargeIcon" />}
						trailing={<TableRow.Arrow />}
						onPress={() => void handleAdd()}
					/>
				</TableRowGroup>

				{entries.length > 0 ? (
					<Text variant="body-sm/normal" color="text-muted" style={styles.hint}>
						Tap an icon to apply it. Long-press an icon to remove it.
					</Text>
				) : null}
			</Page>
		</ScrollView>
	)
}

const styles = {
	hint: { marginTop: 8, textAlign: 'center' as const },
}
