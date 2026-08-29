import type { PageServerLoad } from './$types';
import { fetchPublishedCards, fetchCardSpaces } from '$lib/utils/huly';
import { env } from '$env/dynamic/private';

export const load: PageServerLoad = async () => {
	if (!env.HULY_URL || !env.HULY_EMAIL || !env.HULY_PASSWORD || !env.HULY_WORKSPACE) {
		return {
			configured: false,
			items: [],
			spaces: [],
			error: 'Huly integration is not configured. Set HULY_URL, HULY_EMAIL, HULY_PASSWORD, and HULY_WORKSPACE environment variables.'
		};
	}

	try {
		const [cards, cardSpaces] = await Promise.all([
			fetchPublishedCards('publish', 50),
			fetchCardSpaces()
		]);

		return {
			configured: true,
			items: cards.map((c) => ({ ...c, id: c._id })),
			spaces: cardSpaces.map((s) => ({ ...s, id: s._id })),
			error: null
		};
	} catch (err: unknown) {
		console.error('Failed to load Huly content:', err);
		const message = err instanceof Error ? err.message : 'Unknown error';
		return {
			configured: true,
			items: [],
			spaces: [],
			error: message
		};
	}
};
