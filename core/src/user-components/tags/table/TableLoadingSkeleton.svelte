<script lang="ts">
	type Props = {
		rowCount?: number;
		rowLines?: boolean;
		rowShading?: boolean;
		hasLink?: boolean;
	};

	const { rowCount = 10, rowLines = true, rowShading = false, hasLink = false }: Props = $props();
</script>

<thead>
	<tr class="border-b border-foreground/40 dark:border-foreground/40">
		<th
			class="sticky top-0 bg-background py-1 pr-3 pl-1.5 text-left font-medium whitespace-nowrap text-foreground"
		>
			<span class="inline-flex w-24 animate-pulse items-end rounded bg-muted/60 text-transparent"
				>&nbsp;</span
			>
		</th>
		<th
			class="sticky top-0 bg-background px-3 py-1 text-left font-medium whitespace-nowrap text-foreground"
		>
			<span class="inline-flex w-28 animate-pulse items-end rounded bg-muted/60 text-transparent"
				>&nbsp;</span
			>
		</th>
		<th
			class="sticky top-0 bg-background py-1 pr-1.5 pl-3 text-left font-medium whitespace-nowrap text-foreground"
		>
			<span class="inline-flex w-20 animate-pulse items-end rounded bg-muted/60 text-transparent"
				>&nbsp;</span
			>
		</th>
		{#if hasLink}
			<th
				class="sticky top-0 w-8 bg-background py-1 pr-1.5 pl-2 text-center font-medium whitespace-nowrap text-foreground"
			></th>
		{/if}
	</tr>
</thead>

<tbody>
	{#each Array.from({ length: rowCount }) as _}
		<tr
			class="{rowLines ? 'border-b border-border' : 'border-0'} {rowShading ? 'even:bg-muted' : ''}"
		>
			<td class="py-1 pr-3 pl-1.5 align-middle whitespace-nowrap">
				<span class="inline animate-pulse rounded bg-muted px-10 align-middle text-transparent"
					>&nbsp;</span
				>
			</td>
			<td class="px-3 py-1 align-middle whitespace-nowrap">
				<span class="inline animate-pulse rounded bg-muted px-12 align-middle text-transparent"
					>&nbsp;</span
				>
			</td>
			<td class="py-1 pr-1.5 pl-3 align-middle whitespace-nowrap">
				<span class="inline animate-pulse rounded bg-muted px-8 align-middle text-transparent"
					>&nbsp;</span
				>
			</td>
			{#if hasLink}
				<td class="w-8 py-1 pr-1.5 pl-2 text-center align-middle whitespace-nowrap"></td>
			{/if}
		</tr>
	{/each}
</tbody>
