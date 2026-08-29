import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { fetchHulyDocument, fetchDocumentContent, getHulyPublicLink } from '$lib/utils/huly';
import { env } from '$env/dynamic/private';

export const load: PageServerLoad = async ({ params }) => {
	if (!env.HULY_URL || !env.HULY_WORKSPACE) {
		throw error(503, 'Huly integration is not configured');
	}

	const doc = await fetchHulyDocument(params.docId);

	if (!doc) {
		throw error(404, 'Document not found');
	}

	// Try to fetch the rendered content
	let htmlContent = '';
	try {
		htmlContent = await fetchDocumentContent(doc);
	} catch (err) {
		console.error('Failed to fetch document content:', err);
	}

	return {
		document: { ...doc, id: doc._id },
		htmlContent,
		publicLink: getHulyPublicLink(doc._id)
	};
};
