/**
 * The settings screen as a page: the shell it is drawn by, the tab strip under
 * its header, and the space between everything a tab stacks.
 *
 * None of it can be read off the source. A frame that stops growing at some
 * maximum looks right on every screen narrower than that, two elements written
 * one after the other in a card touch without a word, and a heading level is
 * only wrong next to the one above it.
 *
 * Needs a build: run `npm run build` before the suite.
 */

import { test, expect, setConnected, touchingInShell, isPhoneProject } from '../utils';
import { expectSoundLayout } from '../layout';

const SETTINGS_URL = '/wp-admin/admin.php?page=searcio';

// A notice is also read out, through a live region that holds the same words
// outside the screen. What is asserted is what is drawn on it.
const SCREEN = '#searcio-root';

// A tab waits on the settings response, then on its own.
const LOADED = { timeout: 30000 };

/**
 * A tab, and something that is only on screen once it has drawn what it loads.
 */
const TABS = [
	{ tab: 'sync', ready: ( page ) => page.getByRole( 'button', { name: 'Connect this site' } ) },
	{ tab: 'indexing', ready: ( page ) => page.getByRole( 'button', { name: 'Save indexing configuration' } ) },
	{ tab: 'connection', ready: ( page ) => page.getByRole( 'button', { name: 'Connect to Searcio' } ) },
	{ tab: 'general', ready: ( page ) => page.getByRole( 'button', { name: 'Save Settings' } ) },
];

/**
 * The Search Config tab and the Product finder draw nothing until Searcio has
 * answered, and the test site's keys are not Searcio's: each route is answered
 * here so that their sections are on the screen to be measured.
 */
const answerSearcio = async ( page ) => {
	const answer = ( part, body ) => page.route(
		( url ) => decodeURIComponent( url.href ).includes( part ),
		( route ) => route.fulfill( { status: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify( body ) } )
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
	await answer( '/searcio/v1/quizzes', { items: [], total: 0 } );
};

test.describe( 'Settings screen', () => {
	test.beforeAll( () => {
		// The connect moment is the state of the Connection tab measured here.
		setConnected( false );
	} );

	/**
	 * Every admin screen of the plugin is drawn by `src/components/AdminPage.js`.
	 * Copy this test for each page that is added: two screens that both pass it
	 * start at the same place and are the same width.
	 *
	 * The width is one no laptop has, on purpose.
	 */
	test( 'is drawn by the page shell and fills the frame it is given', async ( { page } ) => {
		await page.setViewportSize( { width: 2400, height: 1200 } );
		await page.goto( SETTINGS_URL );

		const shell = page.locator( '.searcio-admin-page' );

		await expect( shell ).toBeVisible( LOADED );

		const measured = await shell.evaluate( ( element ) => {
			const frame = element.closest( '.wrap' ).getBoundingClientRect();
			const surface = element.querySelector( '.searcio-admin-page__surface' ).getBoundingClientRect();
			const style = window.getComputedStyle( element );

			return {
				frameStart: frame.x,
				frameWidth: frame.width,
				surfaceStart: surface.x,
				surfaceWidth: surface.width,
				insetStart: parseFloat( style.paddingLeft ),
				insetEnd: parseFloat( style.paddingRight ),
			};
		} );

		expect( measured.insetStart ).toBeGreaterThan( 0 );
		expect( measured.insetEnd ).toBe( measured.insetStart );
		expect( Math.abs( measured.surfaceStart - ( measured.frameStart + measured.insetStart ) ) ).toBeLessThanOrEqual( 1 );
		expect( Math.abs( measured.surfaceWidth - ( measured.frameWidth - 2 * measured.insetStart ) ) ).toBeLessThanOrEqual( 1 );
	} );

	/**
	 * The framework's layout rules (`references/composition.md` of the design
	 * system skill), on every tab and section: no side of a panel left empty, no
	 * card around the only region of a panel, two columns that end close
	 * together, no short value in a field as wide as a line.
	 *
	 * A test per width: the screen opens some twenty panels, and all the widths
	 * in one test took longer than a test is given in WebKit.
	 */
	const checkLayout = async ( page, admin ) => {
		await answerSearcio( page );
		await admin.visitAdminPage( 'admin.php', 'page=searcio' );
		await expect( page.locator( '.searcio-admin-page__content' ) ).toBeVisible( LOADED );
		await expectSoundLayout( page, { eachTab: true } );
	};

	// A connected site has every tab's sections to measure: one that is not
	// connected has a single sentence on three of them, which the gap tests
	// below see.
	test.describe( 'on a connected site', () => {
		test.beforeAll( () => {
			setConnected( true );
		} );

		test.afterAll( () => {
			setConnected( false );
		} );

		for ( const width of [ 1280, 1920, 2560 ] ) {
			test( `follows the layout rules on every tab at ${ width }px`, async ( { page, admin }, testInfo ) => {
				test.skip( isPhoneProject( testInfo ), 'A phone keeps its own width, which the test below measures.' );
				await page.setViewportSize( { width, height: 1000 } );
				await checkLayout( page, admin );
			} );
		}

		test( 'follows the layout rules on every tab on a phone', async ( { page, admin }, testInfo ) => {
			test.skip( ! isPhoneProject( testInfo ), 'The widths of a desktop are measured above.' );
			await checkLayout( page, admin );
		} );
	} );

	/**
	 * The words of the header fade in one after the other, and each was gone
	 * for one frame after it had arrived. The animation library ends a fade by
	 * taking the animation away and writing its last value as a style. The
	 * release `@wordpress/components` brings takes it away first and writes a
	 * frame later, and the frame between the two is painted with the style the
	 * word started from. `motion` asks for a release that writes first, and the
	 * bundle did not hold it while `webpack.config.js` read the top of
	 * `node_modules` only.
	 *
	 * Read in the first task after an animation says it has finished, through a
	 * `MessageChannel`. A probe that waits for the next frame gives the library
	 * that frame to write in, and measures a header that never flickered.
	 *
	 * The suite asks for reduced motion, which is a header that does not
	 * animate, so this test asks for the animations back.
	 */
	test( 'keeps what comes into the header once it is there', async ( { page } ) => {
		await page.emulateMedia( { reducedMotion: 'no-preference' } );
		await page.addInitScript( () => {
			const seen = [];
			const animate = Element.prototype.animate;
			const afterwards = new MessageChannel();

			window.__headerEntrances = seen;

			afterwards.port1.onmessage = ( event ) => {
				const entrance = seen[ event.data ];
				const style = getComputedStyle( entrance.element );

				entrance.afterwards = { opacity: style.opacity, transform: style.transform };
			};

			Element.prototype.animate = function ( ...given ) {
				const animation = animate.apply( this, given );

				if ( this.closest( '.searcio-admin-page__header' ) ) {
					const entrance = { element: this, afterwards: null };
					const index = seen.push( entrance ) - 1;

					animation.addEventListener( 'finish', () => afterwards.port2.postMessage( index ) );
				}

				return animation;
			};
		} );

		await page.goto( SETTINGS_URL );

		await expect( page.locator( '.searcio-admin-page__header' ) ).toBeVisible( LOADED );

		const read = () => page.evaluate( () => {
			const header = document.querySelector( '.searcio-admin-page__header' );
			const words = [ ...header.querySelectorAll( '.searcio-admin-page__title span, .searcio-admin-page__description span' ) ];

			return {
				words: words.length,
				// A word the library animated some other way would be a word this
				// test says nothing about.
				unseen: words.filter( ( word ) => ! window.__headerEntrances.some( ( entrance ) => entrance.element === word ) ).length,
				pending: window.__headerEntrances.filter( ( entrance ) => ! entrance.afterwards ).length,
				gone: window.__headerEntrances
					.filter( ( entrance ) => entrance.afterwards && ( '1' !== entrance.afterwards.opacity || 'none' !== entrance.afterwards.transform ) )
					.map( ( entrance ) => `${ entrance.element === header ? 'the header' : `"${ entrance.element.textContent.trim() }"` }: opacity ${ entrance.afterwards.opacity }, transform ${ entrance.afterwards.transform }` ),
			};
		} );

		await expect.poll( async () => ( await read() ).unseen, { timeout: 15000 } ).toBe( 0 );
		await expect.poll( async () => ( await read() ).pending, { timeout: 15000 } ).toBe( 0 );

		const entrance = await read();

		expect( entrance.words ).toBeGreaterThan( 1 );
		expect( entrance.gone ).toEqual( [] );
	} );

	test( 'shows the Searcio icon in its header, in the colours of the logo', async ( { page } ) => {
		await page.goto( SETTINGS_URL );

		const icon = page.locator( '.searcio-admin-page__icon svg' );

		await expect( icon ).toBeVisible( LOADED );
		await expect( icon.locator( 'rect' ) ).toHaveAttribute( 'fill', '#319B80' );
		await expect( icon.locator( 'path' ) ).toHaveAttribute( 'fill', '#FFF' );
		// The header colours its icon through `fill` on the `svg`; the shapes
		// keep their own.
		expect( await icon.locator( 'rect' ).evaluate( ( el ) => getComputedStyle( el ).fill ) ).toBe( 'rgb(49, 155, 128)' );
	} );

	test( 'names the page once, and the open tab under it', async ( { page } ) => {
		await page.goto( `${ SETTINGS_URL }&tab=sync` );

		await expect( page.getByRole( 'heading', { level: 1, name: 'Searcio' } ) ).toBeVisible( LOADED );
		await expect( page.locator( '#searcio-root h1' ) ).toHaveCount( 1 );
		await expect( page.getByRole( 'heading', { level: 2, name: 'Sync', exact: true } ) ).toBeVisible( LOADED );
	} );

	/**
	 * Tabs that top a page reach the edges of the surface, with a line under
	 * them, and each label is as wide as its text. On a phone the strip scrolls
	 * and the page does not.
	 */
	test( 'draws the tab strip as wide as the surface, and never wider than the page', async ( { page } ) => {
		await page.goto( `${ SETTINGS_URL }&tab=sync` );

		const strip = page.getByRole( 'tablist' );

		await expect( strip ).toBeVisible( LOADED );

		const measured = await strip.evaluate( ( list ) => {
			const surface = list.closest( '.searcio-admin-page__surface' ).getBoundingClientRect();
			const tabs = [ ...list.querySelectorAll( '[role="tab"]' ) ].map( ( tab ) => tab.getBoundingClientRect().width );

			return {
				stripWidth: list.getBoundingClientRect().width,
				surfaceWidth: surface.width,
				line: window.getComputedStyle( list ).borderBottomWidth,
				widestTab: Math.max( ...tabs ),
				stripScrolls: list.scrollWidth > list.clientWidth,
				pageScrolls: document.documentElement.scrollWidth > document.documentElement.clientWidth,
			};
		} );

		expect( Math.abs( measured.stripWidth - measured.surfaceWidth ) ).toBeLessThanOrEqual( 1 );
		expect( measured.line ).toBe( '1px' );
		expect( measured.pageScrolls ).toBe( false );

		// A label, not a share of the strip. On a phone the strip is narrower
		// than its tabs and scrolls, and a tab has no room to grow into.
		if ( ! measured.stripScrolls ) {
			expect( measured.widestTab ).toBeLessThan( measured.surfaceWidth / 3 );
		}
	} );

	for ( const { tab, ready } of TABS ) {
		test( `leaves a gap between everything the ${ tab } tab stacks`, async ( { page } ) => {
			await page.goto( `${ SETTINGS_URL }&tab=${ tab }` );

			// The tab arrives with its data; measure the screen, not its skeleton.
			await expect( ready( page ) ).toBeVisible( LOADED );

			expect( await touchingInShell( page ) ).toEqual( [] );
		} );
	}

	/**
	 * A load that failed used to leave the screen as a plugin with no settings,
	 * and the only account of what had happened was in the browser console.
	 */
	test( 'says why the settings did not load, and asks again when told to', async ( { page } ) => {
		let fail = true;

		await page.route(
			( url ) => /\/searcio\/v1\/settings(\?|&|$)/.test( decodeURIComponent( url.href ) ),
			( route ) => {
				if ( ! fail ) {
					return route.continue();
				}

				return route.fulfill( {
					status: 500,
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify( { code: 'broken', message: 'The database went away.' } ),
				} );
			}
		);

		await page.goto( `${ SETTINGS_URL }&tab=general` );

		await expect( page.locator( SCREEN ).getByText( 'The settings could not be loaded: The database went away.' ) ).toBeVisible( LOADED );
		await expect( page.getByRole( 'tablist' ) ).toHaveCount( 0 );

		fail = false;
		await page.getByRole( 'button', { name: 'Try again' } ).click();

		await expect( page.getByRole( 'tab', { name: 'General' } ) ).toHaveAttribute( 'aria-selected', 'true', LOADED );
	} );

	/**
	 * A tab that is not shown is not kept, and its unsaved edits went with it
	 * unsaid. Switching away from one asks first, and the edits stay unless the
	 * admin chooses to leave them.
	 */
	test( 'asks before a tab with unsaved changes is left for another', async ( { page } ) => {
		await page.goto( `${ SETTINGS_URL }&tab=placement` );
		await page.locator( SCREEN ).getByRole( 'tab', { name: /^Keyboard shortcut/ } ).click( LOADED );

		const shortcut = page.locator( SCREEN ).getByRole( 'checkbox', { name: 'Use the keyboard shortcut' } );

		await expect( shortcut ).toBeVisible( LOADED );
		const was = await shortcut.isChecked();

		await shortcut.click();
		await page.getByRole( 'tab', { name: 'General' } ).click();

		const dialog = page.getByRole( 'dialog', { name: 'Leave without saving?' } );

		await expect( dialog ).toBeVisible();
		await dialog.getByRole( 'button', { name: 'Keep editing' } ).click();
		await expect( page.getByRole( 'tab', { name: 'Placement' } ) ).toHaveAttribute( 'aria-selected', 'true' );
		await expect( shortcut ).toBeChecked( { checked: ! was } );

		await page.getByRole( 'tab', { name: 'General' } ).click();
		await page.getByRole( 'dialog', { name: 'Leave without saving?' } ).getByRole( 'button', { name: 'Leave without saving' } ).click();
		await expect( page.getByRole( 'tab', { name: 'General' } ) ).toHaveAttribute( 'aria-selected', 'true' );
	} );

	/**
	 * Leaving the page with unsaved edits asks first, through the browser's own
	 * warning; with nothing to lose it does not.
	 */
	test( 'warns before the page is left with unsaved changes', async ( { page } ) => {
		await page.goto( `${ SETTINGS_URL }&tab=general` );

		const days = page.getByRole( 'spinbutton', { name: 'Keep history for (days)' } );

		await expect( days ).toBeVisible( LOADED );

		const asked = [];

		page.on( 'dialog', async ( dialog ) => {
			asked.push( dialog.type() );
			await dialog.dismiss();
		} );

		await days.fill( String( Number( await days.inputValue() ) + 1 ) );
		await page.close( { runBeforeUnload: true } );
		await expect.poll( () => asked ).toEqual( [ 'beforeunload' ] );
	} );

	/**
	 * One notice at the top of the form, with the reason the REST API gave and a
	 * way to try again. It used to be a dialog that said to review the fields,
	 * whatever had gone wrong.
	 */
	test( 'reports a save that failed at the top of the form, and tries again', async ( { page } ) => {
		let fail = true;

		await page.route(
			( url ) => /\/searcio\/v1\/settings(\?|&|$)/.test( decodeURIComponent( url.href ) ),
			( route ) => {
				if ( 'GET' === route.request().method() || ! fail ) {
					return route.continue();
				}

				return route.fulfill( {
					status: 400,
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify( { code: 'rest_invalid_param', message: 'Keep history for (days) must be a number.' } ),
				} );
			}
		);

		await page.goto( `${ SETTINGS_URL }&tab=general` );

		const days = page.getByRole( 'spinbutton', { name: 'Keep history for (days)' } );

		await expect( days ).toBeVisible( LOADED );
		const kept = await days.inputValue();
		const save = page.getByRole( 'button', { name: 'Save Settings' } );

		await days.fill( '45' );
		await save.click();

		const notice = page.locator( SCREEN ).getByText( 'The settings could not be saved: Keep history for (days) must be a number.' );

		await expect( notice ).toBeVisible();
		await expect( page.getByRole( 'dialog' ) ).toHaveCount( 0 );
		// At the top of the form, above the fields.
		expect( ( await notice.boundingBox() ).y ).toBeLessThan( ( await days.boundingBox() ).y );
		// What was typed is still there to be corrected.
		await expect( days ).toHaveValue( '45' );
		expect( await touchingInShell( page ) ).toEqual( [] );

		// "Try again" leaves with its notice, so the focus goes to Save first.
		fail = false;
		await page.locator( SCREEN ).getByRole( 'button', { name: 'Try again' } ).click();
		await expect( save ).toBeFocused();
		await expect( page.locator( '.components-snackbar' ).filter( { hasText: 'Settings saved successfully.' } ) ).toBeVisible();
		await expect( notice ).toHaveCount( 0 );

		// The site keeps the history as long as it did.
		await days.fill( kept );
		await save.click();
		await expect( save ).toBeDisabled();
	} );
} );
