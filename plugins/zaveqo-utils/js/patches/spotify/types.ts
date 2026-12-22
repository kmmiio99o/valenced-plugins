export interface SpotifyActivity {
	id?: string
	name?: string
	type?: number
	details?: string
	sync_id?: string
	party?: { id?: string }
	timestamps?: { start?: number | string }
	metadata?: {
		album_id?: string
		album_uri?: string
		context_uri?: string
		album?: { uri?: string; id?: string } | string
	}
}

export interface SpotifyStore {
	getActivity?(): SpotifyActivity | undefined
	getTrack?(): { id?: string; album?: { id?: string } } | undefined
	getActiveSocketAndDevice?():
		| {
				socket?: { accessToken?: string; accountId?: string }
				accessToken?: string
				accountId?: string
				device?: { id?: string }
		  }
		| undefined
}

export interface PresenceStore {
	getActivities?(userId: string): SpotifyActivity[]
}

export interface UserStore {
	getCurrentUser?(): { id: string } | undefined
}

export interface SpotifyActions {
	play(activity: SpotifyActivity, userId: string): unknown
	sync(activity: SpotifyActivity, userId: string): unknown
}

export interface Follow {
	userId: string
	key: string
	goneAt?: number
}

export interface CurrentTrack {
	trackId?: string
	albumId?: string
}

export interface Rest {
	get?(options: { url: string }): Promise<{ body?: unknown } | undefined>
}

export interface MessageSender {
	sendMessage(
		channelId: string,
		message: object,
		clearDraft: boolean,
		options: object,
	): unknown
}

export interface MenuItem {
	label?: string
	iconSource?: unknown
	IconComponent?: unknown
	[field: string]: unknown
}
