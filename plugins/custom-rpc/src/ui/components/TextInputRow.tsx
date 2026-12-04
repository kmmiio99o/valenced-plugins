import { Design } from '@valenced/discord/design'
import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'

export default function TextInputRow({
	label,
	value,
	onChange,
	placeholder,
	subLabel,
	disabled,
	isClearable,
	commitOnBlur = false,
	debounceMs = 0,
}: {
	label: string
	value: string
	onChange: (value: string) => void
	placeholder?: string
	subLabel?: string
	disabled?: boolean
	isClearable?: boolean
	commitOnBlur?: boolean
	debounceMs?: number
}) {
	const { TableRow, TextInput, Text } = Design
	const [draft, setDraft] = useState(value)
	const draftRef = useRef(value)
	const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

	useEffect(() => {
		draftRef.current = value
		setDraft(value)
		if (saveTimer.current) clearTimeout(saveTimer.current)
		saveTimer.current = null
	}, [value])

	useEffect(
		() => () => {
			if (saveTimer.current) clearTimeout(saveTimer.current)
		},
		[],
	)

	const commitDraft = () => {
		if (saveTimer.current) clearTimeout(saveTimer.current)
		saveTimer.current = null
		if (draftRef.current !== value) onChange(draftRef.current)
	}

	const labelNode = (
		<View style={{ flex: 1, gap: 4, paddingVertical: 4 }}>
			<Text variant="text-md/semibold">{label}</Text>
			<TextInput
				placeholder={placeholder}
				value={commitOnBlur || debounceMs > 0 ? draft : value}
				onChange={next => {
					draftRef.current = next
					setDraft(next)
					if (commitOnBlur) {
						return
					}
					if (debounceMs > 0) {
						if (saveTimer.current) clearTimeout(saveTimer.current)
						saveTimer.current = setTimeout(() => {
							saveTimer.current = null
							onChange(draftRef.current)
						}, debounceMs)
					} else {
						onChange(next)
					}
				}}
				onBlur={commitOnBlur || debounceMs > 0 ? commitDraft : undefined}
				isDisabled={disabled}
				isClearable={isClearable}
			/>
			{subLabel ? (
				<Text variant="text-sm/medium" color="text-muted">
					{subLabel}
				</Text>
			) : null}
		</View>
	)

	return <TableRow disabled={disabled} label={labelNode} />
}
