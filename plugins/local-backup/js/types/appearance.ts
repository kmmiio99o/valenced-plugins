export interface PortableAssetPath {
	plugin: string
	path: string
}

export type FontPath = PortableAssetPath | 'system-ui'
export type EmojiFontPath = PortableAssetPath | 'system'

export interface FontVariantBackup {
	path: FontPath
	weight: number
	italic: boolean
	axes: Record<string, number>
}

export interface FontSourceBackup {
	plugin: string
	group: string
	pack: string
	variants: FontVariantBackup[]
}

export interface FontsSelectionBackup {
	families: Record<string, FontSourceBackup>
}

export interface IconsSelectionBackup {
	plugin: string
	group: string
	pack: string
	icons: Record<string, PortableAssetPath>
	drawables: Record<string, PortableAssetPath>
}

export interface EmojiSelectionBackup {
	plugin: string
	group: string
	pack: string
	images?: PortableAssetPath
	font?: EmojiFontPath
}

export interface BackgroundBackup {
	source: 'theme' | 'custom' | 'none'
	path?: PortableAssetPath | { url: string }
	archivePath?: 'assets/background'
	opacity?: number
	blur?: number
	dimming?: number
}

export interface ColorsSelectionBackup {
	plugin: string
	group: string
	theme: string
	values: Record<string, unknown>
}

export interface BackupAppearance {
	themes: {
		colors: ColorsSelectionBackup | null
		background: BackgroundBackup | null
	}
	fonts: FontsSelectionBackup | null
	icons: IconsSelectionBackup | null
	emojis: EmojiSelectionBackup | null
}
