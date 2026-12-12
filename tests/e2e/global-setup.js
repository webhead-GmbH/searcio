/**
 * Runs once before the suite, after the base config's own setup has signed in.
 *
 * The tests site is switched on for the first time by wp-env, so the framework
 * takes it for one that started using the plugin with tours and starts each
 * tour of the settings screen by itself, over whatever a spec came to test.
 * The suite starts on a site that ran the plugin before, where a tour starts
 * only when it is asked for; `tours.spec.js` offers them for its own tests and
 * withdraws them again. See `seed-tours.php`.
 */
const { execSync } = require( 'child_process' );

module.exports = async () => {
	const port = new URL( process.env.WP_BASE_URL || 'http://localhost:8889' ).port;
	const container = '8888' === port ? 'cli' : 'tests-cli';

	execSync( `npx wp-env run ${ container } wp eval-file wp-content/plugins/searcio/tests/e2e/seed-tours.php withdraw`, {
		stdio: [ 'ignore', 'pipe', 'pipe' ],
	} );
};
