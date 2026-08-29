<script lang="ts">
	import Icon from '@iconify/svelte';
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

	function getTeamspaceName(spaceId: string): string {
		const ts = data.teamspaces.find((t: any) => t.id === spaceId);
		return ts?.name || '';
	}

	// Generate a gradient based on document title for visual variety
	function getCardGradient(title: string): string {
		const colors = [
			'from-primary/20 to-primary/5',
			'from-secondary/20 to-secondary/5',
			'from-accent/20 to-accent/5',
			'from-info/20 to-info/5',
			'from-success/20 to-success/5',
			'from-warning/20 to-warning/5'
		];
		let hash = 0;
		for (let i = 0; i < title.length; i++) {
			hash = title.charCodeAt(i) + ((hash << 5) - hash);
		}
		return colors[Math.abs(hash) % colors.length];
	}
</script>

<svelte:head>
	<title>Knowledge Base | valiantlynx</title>
	<meta name="description" content="Articles and guides from our knowledge base" />
</svelte:head>

<div class="w-full">
	<!-- Hero Section -->
	<div class="bg-gradient-to-br from-primary/10 via-base-100 to-secondary/10 py-16 px-4">
		<div class="container mx-auto max-w-6xl">
			<div class="flex items-center gap-3 mb-4">
				<Icon icon="mdi:book-open-page-variant" width="40" height="40" class="text-primary" />
				<h1 class="text-4xl md:text-5xl font-bold">Knowledge Base</h1>
			</div>
			<p class="text-base-content/60 text-lg max-w-2xl">
				Guides, tutorials, and documentation powered by Huly.
			</p>
		</div>
	</div>

	<div class="container mx-auto max-w-6xl px-4 py-8">
		{#if !data.configured}
			<div class="alert alert-warning max-w-2xl mx-auto">
				<Icon icon="mdi:alert-circle-outline" width="24" height="24" />
				<div>
					<h3 class="font-bold">Not Configured</h3>
					<p class="text-sm">{data.error}</p>
				</div>
			</div>
		{:else if data.error}
			<div class="alert alert-error max-w-2xl mx-auto">
				<Icon icon="mdi:alert-circle-outline" width="24" height="24" />
				<div>
					<h3 class="font-bold">Connection Error</h3>
					<p class="text-sm">{data.error}</p>
				</div>
			</div>
		{:else}
			<!-- Teamspace filter tabs -->
			{#if data.teamspaces.length > 0}
				<div class="tabs tabs-boxed bg-base-200 inline-flex mb-8">
					<button
						class="tab {selectedTeamspace === null ? 'tab-active' : ''}"
						onclick={() => (selectedTeamspace = null)}
					>
						All ({data.documents.length})
					</button>
					{#each data.teamspaces as ts}
						{@const count = data.documents.filter((d: any) => d.space === ts.id).length}
						{#if count > 0}
							<button
								class="tab {selectedTeamspace === ts.id ? 'tab-active' : ''}"
								onclick={() => (selectedTeamspace = ts.id)}
							>
								{ts.name} ({count})
							</button>
						{/if}
					{/each}
				</div>
			{/if}

			<!-- Documents grid -->
			{#if filteredDocs.length === 0}
				<div class="text-center py-20">
					<Icon icon="mdi:file-document-outline" width="64" height="64" class="mx-auto text-base-content/20 mb-4" />
					<p class="text-xl text-base-content/60">No documents found.</p>
					<p class="text-sm text-base-content/40 mt-2">
						Create documents in Huly and they will appear here.
					</p>
				</div>
			{:else}
				<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
					{#each filteredDocs as doc}
						<a
							href="/huly/{doc.id}"
							class="group card bg-base-100 border border-base-300 hover:border-primary/50 hover:shadow-xl transition-all duration-300 overflow-hidden"
						>
							<!-- Color accent bar -->
							<div class="h-1.5 bg-gradient-to-r {getCardGradient(doc.title || '')}"></div>

							<div class="card-body p-5">
								<!-- Teamspace badge -->
								{@const tsName = getTeamspaceName(doc.space)}
								{#if tsName}
									<div class="mb-2">
										<span class="badge badge-ghost badge-sm">{tsName}</span>
									</div>
								{/if}

								<!-- Title -->
								<h2 class="card-title text-lg group-hover:text-primary transition-colors line-clamp-2">
									{doc.title || 'Untitled'}
								</h2>

								<!-- Metadata -->
								<div class="flex items-center gap-2 text-xs text-base-content/50 mt-auto pt-4">
									<Icon icon="mdi:clock-outline" width="14" height="14" />
									<span>{formatDate(doc.modifiedOn)}</span>

									{#if doc.comments}
										<span class="mx-1">·</span>
										<Icon icon="mdi:comment-outline" width="14" height="14" />
										<span>{doc.comments}</span>
									{/if}

									{#if doc.attachments}
										<span class="mx-1">·</span>
										<Icon icon="mdi:paperclip" width="14" height="14" />
										<span>{doc.attachments}</span>
									{/if}

									{#if doc.embeddings}
										<span class="mx-1">·</span>
										<Icon icon="mdi:image-outline" width="14" height="14" />
										<span>{doc.embeddings}</span>
									{/if}
								</div>

								<!-- Read arrow -->
								<div class="flex justify-end mt-2">
									<span class="text-primary opacity-0 group-hover:opacity-100 transition-opacity text-sm flex items-center gap-1">
										Read
										<Icon icon="mdi:arrow-right" width="16" height="16" />
									</span>
								</div>
							</div>
						</a>
					{/each}
				</div>

				<!-- Stats footer -->
				<div class="mt-10 text-center text-sm text-base-content/30">
					{filteredDocs.length} document{filteredDocs.length !== 1 ? 's' : ''}
					{#if selectedTeamspace}
						in {getTeamspaceName(selectedTeamspace)}
					{/if}
				</div>
			{/if}
		{/if}
	</div>
</div>
