import type ts from 'typescript';

// List of codes:
// https://github.com/Microsoft/TypeScript/blob/main/src/compiler/diagnosticMessages.json
export enum DiagnosticCodes {
	IS_NOT_A_MODULE = 2306, // '{0}' is not a module.
	CANNOT_FIND_MODULE = 2307, // Cannot find module '{0}' or its corresponding type declarations.
	DUPLICATED_JSX_ATTRIBUTES = 17001, // JSX elements cannot have multiple attributes with the same name.
	CANT_RETURN_OUTSIDE_FUNC = 1108, // A 'return' statement can only be used within a function body.
	ISOLATED_MODULE_COMPILE_ERR = 1208, // '{0}' cannot be compiled under '--isolatedModules' because it is considered a global script file.
	TYPE_NOT_ASSIGNABLE = 2322, // Type '{0}' is not assignable to type '{1}'.
	JSX_NO_CLOSING_TAG = 17008, // JSX element '{0}' has no corresponding closing tag.
	JSX_ELEMENT_NO_CALL = 2604, // JSX element type '{0}' does not have any construct or call signatures.
}

export function enhanceSemanticDiagnostics(
	diagnostics: ts.Diagnostic[],
	tsxLineCount?: number,
): ts.Diagnostic[] {
	return diagnostics
		.filter(
			(diagnostic) =>
				(tsxLineCount && diagnostic.start !== undefined
					? getLineNumber(diagnostic) <= tsxLineCount
					: true) &&
				isNoCantReturnOutsideFunction(diagnostic) &&
				isNoIsolatedModuleError(diagnostic) &&
				isNoJsxCannotHaveMultipleAttrsError(diagnostic),
		)
		.map((diag) =>
			tsxLineCount ? generalEnhancements(astroEnhancements(diag)) : generalEnhancements(diag),
		);
}

function getLineNumber(diagnostic: ts.Diagnostic): number {
	if (diagnostic.file && diagnostic.start !== undefined) {
		const { line } = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start);
		return line;
	}
	return 0;
}

// General enhancements that apply to all files
function generalEnhancements(diagnostic: ts.Diagnostic): ts.Diagnostic {
	if (
		diagnostic.code === DiagnosticCodes.CANNOT_FIND_MODULE &&
		typeof diagnostic.messageText === 'string' &&
		diagnostic.messageText.includes('astro:content')
	) {
		return {
			...diagnostic,
			messageText:
				diagnostic.messageText +
				"\n\nIf you're using content collections, make sure to run `astro dev`, `astro build` or `astro sync` to first generate the types so you can import from them. If you already ran one of those commands, restarting the language server might be necessary in order for the change to take effect.",
		};
	}

	return diagnostic;
}

/**
 * Astro-specific enhancements. For instance, when the user tries to import a component from a framework that is not installed
 * or a difference with JSX needing a different error message
 */
function astroEnhancements(diagnostic: ts.Diagnostic): ts.Diagnostic {
	const messageText =
		typeof diagnostic.messageText === 'string'
			? diagnostic.messageText
			: diagnostic.messageText.messageText;

	// When the language integrations are not installed, the content of the imported snapshot is empty
	// As such, it triggers the "is not a module error", which we can enhance with a more helpful message for the related framework
	if (diagnostic.code === DiagnosticCodes.IS_NOT_A_MODULE) {
		if (messageText.includes('.svelte')) {
			return {
				...diagnostic,
				messageText:
					messageText +
					'\n\nIs the `@astrojs/svelte` package installed? You can add it to your project by running the following command: `astro add svelte`. If already installed, restarting the language server might be necessary in order for the change to take effect.',
			};
		}

		if (messageText.includes('.vue')) {
			return {
				...diagnostic,
				messageText:
					messageText +
					'\n\nIs the `@astrojs/vue` package installed? You can add it to your project by running the following command: `astro add vue`. If already installed, restarting the language server might be necessary in order for the change to take effect.',
			};
		}

		return diagnostic;
	}

	// JSX element has no closing tag. JSX -> HTML
	if (diagnostic.code === DiagnosticCodes.JSX_NO_CLOSING_TAG) {
		return {
			...diagnostic,
			messageText: messageText.replace('JSX', 'HTML'),
		};
	}

	// JSX Element can't be constructed or called. This happens on syntax errors / invalid components
	if (diagnostic.code === DiagnosticCodes.JSX_ELEMENT_NO_CALL) {
		return {
			...diagnostic,
			messageText: messageText
				.replace('JSX element type', 'Component')
				.replace(
					'does not have any construct or call signatures.',
					'is not a valid component.\n\nIf this is a Svelte or Vue component, it might have a syntax error that makes it impossible to parse.',
				),
		};
	}

	// For the rare case where an user might try to put a client directive on something that is not a component
	if (diagnostic.code === DiagnosticCodes.TYPE_NOT_ASSIGNABLE) {
		if (
			messageText.includes("Property 'client:") &&
			messageText.includes("to type 'HTMLAttributes")
		) {
			return {
				...diagnostic,
				messageText:
					messageText + '\n\nClient directives are only available on framework components.',
			};
		}
	}

	return diagnostic;
}

/**
 * Astro allows multiple attributes to have the same name
 */
function isNoJsxCannotHaveMultipleAttrsError(diagnostic: ts.Diagnostic) {
	return diagnostic.code !== DiagnosticCodes.DUPLICATED_JSX_ATTRIBUTES;
}

/**
 * Ignore "Can't return outside of function body"
 * Since the frontmatter is at the top level, users trying to return a Response for SSR mode run into this
 * TODO: Update the TSX shape so this is not an issue anymore
 */
function isNoCantReturnOutsideFunction(diagnostic: ts.Diagnostic) {
	return diagnostic.code !== DiagnosticCodes.CANT_RETURN_OUTSIDE_FUNC;
}

/**
 * When the content of the file is invalid and can't be parsed properly for TSX generation, TS will show an error about
 * how the current module can't be compiled under --isolatedModule, this is confusing to users so let's ignore this
 */
function isNoIsolatedModuleError(diagnostic: ts.Diagnostic) {
	return diagnostic.code !== DiagnosticCodes.ISOLATED_MODULE_COMPILE_ERR;
}
