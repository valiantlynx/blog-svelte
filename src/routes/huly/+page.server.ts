import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { fetchHulyDocuments, fetchHulyTeamspaces } from '$lib/utils/huly';
import { env } from '$env/dynamic/private';

export const load: PageServerLoad = async () => {
	// Skip if Huly is not configured
	if (!env.HULY_URL || !env.HULY_EMAIL || !env.HULY_PASSWORD || !env.HULY_WORKSPACE) {
		return {
			configured: false,
			documents: [],
			teamspaces: [],
			error: 'Huly integration is not configured. Set HULY_URL, HULY_EMAIL, HULY_PASSWORD, and HULY_WORKSPACE environment variables.'
		};
	}

	try {
		const [documents, teamspaces] = await Promise.all([
			fetchHulyDocuments(undefined, 30),
			fetchHulyTeamspaces()
		]);

		return {
			configured: true,
			documents: documents.map((d) => ({ ...d, id: d._id })),
			teamspaces: teamspaces.map((t) => ({ ...t, id: t._id })),
			error: null
		};
	} catch (err: unknown) {
		console.error('Failed to load Huly documents:', err);
		const message = err instanceof Error ? err.message : 'Unknown error';
		return {
			configured: true,
			documents: [],
			teamspaces: [],
			error: message
		};
	}
};
