/**
 * Playwright end-to-end test configuration.
 *
 * Extends the `@wordpress/scripts` base config (admin auth global-setup, wp-env
 * web server, artifacts/tracing) and layers on this plugin's needs: the specs
 * live under `tests/e2e/specs`, and every spec runs on a desktop and on a phone
 * in Chrome, on a desktop in Firefox, and on a desktop and an iPhone in WebKit,
 * the engine of Safari, so the search modal is proven in both layouts and in
 * the three engines. Run with `npm run test:e2e` (wp-env must be started, or
 * Playwright's `webServer` will start it); `--project=desktop-chrome` and the
 * like run one of them. A spec tells a phone by its device (`isPhoneProject()`
 * in `tests/e2e/utils.js`), never by the project's name.
 */

const path = require( 'path' );
const { devices } = require( '@playwright/test' );

const baseConfig = require( '@wordpress/scripts/config/playwright.config' );

/*
 * Playwright merges the top-level `use` into each project at run time, but
 * `global-setup` reads `config.projects[ 0 ].use` directly - before that merge.
 * Because this config replaces `projects` wholesale, the inherited `baseURL`
 * and `storageState` never reached the setup step, which then fell back to
 * whatever `WP_BASE_URL` happened to be in the environment. Carry them onto
 * every project explicitly so the target site is always the one wp-env
 * actually started.
 */
const baseUse = baseConfig.use || {};

module.exports = {
	...baseConfig,
	// The base config's setup signs in; the plugin's own then starts the suite
	// on a site where no guided tour starts by itself (`tests/e2e/global-setup.js`).
	globalSetup: [ baseConfig.globalSetup, require.resolve( './tests/e2e/global-setup.js' ) ],
	testDir: path.join( __dirname, 'tests/e2e/specs' ),
	projects: [
		{
			name: 'desktop-chrome',
			use: {
				...baseUse,
				...devices[ 'Desktop Chrome' ],
				viewport: { width: 1280, height: 900 },
			},
		},
		{
			name: 'mobile-chrome',
			use: { ...baseUse, ...devices[ 'Pixel 5' ] },
		},
		{
			name: 'desktop-firefox',
			use: {
				...baseUse,
				...devices[ 'Desktop Firefox' ],
				viewport: { width: 1280, height: 900 },
			},
		},
		{
			name: 'desktop-webkit',
			use: {
				...baseUse,
				...devices[ 'Desktop Safari' ],
				viewport: { width: 1280, height: 900 },
			},
		},
		{
			name: 'mobile-safari',
			use: { ...baseUse, ...devices[ 'iPhone 13' ] },
		},
	],
};
