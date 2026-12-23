declare module '@valenced/modules/native' {
	interface NativeMethods {
		'valenced.themes.getState': [[], string]
		'valenced.themes.setColors': [[string | null], null]
		'valenced.themes.setFonts': [[string | null], null]
		'valenced.themes.setIcons': [[string | null], null]
		'valenced.themes.setEmoji': [[string | null], null]
		'valenced.themes.setBackground': [[string | null], null]
	}
}

export {}
