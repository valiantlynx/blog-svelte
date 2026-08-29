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
			{#if data.showAll}
				<div class="mt-4">
					<a href="/huly" class="btn btn-sm btn-outline gap-1">
						<Icon icon="mdi:filter" width="16" height="16" />
						Show published only
					</a>
				</div>
			{/if}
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
		{:else if filteredDocs.length === 0 && !data.showAll}
			<!-- No published documents - show setup guide -->
			<div class="max-w-2xl mx-auto">
				<div class="bg-base-200 rounded-2xl p-8 md:p-12">
					<div class="text-center mb-8">
						<Icon icon="mdi:tag-plus-outline" width="56" height="56" class="mx-auto text-primary mb-4" />
						<h2 class="text-2xl font-bold mb-2">No published articles yet</h2>
						<p class="text-base-content/60">
							Tag documents in Huly with <code class="bg-base-300 px-2 py-0.5 rounded text-primary font-mono text-sm">publish</code> to show them here.
						</p>
					</div>

					<div class="divider">How to publish</div>

					<ol class="steps steps-vertical w-full">
						<li class="step">
							<div class="text-left">
								<p class="font-semibold">Open a document in Huly</p>
								<p class="text-sm text-base-content/60">Navigate to any document you want to publish.</p>
							</div>
						</li>
						<li class="step">
							<div class="text-left">
								<p class="font-semibold">Add a label</p>
								<p class="text-sm text-base-content/60">
									Click the labels/tags section and create or apply a tag called
									<code class="bg-base-300 px-1.5 py-0.5 rounded text-primary font-mono text-xs">publish</code>.
								</p>
							</div>
						</li>
						<li class="step">
							<div class="text-left">
								<p class="font-semibold">It appears here automatically</p>
								<p class="text-sm text-base-content/60">Tagged documents will show up on this page as blog posts.</p>
							</div>
						</li>
					</ol>

					<div class="flex justify-center gap-3 mt-8">
						<a href="/huly?all=true" class="btn btn-primary gap-2">
							<Icon icon="mdi:eye" width="18" height="18" />
							Preview all documents
						</a>
					</div>
				</div>
			</div>
		{:else}
			<!-- Teamspace filter tabs -->
			{#if data.teamspaces.length > 0 && filteredDocs.length > 0}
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
					<p class="text-xl text-base-content/60">No documents in this category.</p>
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
								{#if getTeamspaceName(doc.space)}
									<div class="mb-2">
										<span class="badge badge-ghost badge-sm">{getTeamspaceName(doc.space)}</span>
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
										<span class="mx-1">&middot;</span>
										<Icon icon="mdi:comment-outline" width="14" height="14" />
										<span>{doc.comments}</span>
									{/if}

									{#if doc.attachments}
										<span class="mx-1">&middot;</span>
										<Icon icon="mdi:paperclip" width="14" height="14" />
										<span>{doc.attachments}</span>
									{/if}

									{#if doc.embeddings}
										<span class="mx-1">&middot;</span>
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
					{filteredDocs.length} article{filteredDocs.length !== 1 ? 's' : ''}
					{#if selectedTeamspace}
						in {getTeamspaceName(selectedTeamspace)}
					{/if}
					{#if data.showAll}
						&middot;
						<a href="/huly" class="link link-primary">Show published only</a>
					{/if}
				</div>
			{/if}
		{/if}
	</div>
</div>
