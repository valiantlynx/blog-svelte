/**
 * Lightweight Huly REST API client for fetching documents.
 *
 * Uses Huly's REST API directly (no @hcengineering packages required).
 * Auth flow:
 *   1. Fetch server config from {HULY_URL}/config.json
 *   2. Login via accounts service (JSON-RPC) to get a token
 *   3. Select workspace to get workspace token + transactor endpoint
 *   4. Query documents via REST endpoints on the transactor
 *
 * Environment variables:
 *   HULY_URL        – Base URL of the Huly instance (e.g. https://huly.valiantlynx.com)
 *   HULY_EMAIL      – Account email
 *   HULY_PASSWORD   – Account password
 *   HULY_WORKSPACE  – Workspace slug (from the Huly URL)
 */

import { env } from '$env/dynamic/private';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface HulyConfig {
	ACCOUNTS_URL: string;
	COLLABORATOR_URL: string;
	UPLOAD_URL: string;
	FRONT_URL: string;
	PRINT_URL: string;
	[key: string]: string;
}

export interface HulyDocument {
	_id: string;
	_class: string;
	title: string;
	content: string | null;
	parent: string;
	space: string;
	modifiedOn: number;
	createdOn: number;
	modifiedBy: string;
	createdBy: string;
	rank?: string;
	lockedBy?: string | null;
	snapshots?: number;
	attachments?: number;
	comments?: number;
	embeddings?: number;
	labels?: number;
	references?: number;
	docUpdateMessages?: number;
	[key: string]: unknown;
}

export interface HulyTeamspace {
	_id: string;
	_class: string;
	name: string;
	description: string;
	members: string[];
	owners: string[];
	color?: number;
	private: boolean;
	archived: boolean;
	[key: string]: unknown;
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
// Helpers
// ---------------------------------------------------------------------------

function getHulyUrl(): string {
	const url = env.HULY_URL;
	if (!url) throw new Error('HULY_URL environment variable is not set');
	return url.replace(/\/$/, '');
}

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

let cachedAuth: CachedAuth | null = null;
let cachedConfig: HulyConfig | null = null;

/**
 * Load server configuration from the Huly instance.
 */
async function loadServerConfig(baseUrl: string): Promise<HulyConfig> {
	if (cachedConfig) return cachedConfig;

	const res = await fetch(`${baseUrl}/config.json`);
	if (!res.ok) {
		throw new Error(`Failed to load Huly config from ${baseUrl}/config.json`);
	}
	cachedConfig = await res.json();
	return cachedConfig!;
}

/**
 * Authenticate with the Huly accounts service and retrieve a workspace token.
 *
 * The Huly accounts API uses JSON-RPC style calls:
 *   POST {ACCOUNTS_URL}  body: { method: "login", params: { email, password } }
 *   POST {ACCOUNTS_URL}  body: { method: "selectWorkspace", params: { workspaceUrl } }
 */
async function authenticate(baseUrl: string): Promise<CachedAuth> {
	// Return cached auth if still valid (cache for 50 minutes)
	if (cachedAuth && Date.now() < cachedAuth.expiresAt) {
		return cachedAuth;
	}

	const config = await loadServerConfig(baseUrl);
	const accountsUrl = config.ACCOUNTS_URL;

	// Step 1: Login
	const loginRes = await fetch(accountsUrl, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			method: 'login',
			params: { email: env.HULY_EMAIL, password: env.HULY_PASSWORD }
		})
	});

	if (!loginRes.ok) {
		throw new Error(`Huly login failed: ${loginRes.status} ${loginRes.statusText}`);
	}

	const loginData = await loginRes.json();
	if (loginData.error) {
		throw new Error(`Huly login error: ${JSON.stringify(loginData.error)}`);
	}

	const accountToken = loginData.result?.token;
	if (!accountToken) {
		throw new Error('Huly login did not return a token');
	}

	// Step 2: Select workspace
	const wsRes = await fetch(accountsUrl, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${accountToken}`
		},
		body: JSON.stringify({
			method: 'selectWorkspace',
			params: { workspaceUrl: env.HULY_WORKSPACE }
		})
	});

	if (!wsRes.ok) {
		throw new Error(`Huly workspace selection failed: ${wsRes.status} ${wsRes.statusText}`);
	}

	const wsData = await wsRes.json();
	if (wsData.error) {
		throw new Error(`Huly workspace error: ${JSON.stringify(wsData.error)}`);
	}

	const wsResult = wsData.result;
	// endpoint is a wss:// URL for the transactor; REST uses https:// equivalent
	const transactorWs = wsResult.endpoint; // e.g. wss://huly.valiantlynx.com/_transactor
	const transactorUrl = transactorWs.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:');

	cachedAuth = {
		token: wsResult.token,
		workspaceId: wsResult.workspace, // UUID like "eb3b7c79-..."
		transactorUrl,
		expiresAt: Date.now() + 50 * 60 * 1000
	};

	return cachedAuth;
}

/**
 * Make an authenticated REST API call to the Huly transactor.
 */
async function hulyFetch<T>(path: string, options?: RequestInit): Promise<T> {
	const baseUrl = getHulyUrl();
	const auth = await authenticate(baseUrl);

	const url = `${auth.transactorUrl}${path}`;

	const res = await fetch(url, {
		...options,
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${auth.token}`,
			'accept-encoding': 'gzip',
			...(options?.headers || {})
		}
	});

	if (!res.ok) {
		// Invalidate cache on auth errors
		if (res.status === 401 || res.status === 403) {
			cachedAuth = null;
		}
		throw new Error(`Huly API error ${res.status}: ${res.statusText} (${path})`);
	}

	return res.json();
}

/**
 * Execute a find-all query against the Huly REST API.
 * Handles the TotalArray response wrapper.
 */
async function findAll<T>(
	className: string,
	query: Record<string, unknown> = {},
	options: Record<string, unknown> = {}
): Promise<T[]> {
	const auth = await authenticate(getHulyUrl());

	const params = new URLSearchParams();
	params.append('class', className);

	if (Object.keys(query).length > 0) {
		params.append('query', JSON.stringify(query));
	}
	if (Object.keys(options).length > 0) {
		params.append('options', JSON.stringify(options));
	}

	const response = await hulyFetch<FindAllResponse<T>>(
		`/api/v1/find-all/${auth.workspaceId}?${params.toString()}`
	);

	return response.value ?? response as unknown as T[];
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Fetch all documents from Huly, optionally filtered by teamspace.
 */
export async function fetchHulyDocuments(
	teamspaceId?: string,
	limit = 50
): Promise<HulyDocument[]> {
	const query: Record<string, unknown> = {};
	if (teamspaceId) {
		query.space = teamspaceId;
	}

	return findAll<HulyDocument>(
		'document:class:Document',
		query,
		{ limit, sort: { modifiedOn: -1 } }
	);
}

/**
 * Fetch a single document by ID.
 */
export async function fetchHulyDocument(
	documentId: string
): Promise<HulyDocument | null> {
	const results = await findAll<HulyDocument>(
		'document:class:Document',
		{ _id: documentId },
		{ limit: 1 }
	);

	return results.length > 0 ? results[0] : null;
}

/**
 * Fetch all teamspaces.
 */
export async function fetchHulyTeamspaces(): Promise<HulyTeamspace[]> {
	return findAll<HulyTeamspace>('document:class:Teamspace');
}

/**
 * Fetch the raw ProseMirror JSON content of a document.
 *
 * Content is stored as a blob in Huly's file storage, accessible via:
 *   GET {HULY_URL}/files?workspace={workspaceId}&file={contentRef}
 *
 * Returns the ProseMirror document JSON, or null if unavailable.
 */
export async function fetchDocumentContentJson(
	doc: HulyDocument
): Promise<ProseMirrorNode | null> {
	if (!doc.content) return null;

	try {
		const baseUrl = getHulyUrl();
		const auth = await authenticate(baseUrl);

		const contentRes = await fetch(
			`${baseUrl}/files?workspace=${auth.workspaceId}&file=${doc.content}`,
			{ headers: { Authorization: `Bearer ${auth.token}` } }
		);

		if (!contentRes.ok) return null;

		return await contentRes.json();
	} catch (err) {
		console.error('Failed to fetch document content:', err);
		return null;
	}
}

/**
 * Fetch the document content as rendered HTML.
 *
 * Fetches the ProseMirror JSON from Huly's file storage and converts
 * it to HTML server-side.
 */
export async function fetchDocumentContent(
	doc: HulyDocument
): Promise<string> {
	const json = await fetchDocumentContentJson(doc);
	if (!json) return '';

	const baseUrl = getHulyUrl();
	const auth = await authenticate(baseUrl);
	const imageBaseUrl = `${baseUrl}/files?workspace=${auth.workspaceId}&file=`;

	return prosemirrorToHtml(json, imageBaseUrl);
}

// ---------------------------------------------------------------------------
// Labels / Tags - used for filtering publishable documents
// ---------------------------------------------------------------------------

interface HulyTagReference {
	_id: string;
	_class: string;
	tag: string;
	title: string;
	attachedTo: string;
	attachedToClass: string;
	collection: string;
	color: number;
	[key: string]: unknown;
}

/**
 * Fetch documents that have a specific label/tag applied.
 *
 * How it works:
 *   1. Find TagReference entries where title matches and attachedToClass is Document
 *   2. Collect the attachedTo IDs (document IDs)
 *   3. Fetch those documents
 *
 * To use: create a tag called "publish" (or whatever you choose) in Huly
 * and apply it to documents you want on the blog.
 */
export async function fetchPublishedDocuments(
	tagName = 'publish',
	limit = 50
): Promise<HulyDocument[]> {
	// Step 1: Find tag references on documents with matching title
	const tagRefs = await findAll<HulyTagReference>(
		'tags:class:TagReference',
		{
			attachedToClass: 'document:class:Document',
			title: tagName
		}
	);

	if (tagRefs.length === 0) return [];

	// Step 2: Get the document IDs
	const docIds = tagRefs.map((ref) => ref.attachedTo);

	// Step 3: Fetch the actual documents
	const docs = await findAll<HulyDocument>(
		'document:class:Document',
		{ _id: { $in: docIds } },
		{ limit, sort: { modifiedOn: -1 } }
	);

	// REST API strips _id when queried by _id, so restore from the query
	return docs.map((doc, i) => {
		if (!doc._id && docIds[i]) {
			doc._id = docIds[i];
		}
		return doc;
	});
}

/**
 * Check if a specific tag name exists for documents.
 * Useful for checking if the "publish" tag has been set up.
 */
export async function hasDocumentTag(tagName: string): Promise<boolean> {
	const tags = await findAll<{ _id: string; title: string }>(
		'tags:class:TagElement',
		{
			title: tagName,
			targetClass: 'document:class:Document'
		},
		{ limit: 1 }
	);
	return tags.length > 0;
}

// ---------------------------------------------------------------------------
// ProseMirror JSON -> HTML converter
// ---------------------------------------------------------------------------

interface ProseMirrorNode {
	type: string;
	content?: ProseMirrorNode[];
	text?: string;
	attrs?: Record<string, unknown>;
	marks?: ProseMirrorMark[];
}

interface ProseMirrorMark {
	type: string;
	attrs?: Record<string, unknown>;
}

/**
 * Convert ProseMirror JSON to HTML string.
 */
function prosemirrorToHtml(node: ProseMirrorNode, imageBaseUrl: string): string {
	if (node.type === 'text') {
		let text = escapeHtml(node.text ?? '');
		if (node.marks) {
			for (const mark of node.marks) {
				text = applyMark(text, mark);
			}
		}
		return text;
	}

	const children = (node.content ?? [])
		.map((child) => prosemirrorToHtml(child, imageBaseUrl))
		.join('');

	switch (node.type) {
		case 'doc':
			return children;
		case 'paragraph':
			return `<p>${children || '<br>'}</p>`;
		case 'heading': {
			const level = (node.attrs?.level as number) ?? 1;
			return `<h${level}>${children}</h${level}>`;
		}
		case 'bulletList':
			return `<ul>${children}</ul>`;
		case 'orderedList':
			return `<ol>${children}</ol>`;
		case 'listItem':
			return `<li>${children}</li>`;
		case 'todoList':
			return `<ul class="todo-list">${children}</ul>`;
		case 'todoItem': {
			const checked = node.attrs?.checked ? 'checked' : '';
			return `<li class="todo-item"><input type="checkbox" ${checked} disabled />${children}</li>`;
		}
		case 'blockquote':
			return `<blockquote>${children}</blockquote>`;
		case 'codeBlock': {
			const lang = (node.attrs?.language as string) ?? '';
			return `<pre><code class="language-${lang}">${children}</code></pre>`;
		}
		case 'horizontalRule':
			return '<hr />';
		case 'hardBreak':
			return '<br />';
		case 'image': {
			const fileId = node.attrs?.['file-id'] as string;
			const width = node.attrs?.width as number;
			const src = fileId ? `${imageBaseUrl}${fileId}` : (node.attrs?.src as string ?? '');
			const widthAttr = width ? ` style="max-width:${Math.min(width, 800)}px;width:100%"` : '';
			return `<img src="${src}" alt=""${widthAttr} loading="lazy" />`;
		}
		case 'table':
			return `<table>${children}</table>`;
		case 'tableRow':
			return `<tr>${children}</tr>`;
		case 'tableCell':
			return `<td>${children}</td>`;
		case 'tableHeader':
			return `<th>${children}</th>`;
		default:
			// Unknown node type: render children or empty
			return children || '';
	}
}

function applyMark(text: string, mark: ProseMirrorMark): string {
	switch (mark.type) {
		case 'bold':
			return `<strong>${text}</strong>`;
		case 'italic':
			return `<em>${text}</em>`;
		case 'underline':
			return `<u>${text}</u>`;
		case 'strike':
			return `<s>${text}</s>`;
		case 'code':
			return `<code>${text}</code>`;
		case 'link': {
			const href = (mark.attrs?.href as string) ?? '#';
			return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">${text}</a>`;
		}
		case 'highlight': {
			const color = (mark.attrs?.color as string) ?? '';
			return color
				? `<mark style="background-color:${color}">${text}</mark>`
				: `<mark>${text}</mark>`;
		}
		default:
			return text;
	}
}

function escapeHtml(text: string): string {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

/**
 * Search documents by title.
 */
export async function searchHulyDocuments(
	query: string,
	limit = 20
): Promise<HulyDocument[]> {
	return findAll<HulyDocument>(
		'document:class:Document',
		{ title: { $like: `%${query}%` } },
		{ limit }
	);
}

/**
 * Get the public link for a Huly document.
 * Format: /workbench/{workspace}/document/{slugified-title}-{id}
 */
export function getHulyPublicLink(documentId: string, title?: string): string {
	const baseUrl = getHulyUrl();
	const workspace = env.HULY_WORKSPACE ?? '';
	const slug = title
		? title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
		: '';
	const path = slug ? `${slug}-${documentId}` : documentId;
	return `${baseUrl}/workbench/${workspace}/document/${path}`;
}

/**
 * Invalidate the cached auth token (useful on errors).
 */
export function invalidateHulyToken(): void {
	cachedAuth = null;
	cachedConfig = null;
}
