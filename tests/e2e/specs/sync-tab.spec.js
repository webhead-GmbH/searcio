/**
 * The Sync tab while a run is active. Runs authenticated as admin (the default
 * storage state) and mocks the plugin's own `/sync/status`, so the two states
 * of a run that somebody has to understand at a glance are on screen without
 * a sync being started: a run that is waiting to send a batch again, and a
 * run that is paused.
 *
 * What the engine does in those states is the integration suite's to prove
 * (`Sync_Retry_Test`); this pins what the tab says about them.
 */

import { test, expect, setConnected, touchingInShell } from '../utils';

const SETTINGS_URL = '/wp-admin/admin.php?page=searcio&tab=sync';

// A notice is also read out, through a live region that holds the same words
// outside the screen. What is asserted is what is drawn on it.
const RUN_CARD = '#searcio-root .whsc-sync-run';

// A site that is not connected has no Sync tab to show, only the way to connect.
test.beforeAll( () => {
	setConnected( true );
} );

test.afterAll( () => {
	setConnected( false );
} );

const RUN = {
	id: 41,
	status: 'running',
	trigger: 'scheduled',
	triggered_by: null,
	force: false,
	phase: 'product',
	cursor: { phase: 'index', type_index: 0, last_id: 400, retries: 0 },
	total_estimated: 1200,
	processed: 400,
	pushed: 380,
	skipped: 20,
	language_skipped: 0,
	deleted: 0,
	failed_count: 0,
	started_at: '2026-10-06T03:00:00+00:00',
	finished_at: null,
	last_error: null,
	created_at: '2026-10-06T03:00:00+00:00',
	updated_at: '2026-10-06T03:02:00+00:00',
};

/**
 * @param {import('@playwright/test').Page} page
 * @param {Object}                          run  What differs from {@see RUN}.
 * @param {?Object}                         stalled The status's `stalled`, set when its worker is overdue.
 */
async function mockActiveRun( page, run, stalled = null ) {
	await page.route(
		( url ) => decodeURIComponent( url.href ).includes( '/searcio/v1/sync/status' ),
		( route ) =>
			route.fulfill( {
				status: 200,
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify( { configured: true, indexable: [ 'product' ], active: { ...RUN, ...run }, stalled } ),
			} )
	);
}

/**
 * The history table's rows, in place of whatever runs the test site has kept.
 *
 * @param {import('@playwright/test').Page} page
 * @param {Object[]}                        items
 */
async function mockHistory( page, items ) {
	await page.route(
		( url ) => decodeURIComponent( url.href ).includes( '/searcio/v1/sync/history' ),
		( route ) =>
			route.fulfill( {
				status: 200,
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify( { items, total: items.length } ),
			} )
	);
}

/**
 * The notice that carries the given words. Its intent is only in its class,
 * which the component writes as `…__is-<intent>`.
 *
 * @param {import('@playwright/test').Locator} run
 * @param {string|RegExp}                      words
 */
function notice( run, words ) {
	return run.locator( '[class*="__notice"]' ).filter( { hasText: words } );
}

test.describe( 'Sync tab', () => {
	test( 'says when a run that could not write tries again, and leaves it running', async ( { page } ) => {
		const waiting = 'Could not reach Searcio. The sync tries again in 2 mins.';

		await mockActiveRun( page, {
			cursor: { ...RUN.cursor, retries: 2 },
			last_error: waiting,
		} );
		await page.goto( SETTINGS_URL );

		const run = page.locator( RUN_CARD );

		await expect( run.getByText( 'Running', { exact: true } ) ).toBeVisible();
		await expect( notice( run, waiting ) ).toBeVisible();

		// The run is not broken, it is waiting: a warning, not an error.
		await expect( notice( run, waiting ) ).toHaveClass( /is-warning/ );

		// It goes on by itself: there is nothing to resume, and it can still be
		// paused or cancelled.
		await expect( run.getByRole( 'button', { name: 'Resume' } ) ).toHaveCount( 0 );
		await expect( run.getByRole( 'button', { name: 'Pause' } ) ).toBeVisible();
		await expect( run.getByRole( 'button', { name: 'Cancel' } ) ).toBeVisible();
		await expect( run.getByText( /While a sync is paused/ ) ).toHaveCount( 0 );

		expect( await touchingInShell( page ) ).toEqual( [] );
	} );

	/**
	 * A scheduled run stood at "0 of 539" for twenty minutes on a site whose
	 * WP-Cron had no visitor to start it, and the screen said nothing. Ten
	 * minutes without a step, with the worker overdue, it says so and offers
	 * the step.
	 */
	test( 'says when a sync has stood still because WP-Cron does not run it, and runs the next step', async ( { page } ) => {
		let nudged = 0;

		await mockActiveRun( page, { processed: 0, pushed: 0, skipped: 0 }, { seconds: 1260, cron_disabled: false } );
		await page.route(
			( url ) => decodeURIComponent( url.href ).includes( '/searcio/v1/sync/nudge' ),
			( route ) => {
				nudged++;

				return route.fulfill( { status: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify( { ok: true, run: RUN } ) } );
			}
		);
		await page.goto( SETTINGS_URL );

		const run = page.locator( RUN_CARD );
		const stalled = notice( run, /This sync has not moved for 21 minutes/ );

		await expect( stalled ).toBeVisible();
		await expect( stalled ).toHaveClass( /is-warning/ );
		await expect( stalled ).toContainText( 'wp cron event run --due-now' );

		await run.getByRole( 'button', { name: 'Run the next step now' } ).click();
		await expect.poll( () => nudged ).toBe( 1 );

		expect( await touchingInShell( page ) ).toEqual( [] );
	} );

	test( 'says nothing of WP-Cron for a run that moves', async ( { page } ) => {
		await mockActiveRun( page, {} );
		await page.goto( SETTINGS_URL );

		const run = page.locator( RUN_CARD );

		await expect( run.getByText( 'Running', { exact: true } ) ).toBeVisible();
		await expect( run.getByText( /has not moved/ ) ).toHaveCount( 0 );
		await expect( run.getByRole( 'button', { name: 'Run the next step now' } ) ).toHaveCount( 0 );
	} );

	test( 'says what a pause costs and when it ends', async ( { page } ) => {
		await mockActiveRun( page, { status: 'paused' } );
		await page.goto( SETTINGS_URL );

		const run = page.locator( RUN_CARD );
		const hint = notice( run, /changes in your shop are not sent to Searcio/ );

		await expect( run.getByText( 'Paused', { exact: true } ) ).toBeVisible();
		await expect( hint ).toBeVisible();
		await expect( hint ).toContainText( 'The next scheduled sync continues it' );
		await expect( hint ).toHaveClass( /is-info/ );
		await expect( run.getByRole( 'button', { name: 'Resume' } ) ).toBeVisible();
		await expect( run.getByRole( 'button', { name: 'Pause' } ) ).toHaveCount( 0 );

		expect( await touchingInShell( page ) ).toEqual( [] );
	} );

	test( 'keeps the error of a run that is not trying again an error', async ( { page } ) => {
		const failed = 'Could not remove product-12 from the index (HTTP 500).';

		await mockActiveRun( page, { status: 'paused', last_error: failed } );
		await page.goto( SETTINGS_URL );

		const run = page.locator( RUN_CARD );

		await expect( notice( run, failed ) ).toBeVisible();
		await expect( notice( run, failed ) ).toHaveClass( /is-error/ );
		await expect( notice( run, /The next scheduled sync continues it/ ) ).toBeVisible();

		expect( await touchingInShell( page ) ).toEqual( [] );
	} );

	/**
	 * wp-admin is written in the language of the user's profile, whatever the
	 * browser is set to. A Persian browser used to write the counts in Persian
	 * digits and the date in the Persian calendar, inside English sentences.
	 * The suite itself runs in `en-US`, the one browser that cannot show this.
	 */
	/**
	 * DataViews names each row's selection checkbox with the title field's
	 * value, and the checkbox calls `trim()` on that name. A run's id is a
	 * number, so a kept run broke the tab with "a?.trim is not a function"
	 * until the field returned a string.
	 */
	test( 'draws a kept run with a named checkbox, and no script error', async ( { page } ) => {
		const errors = [];

		page.on( 'pageerror', ( error ) => errors.push( error.message ) );

		await mockActiveRun( page, {} );
		await mockHistory( page, [
			{ ...RUN, id: 40, status: 'completed', processed: 1200, pushed: 1180, finished_at: '2026-10-05T12:30:00+00:00' },
		] );
		await page.goto( SETTINGS_URL );

		const row = page.locator( '.whsc-sync-history tr' ).filter( { hasText: '#40' } );

		await expect( row ).toBeVisible();
		await expect( row.getByRole( 'checkbox', { name: '#40' } ) ).toBeVisible();
		expect( errors ).toEqual( [] );
	} );

	test.describe( 'in a browser set to another language than the screen', () => {
		test.use( { locale: 'fa-IR' } );

		test( 'writes its numbers and dates in the language of the screen', async ( { page } ) => {
			await mockActiveRun( page, { pushed: 12480 } );
			await mockHistory( page, [
				{
					...RUN,
					id: 40,
					status: 'completed',
					processed: 12500,
					pushed: 12480,
					deleted: 1020,
					created_at: '2026-10-05T12:00:00+00:00',
				},
			] );
			await page.goto( SETTINGS_URL );

			const run = page.locator( RUN_CARD );

			await expect( run.getByText( '400 of ~1,200 processed (33%)' ) ).toBeVisible();
			await expect( run.locator( '.whsc-counter' ).filter( { hasText: 'Pushed' } ) ).toContainText( '12,480' );

			const row = page.locator( '.whsc-sync-history tr' ).filter( { hasText: '#40' } );

			await expect( row ).toContainText( '12,500' );
			await expect( row ).toContainText( '1,020' );
			// Noon in UTC is the same day in whatever time zone the site is set to.
			await expect( row ).toContainText( /October 5, 2026 \d{1,2}:\d{2} [ap]m/ );
		} );
	} );
} );

/**
 * Connecting and syncing changes nothing a visitor sees, so the tab offers to
 * switch the search on once there is something to find. The status, the health
 * and the placement are answered here: nothing is sent to Searcio, and nothing
 * on the test site is switched on.
 */
test.describe( 'offering to show the search', () => {
	const json = ( body ) => ( { status: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify( body ) } );
	const OFF = { takeover: false, openers: false, selectors: [], shortcut: false, floating: { enabled: false, position: 'right' } };

	/**
	 * @param {import('@playwright/test').Page} page
	 * @param {Object}                          placement What the site has switched on.
	 * @param {number}                          indexed   How many documents Searcio holds.
	 * @return {Object[]} What was saved.
	 */
	const answer = async ( page, placement, indexed ) => {
		const saved = [];
		const on = ( part, handler ) => page.route( ( url ) => decodeURIComponent( url.href ).includes( part ), handler );

		await on( '/searcio/v1/sync/status', ( route ) => route.fulfill( json( { configured: true, indexable: [ 'post' ], active: null } ) ) );
		await on( '/searcio/v1/connection/test', ( route ) => route.fulfill( json( { ok: true, status: 200, documents: { indexed }, usage: {}, plan: {} } ) ) );
		await on( '/searcio/v1/placement', ( route ) => {
			if ( 'GET' === route.request().method() ) {
				return route.fulfill( json( { placement } ) );
			}

			saved.push( route.request().postDataJSON() );

			return route.fulfill( json( { saved: true, placement } ) );
		} );

		return saved;
	};

	const card = ( page ) => page.locator( '.searcio-show-search' );

	// The offer is made to the browser that connected the site.
	const connectedHere = async ( page ) => {
		await page.goto( SETTINGS_URL );
		await page.evaluate( () => window.localStorage.setItem( `searcio-show-search:${ window.searcioData.site.homeUrl }`, '1' ) );
		await page.reload();
	};

	test( 'switches it on in one press, keeping what else was chosen', async ( { page } ) => {
		const saved = await answer( page, OFF, 12 );

		await connectedHere( page );
		await card( page ).getByRole( 'button', { name: 'Turn on the search' } ).click();

		await expect( card( page ) ).toContainText( 'The search is on your site now' );
		// One primary button on the screen, the next step's.
		await expect( page.locator( '.whsc-sync-start .is-primary' ) ).toHaveCount( 0 );
		await expect( card( page ).getByRole( 'link', { name: 'View your site' } ) ).toBeVisible();
		// On every screen, not on phones alone: a theme without a search box would
		// otherwise leave a desktop visitor with nothing new.
		expect( saved ).toEqual( [ { placement: { ...OFF, takeover: true, floating: { enabled: true, position: 'right', devices: 'all' } } } ] );
		expect( await touchingInShell( page ) ).toEqual( [] );
	} );

	test( 'waits for something to find, and says nothing on a site that shows it already', async ( { page } ) => {
		await answer( page, OFF, 0 );
		await connectedHere( page );

		await expect( page.getByRole( 'button', { name: 'Start sync' } ) ).toBeVisible( { timeout: 30000 } );
		await page.waitForTimeout( 1000 );
		await expect( card( page ) ).toHaveCount( 0 );

		await page.unrouteAll();
		await answer( page, { ...OFF, takeover: true }, 12 );
		await page.reload();

		await expect( page.getByRole( 'button', { name: 'Start sync' } ) ).toBeVisible( { timeout: 30000 } );
		await page.waitForTimeout( 1000 );
		await expect( card( page ) ).toHaveCount( 0 );
	} );

	test( 'says nothing on a site that was connected before', async ( { page } ) => {
		await answer( page, OFF, 12 );
		await page.goto( SETTINGS_URL );

		await expect( page.getByRole( 'button', { name: 'Start sync' } ) ).toBeVisible( { timeout: 30000 } );
		await page.waitForTimeout( 1000 );
		await expect( card( page ) ).toHaveCount( 0 );
	} );
} );
