<script lang="ts">
	import { page } from '$app/state';
	import * as m from '$lib/paraglide/messages.js';

	let { data } = $props();

	let selectedTeamspace = $state<string | null>(null);
	let filteredDocs = $derived(
		selectedTeamspace
			? data.documents.filter((d: any) => d.space === selectedTeamspace)
			: data.documents
	);

	function formatDate(timestamp: number): string {
		if (!timestamp) return '';
		return new Date(timestamp).toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'short',
			day: 'numeric'
		});
	}
</script>

<svelte:head>
	<title>Huly Documents | valiantlynx</title>
	<meta name="description" content="Blog posts from Huly knowledge management" />
</svelte:head>

<div class="container mx-auto px-4 py-8 text-base-content">
	<h1 class="text-4xl font-bold mb-2">Huly Documents</h1>
	<p class="text-base-content/60 mb-8">
		Blog posts sourced from Huly knowledge management platform.
	</p>

	{#if !data.configured}
		<div class="alert alert-warning max-w-2xl">
			<svg xmlns="http://www.w3.org/2000/svg" class="stroke-current shrink-0 h-6 w-6" fill="none" viewBox="0 0 24 24">
				<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
			</svg>
			<div>
				<h3 class="font-bold">Not Configured</h3>
				<p class="text-sm">{data.error}</p>
			</div>
		</div>
	{:else if data.error}
		<div class="alert alert-error max-w-2xl">
			<svg xmlns="http://www.w3.org/2000/svg" class="stroke-current shrink-0 h-6 w-6" fill="none" viewBox="0 0 24 24">
				<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
			</svg>
			<div>
				<h3 class="font-bold">Connection Error</h3>
				<p class="text-sm">{data.error}</p>
			</div>
		</div>
	{:else}
		<!-- Teamspace filter -->
		{#if data.teamspaces.length > 0}
			<div class="flex gap-2 flex-wrap mb-6">
				<button
					class="btn btn-sm {selectedTeamspace === null ? 'btn-primary' : 'btn-ghost'}"
					onclick={() => (selectedTeamspace = null)}
				>
					All
				</button>
				{#each data.teamspaces as ts}
					<button
						class="btn btn-sm {selectedTeamspace === ts._id ? 'btn-primary' : 'btn-ghost'}"
						onclick={() => (selectedTeamspace = ts._id)}
					>
						{ts.name}
					</button>
				{/each}
			</div>
		{/if}

		<!-- Documents grid -->
		{#if filteredDocs.length === 0}
			<div class="text-center py-12">
				<p class="text-xl text-base-content/60">No documents found.</p>
				<p class="text-sm text-base-content/40 mt-2">
					Create documents in Huly and they will appear here.
				</p>
			</div>
		{:else}
			<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
				{#each filteredDocs as doc}
					<a
						href="/huly/{doc._id}"
						class="card bg-base-200 hover:bg-base-300 transition-colors cursor-pointer"
					>
						<div class="card-body">
							<h2 class="card-title text-lg">
								{doc.title || 'Untitled'}
							</h2>
							<div class="flex gap-2 text-xs text-base-content/50 mt-2">
								{#if doc.modifiedOn}
									<span>Updated: {formatDate(doc.modifiedOn)}</span>
								{/if}
							</div>
							<div class="flex gap-2 mt-3">
								{#if doc.comments}
									<div class="badge badge-outline badge-sm">{doc.comments} comments</div>
								{/if}
								{#if doc.attachments}
									<div class="badge badge-outline badge-sm">{doc.attachments} files</div>
								{/if}
							</div>
						</div>
					</a>
				{/each}
			</div>
		{/if}

		<!-- Stats -->
		<div class="mt-8 text-sm text-base-content/40">
			Showing {filteredDocs.length} of {data.documents.length} documents
			from {data.teamspaces.length} teamspace{data.teamspaces.length !== 1 ? 's' : ''}
		</div>
	{/if}
</div>
