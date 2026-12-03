/**
 * Guards what the build hands to WordPress.
 *
 * `@wordpress/theme` and `@wordpress/ui` opt in to WordPress's private APIs
 * under their own names when they load, and they are bundled. If the build
 * leaves `@wordpress/private-apis` to the site, the lock is the one of the
 * site's WordPress: 6.8 does not know either name, the opt-in throws while the
 * script loads, and every settings screen stays white on the oldest WordPress
 * the plugin supports, while the newest shows nothing wrong. The build bundles
 * the package, so no script may name it as a dependency to take from the site.
 *
 * It reads `public/`, which `npm run build` writes; before a build there is
 * nothing to read, and the test says so rather than passing.
 */

const fs = require( 'fs' );
const path = require( 'path' );

const PUBLIC = path.resolve( __dirname, '../../public' );
const built = fs.existsSync( PUBLIC ) && fs.readdirSync( PUBLIC ).some( ( file ) => file.endsWith( '.asset.php' ) );

( built ? describe : describe.skip )( 'built scripts', () => {
	const assets = built ? fs.readdirSync( PUBLIC ).filter( ( file ) => file.endsWith( '.asset.php' ) ) : [];

	it( 'reads the build of the plugin', () => {
		// A guard that reads nothing guards nothing.
		expect( assets.length ).toBeGreaterThan( 3 );
		expect( assets ).toContain( 'bundle.settings.asset.php' );
	} );

	it( 'takes no private-apis script from the site', () => {
		const found = assets.filter( ( file ) => fs.readFileSync( path.join( PUBLIC, file ), 'utf8' ).includes( "'wp-private-apis'" ) );

		expect( found ).toEqual( [] );
	} );
} );
