/**
 * The question asked on the Plugins screen: which click opens it, what each
 * button does, and that deactivating never waits for Searcio or stops on it.
 */
// eslint-disable-next-line import/no-extraneous-dependencies -- `@wordpress/element` does not export `act`.
import { act } from 'react';
import { createRoot } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';

import DeactivationFeedback from './DeactivationFeedback';
import { navigate } from './navigate';

// The package's own button does not load in Jest; the dialog's buttons are what is checked.
jest.mock( '@wordpress/components', () => {
	const { createElement } = require( '@wordpress/element' );

	return {
		Button: ( { children, label, onClick, disabled } ) =>
			createElement( 'button', { type: 'button', 'aria-label': label, onClick, disabled }, children ),
	};
} );
jest.mock( '@wordpress/api-fetch', () => jest.fn() );
jest.mock( './navigate', () => ( { navigate: jest.fn() } ) );

const OWN_HREF = 'http://localhost/wp-admin/plugins.php?action=deactivate&plugin=searcio%2Fsearcio.php&_wpnonce=abc';
const OTHER_HREF = 'http://localhost/wp-admin/plugins.php?action=deactivate&plugin=other%2Fother.php&_wpnonce=abc';

const DATA = {
	plugin: 'searcio/searcio.php',
	path: '/searcio/v1/feedback',
	supportUrl: 'https://searcio.test/support',
	reasons: [
		{ value: 'temporary', label: 'Only for now', support: false },
		{ value: 'not_working', label: 'It does not work for me', support: true },
		{ value: 'other', label: 'Something else', support: false },
	],
};

let table;
let container;
let root;

const dialog = () => document.querySelector( '[role="dialog"]' );
const button = ( label ) => [ ...dialog().querySelectorAll( 'button' ) ].find( ( node ) => node.textContent.trim() === label );
const radio = ( value ) => dialog().querySelector( `input[type="radio"][value="${ value }"]` ).closest( 'div' ).querySelector( '[role="radio"]' );

/**
 * A click on a link of the Plugins screen, with the properties asked for, and
 * whether the page was kept from following it.
 */
const clickOn = ( selector, init = {} ) => {
	const link = table.querySelector( selector );
	const event = new MouseEvent( 'click', { bubbles: true, cancelable: true, button: 0, ...init } );
	let prevented;

	// Added after the dialog's own listener, so it sees what that did, and then
	// keeps the page from following the link: a test page cannot navigate.
	const note = ( clicked ) => {
		prevented = clicked.defaultPrevented;
		clicked.preventDefault();
	};

	document.addEventListener( 'click', note );
	act( () => {
		link.dispatchEvent( event );
	} );
	document.removeEventListener( 'click', note );

	return prevented;
};

beforeEach( () => {
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
	window.PointerEvent = window.PointerEvent || window.MouseEvent;
	apiFetch.mockReset();
	navigate.mockReset();

	table = document.createElement( 'table' );
	table.innerHTML = `
		<tr data-plugin="searcio/searcio.php"><td><span class="deactivate"><a id="own" href="${ OWN_HREF }">Deactivate</a></span></td></tr>
		<tr data-plugin="other/other.php"><td><span class="deactivate"><a id="other" href="${ OTHER_HREF }">Deactivate</a></span></td></tr>
		<tr data-plugin="searcio/searcio.php"><td><span class="settings"><a id="settings" href="admin.php?page=searcio">Settings</a></span></td></tr>`;
	document.body.appendChild( table );

	container = document.createElement( 'div' );
	document.body.appendChild( container );
	root = createRoot( container );
	act( () => root.render( <DeactivationFeedback data={ DATA } /> ) );
} );

afterEach( () => {
	act( () => root.unmount() );
	document.body.innerHTML = '';
} );

describe( 'DeactivationFeedback', () => {
	it( 'opens instead of following the link, when the plugin\'s own Deactivate is pressed', () => {
		expect( dialog() ).toBeNull();
		expect( clickOn( '#own' ) ).toBe( true );
		expect( dialog() ).not.toBeNull();
		expect( dialog().textContent ).toContain( 'Deactivate Searcio' );
		expect( dialog().textContent ).toContain( 'If you have a moment, tell us why you are deactivating Searcio.' );
		expect( navigate ).not.toHaveBeenCalled();
	} );

	it( 'leaves every other link alone, the Deactivate of another plugin and the plugin\'s own other links', () => {
		expect( clickOn( '#other' ) ).toBe( false );
		expect( clickOn( '#settings' ) ).toBe( false );
		expect( dialog() ).toBeNull();
	} );

	it( 'leaves a click that opens the link elsewhere alone', () => {
		for ( const init of [ { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 } ] ) {
			expect( clickOn( '#own', init ) ).toBe( false );
		}

		expect( dialog() ).toBeNull();
	} );

	it( 'follows the link at once and sends nothing when the question is skipped', () => {
		clickOn( '#own' );

		act( () => button( 'Skip and deactivate' ).click() );

		expect( navigate ).toHaveBeenCalledWith( OWN_HREF );
		expect( apiFetch ).not.toHaveBeenCalled();
	} );

	it( 'cannot send before a reason is chosen', () => {
		clickOn( '#own' );

		expect( button( 'Send and deactivate' ).disabled ).toBe( true );

		act( () => radio( 'other' ).click() );

		expect( button( 'Send and deactivate' ).disabled ).toBe( false );
	} );

	it( 'sends the answer, then follows the link', async () => {
		apiFetch.mockResolvedValue( { sent: true } );
		clickOn( '#own' );

		act( () => radio( 'temporary' ).click() );
		await act( async () => button( 'Send and deactivate' ).click() );

		expect( apiFetch ).toHaveBeenCalledTimes( 1 );
		expect( apiFetch ).toHaveBeenCalledWith( expect.objectContaining( {
			path: '/searcio/v1/feedback',
			method: 'POST',
			data: { reason: 'temporary', comment: '' },
		} ) );
		expect( navigate ).toHaveBeenCalledWith( OWN_HREF );
	} );

	it( 'deactivates all the same when the answer could not be sent', async () => {
		apiFetch.mockRejectedValue( new Error( 'Searcio is down' ) );
		clickOn( '#own' );

		act( () => radio( 'other' ).click() );
		await act( async () => button( 'Send and deactivate' ).click() );

		expect( navigate ).toHaveBeenCalledWith( OWN_HREF );
		expect( dialog().textContent ).not.toContain( 'Searcio is down' );
	} );

	it( 'gives up waiting for an answer after a few seconds and deactivates', async () => {
		jest.useFakeTimers();

		try {
			// A request that never settles on its own: only the abort ends it.
			apiFetch.mockImplementation( ( { signal } ) => new Promise( ( resolve, reject ) => {
				signal.addEventListener( 'abort', () => reject( new Error( 'aborted' ) ) );
			} ) );
			clickOn( '#own' );

			act( () => radio( 'other' ).click() );
			await act( async () => button( 'Send and deactivate' ).click() );

			expect( navigate ).not.toHaveBeenCalled();

			await act( async () => {
				jest.advanceTimersByTime( 4000 );
			} );

			expect( navigate ).toHaveBeenCalledWith( OWN_HREF );
		} finally {
			jest.useRealTimers();
		}
	} );

	it( 'leaves the plugin active when the dialog is closed', () => {
		clickOn( '#own' );

		act( () => {
			document.dispatchEvent( new KeyboardEvent( 'keydown', { key: 'Escape', bubbles: true } ) );
		} );

		expect( navigate ).not.toHaveBeenCalled();
		expect( apiFetch ).not.toHaveBeenCalled();
	} );

	it( 'asks again with an empty form every time it is opened', () => {
		clickOn( '#own' );
		act( () => radio( 'other' ).click() );
		act( () => {
			document.dispatchEvent( new KeyboardEvent( 'keydown', { key: 'Escape', bubbles: true } ) );
		} );
		clickOn( '#own' );

		expect( button( 'Send and deactivate' ).disabled ).toBe( true );
	} );
} );
