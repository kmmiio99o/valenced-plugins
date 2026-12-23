import Settings from './ui/Settings'

declare const plugin: (options: {
	SettingsComponent: typeof Settings
}) => unknown

export default plugin({
	SettingsComponent: Settings,
})
