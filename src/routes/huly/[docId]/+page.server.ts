import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { fetchCard, fetchCardContent, getHulyCardLink } from '$lib/utils/huly';
import { env } from '$env/dynamic/private';

export const load: PageServerLoad = async ({ params }) => {
	if (!env.HULY_URL || !env.HULY_WORKSPACE) {
		throw error(503, 'Huly integration is not configured');
	}

	const cardId = params.docId;
	const card = await fetchCard(cardId);

	if (!card) {
		throw error(404, 'Card not found');
	}

	card._id = card._id || cardId;

	let htmlContent = '';
	try {
		htmlContent = await fetchCardContent(card);
	} catch (err) {
		console.error('Failed to fetch card content:', err);
	}

	return {
		document: {
			id: cardId,
			title: card.title || '',
			modifiedOn: card.modifiedOn || 0,
			createdOn: card.createdOn || 0,
			content: !!htmlContent
		},
		htmlContent,
		publicLink: getHulyCardLink(cardId)
	};
};
