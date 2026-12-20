import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'

interface UseTokenModule {
	useToken(token: unknown): string
}

const DiscordTokenContext = createContext<
	UseTokenModule['useToken'] | undefined
>(undefined)

export function DiscordTokenProvider({ children }: { children: ReactNode }) {
	const [useToken, setUseToken] = useState<UseTokenModule['useToken']>()

	useEffect(
		() =>
			getModuleWithImportedPath<UseTokenModule>(
				'design/tokens/native/useToken.tsx',
				module => setUseToken(() => module.useToken),
			),
		[],
	)

	if (!useToken) return null
	return (
		<DiscordTokenContext.Provider value={useToken}>
			{children}
		</DiscordTokenContext.Provider>
	)
}

export function useDiscordToken(token: unknown) {
	const useToken = useContext(DiscordTokenContext)
	if (!useToken) throw new Error('Discord token resolver is unavailable')
	return useToken(token)
}
