/**
 * The offer to turn the search on: made once there is content to find, however
 * long that takes. Searcio indexes what it is sent after the sync that sent
 * it, so the card keeps asking, and asks anew when a sync ends.
 */
// eslint-disable-next-line import/no-extraneous-dependencies -- `@wordpress/element` does not export `act`.
import { act } from 'react';
import { createRoot } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';

import { readOnce } from '../../remote';
import ShowSearchCard, { offerSearch } from './ShowSearchCard';

// `@wordpress/components` loads packages that ship as ES modules only, which this
// suite does not run through Babel. The card takes only its button from there.
jest.mock( '@wordpress/components', () => {
	const { createElement } = require( '@wordpress/element' );

	return {
		Button: ( { children, onClick, href } ) =>
			createElement( href ? 'a' : 'button', { type: href ? undefined : 'button', href, onClick }, children ),
	};
} );
jest.mock( '@wordpress/api-fetch', () => jest.fn() );
jest.mock( '../../remote', () => ( { readOnce: jest.fn(), forget: jest.fn() } ) );
jest.mock( '../../../../toast', () => ( { showToast: jest.fn() } ) );
jest.mock( '../../../../utils/announce', () => ( { useAnnounce: jest.fn() } ) );

const OFF = { takeover: false, openers: false, selectors: [], shortcut: false, floating: { enabled: false, devices: 'phones' } };

let container;
let root;
let indexed;
let saved;

const asked = () => apiFetch.mock.calls.filter( ( [ request ] ) => request.path.includes( '/connection/test' ) ).length;
const wait = ( milliseconds ) => act( () => jest.advanceTimersByTimeAsync( milliseconds ) );
const draw = async ( signal ) => {
	await act( async () => root.render( <ShowSearchCard signal={ signal } /> ) );
	await wait( 0 );
};

beforeEach( () => {
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
	jest.useFakeTimers();
	window.localStorage.clear();
	offerSearch();
	indexed = 0;
	saved = [];
	readOnce.mockResolvedValue( { placement: OFF } );
	apiFetch.mockReset();
	apiFetch.mockImplementation( async ( { path, method, data } ) => {
		if ( path.includes( '/connection/test' ) ) {
			return { ok: true, documents: { indexed } };
		}

		if ( 'POST' === method ) {
			saved.push( data );
		}

		return { placement: OFF };
	} );
	container = document.createElement( 'div' );
	document.body.appendChild( container );
	root = createRoot( container );
} );

afterEach( () => {
	act( () => root.unmount() );
	document.body.innerHTML = '';
	jest.useRealTimers();
} );

describe( 'ShowSearchCard', () => {
	it( 'waits again when a sync ends, after it had given up', async () => {
		await draw( 0 );
		// Five minutes of a sync that is still running.
		await wait( 600000 );

		expect( asked() ).toBe( 30 );
		expect( container.textContent ).toBe( '' );

		// The sync ends, and Searcio has not indexed it yet.
		await draw( 1 );
		indexed = 12;
		await wait( 10000 );

		expect( container.textContent ).toContain( 'Turn on the search' );
	} );

	it( 'turns the search on for every screen', async () => {
		indexed = 12;
		await draw( 0 );
		await act( async () => container.querySelector( 'button' ).click() );

		expect( saved ).toEqual( [ { placement: { ...OFF, takeover: true, floating: { enabled: true, devices: 'all' } } } ] );
		expect( container.textContent ).toContain( 'The search is on your site now' );
	} );

	it( 'says nothing on a site this browser did not connect', async () => {
		window.localStorage.clear();
		indexed = 12;
		await draw( 0 );
		await wait( 60000 );

		expect( container.textContent ).toBe( '' );
		expect( asked() ).toBe( 0 );
	} );

	it( 'is not offered again once it was answered', async () => {
		indexed = 12;
		await draw( 0 );
		await act( async () => container.querySelector( 'button' ).click() );
		act( () => root.unmount() );
		root = createRoot( container );
		await draw( 0 );

		expect( container.textContent ).toBe( '' );
	} );
} );
