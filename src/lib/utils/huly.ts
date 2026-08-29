/**
 * Lightweight Huly REST API client for Cards-based blog publishing.
 *
 * Auth flow:
 *   1. Fetch server config from {HULY_URL}/config.json
 *   2. Login via accounts service (JSON-RPC) to get a token
 *   3. Select workspace to get workspace token + transactor endpoint
 *   4. Query cards via REST endpoints on the transactor
 *
 * Publishing model:
 *   - Content lives in Huly Cards (any Card Space)
 *   - Apply a "publish" Card Tag to make a card appear on the blog
 *   - Remove the tag to unpublish
 *
 * Environment variables:
 *   HULY_URL        – Base URL of the Huly instance
 *   HULY_EMAIL      – Account email
 *   HULY_PASSWORD   – Account password
 *   HULY_WORKSPACE  – Workspace slug (from the Huly URL)
 */

import { env } from '$env/dynamic/private';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface HulyCard {
	_id: string;
	_class: string;
	title: string;
	content: string | null;
	space: string;
	modifiedOn: number;
	createdOn: number;
	modifiedBy: string;
	createdBy: string;
	rank?: string;
	version?: number;
	parentInfo?: unknown[];
	docUpdateMessages?: number;
	[key: string]: unknown;
}

export interface HulyCardSpace {
	_id: string;
	_class: string;
	name: string;
	[key: string]: unknown;
}

interface HulyCardTag {
	_id: string;
	_class: string;
	label: string;
	extends: string;
	kind: number;
	background?: number;
	[key: string]: unknown;
}

interface HulyConfig {
	ACCOUNTS_URL: string;
	COLLABORATOR_URL: string;
	[key: string]: string;
}

interface FindAllResponse<T> {
	dataType: string;
	total: number;
	lookupMap: Record<string, unknown> | null;
	value: T[];
}

interface CachedAuth {
	token: string;
	workspaceId: string;
	transactorUrl: string;
	expiresAt: number;
}

// ---------------------------------------------------------------------------
// Internal: Auth & REST client
// ---------------------------------------------------------------------------

let cachedAuth: CachedAuth | null = null;
let cachedConfig: HulyConfig | null = null;
let cachedPublishTagId: string | null = null;

function getHulyUrl(): string {
	const url = env.HULY_URL;
	if (!url) throw new Error('HULY_URL environment variable is not set');
	return url.replace(/\/$/, '');
}

async function loadServerConfig(baseUrl: string): Promise<HulyConfig> {
	if (cachedConfig) return cachedConfig;
	const res = await fetch(`${baseUrl}/config.json`);
	if (!res.ok) throw new Error(`Failed to load Huly config from ${baseUrl}/config.json`);
	cachedConfig = await res.json();
	return cachedConfig!;
}

async function authenticate(baseUrl: string): Promise<CachedAuth> {
	if (cachedAuth && Date.now() < cachedAuth.expiresAt) return cachedAuth;

	const config = await loadServerConfig(baseUrl);
	const accountsUrl = config.ACCOUNTS_URL;

	// Login
	const loginRes = await fetch(accountsUrl, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			method: 'login',
			params: { email: env.HULY_EMAIL, password: env.HULY_PASSWORD }
		})
	});
	if (!loginRes.ok) throw new Error(`Huly login failed: ${loginRes.status}`);
	const loginData = await loginRes.json();
	if (loginData.error) throw new Error(`Huly login error: ${JSON.stringify(loginData.error)}`);
	const accountToken = loginData.result?.token;
	if (!accountToken) throw new Error('Huly login did not return a token');

	// Select workspace
	const wsRes = await fetch(accountsUrl, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accountToken}` },
		body: JSON.stringify({
			method: 'selectWorkspace',
			params: { workspaceUrl: env.HULY_WORKSPACE }
		})
	});
	if (!wsRes.ok) throw new Error(`Huly workspace selection failed: ${wsRes.status}`);
	const wsData = await wsRes.json();
	if (wsData.error) throw new Error(`Huly workspace error: ${JSON.stringify(wsData.error)}`);

	const wsResult = wsData.result;
	const transactorUrl = wsResult.endpoint.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:');

	cachedAuth = {
		token: wsResult.token,
		workspaceId: wsResult.workspace,
		transactorUrl,
		expiresAt: Date.now() + 50 * 60 * 1000
	};
	return cachedAuth;
}

async function hulyFetch<T>(path: string): Promise<T> {
	const auth = await authenticate(getHulyUrl());
	const res = await fetch(`${auth.transactorUrl}${path}`, {
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${auth.token}`,
			'accept-encoding': 'gzip'
		}
	});
	if (!res.ok) {
		if (res.status === 401 || res.status === 403) cachedAuth = null;
		throw new Error(`Huly API error ${res.status}: ${res.statusText} (${path})`);
	}
	return res.json();
}

async function findAll<T>(
	className: string,
	query: Record<string, unknown> = {},
	options: Record<string, unknown> = {}
): Promise<T[]> {
	const auth = await authenticate(getHulyUrl());
	const params = new URLSearchParams();
	params.append('class', className);
	if (Object.keys(query).length > 0) params.append('query', JSON.stringify(query));
	if (Object.keys(options).length > 0) params.append('options', JSON.stringify(options));

	const response = await hulyFetch<FindAllResponse<T>>(
		`/api/v1/find-all/${auth.workspaceId}?${params.toString()}`
	);
	return response.value ?? (response as unknown as T[]);
}

// ---------------------------------------------------------------------------
// Internal: Publish tag resolution
// ---------------------------------------------------------------------------

/**
 * Find the Card Tag ID for a given tag name (e.g. "publish").
 *
 * Card Tags are stored as `card:class:Tag` with labels like
 * `embedded:embedded:publish`. When applied to a card, they appear
 * as a mixin property: `{ "<tagId>": {} }` on the card object.
 */
async function getPublishTagId(tagName = 'publish'): Promise<string | null> {
	if (cachedPublishTagId) return cachedPublishTagId;

	const tags = await findAll<HulyCardTag>('card:class:Tag');
	const tag = tags.find((t) => t.label?.toLowerCase().includes(tagName.toLowerCase()));
	if (tag) cachedPublishTagId = tag._id;

	return cachedPublishTagId;
}

// ---------------------------------------------------------------------------
// Internal: Content rendering (uses TipTap's generateHTML)
// ---------------------------------------------------------------------------

import { generateHTML } from '@tiptap/html';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Highlight from '@tiptap/extension-highlight';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';

const extensions = [
	StarterKit,
	Image,
	TaskList,
	TaskItem,
	Highlight,
	Underline,
	Link,
	Table,
	TableRow,
	TableCell,
	TableHeader
];

async function fetchContentJson(contentRef: string): Promise<Record<string, unknown> | null> {
	try {
		const baseUrl = getHulyUrl();
		const auth = await authenticate(baseUrl);
		const res = await fetch(
			`${baseUrl}/files?workspace=${auth.workspaceId}&file=${contentRef}`,
			{ headers: { Authorization: `Bearer ${auth.token}` } }
		);
		if (!res.ok) return null;
		return await res.json();
	} catch (err) {
		console.error('Failed to fetch content:', err);
		return null;
	}
}

function contentToHtml(json: Record<string, unknown>, imageBaseUrl: string): string {
	// Rewrite Huly image file-id references to full URLs
	const rewritten = rewriteImageRefs(json, imageBaseUrl);

	try {
		return generateHTML(rewritten as Parameters<typeof generateHTML>[0], extensions);
	} catch (err) {
		console.error('TipTap generateHTML failed:', err);
		return '';
	}
}

/**
 * Walk the ProseMirror JSON and replace image `file-id` attrs
 * with a full `src` URL pointing to Huly's file storage.
 */
function rewriteImageRefs(
	node: Record<string, unknown>,
	imageBaseUrl: string
): Record<string, unknown> {
	if (node.type === 'image' && node.attrs) {
		const attrs = node.attrs as Record<string, unknown>;
		const fileId = attrs['file-id'] as string;
		if (fileId && !attrs.src) {
			return {
				...node,
				attrs: { ...attrs, src: `${imageBaseUrl}${fileId}` }
			};
		}
	}

	if (Array.isArray(node.content)) {
		return {
			...node,
			content: node.content.map((child: Record<string, unknown>) =>
				rewriteImageRefs(child, imageBaseUrl)
			)
		};
	}

	return node;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Fetch cards that have the "publish" Card Tag applied.
 */
export async function fetchPublishedCards(
	tagName = 'publish',
	limit = 50
): Promise<HulyCard[]> {
	const tagId = await getPublishTagId(tagName);
	if (!tagId) return [];

	return findAll<HulyCard>(
		'card:class:Card',
		{ [tagId]: { $exists: true } },
		{ limit, sort: { modifiedOn: -1 } }
	);
}

/**
 * Fetch a single card by ID.
 */
export async function fetchCard(cardId: string): Promise<HulyCard | null> {
	const results = await findAll<HulyCard>(
		'card:class:Card',
		{ _id: cardId },
		{ limit: 1 }
	);
	return results.length > 0 ? results[0] : null;
}

/**
 * Fetch all card spaces.
 */
export async function fetchCardSpaces(): Promise<HulyCardSpace[]> {
	return findAll<HulyCardSpace>('card:class:CardSpace');
}

/**
 * Fetch card content as rendered HTML.
 */
export async function fetchCardContent(card: HulyCard): Promise<string> {
	if (!card.content) return '';

	const json = await fetchContentJson(card.content);
	if (!json) return '';

	const baseUrl = getHulyUrl();
	const auth = await authenticate(baseUrl);
	const imageBaseUrl = `${baseUrl}/files?workspace=${auth.workspaceId}&file=`;

	return contentToHtml(json, imageBaseUrl);
}

/**
 * Search cards by title.
 */
export async function searchCards(query: string, limit = 20): Promise<HulyCard[]> {
	return findAll<HulyCard>(
		'card:class:Card',
		{ title: { $like: `%${query}%` } },
		{ limit }
	);
}

/**
 * Get the Huly link for a card.
 */
export function getHulyCardLink(cardId: string): string {
	const baseUrl = getHulyUrl();
	const workspace = env.HULY_WORKSPACE ?? '';
	return `${baseUrl}/workbench/${workspace}/card/${cardId}`;
}

/**
 * Invalidate all cached state.
 */
export function invalidateHulyToken(): void {
	cachedAuth = null;
	cachedConfig = null;
	cachedPublishTagId = null;
}
