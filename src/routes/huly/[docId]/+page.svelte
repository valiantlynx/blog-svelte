<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';

	let { data } = $props();

	function formatDate(timestamp: number): string {
		if (!timestamp) return '';
		return new Date(timestamp).toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'long',
			day: 'numeric'
		});
	}
</script>

<svelte:head>
	<title>{data.document.title || 'Untitled'} | valiantlynx</title>
	<meta name="description" content="Document from Huly" />
</svelte:head>

<div class="container mx-auto px-4 py-8 text-base-content max-w-4xl">
	<!-- Breadcrumb -->
	<div class="text-sm breadcrumbs mb-6">
		<ul>
			<li><a href="/huly">Huly Documents</a></li>
			<li>{data.document.title || 'Untitled'}</li>
		</ul>
	</div>

	<!-- Header -->
	<header class="mb-8">
		<h1 class="text-4xl font-bold mb-4">{data.document.title || 'Untitled'}</h1>
		<div class="flex gap-4 text-sm text-base-content/60">
			{#if data.document.modifiedOn}
				<span>Last updated: {formatDate(data.document.modifiedOn)}</span>
			{/if}
			{#if data.document.createdOn}
				<span>Created: {formatDate(data.document.createdOn)}</span>
			{/if}
		</div>
	</header>

	<!-- Content -->
	<article class="prose prose-lg max-w-none">
		{#if data.htmlContent}
			{@html data.htmlContent}
		{:else if data.document.content}
			<div class="alert alert-info">
				<p>
					Document content is available but could not be rendered.
					<a href={data.publicLink} target="_blank" rel="noopener" class="link">
						View in Huly
					</a>
				</p>
			</div>
		{:else}
			<p class="text-base-content/50 italic">This document has no content yet.</p>
		{/if}
	</article>

	<!-- Footer -->
	<footer class="mt-12 pt-6 border-t border-base-300">
		<div class="flex items-center justify-between">
			<a href="/huly" class="btn btn-ghost btn-sm">
				&larr; Back to documents
			</a>
			<a
				href={data.publicLink}
				target="_blank"
				rel="noopener"
				class="btn btn-outline btn-sm"
			>
				Open in Huly
			</a>
		</div>
	</footer>
</div>
