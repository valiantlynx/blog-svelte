import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	fetchPublishedCards,
	fetchCardSpaces,
	searchCards,
	invalidateHulyToken
} from '$lib/utils/huly';

/**
 * GET /api/huly
 *
 * Query params:
 *   ?action=published       – List published cards (default)
 *   ?action=spaces          – List card spaces
 *   ?action=search&q=term   – Search cards by title
 *   ?limit=20               – Limit results
 */
export const GET: RequestHandler = async ({ url }) => {
	const action = url.searchParams.get('action') || 'published';
	const query = url.searchParams.get('q') || '';
	const limit = parseInt(url.searchParams.get('limit') || '50', 10);

	try {
		switch (action) {
			case 'spaces': {
				const spaces = await fetchCardSpaces();
				return json({ success: true, data: spaces });
			}
			case 'search': {
				if (!query) {
					throw error(400, 'Missing search query parameter "q"');
				}
				const results = await searchCards(query, limit);
				return json({ success: true, data: results });
			}
			case 'published':
			default: {
				const cards = await fetchPublishedCards('publish', limit);
				return json({ success: true, data: cards });
			}
		}
	} catch (err: unknown) {
		if (err instanceof Error && err.message.includes('401')) {
			invalidateHulyToken();
		}
		console.error('Huly API error:', err);
		const message = err instanceof Error ? err.message : 'Unknown error';
		throw error(500, `Huly API error: ${message}`);
	}
};
