/**
 * What the screen says when the AI credit of the account runs short: a notice
 * with a link to where the owner tops it up, which can be dismissed and comes
 * back when the state changes.
 */
// eslint-disable-next-line import/no-extraneous-dependencies -- `@wordpress/element` does not export `act`.
import { act } from 'react';
import { createRoot } from '@wordpress/element';

import BillingNotice from './BillingNotice';
import { useBilling } from '../plan';

jest.mock( '../plan', () => ( { useBilling: jest.fn() } ) );

const WALLET = 'https://searcio.test/acme/billing?tab=wallet';

const billing = ( state, extra = {} ) => ( {
	add_ons_available: false,
	add_ons_url: '',
	wallet_url: WALLET,
	ai_credit: state,
	...extra,
} );

let container;
let root;

const render = () => act( () => root.render( <BillingNotice /> ) );
const links = () => [ ...container.querySelectorAll( 'a' ) ].map( ( link ) => [ link.textContent.trim(), link.getAttribute( 'href' ) ] );
const dismiss = () => act( () => container.querySelector( 'button' ).click() );

beforeEach( () => {
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
	window.localStorage.clear();
	useBilling.mockReset();
	container = document.createElement( 'div' );
	document.body.appendChild( container );
	root = createRoot( container );
} );

afterEach( () => {
	act( () => root.unmount() );
	document.body.innerHTML = '';
} );

describe( 'BillingNotice', () => {
	it( 'says nothing for a credit that is fine, off, or not known yet', async () => {
		for ( const value of [ billing( 'ok' ), billing( 'off' ), billing( 'critical' ), null ] ) {
			useBilling.mockReturnValue( value );
			await render();

			expect( container.textContent ).toBe( '' );
		}
	} );

	it( 'says a low credit will not last the month, and who can top it up', async () => {
		useBilling.mockReturnValue( billing( 'low' ) );
		await render();

		expect( container.textContent ).toContain( 'Your AI credit is low' );
		expect( container.textContent ).toContain( 'will not last the month' );
		expect( container.textContent ).toContain( 'The account owner can top it up.' );
		expect( links() ).toEqual( [ [ 'Top up AI credit', WALLET ] ] );
	} );

	it( 'says what happens when the credit is used up', async () => {
		useBilling.mockReturnValue( billing( 'empty' ) );
		await render();

		expect( container.textContent ).toContain( 'Your AI credit is used up' );
		expect( container.textContent ).toContain( 'AI answers stop at your plan\'s allowance until credit is added.' );
		expect( links() ).toEqual( [ [ 'Top up AI credit', WALLET ] ] );
	} );

	it( 'names no amount and offers no purchase', async () => {
		useBilling.mockReturnValue( billing( 'empty' ) );
		await render();

		expect( container.textContent ).not.toMatch( /[$€£]|\d/ );
		expect( container.querySelector( 'form, input' ) ).toBeNull();
	} );

	it( 'still says it where there is no link to give', async () => {
		useBilling.mockReturnValue( billing( 'low', { wallet_url: '' } ) );
		await render();

		expect( container.textContent ).toContain( 'Your AI credit is low' );
		expect( links() ).toEqual( [] );
	} );

	it( 'can be dismissed, and stays away on the next visit', async () => {
		useBilling.mockReturnValue( billing( 'low' ) );
		await render();
		await dismiss();

		expect( container.textContent ).toBe( '' );

		// The next visit: a new mount reads what this browser kept.
		await act( () => root.unmount() );
		root = createRoot( container );
		await render();

		expect( container.textContent ).toBe( '' );
	} );

	it( 'comes back when the credit gets worse', async () => {
		useBilling.mockReturnValue( billing( 'low' ) );
		await render();
		await dismiss();

		useBilling.mockReturnValue( billing( 'empty' ) );
		await render();

		expect( container.textContent ).toContain( 'Your AI credit is used up' );
	} );

	it( 'comes back when it runs short again after it was fine', async () => {
		useBilling.mockReturnValue( billing( 'low' ) );
		await render();
		await dismiss();

		useBilling.mockReturnValue( billing( 'ok' ) );
		await render();
		expect( container.textContent ).toBe( '' );

		useBilling.mockReturnValue( billing( 'low' ) );
		await render();

		expect( container.textContent ).toContain( 'Your AI credit is low' );
	} );
} );
