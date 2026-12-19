import { Tokens } from '@valenced/discord/common/tokens'
import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { beforeJSX } from '@valenced/react/jsx-runtime'
import {
	createContext,
	createElement,
	isValidElement,
	useContext,
	useEffect,
	useRef,
	useState,
} from 'react'
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native'
import { Roles } from '../../components/colors'
import { replaceProperty } from './exports'
import type { ComponentType, ReactNode } from 'react'
import type { StyleProp, ViewProps, ViewStyle } from 'react-native'
import type { Exports, Restore } from './exports'

const AnimatedView = Animated.createAnimatedComponent(View)
const SnackbarTransition = createContext<'visible' | 'exiting' | null>(null)

const Snackbar: ViewStyle = {
	borderRadius: 4,
	elevation: 3,
	maxWidth: 560,
	minHeight: 48,
	paddingHorizontal: 16,
	paddingVertical: 14,
	width: '100%',
}

// AndroidX Expressive FastSpatial spring: damping ratio 0.6, stiffness 800.
const SnackbarSpring = { stiffness: 800, damping: 34, mass: 1 }

function SnackbarMotion({
	reportError,
	style,
	...props
}: ViewProps & {
	reportError: (error: unknown) => void
}) {
	const scale = useRef(new Animated.Value(0.8)).current
	const transition = useContext(SnackbarTransition)
	const [motionEnabled, setMotionEnabled] = useState<boolean | null>(null)
	const reportErrorRef = useRef(reportError)
	reportErrorRef.current = reportError

	useEffect(() => {
		let mounted = true
		let preferenceChanged = false
		const subscription = AccessibilityInfo.addEventListener(
			'reduceMotionChanged',
			reduced => {
				preferenceChanged = true
				setMotionEnabled(!reduced)
			},
		)
		AccessibilityInfo.isReduceMotionEnabled()
			.then(reduced => {
				if (mounted && !preferenceChanged) setMotionEnabled(!reduced)
			})
			.catch(error => {
				if (!mounted) return
				reportErrorRef.current(error)
				setMotionEnabled(false)
			})
		return () => {
			mounted = false
			subscription.remove()
		}
	}, [])

	useEffect(() => {
		if (motionEnabled == null) return
		if (!motionEnabled) {
			scale.setValue(1)
			return
		}
		const animation = Animated.spring(scale, {
			useNativeDriver: true,
			toValue: transition === 'exiting' ? 0.8 : 1,
			...SnackbarSpring,
		})
		animation.start()
		return () => animation.stop()
	}, [motionEnabled, scale, transition])

	return createElement(AnimatedView, {
		...props,
		style: [style, { transform: [{ scale }] }],
	})
}

type TransitionGroupExports = {
	TransitionGroup: ComponentType<any>
	TransitionStates: { YEETED: unknown }
}

export function patchToasts(
	restores: Restore[],
	reportError: (error: unknown) => void,
) {
	const positionCleanup = getModules(
		withProps<Exports>('useToastContainer'),
		module => {
			const exports = module as Exports
			const target =
				typeof exports.useToastContainer === 'function'
					? exports
					: (exports.default as Exports | undefined)
			const original = target?.useToastContainer
			if (!target || typeof original !== 'function') {
				reportError(new Error('Discord toast positioning hook is unavailable.'))
				return
			}
			const appToBottom = (surface: string) => {
				const result = Reflect.apply(original, target, [surface]) as Record<
					string,
					unknown
				>
				return surface === 'app' ? { ...result, position: 'bottom' } : result
			}
			if (!replaceProperty(target, 'useToastContainer', appToBottom, restores))
				reportError(new Error('Cannot set Discord app toasts to the bottom.'))
		},
		{ max: 1, returnNamespace: true },
	)
	const transitionCleanup = getModules(
		withProps<TransitionGroupExports>('TransitionGroup', 'TransitionStates'),
		module => {
			const { TransitionGroup, TransitionStates } =
				module as TransitionGroupExports
			restores.push(
				beforeJSX(TransitionGroup, args => {
					const [type, props, key] = args
					if (typeof props.renderItem !== 'function') return args
					const renderItem = props.renderItem as (
						...args: unknown[]
					) => ReactNode
					return [
						type,
						{
							...props,
							renderItem: (...renderArgs: unknown[]) => {
								const rendered = Reflect.apply(
									renderItem,
									undefined,
									renderArgs,
								)
								if (!isValidElement(rendered)) return rendered
								const toastProps = rendered.props as Record<string, unknown>
								if (
									toastProps.entry == null ||
									toastProps.position == null ||
									toastProps.state === undefined ||
									!('cleanUp' in toastProps)
								)
									return rendered
								return createElement(
									SnackbarTransition.Provider,
									{
										value:
											toastProps.state === TransitionStates.YEETED
												? 'exiting'
												: 'visible',
									},
									rendered,
								)
							},
						},
						key,
					]
				}),
			)
		},
		{ max: 1, returnNamespace: true },
	)

	restores.push(
		beforeJSX(View, args => {
			const [type, props, key] = args
			if (props.style == null) return args
			const style = StyleSheet.flatten(props.style)
			let override: StyleProp<ViewStyle>
			if (
				style?.flexDirection === 'row' &&
				style.justifyContent === 'center' &&
				style.alignItems === 'center' &&
				style.padding === Tokens.default.space.PX_12 &&
				style.maxWidth != null
			) {
				return [
					SnackbarMotion,
					{
						...props,
						style: [
							props.style,
							{ ...Snackbar, backgroundColor: Roles.surfaceHighest() },
						],
						reportError,
					},
					key,
				]
			} else if (
				style?.position === 'absolute' &&
				style.top === 0 &&
				style.right === 0 &&
				style.bottom === 0 &&
				style.left === 0 &&
				style.borderWidth === 1 &&
				style.borderRadius != null
			) {
				override = {
					backgroundColor: Roles.surfaceHighest(),
					borderColor: 'transparent',
					borderRadius: Snackbar.borderRadius,
					borderWidth: 0,
				}
			} else if (
				typeof props.onLayout === 'function' &&
				style?.position === 'absolute' &&
				style.alignSelf === 'center' &&
				style.maxWidth === '100%'
			) {
				const onLayout = props.onLayout as (event: unknown) => void
				return [
					type,
					{
						...props,
						style: [
							props.style,
							{ maxWidth: Snackbar.maxWidth, width: '100%' },
						],
						onLayout: (event: {
							nativeEvent?: {
								layout?: { height?: number; [key: string]: unknown }
								[key: string]: unknown
							}
						}) => {
							const layout = event.nativeEvent?.layout
							if (typeof layout?.height !== 'number') {
								onLayout(event)
								return
							}
							onLayout({
								...event,
								nativeEvent: {
									...event.nativeEvent,
									layout: {
										...layout,
										height: Math.min(layout.height, 1),
									},
								},
							})
						},
					},
					key,
				]
			} else if (
				style?.position === 'absolute' &&
				style.top === 0 &&
				style.right === 0 &&
				style.bottom === 0 &&
				style.left === 0 &&
				style.paddingHorizontal === Tokens.default.space.PX_8 &&
				isValidElement(props.children) &&
				props.children.type === View
			) {
				override = { paddingHorizontal: Tokens.default.space.PX_16 }
			} else return args

			return [type, { ...props, style: [props.style, override] }, key]
		}),
	)

	return () => {
		positionCleanup()
		transitionCleanup()
	}
}
