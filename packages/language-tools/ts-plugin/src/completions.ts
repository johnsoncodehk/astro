import type ts from 'typescript';

// When Svelte components are imported, we have to reference the svelte2tsx's types to properly type the component
// An unfortunate downside of this is that it pollutes completions, so let's filter those internal types manually
const svelte2tsxTypes = new Set([
	'Svelte2TsxComponent',
	'Svelte2TsxComponentConstructorParameters',
	'SvelteComponentConstructor',
	'SvelteActionReturnType',
	'SvelteTransitionConfig',
	'SvelteTransitionReturnType',
	'SvelteAnimationReturnType',
	'SvelteWithOptionalProps',
	'SvelteAllProps',
	'SveltePropsAnyFallback',
	'SvelteSlotsAnyFallback',
	'SvelteRestProps',
	'SvelteSlots',
	'SvelteStore',
]);

export function enhanceCompletions(
	completions: ts.WithMetadata<ts.CompletionInfo> | undefined,
): ts.WithMetadata<ts.CompletionInfo> | undefined {
	if (!completions) return completions;

	const enhancedEntries = completions.entries
		.filter(isValidCompletion)
		.map((entry) => enhanceCompletionEntry(entry));

	return {
		...completions,
		entries: enhancedEntries,
	};
}

function enhanceCompletionEntry(entry: ts.CompletionEntry): ts.CompletionEntry {
	const source = entry.source;
	if (source) {
		// Sort completions starting with `astro:` higher than other imports
		if (source.startsWith('astro:')) {
			entry = {
				...entry,
				sortText: '\u0000' + (entry.sortText ?? entry.name),
			};
		}

		// For components import, use the file kind and sort them first, as they're often what the user want over something else
		if (['.astro', '.svelte', '.vue'].some((ext) => source.endsWith(ext))) {
			entry = {
				...entry,
				kind: 'file' as ts.ScriptElementKind,
				sortText: '\u0001' + (entry.sortText ?? entry.name),
			};
		}
	}

	return entry;
}

function isValidCompletion(entry: ts.CompletionEntry): boolean {
	const isSvelte2tsxCompletion =
		entry.name.startsWith('__sveltets_') || svelte2tsxTypes.has(entry.name);

	// Filter out completions for the children prop, as it doesn't work in Astro
	const isChildrenCompletion =
		entry.name === 'children?' &&
		entry.kind === ('property' as ts.ScriptElementKind) &&
		entry.insertText === 'children={$1}';

	if (isSvelte2tsxCompletion || isChildrenCompletion) return false;

	return true;
}
