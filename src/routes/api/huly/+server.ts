import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	fetchHulyDocuments,
	fetchHulyTeamspaces,
	searchHulyDocuments,
	invalidateHulyToken
} from '$lib/utils/huly';

/**
 * GET /api/huly
 *
 * Query params:
 *   ?action=documents       – List all documents (default)
 *   ?action=teamspaces      – List all teamspaces
 *   ?action=search&q=term   – Search documents by title
 *   ?teamspace=id           – Filter documents by teamspace
 *   ?limit=20               – Limit results
 */
export const GET: RequestHandler = async ({ url }) => {
	const action = url.searchParams.get('action') || 'documents';
	const teamspace = url.searchParams.get('teamspace') || undefined;
	const query = url.searchParams.get('q') || '';
	const limit = parseInt(url.searchParams.get('limit') || '50', 10);

	try {
		switch (action) {
			case 'teamspaces': {
				const teamspaces = await fetchHulyTeamspaces();
				return json({ success: true, data: teamspaces });
			}
			case 'search': {
				if (!query) {
					throw error(400, 'Missing search query parameter "q"');
				}
				const results = await searchHulyDocuments(query, limit);
				return json({ success: true, data: results });
			}
			case 'documents':
			default: {
				const documents = await fetchHulyDocuments(teamspace, limit);
				return json({ success: true, data: documents });
			}
		}
	} catch (err: unknown) {
		// Invalidate token on auth errors so next request re-authenticates
		if (err instanceof Error && err.message.includes('401')) {
			invalidateHulyToken();
		}
		console.error('Huly API error:', err);
		const message = err instanceof Error ? err.message : 'Unknown error';
		throw error(500, `Huly API error: ${message}`);
	}
};
