<script lang="ts">
	import Icon from '@iconify/svelte';
	import Share from '$lib/components/share/Share.svelte';
	import { page } from '$app/state';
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

	function readingTime(html: string): string {
		if (!html) return '';
		const text = html.replace(/<[^>]*>/g, '');
		const words = text.split(/\s+/).filter(Boolean).length;
		const minutes = Math.max(1, Math.ceil(words / 200));
		return `${minutes} min read`;
	}
</script>

<svelte:head>
	<title>{data.document.title || 'Untitled'} | valiantlynx</title>
	<meta name="description" content="Document from Huly knowledge base" />
	<meta property="og:title" content={data.document.title || 'Untitled'} />
	<meta property="og:type" content="article" />
	<meta property="og:url" content={page.url.href} />
</svelte:head>

<article class="w-full">
	<!-- Header -->
	<div class="bg-gradient-to-br from-primary/10 via-base-100 to-secondary/10 py-12 md:py-20 px-4">
		<div class="container mx-auto max-w-3xl">
			<!-- Breadcrumb -->
			<nav class="text-sm mb-6">
				<ol class="flex items-center gap-2 text-base-content/50">
					<li><a href="/huly" class="hover:text-primary transition-colors">Knowledge Base</a></li>
					<li><Icon icon="mdi:chevron-right" width="16" height="16" class="inline" /></li>
					<li class="text-base-content/80 truncate max-w-xs">{data.document.title || 'Untitled'}</li>
				</ol>
			</nav>

			<h1 class="text-3xl md:text-5xl font-bold leading-tight mb-6">
				{data.document.title || 'Untitled'}
			</h1>

			<!-- Meta row -->
			<div class="flex flex-wrap items-center gap-4 text-sm text-base-content/60">
				{#if data.document.modifiedOn}
					<div class="flex items-center gap-1.5">
						<Icon icon="mdi:calendar-edit" width="16" height="16" />
						<span>Updated {formatDate(data.document.modifiedOn)}</span>
					</div>
				{/if}
				{#if data.document.createdOn}
					<div class="flex items-center gap-1.5">
						<Icon icon="mdi:calendar-plus" width="16" height="16" />
						<span>Created {formatDate(data.document.createdOn)}</span>
					</div>
				{/if}
				{#if data.htmlContent}
					<div class="flex items-center gap-1.5">
						<Icon icon="mdi:clock-outline" width="16" height="16" />
						<span>{readingTime(data.htmlContent)}</span>
					</div>
				{/if}
				{#if data.document.comments}
					<div class="flex items-center gap-1.5">
						<Icon icon="mdi:comment-outline" width="16" height="16" />
						<span>{data.document.comments} comment{data.document.comments !== 1 ? 's' : ''}</span>
					</div>
				{/if}
			</div>
		</div>
	</div>

	<!-- Content -->
	<div class="container mx-auto max-w-3xl px-4 py-10">
		{#if data.htmlContent}
			<div class="
				prose prose-lg max-w-none
				prose-headings:font-bold prose-headings:text-base-content
				prose-p:text-base-content/80 prose-p:leading-relaxed
				prose-a:text-primary prose-a:no-underline hover:prose-a:underline
				prose-strong:text-base-content
				prose-code:bg-base-200 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:text-sm
				prose-pre:bg-base-200 prose-pre:border prose-pre:border-base-300
				prose-blockquote:border-l-primary prose-blockquote:bg-base-200/50 prose-blockquote:py-1 prose-blockquote:rounded-r-lg
				prose-img:rounded-xl prose-img:shadow-lg
				prose-li:text-base-content/80
				prose-hr:border-base-300
				prose-table:border prose-table:border-base-300
				prose-th:bg-base-200 prose-th:p-3
				prose-td:p-3 prose-td:border prose-td:border-base-300
			">
				{@html data.htmlContent}
			</div>
		{:else if data.document.content}
			<div class="bg-base-200 rounded-xl p-8 text-center">
				<Icon icon="mdi:file-document-outline" width="48" height="48" class="mx-auto text-base-content/30 mb-4" />
				<p class="text-base-content/60 mb-4">
					Content could not be rendered.
				</p>
				<a href={data.publicLink} target="_blank" rel="noopener" class="btn btn-primary btn-sm">
					<Icon icon="mdi:open-in-new" width="16" height="16" />
					View in Huly
				</a>
			</div>
		{:else}
			<div class="text-center py-16">
				<Icon icon="mdi:file-document-edit-outline" width="48" height="48" class="mx-auto text-base-content/20 mb-4" />
				<p class="text-base-content/50 italic">This document has no content yet.</p>
			</div>
		{/if}
	</div>

	<!-- Footer actions -->
	<div class="border-t border-base-300">
		<div class="container mx-auto max-w-3xl px-4 py-6">
			<div class="flex items-center justify-between">
				<a href="/huly" class="btn btn-ghost gap-2">
					<Icon icon="mdi:arrow-left" width="18" height="18" />
					Back to Knowledge Base
				</a>
				<div class="flex gap-2">
					<a
						href={data.publicLink}
						target="_blank"
						rel="noopener"
						class="btn btn-outline btn-sm gap-1.5"
					>
						<Icon icon="mdi:open-in-new" width="16" height="16" />
						Open in Huly
					</a>
				</div>
			</div>
		</div>
	</div>

	<!-- Share -->
	<div class="container mx-auto max-w-3xl px-4 pb-8">
		<Share
			title={data.document.title || 'Untitled'}
			url={page.url.href}
			text={`Read "${data.document.title}" on valiantlynx`}
		/>
	</div>
</article>

<style>
	/* Todo list checkbox styling */
	:global(.todo-list) {
		list-style: none;
		padding-left: 0;
	}
	:global(.todo-item) {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		padding: 0.25rem 0;
	}
	:global(.todo-item input[type="checkbox"]) {
		margin-top: 0.35rem;
		width: 1.1rem;
		height: 1.1rem;
		accent-color: oklch(var(--p));
	}
	:global(.todo-item input[type="checkbox"]:checked + p),
	:global(.todo-item input[type="checkbox"]:checked ~ p) {
		text-decoration: line-through;
		opacity: 0.6;
	}
</style>
