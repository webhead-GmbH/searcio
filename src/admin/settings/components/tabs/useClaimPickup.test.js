/**
 * Waiting for the emailed link: how often the screen asks whether it has been
 * pressed, what ends the asking, and that one question is out at a time.
 */
// eslint-disable-next-line import/no-extraneous-dependencies -- `@wordpress/element` does not export `act`.
import { act } from 'react';
import { createElement, createRoot } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';

import useClaimPickup, { ASK_MS } from './useClaimPickup';

jest.mock( '@wordpress/api-fetch', () => jest.fn() );

let container;
let root;
let connected;

const Waiting = ( { active = true, attempt = 0 } ) => createElement(
	'p',
	null,
	useClaimPickup( { active, attempt, onConnected: connected } )
);
const wait = ( milliseconds ) => act( () => jest.advanceTimersByTimeAsync( milliseconds ) );
const draw = async ( props ) => {
	await act( async () => root.render( createElement( Waiting, props ) ) );
	await wait( 0 );
};
const comeBack = () => act( async () => document.dispatchEvent( new window.Event( 'visibilitychange' ) ) );

beforeEach( () => {
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
	jest.useFakeTimers();
	connected = jest.fn();
	apiFetch.mockReset();
	apiFetch.mockResolvedValue( { flow: 'waiting' } );
	container = document.createElement( 'div' );
	document.body.appendChild( container );
	root = createRoot( container );
} );

afterEach( () => {
	act( () => root.unmount() );
	document.body.innerHTML = '';
	jest.useRealTimers();
} );

describe( 'useClaimPickup', () => {
	it( 'asks nothing while nothing is waited for', async () => {
		await draw( { active: false } );
		await wait( ASK_MS * 3 );

		expect( apiFetch ).not.toHaveBeenCalled();
		expect( container.textContent ).toBe( '' );
	} );

	it( 'asks at once, and then every few seconds', async () => {
		await draw();

		expect( container.textContent ).toBe( 'waiting' );

		await wait( ASK_MS * 2 );

		expect( apiFetch ).toHaveBeenCalledTimes( 3 );
	} );

	it( 'hands on the answer that connected the site, and stops', async () => {
		const answer = { flow: 'connected', ok: true };
		apiFetch.mockResolvedValueOnce( { flow: 'waiting' } ).mockResolvedValue( answer );

		await draw();
		await wait( ASK_MS * 5 );

		expect( connected ).toHaveBeenCalledTimes( 1 );
		expect( connected ).toHaveBeenCalledWith( answer );
		expect( apiFetch ).toHaveBeenCalledTimes( 2 );
	} );

	it.each( [ 'expired', 'unproven', 'manual' ] )( 'stops on %s, also when the tab is seen again', async ( flow ) => {
		apiFetch.mockResolvedValue( { flow } );

		await draw();
		await wait( ASK_MS * 3 );
		await comeBack();

		expect( container.textContent ).toBe( flow );
		expect( apiFetch ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'waits as long as Searcio asks', async () => {
		apiFetch.mockResolvedValue( { flow: 'waiting', retry_after: 60 } );

		await draw();
		await wait( 59000 );

		expect( apiFetch ).toHaveBeenCalledTimes( 1 );

		await wait( 1000 );

		expect( apiFetch ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'keeps asking after a request that failed', async () => {
		apiFetch.mockRejectedValueOnce( new Error( 'offline' ) ).mockResolvedValue( { flow: 'waiting' } );

		await draw();

		expect( container.textContent ).toBe( 'waiting' );

		await wait( ASK_MS );

		expect( apiFetch ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'asks as soon as the tab is seen again, one question at a time', async () => {
		let answer;
		apiFetch.mockReturnValue( new Promise( ( resolve ) => {
			answer = resolve;
		} ) );

		await draw();
		await comeBack();

		expect( apiFetch ).toHaveBeenCalledTimes( 1 );

		await act( async () => answer( { flow: 'waiting' } ) );
		apiFetch.mockResolvedValue( { flow: 'waiting' } );
		await comeBack();

		expect( apiFetch ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'starts over with every email sent', async () => {
		apiFetch.mockResolvedValueOnce( { flow: 'expired' } ).mockResolvedValue( { flow: 'waiting' } );

		await draw( { attempt: 0 } );
		await draw( { attempt: 1 } );

		expect( container.textContent ).toBe( 'waiting' );
		expect( apiFetch ).toHaveBeenCalledTimes( 2 );
	} );
} );
