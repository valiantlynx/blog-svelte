/**
 * Lightweight Huly REST API client for fetching documents.
 *
 * Uses Huly's REST API directly (no @hcengineering packages required).
 * Auth flow:
 *   1. Fetch server config from {HULY_URL}/api/v1/statistics
 *   2. Login via accounts service to get a token
 *   3. Query documents via REST endpoints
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
	[key: string]: unknown;
}

export interface HulyTeamspace {
	_id: string;
	_class: string;
	name: string;
	description: string;
	members: string[];
	[key: string]: unknown;
}

interface TokenResponse {
	token: string;
	endpoint: string;
	workspace: string;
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

let cachedToken: { token: string; endpoint: string; expiresAt: number } | null = null;

/**
 * Load server configuration from the Huly instance.
 */
async function loadServerConfig(baseUrl: string): Promise<HulyConfig> {
	const configUrl = `${baseUrl}/api/v1/statistics`;
	const res = await fetch(configUrl);
	if (!res.ok) {
		// Try alternative config endpoint
		const altRes = await fetch(`${baseUrl}/config.json`);
		if (!altRes.ok) {
			throw new Error(`Failed to load Huly server config from ${baseUrl}`);
		}
		return altRes.json();
	}
	return res.json();
}

/**
 * Authenticate with the Huly accounts service and retrieve a workspace token.
 */
async function getWorkspaceToken(baseUrl: string): Promise<TokenResponse> {
	// Return cached token if still valid (cache for 50 minutes)
	if (cachedToken && Date.now() < cachedToken.expiresAt) {
		return {
			token: cachedToken.token,
			endpoint: cachedToken.endpoint,
			workspace: env.HULY_WORKSPACE ?? ''
		};
	}

	const config = await loadServerConfig(baseUrl);
	const accountsUrl = config.ACCOUNTS_URL || `${baseUrl}/api/v1/accounts`;

	// Login to get token
	const loginRes = await fetch(accountsUrl, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			method: 'login',
			params: [env.HULY_EMAIL, env.HULY_PASSWORD]
		})
	});

	if (!loginRes.ok) {
		throw new Error(`Huly login failed: ${loginRes.statusText}`);
	}

	const loginData = await loginRes.json();
	const token = loginData.result?.token || loginData.token;
	if (!token) {
		throw new Error('Huly login did not return a token');
	}

	// Select workspace
	const wsRes = await fetch(accountsUrl, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${token}`
		},
		body: JSON.stringify({
			method: 'selectWorkspace',
			params: [env.HULY_WORKSPACE]
		})
	});

	if (!wsRes.ok) {
		throw new Error(`Huly workspace selection failed: ${wsRes.statusText}`);
	}

	const wsData = await wsRes.json();
	const wsResult = wsData.result || wsData;
	const endpoint = wsResult.endpoint || wsResult.workspaceUrl || baseUrl;
	const workspaceToken = wsResult.token || token;

	cachedToken = {
		token: workspaceToken,
		endpoint,
		expiresAt: Date.now() + 50 * 60 * 1000 // 50 minutes
	};

	return {
		token: workspaceToken,
		endpoint,
		workspace: env.HULY_WORKSPACE ?? ''
	};
}

/**
 * Make an authenticated REST API call to Huly.
 */
async function hulyFetch<T>(path: string, options?: RequestInit): Promise<T> {
	const baseUrl = getHulyUrl();
	const { token, endpoint } = await getWorkspaceToken(baseUrl);

	// The REST endpoint may differ from the base URL
	const restBase = endpoint.replace(/^ws/, 'http');
	const url = `${restBase}${path}`;

	const res = await fetch(url, {
		...options,
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${token}`,
			...(options?.headers || {})
		}
	});

	if (!res.ok) {
		throw new Error(`Huly API error ${res.status}: ${res.statusText} (${path})`);
	}

	return res.json();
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
	const workspace = env.HULY_WORKSPACE ?? '';

	const params = new URLSearchParams();
	params.append('class', 'document:class:Document');

	const query: Record<string, unknown> = {};
	if (teamspaceId) {
		query.space = teamspaceId;
	}
	if (Object.keys(query).length > 0) {
		params.append('query', JSON.stringify(query));
	}

	const options = { limit, sort: { modifiedOn: -1 } };
	params.append('options', JSON.stringify(options));

	return hulyFetch<HulyDocument[]>(
		`/api/v1/find-all/${workspace}?${params.toString()}`
	);
}

/**
 * Fetch a single document by ID.
 */
export async function fetchHulyDocument(documentId: string): Promise<HulyDocument | null> {
	const workspace = env.HULY_WORKSPACE ?? '';

	const params = new URLSearchParams();
	params.append('class', 'document:class:Document');
	params.append('query', JSON.stringify({ _id: documentId }));
	params.append('options', JSON.stringify({ limit: 1 }));

	const results = await hulyFetch<HulyDocument[]>(
		`/api/v1/find-all/${workspace}?${params.toString()}`
	);

	return results.length > 0 ? results[0] : null;
}

/**
 * Fetch all teamspaces.
 */
export async function fetchHulyTeamspaces(): Promise<HulyTeamspace[]> {
	const workspace = env.HULY_WORKSPACE ?? '';

	const params = new URLSearchParams();
	params.append('class', 'document:class:Teamspace');

	return hulyFetch<HulyTeamspace[]>(
		`/api/v1/find-all/${workspace}?${params.toString()}`
	);
}

/**
 * Fetch the markup content of a document as HTML.
 * Falls back to markdown if HTML is unavailable.
 *
 * Note: This uses the collaborator service endpoint. If the collaborator
 * is not accessible, the raw content ref is returned instead.
 */
export async function fetchDocumentContent(
	doc: HulyDocument,
	format: 'html' | 'markdown' = 'html'
): Promise<string> {
	if (!doc.content) return '';

	try {
		const baseUrl = getHulyUrl();
		const { token } = await getWorkspaceToken(baseUrl);
		const workspace = env.HULY_WORKSPACE ?? '';

		// Try the collaborator/markup endpoint
		const config = await loadServerConfig(baseUrl);
		const collabUrl = config.COLLABORATOR_URL;

		if (collabUrl) {
			const contentRes = await fetch(
				`${collabUrl}/api/v1/content/${workspace}/${doc.content}?format=${format}`,
				{
					headers: { Authorization: `Bearer ${token}` }
				}
			);

			if (contentRes.ok) {
				return contentRes.text();
			}
		}
	} catch (err) {
		console.error('Failed to fetch document content from collaborator:', err);
	}

	// Fallback: return the content reference as-is
	return doc.content || '';
}

/**
 * Search documents by title.
 */
export async function searchHulyDocuments(
	query: string,
	limit = 20
): Promise<HulyDocument[]> {
	const workspace = env.HULY_WORKSPACE ?? '';

	const params = new URLSearchParams();
	params.append('class', 'document:class:Document');
	params.append('query', JSON.stringify({ title: { $like: `%${query}%` } }));
	params.append('options', JSON.stringify({ limit }));

	return hulyFetch<HulyDocument[]>(
		`/api/v1/find-all/${workspace}?${params.toString()}`
	);
}

/**
 * Get the public link for a Huly document.
 * This generates the URL that can be shared publicly.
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
	cachedToken = null;
}
