import ProfileNotePreview from './previews/ProfileNotePreview'
import YouBarPreview from './previews/YouBarPreview'
import type { Feature } from './featureCatalog'
import type { Settings } from './types'

export default function FeaturePreview({
	feature,
	settings,
}: {
	feature: Feature
	settings: Settings
}) {
	return feature.preview === 'youbar' ? (
		<YouBarPreview settings={settings} />
	) : feature.preview === 'profile' ? (
		<ProfileNotePreview enabled={settings.hideUserProfileNote} />
	) : null
}
