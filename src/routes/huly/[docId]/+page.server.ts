import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import {
	fetchHulyDocument,
	fetchDocumentContent,
	fetchCard,
	fetchCardContent,
	getHulyPublicLink
} from '$lib/utils/huly';
import { env } from '$env/dynamic/private';

export const load: PageServerLoad = async ({ params }) => {
	if (!env.HULY_URL || !env.HULY_WORKSPACE) {
		throw error(503, 'Huly integration is not configured');
	}

	const docId = params.docId;

	// Try card first, then document
	let title = '';
	let content = '';
	let modifiedOn = 0;
	let createdOn = 0;
	let comments = 0;

	const card = await fetchCard(docId);
	if (card) {
		card._id = card._id || docId;
		title = card.title || '';
		modifiedOn = card.modifiedOn || 0;
		createdOn = card.createdOn || 0;
		try {
			content = await fetchCardContent(card);
		} catch (err) {
			console.error('Failed to fetch card content:', err);
		}
	} else {
		const doc = await fetchHulyDocument(docId);
		if (!doc) {
			throw error(404, 'Document not found');
		}
		doc._id = doc._id || docId;
		title = doc.title || '';
		modifiedOn = doc.modifiedOn || 0;
		createdOn = doc.createdOn || 0;
		comments = doc.comments || 0;
		try {
			content = await fetchDocumentContent(doc);
		} catch (err) {
			console.error('Failed to fetch document content:', err);
		}
	}

	const isCard = !!card;

	return {
		document: { id: docId, title, modifiedOn, createdOn, comments, content: !!content },
		htmlContent: content,
		publicLink: getHulyPublicLink(docId, title, isCard ? 'card' : 'document')
	};
};
