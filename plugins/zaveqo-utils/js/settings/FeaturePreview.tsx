import CommandPopoutPreview from './previews/CommandPopoutPreview'
import FavoriteAnythingPreview from './previews/FavoriteAnythingPreview'
import Mp4ToGifPreview from './previews/Mp4ToGifPreview'
import ProfileNotePreview from './previews/ProfileNotePreview'
import SpotifyPreview from './previews/SpotifyPreview'
import UploadFilenamePreview from './previews/UploadFilenamePreview'
import YouBarPreview from './previews/YouBarPreview'
import type { Feature } from './featureCatalog'
import type { Settings } from './types'

export default function FeaturePreview({
	feature,
	settingPreview,
	settings,
}: {
	feature: Feature
	settingPreview?: NonNullable<Feature['settings'][number]['preview']>
	settings: Settings
}) {
	return feature.preview === 'youbar' ? (
		<YouBarPreview settings={settings} />
	) : feature.preview === 'profile' ? (
		<ProfileNotePreview enabled={settings.hideUserProfileNote} />
	) : feature.preview === 'spotify' ? (
		<SpotifyPreview settings={settings} preview={settingPreview} />
	) : feature.preview === 'command-popout' ? (
		<CommandPopoutPreview settings={settings} />
	) : feature.preview === 'upload-filename' ? (
		<UploadFilenamePreview settings={settings} />
	) : feature.preview === 'favorite-anything' ? (
		<FavoriteAnythingPreview enabled={settings.favoriteAnything} />
	) : feature.preview === 'mp4-to-gif' ? (
		<Mp4ToGifPreview settings={settings} />
	) : null
}
