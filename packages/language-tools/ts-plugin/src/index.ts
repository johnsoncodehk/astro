import type { LanguagePlugin } from '@volar/language-core';
import { createLanguageServicePlugin } from '@volar/typescript/lib/quickstart/createLanguageServicePlugin.js';
import { enhanceCompletions } from './completions.js';
import { enhanceSemanticDiagnostics } from './diagnostics.js';
import type { CollectionConfig } from './frontmatter.js';
import { getFrontmatterLanguagePlugin } from './frontmatter.js';
import { AstroVirtualCode, getLanguagePlugin } from './language.js';

export = createLanguageServicePlugin((ts, info) => {
	let collectionConfig = undefined;

	try {
		const currentDir = info.project.getCurrentDirectory();
		const fileContent = ts.sys.readFile(currentDir + '/.astro/collections/collections.json');
		if (fileContent) {
			collectionConfig = {
				folder: currentDir,
				config: JSON.parse(fileContent) as CollectionConfig['config'],
			};
		}
	} catch (err) {
		// If the file doesn't exist, we don't really care, but if it's something else, we want to know
		if (err && (err as any).code !== 'ENOENT') console.error(err);
	}

	const languagePlugins: LanguagePlugin<string>[] = [getLanguagePlugin()];

	if (collectionConfig) {
		languagePlugins.push(getFrontmatterLanguagePlugin([collectionConfig]));
	}

	// Decorate the language service with Astro-specific enhancements
	const languageService = info.languageService;

	// Store original methods
	const getCompletionsAtPosition = languageService.getCompletionsAtPosition.bind(languageService);
	const getSemanticDiagnostics = languageService.getSemanticDiagnostics.bind(languageService);

	// Override with enhanced versions
	languageService.getCompletionsAtPosition = (fileName, position, options, formattingSettings) => {
		const completions = getCompletionsAtPosition(fileName, position, options, formattingSettings);

		// Only enhance completions for .astro files
		if (fileName.endsWith('.astro')) {
			return enhanceCompletions(completions);
		}

		return completions;
	};

	languageService.getSemanticDiagnostics = (fileName) => {
		const diagnostics = getSemanticDiagnostics(fileName);

		// Only enhance diagnostics for .astro files
		if (fileName.endsWith('.astro')) {
			// Get the virtual code to check for compilation errors and get TSX line count
			const program = languageService.getProgram();
			const sourceFile = program?.getSourceFile(fileName);

			// Try to get the TSX line count from the virtual code
			// For now, we'll apply basic enhancements without line filtering
			// as the virtual code context is not directly available here
			return enhanceSemanticDiagnostics(diagnostics);
		}

		return diagnostics;
	};

	return {
		languagePlugins,
	};
});
