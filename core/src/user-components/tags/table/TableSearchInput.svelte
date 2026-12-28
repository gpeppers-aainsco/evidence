<script lang="ts">
	import Search from 'lucide-svelte/icons/search';
	import X from 'lucide-svelte/icons/x';
	import { getLocaleContext } from '../../../locale/locale.context.svelte';

	type Props = {
		searchTerm: string;
		onSearchChange: (value: string) => void;
		onClear: () => void;
		placeholder?: string;
	};

	const { searchTerm, onSearchChange, onClear, placeholder }: Props = $props();
	const { t } = getLocaleContext();
</script>

<div class="mb-1.5 flex justify-start">
	<div class="relative w-80">
		<Search class="absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
		<input
			type="text"
			placeholder={placeholder ?? t('table.search_placeholder')}
			value={searchTerm}
			oninput={(e) => onSearchChange(e.currentTarget.value)}
			class="flex h-7 w-full rounded-md border border-input bg-background px-2.5 py-1 pr-7 pl-7 text-xs ring-offset-background outline-none file:border-0 file:bg-transparent file:text-xs file:font-medium placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
		/>
		{#if searchTerm}
			<button
				onclick={onClear}
				class="absolute top-1/2 right-1.5 flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
				title={t('table.clear_search')}
			>
				<X class="h-3 w-3" />
			</button>
		{/if}
	</div>
</div>
