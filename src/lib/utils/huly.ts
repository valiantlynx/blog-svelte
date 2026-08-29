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
 * Fetch the markup content of a document as HTML.
 *
 * The collaborator service stores document content. We try to fetch it
 * via the collaborator's HTTP endpoint. If that fails, we return the
 * raw content reference for the caller to handle.
 */
export async function fetchDocumentContent(
	doc: HulyDocument,
	format: 'html' | 'markdown' = 'html'
): Promise<string> {
	if (!doc.content) return '';

	try {
		const baseUrl = getHulyUrl();
		const auth = await authenticate(baseUrl);
		const config = await loadServerConfig(baseUrl);

		// The collaborator URL is typically wss:// - convert to https://
		const collabWs = config.COLLABORATOR_URL;
		if (!collabWs) return doc.content;

		const collabUrl = collabWs.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:');

		// Try different possible collaborator HTTP endpoints
		const endpoints = [
			`${collabUrl}/api/v1/content/${auth.workspaceId}/${doc.content}?format=${format}`,
			`${collabUrl}/content/${auth.workspaceId}/${doc.content}?format=${format}`,
			`${baseUrl}/_collaborator/api/v1/content/${auth.workspaceId}/${doc.content}?format=${format}`
		];

		for (const endpoint of endpoints) {
			try {
				const contentRes = await fetch(endpoint, {
					headers: { Authorization: `Bearer ${auth.token}` }
				});

				if (contentRes.ok) {
					const text = await contentRes.text();
					if (text && text.length > 0) return text;
				}
			} catch {
				// Try next endpoint
			}
		}
	} catch (err) {
		console.error('Failed to fetch document content from collaborator:', err);
	}

	// Fallback: return the content reference as-is
	return doc.content;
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
 */
export function getHulyPublicLink(documentId: string): string {
	const baseUrl = getHulyUrl();
	const workspace = env.HULY_WORKSPACE ?? '';
	return `${baseUrl}/workbench/${workspace}/documents/${documentId}`;
}

/**
 * Invalidate the cached auth token (useful on errors).
 */
export function invalidateHulyToken(): void {
	cachedAuth = null;
	cachedConfig = null;
}
