// Webhead scaffold managed file. scaffold:update may refresh this file.
const path = require( 'path' );
const DependencyExtractionWebpackPlugin = require( '@wordpress/dependency-extraction-webpack-plugin' );
const defaults = require( '@wordpress/scripts/config/webpack.config' );

// `@wordpress/private-apis` is bundled with the packages that ask it for a
// lock. `@wordpress/theme` and `@wordpress/ui` are bundled, and up to ui 0.28
// each opted in to WordPress's private APIs under its own name when it loaded;
// what imports `privateApis` of `@wordpress/theme` still does. Taken from the
// site, the lock is as old as its WordPress, and the list of names WordPress
// 6.8 lets in has neither: the opt-in threw, and every admin screen of a plugin
// that says it supports 6.8 stayed white there. Bundled, the lock knows the
// names of the packages it is bundled with, on every WordPress. Nothing a
// plugin bundles unlocks what a package of the site has locked.
const shouldBundleWordPressPackage = ( request ) => (
	request.endsWith( '.css' )
	|| request === '@wordpress/theme'
	|| request.startsWith( '@wordpress/theme/' )
	|| request === '@wordpress/private-apis'
);

const markStyleRulesSideEffectful = ( rules = [] ) => rules.map( ( rule ) => {
	const nextRule = { ...rule };

	if ( Array.isArray( nextRule.oneOf ) ) {
		nextRule.oneOf = markStyleRulesSideEffectful( nextRule.oneOf );
	}

	const ruleTest = String( nextRule.test || '' );

	if ( ruleTest.includes( 'css' ) || ruleTest.includes( 'sc|sa' ) ) {
		nextRule.sideEffects = true;
	}

	return nextRule;
} );

/**
 * Hands every stylesheet to the design system's own PostCSS plugin.
 *
 * It gives each bare `var( --wpds-* )` the value the token has in the installed
 * `@wordpress/theme`, so a rule still paints on a page the token stylesheet did
 * not reach. And it stops the build at a token that package does not define.
 * A custom property that does not exist is not a CSS error, so a mistyped or
 * retired token used to cost a screen its padding or a colour with nothing in
 * the build output to say so.
 *
 * The plugin is an ES module. `require()` loads one on the Node this project's
 * `package.json` asks for.
 */
const designTokenFallbacks = require( '@wordpress/theme-build-tools/postcss-plugins/postcss-ds-token-fallbacks' ).default;

const withDesignTokenFallbacks = ( rules = [] ) => rules.map( ( rule ) => {
	const nextRule = { ...rule };

	if ( Array.isArray( nextRule.oneOf ) ) {
		nextRule.oneOf = withDesignTokenFallbacks( nextRule.oneOf );
	}

	if ( Array.isArray( nextRule.use ) ) {
		nextRule.use = nextRule.use.map( ( loader ) => {
			const postcssOptions = loader?.options?.postcssOptions;

			if ( ! postcssOptions || ! Array.isArray( postcssOptions.plugins ) ) {
				return loader;
			}

			return {
				...loader,
				options: {
					...loader.options,
					postcssOptions: {
						...postcssOptions,
						plugins: [ designTokenFallbacks, ...postcssOptions.plugins ],
					},
				},
			};
		} );
	}

	return nextRule;
} );

/**
 * Every SVG `data:` URI of a built stylesheet, written as base64.
 *
 * An SVG names its namespace, `http://www.w3.org/2000/svg`, and in a `data:`
 * URI written as text that address stands in the stylesheet as it is. The
 * stylesheet of `@wordpress/components`, which the frontend reset loads, has
 * one, and wordpress.org's review reports the package that holds it as a
 * plugin that calls a remote file. It is a name and not a request, and the
 * report still costs a round of review.
 *
 * It is done here, after the build has written the stylesheet: cssnano's SVG
 * step rewrites a URI that is percent-encoded in the source and writes the
 * address back, and only a base64 one comes out as it went in. The image is
 * the same; the stylesheet is a few bytes longer.
 */
const SVG_DATA_URI = /url\(\s*(?:"data:image\/svg\+xml([^,"]*),((?:[^"\\]|\\[\s\S])*)"|'data:image\/svg\+xml([^,']*),((?:[^'\\]|\\[\s\S])*)'|data:image\/svg\+xml([^,)\s]*),([^)\s]*))\s*\)/gi;

const svgDataUrisAsBase64 = ( css ) => css.replace( SVG_DATA_URI, ( match, ...groups ) => {
	const parameters = groups[ 0 ] ?? groups[ 2 ] ?? groups[ 4 ];
	const data = groups[ 1 ] ?? groups[ 3 ] ?? groups[ 5 ];

	if ( /;base64$/i.test( parameters ) ) {
		return match;
	}

	let svg;

	try {
		// A CSS escape first (`\"`, a line continuation), then the
		// percent-encoding the URI was written in.
		svg = decodeURIComponent( data.replace( /\\\r?\n/g, '' ).replace( /\\(.)/g, '$1' ) );
	} catch ( error ) {
		// Not a URI this can read back: left as it was.
		return match;
	}

	return `url("data:image/svg+xml;base64,${ Buffer.from( svg, 'utf8' ).toString( 'base64' ) }")`;
} );

class SvgDataUrisAsBase64Plugin {
	apply( compiler ) {
		// A development build keeps its stylesheets and their source maps.
		if ( 'production' !== compiler.options.mode ) {
			return;
		}

		const { Compilation, sources } = compiler.webpack;

		compiler.hooks.thisCompilation.tap( 'SvgDataUrisAsBase64Plugin', ( compilation ) => {
			compilation.hooks.processAssets.tap(
				// After the right-to-left copy of each stylesheet is written.
				{ name: 'SvgDataUrisAsBase64Plugin', stage: Compilation.PROCESS_ASSETS_STAGE_OPTIMIZE_INLINE },
				( assets ) => {
					for ( const name of Object.keys( assets ) ) {
						if ( ! name.endsWith( '.css' ) ) {
							continue;
						}

						const css = assets[ name ].source().toString();
						const rewritten = svgDataUrisAsBase64( css );

						if ( rewritten !== css ) {
							compilation.updateAsset( name, new sources.RawSource( rewritten ) );
						}
					}
				}
			);
		} );
	}
}

module.exports = {
	...defaults,
	mode: process.env.NODE_ENV || 'production',
	entry: {
		'bundle.default': path.resolve( process.cwd(), 'src', 'components', 'Default', 'index.js' ),
		'bundle.settings': path.resolve( process.cwd(), 'src', 'admin', 'settings', 'index.js' ),
		'bundle.deactivation': path.resolve( process.cwd(), 'src', 'admin', 'deactivation', 'index.js' ),
		'bundle.search': path.resolve( process.cwd(), 'src', 'frontend', 'search', 'index.js' ),
		'bundle.search-block-editor': path.resolve( process.cwd(), 'src', 'blocks', 'search', 'index.js' ),
		'bundle.products-block-editor': path.resolve( process.cwd(), 'src', 'blocks', 'products', 'index.js' ),
	},
	output: {
		filename: '[name].js',
		// A chunk a bundle loads when it runs (`import()`, and motion 15's
		// `layout` and `drag`, which it loads when a component first uses
		// them) is asked for by webpack, not enqueued by WordPress, so it gets
		// no `?ver=`. Named `139.js` alone, the copy a browser cached from the
		// last release would answer the new bundle. wp-scripts names it with
		// its hash, as here; this block replaced wp-scripts' own and lost it.
		chunkFilename: '[name].js?ver=[chunkhash]',
		path: path.resolve( process.cwd(), 'public' ),
		clean: true,
	},
	module: {
		...defaults.module,
		rules: withDesignTokenFallbacks( markStyleRulesSideEffectful( defaults.module?.rules ) ),
	},
	plugins: [
		...defaults.plugins.filter(
			( plugin ) => plugin.constructor.name !== 'DependencyExtractionWebpackPlugin'
		),
		new DependencyExtractionWebpackPlugin( {
			requestToExternal( request ) {
				if ( shouldBundleWordPressPackage( request ) ) {
					return false;
				}

				return undefined;
			},
		} ),
		new SvgDataUrisAsBase64Plugin(),
	],
	// webpack 5.114 tells every large entry to set `optimization.runtimeChunk`.
	// Do not: it writes the start of each bundle into a `runtime.js` of its own,
	// which WordPress is told nothing about, and the screen stays empty.
	ignoreWarnings: [
		...( defaults.ignoreWarnings || [] ),
		{ message: /optimization\.runtimeChunk/ },
	],
	externalsType: defaults.externalsType,
	externals: {
		...defaults.externals,
		react: 'React',
		'react-dom': 'ReactDOM',
	},
	resolve: {
		...defaults.resolve,
		// A package is looked for the way Node looks for it: in the
		// `node_modules` nearest to the file that asks, and then upwards. So a
		// package gets the copy of a dependency that npm installed for it.
		//
		// This used to name the top `node_modules` of the plugin as the only
		// place to look. When two packages need different releases of a third,
		// npm puts one at the top and the other under the package that needs
		// it, and from there it was never read. `motion` 14 ran on the
		// `framer-motion` 11 that `@wordpress/components` brings, and nothing
		// said so: the build passed, and every word of a page header went out
		// for one frame at the end of its fade, which that release does and
		// the one `motion` asked for does not.
		//
		// What that line was there for is kept by the restriction. Nothing
		// outside the plugin is bundled, so a package the manifest forgot
		// stops the build here, and not on the next machine, where no
		// directory above the plugin happens to hold it.
		restrictions: [ __dirname ],
		extensions: [
			...( defaults.resolve ? defaults.resolve.extensions || [ '.js', '.jsx', '.ts', '.tsx' ] : [] ),
		],
	},
};
