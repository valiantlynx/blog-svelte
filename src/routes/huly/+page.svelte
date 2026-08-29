<script lang="ts">
	import Icon from '@iconify/svelte';
	import * as m from '$lib/paraglide/messages.js';

	let { data } = $props();

	let selectedSpace = $state<string | null>(null);
	let filteredDocs = $derived(
		selectedSpace
			? data.items.filter((d: any) => d.space === selectedSpace)
			: data.items
	);

	function formatDate(timestamp: number): string {
		if (!timestamp) return '';
		return new Date(timestamp).toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'short',
			day: 'numeric'
		});
	}

	function getSpaceName(spaceId: string): string {
		const s = data.spaces.find((t: any) => t.id === spaceId);
		return s?.name || '';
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
		{:else if filteredDocs.length === 0}
			<!-- No published cards -->
			<div class="max-w-2xl mx-auto">
				<div class="bg-base-200 rounded-2xl p-8 md:p-12">
					<div class="text-center mb-8">
						<Icon icon="mdi:tag-plus-outline" width="56" height="56" class="mx-auto text-primary mb-4" />
						<h2 class="text-2xl font-bold mb-2">No published articles yet</h2>
						<p class="text-base-content/60">
							Tag cards in Huly with <code class="bg-base-300 px-2 py-0.5 rounded text-primary font-mono text-sm">publish</code> to show them here.
						</p>
					</div>

					<div class="divider">How to publish</div>

					<ol class="steps steps-vertical w-full">
						<li class="step">
							<div class="text-left">
								<p class="font-semibold">Open a card in Huly</p>
								<p class="text-sm text-base-content/60">Navigate to any Document card you want to publish.</p>
							</div>
						</li>
						<li class="step">
							<div class="text-left">
								<p class="font-semibold">Add the "publish" tag</p>
								<p class="text-sm text-base-content/60">
									Apply a Card Tag called
									<code class="bg-base-300 px-1.5 py-0.5 rounded text-primary font-mono text-xs">publish</code>.
								</p>
							</div>
						</li>
						<li class="step">
							<div class="text-left">
								<p class="font-semibold">It appears here automatically</p>
								<p class="text-sm text-base-content/60">Tagged cards will show up on this page as blog posts.</p>
							</div>
						</li>
					</ol>
				</div>
			</div>
		{:else}
			<!-- Space filter tabs -->
			{#if data.spaces.length > 0}
				{@const spacesWithCards = data.spaces.filter((s: any) => data.items.some((d: any) => d.space === s.id))}
				{#if spacesWithCards.length > 1}
					<div class="tabs tabs-boxed bg-base-200 inline-flex mb-8">
						<button
							class="tab {selectedSpace === null ? 'tab-active' : ''}"
							onclick={() => (selectedSpace = null)}
						>
							All ({data.items.length})
						</button>
						{#each spacesWithCards as sp}
							{@const count = data.items.filter((d: any) => d.space === sp.id).length}
							<button
								class="tab {selectedSpace === sp.id ? 'tab-active' : ''}"
								onclick={() => (selectedSpace = sp.id)}
							>
								{sp.name} ({count})
							</button>
						{/each}
					</div>
				{/if}
			{/if}

			<!-- Cards grid -->
			<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
				{#each filteredDocs as doc}
					<a
						href="/huly/{doc.id}"
						class="group card bg-base-100 border border-base-300 hover:border-primary/50 hover:shadow-xl transition-all duration-300 overflow-hidden"
					>
						<div class="h-1.5 bg-gradient-to-r {getCardGradient(doc.title || '')}"></div>

						<div class="card-body p-5">
							{#if getSpaceName(doc.space)}
								<div class="mb-2">
									<span class="badge badge-ghost badge-sm">{getSpaceName(doc.space)}</span>
								</div>
							{/if}

							<h2 class="card-title text-lg group-hover:text-primary transition-colors line-clamp-2">
								{doc.title || 'Untitled'}
							</h2>

							<div class="flex items-center gap-2 text-xs text-base-content/50 mt-auto pt-4">
								<Icon icon="mdi:clock-outline" width="14" height="14" />
								<span>{formatDate(doc.modifiedOn)}</span>
							</div>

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

			<div class="mt-10 text-center text-sm text-base-content/30">
				{filteredDocs.length} article{filteredDocs.length !== 1 ? 's' : ''}
				{#if selectedSpace}
					in {getSpaceName(selectedSpace)}
				{/if}
			</div>
		{/if}
	</div>
</div>
