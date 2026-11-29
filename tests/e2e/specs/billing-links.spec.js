/**
 * The way out of a spent allowance, and the word on the AI credit, drawn from
 * the `billing` of the health check: an allowance that is spent or close to its
 * limit links to adding capacity where the plan sells it and to the plan's own
 * page otherwise, and an AI credit that runs short has a notice that can be
 * dismissed and comes back when it gets worse.
 *
 * The health check is answered here, as the service would, so each state can be
 * had on demand. Nothing is bought in WordPress: every link leaves for the
 * dashboard, which is not this site's.
 */

import { test, expect, setConnected } from '../utils';

const CONNECTION_URL = '/wp-admin/admin.php?page=searcio&tab=connection';
const SYNC_URL = '/wp-admin/admin.php?page=searcio&tab=sync';

// The tab waits on the settings response, then on the health check.
const LOADED = { timeout: 30000 };

const ADD_ONS = 'https://searcio.test/acme/billing?tab=add-ons';
const WALLET = 'https://searcio.test/acme/billing?tab=wallet';
const UPGRADE = 'https://searcio.test/acme/billing';

const metric = ( used, limit, flags = {} ) => ( {
	used,
	limit,
	percent: Math.round( ( used / limit ) * 100 ),
	exceeded: false,
	near_limit: false,
	...flags,
} );

const health = ( billing ) => ( {
	ok: true,
	status: 200,
	site_id: 21,
	documents: { used: 1000, limit: 1000 },
	plan: { name: 'Business', is_free: false, upgrade_url: UPGRADE },
	languages: { limit: null },
	usage: {
		searches: metric( 900, 1000, { near_limit: true } ),
		documents: metric( 1000, 1000, { exceeded: true, near_limit: true } ),
		ai_messages: metric( 500, 500, { exceeded: true, near_limit: true } ),
	},
	billing,
} );

const billing = ( extra = {} ) => ( {
	add_ons_available: true,
	add_ons_url: ADD_ONS,
	wallet_url: WALLET,
	ai_credit: 'ok',
	...extra,
} );

/** Answer the plugin's own health route, with what `answer()` gives each time. */
const mockHealth = ( page, answer ) => page.route(
	( url ) => decodeURIComponent( url.href ).includes( '/connection/test' ),
	( route ) => route.fulfill( {
		status: 200,
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify( answer() ),
	} )
);

const notice = ( page ) => page.locator( '.searcio-billing-notice' );
const row = ( page, label ) => page.locator( '.whsc-usage__row' ).filter( { hasText: label } );

test.describe( 'billing links on the Connection tab', () => {
	test.beforeAll( () => {
		setConnected( true );
	} );

	test.afterAll( () => {
		setConnected( false );
	} );

	test( 'offers to add capacity where the plan sells it, and the plan\'s page for the rest', async ( { page } ) => {
		await mockHealth( page, () => health( billing() ) );
		await page.goto( CONNECTION_URL );

		await expect( row( page, 'Searches' ) ).toBeVisible( LOADED );

		// Searches and documents are what an add-on raises.
		for ( const label of [ 'Searches', 'Indexed documents' ] ) {
			await expect( row( page, label ).getByRole( 'link', { name: 'Add capacity' } ) ).toHaveAttribute( 'href', ADD_ONS );
		}

		await expect( row( page, 'Indexed documents' ) ).toContainText( 'The account owner can add capacity to keep this working.' );

		// AI messages are not: the plan's own page is the way out.
		await expect( row( page, 'AI assistant messages' ).getByRole( 'link', { name: 'Upgrade your plan' } ) ).toHaveAttribute( 'href', UPGRADE );
	} );

	test( 'keeps the plan\'s page where the plan sells no add-on right now', async ( { page } ) => {
		await mockHealth( page, () => health( billing( { add_ons_available: false } ) ) );
		await page.goto( CONNECTION_URL );

		await expect( row( page, 'Indexed documents' ).getByRole( 'link', { name: 'Upgrade your plan' } ) ).toHaveAttribute( 'href', UPGRADE, LOADED );
		await expect( page.getByRole( 'link', { name: 'Add capacity' } ) ).toHaveCount( 0 );
	} );

	test( 'shows nothing extra for a service that sends no billing', async ( { page } ) => {
		await mockHealth( page, () => ( { ...health( undefined ), plan: { name: 'Business', is_free: false, upgrade_url: '' } } ) );
		await page.goto( CONNECTION_URL );

		await expect( row( page, 'Searches' ) ).toBeVisible( LOADED );
		await expect( page.getByRole( 'link', { name: /Add capacity|Upgrade your plan/ } ) ).toHaveCount( 0 );
		await expect( notice( page ) ).toHaveCount( 0 );
	} );
} );

test.describe( 'the AI credit notice', () => {
	test.beforeAll( () => {
		setConnected( true );
	} );

	test.afterAll( () => {
		setConnected( false );
	} );

	test( 'says a low credit, links to topping it up, and says nothing for a credit that is fine', async ( { page } ) => {
		let state = 'ok';

		await mockHealth( page, () => health( billing( { ai_credit: state } ) ) );
		await page.goto( CONNECTION_URL );
		await expect( row( page, 'Searches' ) ).toBeVisible( LOADED );
		await expect( notice( page ) ).toHaveCount( 0 );

		state = 'low';
		await page.reload();

		await expect( notice( page ) ).toContainText( 'Your AI credit is low', LOADED );
		await expect( notice( page ).getByRole( 'link', { name: 'Top up AI credit' } ) ).toHaveAttribute( 'href', WALLET );
		await expect( notice( page ) ).toContainText( 'The account owner can top it up.' );
	} );

	test( 'says what stops when the credit is used up, on the Sync tab as well', async ( { page } ) => {
		await mockHealth( page, () => health( billing( { ai_credit: 'empty' } ) ) );
		await page.goto( SYNC_URL );

		await expect( notice( page ) ).toContainText( 'Your AI credit is used up', LOADED );
		await expect( notice( page ) ).toContainText( 'AI answers stop at your plan\'s allowance until credit is added.' );
	} );

	test( 'can be dismissed, stays away on the next visit, and comes back when the credit gets worse', async ( { page } ) => {
		let state = 'low';

		await mockHealth( page, () => health( billing( { ai_credit: state } ) ) );
		await page.goto( CONNECTION_URL );

		await expect( notice( page ) ).toBeVisible( LOADED );
		await notice( page ).getByRole( 'button', { name: 'Dismiss' } ).click();
		await expect( notice( page ) ).toHaveCount( 0 );

		await page.reload();
		await expect( row( page, 'Searches' ) ).toBeVisible( LOADED );
		await expect( notice( page ) ).toHaveCount( 0 );

		state = 'empty';
		await page.reload();

		await expect( notice( page ) ).toContainText( 'Your AI credit is used up', LOADED );
	} );
} );
