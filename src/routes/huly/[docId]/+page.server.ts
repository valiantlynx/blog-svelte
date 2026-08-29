import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { fetchHulyDocument, fetchDocumentContent, getHulyPublicLink } from '$lib/utils/huly';
import { env } from '$env/dynamic/private';

export const load: PageServerLoad = async ({ params }) => {
	if (!env.HULY_URL || !env.HULY_WORKSPACE) {
		throw error(503, 'Huly integration is not configured');
	}

	const docId = params.docId;
	const doc = await fetchHulyDocument(docId);

	if (!doc) {
		throw error(404, 'Document not found');
	}

	// REST API strips _id when queried by it, so ensure it's set
	doc._id = doc._id || docId;

	// Try to fetch the rendered content
	let htmlContent = '';
	try {
		htmlContent = await fetchDocumentContent(doc);
	} catch (err) {
		console.error('Failed to fetch document content:', err);
	}

	return {
		document: { ...doc, id: docId },
		htmlContent,
		publicLink: getHulyPublicLink(docId, doc.title)
	};
};
