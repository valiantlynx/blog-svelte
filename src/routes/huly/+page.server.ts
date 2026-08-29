import type { PageServerLoad } from './$types';
import {
	fetchPublishedCards,
	fetchCardSpaces,
	fetchHulyDocuments,
	fetchHulyTeamspaces
} from '$lib/utils/huly';
import { env } from '$env/dynamic/private';

export const load: PageServerLoad = async ({ url }) => {
	if (!env.HULY_URL || !env.HULY_EMAIL || !env.HULY_PASSWORD || !env.HULY_WORKSPACE) {
		return {
			configured: false,
			items: [],
			spaces: [],
			showAll: false,
			mode: 'cards' as const,
			error: 'Huly integration is not configured. Set HULY_URL, HULY_EMAIL, HULY_PASSWORD, and HULY_WORKSPACE environment variables.'
		};
	}

	const showAll = url.searchParams.get('all') === 'true';

	try {
		if (showAll) {
			// Show all documents (preview mode)
			const [documents, teamspaces] = await Promise.all([
				fetchHulyDocuments(undefined, 50),
				fetchHulyTeamspaces()
			]);
			return {
				configured: true,
				items: documents.map((d) => ({ ...d, id: d._id })),
				spaces: teamspaces.map((t) => ({ ...t, id: t._id })),
				showAll: true,
				mode: 'documents' as const,
				error: null
			};
		}

		// Published cards (default mode)
		const [cards, cardSpaces] = await Promise.all([
			fetchPublishedCards('publish', 50),
			fetchCardSpaces()
		]);

		return {
			configured: true,
			items: cards.map((c) => ({ ...c, id: c._id })),
			spaces: cardSpaces.map((s) => ({ ...s, id: s._id })),
			showAll: false,
			mode: 'cards' as const,
			error: null
		};
	} catch (err: unknown) {
		console.error('Failed to load Huly content:', err);
		const message = err instanceof Error ? err.message : 'Unknown error';
		return {
			configured: true,
			items: [],
			spaces: [],
			showAll,
			mode: 'cards' as const,
			error: message
		};
	}
};
