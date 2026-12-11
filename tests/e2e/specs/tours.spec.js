/**
 * The guided tours of the settings screen, which are the framework's: how to
 * connect, for a site that is not connected yet, and what to do next, on the
 * Sync tab of a site that is. Each note points at the part of the tab it is
 * about. A tour starts by itself once for each person on a site that started
 * using the plugin with tours, and the Help panel at the top of the screen
 * starts it again; the Help panel also says how the plugin is set up and offers
 * help with the setup.
 *
 * On a screen up to 782px wide WordPress hides the Help panel's sidebar, which
 * holds the link that starts a tour: there a tour is asked for with `tour=1`.
 *
 * The suite runs on a site where no tour starts by itself (`global-setup.js`):
 * the tests that need one offer the tours, and put the site back afterwards.
 *
 * The connect itself is answered here and not by Searcio, and the screen is told
 * the keys are empty until it has been: the site stays connected on its side, so
 * the Sync tab that opens afterwards has what it needs.
 */

import { test, expect, setConnected, offerTours, withdrawTours, clearIndexConfig, isPhoneProject } from '../utils';

const CONNECTION_URL = '/wp-admin/admin.php?page=searcio&tab=connection';
const SYNC_URL = '/wp-admin/admin.php?page=searcio&tab=sync';

// The tab waits on the settings response, then on what its own routes answer.
const LOADED = { timeout: 30000 };

const JSON_HEADERS = { 'Content-Type': 'application/json' };

const note = ( page ) => page.locator( '.searcio-tour__body' );
const title = ( page ) => note( page ).locator( '[id$="-title"]' );
const count = ( page ) => page.locator( '.searcio-tour__count' );
const foot = ( page, name ) => page.locator( '.searcio-tour__foot' ).getByRole( 'button', { name, exact: true } );

/** WordPress's Help panel, opened from its button at the top of the screen. */
const openHelp = async ( page ) => {
	await page.locator( '#contextual-help-link' ).click();
	await expect( page.locator( '#contextual-help-wrap' ) ).toBeVisible();
};

const tourLink = ( page ) => page.getByRole( 'link', { name: 'Show me around this tab' } );

/**
 * Ask for the tour of the tab in front again: from the Help panel, or with the
 * address on a phone, where WordPress hides the sidebar the link is in.
 */
const askForTour = async ( page, testInfo, url ) => {
	if ( isPhoneProject( testInfo ) ) {
		await page.goto( `${ url }&tour=1` );

		return;
	}

	await openHelp( page );
	await tourLink( page ).click();
	await expect( page.locator( '#contextual-help-wrap' ) ).toBeHidden();
};

const NARROW = 'WordPress hides the Help panel\'s sidebar, and the link that starts a tour in it, on a screen up to 782px wide.';

/** The legal links are a real round trip to Searcio otherwise. */
const quietLegal = ( page ) => page.route(
	( url ) => decodeURIComponent( url.href ).includes( '/connection/legal' ),
	( route ) => route.fulfill( { status: 200, headers: JSON_HEADERS, body: '{}' } )
);

/**
 * The Search Config tab draws nothing, its intro included, until Searcio has
 * answered the three things it asks: its configuration, the catalogue of what is
 * indexed and the status of the connection. The test site's keys are not
 * Searcio's, so each is answered here.
 */
const answerSearchConfig = async ( page ) => {
	const answer = ( part, body ) => page.route(
		( url ) => decodeURIComponent( url.href ).includes( part ),
		( route ) => route.fulfill( { status: 200, headers: JSON_HEADERS, body: JSON.stringify( body ) } )
	);

	await answer( '/searcio/v1/search-config', {
		searchable_fields: [ { field: 'title', weight: 5 } ],
		type_boosts: [],
		facet_fields: [],
		suggest_fields: [ 'title' ],
		synonyms: [],
		languages: [],
		merchandising: [],
		redirects: [],
		features: {},
	} );
	await answer( '/searcio/v1/connection/test', { ok: true, status: 200, site_id: 1, documents: { used: 0, limit: 1000 }, usage: {}, plan: { name: 'Free', is_free: true, upgrade_url: '' } } );
	await answer( '/searcio/v1/indexing/config', {
		post_types: [ { slug: 'post', label: 'Posts', is_product: false, taxonomies: [], config: { enabled: true, type: 'post', fields: [] } } ],
		sources: [],
		woo: { active: false, attributes: [] },
		languages: { active: false, available: [] },
		indexed_fields: [ 'title', 'content', 'type', 'url' ],
		config_version: 1,
	} );
};

/** Walk a tour to its end, answering what each note says. */
const walk = async ( page, expected ) => {
	for ( const [ index, expectedTitle ] of expected.entries() ) {
		await expect( title( page ) ).toHaveText( expectedTitle, LOADED );
		await expect( count( page ) ).toHaveText( `${ index + 1 } of ${ expected.length }` );

		await foot( page, index < expected.length - 1 ? 'Next' : 'Done' ).click();
	}

	await expect( note( page ) ).toHaveCount( 0 );
};

const CONNECTION_TOUR = [
	'The email this site connects with',
	'Not the right email?',
	'Accept the terms',
	'Connect with one click',
	'Already have an account for this site?',
	'Rather not set it up yourself?',
];

test.describe( 'the tour of connecting', () => {
	test.beforeAll( () => {
		setConnected( false );
	} );

	test.beforeEach( () => {
		offerTours();
	} );

	test.afterAll( () => {
		withdrawTours();
	} );

	test( 'starts by itself on a site that is not connected, walks every part of the tab, and ends with help with the setup', async ( { page } ) => {
		await quietLegal( page );
		await page.goto( CONNECTION_URL );

		await walk( page, CONNECTION_TOUR );
	} );

	/** People did not see the way out of a wrong email address. */
	test( 'points at the link that changes the email', async ( { page } ) => {
		await quietLegal( page );
		await page.goto( CONNECTION_URL );

		await expect( title( page ) ).toHaveText( 'The email this site connects with', LOADED );
		await foot( page, 'Next' ).click();

		await expect( title( page ) ).toHaveText( 'Not the right email?' );
		await expect( page.getByRole( 'button', { name: 'Not this email?' } ) ).toHaveClass( /searcio-tour-target/ );
		await expect( note( page ).getByRole( 'link', { name: /Read more in the documentation/ } ) )
			.toHaveAttribute( 'href', /^https:\/\/searcio\.com\/en\/docs\/wordpress\/installation$/ );
	} );

	test( 'is shown once, and the Help panel brings it back', async ( { page }, testInfo ) => {
		await quietLegal( page );
		await page.goto( CONNECTION_URL );

		await expect( title( page ) ).toHaveText( 'The email this site connects with', LOADED );

		// What was seen is noted on the server, and the page that loads next is told it:
		// a reload that does not wait for the note is a race the test would lose on a slow server.
		const noted = page.waitForResponse( ( response ) => decodeURIComponent( response.url() ).includes( '/framework-tours/v1/seen' ) );

		await foot( page, 'Skip the tour' ).click();
		await expect( note( page ) ).toHaveCount( 0 );
		await noted;

		await page.reload();
		await expect( page.getByRole( 'button', { name: 'Connect to Searcio' } ) ).toBeVisible( LOADED );
		await page.waitForTimeout( 1500 );

		await expect( note( page ) ).toHaveCount( 0 );

		await askForTour( page, testInfo, CONNECTION_URL );

		await expect( title( page ) ).toHaveText( 'The email this site connects with', LOADED );
	} );

	test( 'does not start by itself on a site that ran the plugin before tours, and is there when it is asked for', async ( { page }, testInfo ) => {
		withdrawTours();
		await quietLegal( page );
		await page.goto( CONNECTION_URL );

		await expect( page.getByRole( 'button', { name: 'Connect to Searcio' } ) ).toBeVisible( LOADED );
		await page.waitForTimeout( 1500 );
		await expect( note( page ) ).toHaveCount( 0 );

		await askForTour( page, testInfo, CONNECTION_URL );

		await expect( title( page ) ).toHaveText( 'The email this site connects with', LOADED );
	} );

	test( 'does not start on a site that is connected, whose Connection tab has no tour to offer', async ( { page } ) => {
		setConnected( true );
		await quietLegal( page );
		await page.goto( CONNECTION_URL );

		await expect( page.getByRole( 'button', { name: 'Disconnect' } ) ).toBeVisible( LOADED );
		await page.waitForTimeout( 1500 );

		await expect( note( page ) ).toHaveCount( 0 );

		await openHelp( page );
		await expect( tourLink( page ) ).toBeHidden();

		setConnected( false );
	} );
} );

test.describe( 'the tour of the first sync', () => {
	test.beforeAll( () => {
		setConnected( true );
	} );

	// The starter has stored a mapping by now, and the site is shared with every other spec.
	test.afterAll( () => {
		clearIndexConfig();
		withdrawTours();
	} );

	test.beforeEach( async ( { requestUtils } ) => {
		offerTours();

		// A site that has chosen nothing, and then what a connection gives it.
		await requestUtils.rest( { path: '/searcio/v1/indexing/config', method: 'POST', data: { config: {} } } );
		await requestUtils.rest( { path: '/searcio/v1/indexing/starter', method: 'POST' } );
	} );

	test( 'is asked for with the address, and walks the parts of the tab', async ( { page } ) => {
		await page.goto( `${ SYNC_URL }&tour=1` );

		await walk( page, [
			'What will be sent',
			'Send your content to Searcio',
			'Then put the search on your site',
		] );
	} );

	test( 'says what will be sent, with how many items there are of each', async ( { page } ) => {
		await page.goto( SYNC_URL );

		await expect( page.locator( '.whsc-sync-content' ) ).toContainText( /Content that will be sent: .*Posts \(\d+\)/, LOADED );
		await expect( page.locator( '.whsc-sync-content' ).getByRole( 'link', { name: 'Change what is sent' } ) ).toHaveAttribute( 'href', /tab=indexing/ );
	} );

	test( 'ends on the Placement tab, which is what comes after a sync', async ( { page } ) => {
		await page.goto( `${ SYNC_URL }&tour=1` );

		await expect( title( page ) ).toHaveText( 'What will be sent', LOADED );
		await foot( page, 'Next' ).click();
		await foot( page, 'Next' ).click();

		await expect( title( page ) ).toHaveText( 'Then put the search on your site' );
		await expect( page.getByRole( 'tab', { name: 'Placement' } ) ).toHaveClass( /searcio-tour-target/ );
	} );

	/** The button that starts a sync is what a note points at, and it opens a dialog. */
	test( 'stands aside while the dialog of the button it points at is open, and comes back after it', async ( { page } ) => {
		await page.goto( `${ SYNC_URL }&tour=1` );

		await expect( title( page ) ).toHaveText( 'What will be sent', LOADED );
		await foot( page, 'Next' ).click();
		await expect( title( page ) ).toHaveText( 'Send your content to Searcio' );

		await page.locator( '[data-tour="sync-start"]' ).getByRole( 'button', { name: 'Start sync' } ).click();

		await expect( page.getByRole( 'dialog' ) ).toBeVisible();
		await expect( note( page ) ).toHaveCount( 0 );

		await page.getByRole( 'button', { name: 'Not now' } ).click();

		await expect( title( page ) ).toHaveText( 'Send your content to Searcio' );
	} );

	/** A tab without a tour hides the link, and the tab chosen next brings it back. */
	test( 'offers under Help the tour of the tab in front only', async ( { page }, testInfo ) => {
		test.skip( isPhoneProject( testInfo ), NARROW );
		withdrawTours();
		await page.goto( SYNC_URL );
		await expect( page.locator( '[data-tour="sync-start"]' ) ).toBeVisible( LOADED );

		await openHelp( page );
		await expect( tourLink( page ) ).toBeVisible();
		await page.locator( '#contextual-help-link' ).click();

		await page.getByRole( 'tab', { name: 'Indexing' } ).click();
		await openHelp( page );
		await expect( tourLink( page ) ).toBeHidden();
		await page.locator( '#contextual-help-link' ).click();

		await page.getByRole( 'tab', { name: 'Sync' } ).click();
		await openHelp( page );
		await tourLink( page ).click();

		await expect( title( page ) ).toHaveText( 'What will be sent', LOADED );
	} );
} );

test.describe( 'right after a site has been connected', () => {
	test.beforeAll( () => {
		// The site is connected on its side: the screen is told it is not, until the connect has been answered.
		setConnected( true );
	} );

	// The connect switched on posts and products, which is a mapping the site did not have.
	test.afterAll( () => {
		clearIndexConfig();
		withdrawTours();
	} );

	test( 'switches on the posts, opens the Sync tab and starts its tour', async ( { page, requestUtils } ) => {
		offerTours();
		await requestUtils.rest( { path: '/searcio/v1/indexing/config', method: 'POST', data: { config: {} } } );

		let connected = false;

		await quietLegal( page );
		await page.route(
			( url ) => decodeURIComponent( url.href ).includes( '/searcio/v1/connection/connect' ),
			( route ) => {
				connected = true;

				return route.fulfill( {
					status: 200,
					headers: JSON_HEADERS,
					body: JSON.stringify( {
						flow: 'connected',
						ok: true,
						status: 200,
						site_id: 1,
						documents: { used: 0, limit: 1000 },
						plan: { name: 'Free', is_free: true, upgrade_url: '' },
						usage: {},
					} ),
				} );
			}
		);
		await page.route(
			( url ) => decodeURIComponent( url.href ).includes( '/searcio/v1/settings' ),
			async ( route ) => {
				if ( 'GET' !== route.request().method() ) {
					return route.fallback();
				}

				const response = await route.fetch();
				const body = await response.json();

				if ( ! connected ) {
					body.settings.write_key = '';
					body.settings.write_secret = '';
				}

				return route.fulfill( { response, body: JSON.stringify( body ) } );
			}
		);

		await page.goto( CONNECTION_URL );

		// The tour of how to connect starts by itself: it is put away to connect.
		await expect( title( page ) ).toHaveText( 'The email this site connects with', LOADED );
		await foot( page, 'Skip the tour' ).click();

		await page.getByRole( 'checkbox', { name: /Terms of Service/ } ).check();
		await page.getByRole( 'button', { name: 'Connect to Searcio' } ).click();

		// What the site was given to send, and the tab where it is sent.
		await expect( page ).toHaveURL( /tab=sync/, LOADED );
		await expect( title( page ) ).toHaveText( 'What will be sent', LOADED );
		await expect( page.locator( '.whsc-sync-content' ) ).toContainText( /Posts \(\d+\)/ );

		const summary = await requestUtils.rest( { path: '/searcio/v1/indexing/summary' } );

		expect( summary.types.map( ( type ) => type.slug ) ).toContain( 'post' );
	} );
} );

test.describe( 'the Help panel', () => {
	test.beforeAll( () => {
		setConnected( true );
	} );

	test( 'says how the plugin is set up, and offers help with the setup', async ( { page }, testInfo ) => {
		await page.goto( SYNC_URL );
		await expect( page.locator( '[data-tour="sync-start"]' ) ).toBeVisible( LOADED );

		await openHelp( page );

		const panel = page.locator( '#contextual-help-wrap' );

		await expect( panel.getByRole( 'link', { name: 'Getting started' } ) ).toBeVisible();
		await expect( panel.getByRole( 'link', { name: 'The search finds nothing' } ) ).toBeVisible();

		// The sidebar, where WordPress shows it.
		if ( ! isPhoneProject( testInfo ) ) {
			await expect( panel.getByRole( 'link', { name: 'Documentation' } ) ).toHaveAttribute( 'href', 'https://searcio.com/en/docs/wordpress/introduction' );
			await expect( panel.getByRole( 'link', { name: 'Contact' } ) ).toHaveAttribute( 'href', 'https://searcio.com/en/contact' );
		}

		await panel.getByRole( 'link', { name: 'Help with the setup' } ).click();

		await expect( panel ).toContainText( 'On every paid plan, we install and set it up on your site for you, free of charge.' );
		await expect( panel.getByRole( 'link', { name: 'Ask us to set it up' } ) ).toHaveAttribute( 'href', 'https://searcio.com/en/contact' );
		await expect( panel.getByRole( 'link', { name: 'See the plans' } ) ).toHaveAttribute( 'href', 'https://searcio.com/en/plans-pricing' );
	} );
} );

test.describe( 'the documentation', () => {
	test.beforeAll( () => {
		setConnected( true );
	} );

	/** Every tab says where its page is, where the help is when the question is. */
	for ( const [ tab, page ] of [
		[ 'sync', 'sync' ],
		[ 'indexing', 'indexing' ],
		[ 'search-config', 'search-config' ],
		[ 'quizzes', 'product-finder' ],
		[ 'placement', 'placement' ],
		[ 'connection', 'connection' ],
	] ) {
		test( `links the ${ tab } tab to its page`, async ( { page: screen } ) => {
			if ( 'search-config' === tab ) {
				await answerSearchConfig( screen );
			}

			await screen.goto( `/wp-admin/admin.php?page=searcio&tab=${ tab }` );

			await expect( screen.getByRole( 'link', { name: /Read about this tab in the documentation/ } ) )
				.toHaveAttribute( 'href', `https://searcio.com/en/docs/wordpress/${ page }`, LOADED );
		} );
	}

	/** A header with room for it shows the entry as a button, and one with the statistics and the upgrade beside it keeps it in the menu. */
	test( 'has a link to the front page of the documentation in the header', async ( { page } ) => {
		await page.goto( SYNC_URL );

		await expect( page.getByRole( 'link', { name: /Read about this tab in the documentation/ } ) ).toBeVisible( LOADED );

		const more = page.getByRole( 'button', { name: 'More actions' } );

		if ( await more.count() ) {
			await more.click();
		}

		await expect(
			page.getByRole( 'button', { name: 'Documentation' } ).or( page.getByRole( 'menuitem', { name: 'Documentation' } ) )
		).toBeVisible();
	} );
} );
