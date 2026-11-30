/**
 * The way out the usage card gives beside an allowance that is spent or close
 * to it: capacity to add where the plan sells it, the plan's own page
 * otherwise, and nothing where there is nowhere to go.
 */
// eslint-disable-next-line import/no-extraneous-dependencies -- `@wordpress/element` does not export `act`.
import { act } from 'react';
import { createRoot } from '@wordpress/element';

import UsageCard from './UsageCard';

const ADD_ONS = 'https://searcio.test/acme/billing?tab=add-ons';
const UPGRADE = 'https://searcio.test/acme/billing';

const BILLING = {
	add_ons_available: true,
	add_ons_url: ADD_ONS,
	wallet_url: 'https://searcio.test/acme/billing?tab=wallet',
	ai_credit: 'ok',
};

const USAGE = {
	searches: { used: 100, limit: 100, percent: 100, exceeded: true, near_limit: true },
	documents: { used: 90, limit: 100, percent: 90, exceeded: false, near_limit: true },
	ai_messages: { used: 5, limit: 100, percent: 5, exceeded: false, near_limit: false },
};

let container;
let root;

const render = ( props ) => act( () => root.render( <UsageCard usage={ USAGE } { ...props } /> ) );
const rows = () => [ ...container.querySelectorAll( '.whsc-usage__row' ) ];
const linksOf = ( row ) => [ ...row.querySelectorAll( 'a' ) ].map( ( link ) => [ link.textContent.trim(), link.getAttribute( 'href' ) ] );

beforeEach( () => {
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
	container = document.createElement( 'div' );
	document.body.appendChild( container );
	root = createRoot( container );
} );

afterEach( () => {
	act( () => root.unmount() );
	document.body.innerHTML = '';
} );

describe( 'UsageCard', () => {
	it( 'offers to add capacity beside a spent or close allowance an add-on raises', async () => {
		await render( { billing: BILLING, upgradeUrl: UPGRADE } );

		const [ searches, documents ] = rows();

		expect( linksOf( searches ) ).toEqual( [ [ 'Add capacity', ADD_ONS ] ] );
		expect( linksOf( documents ) ).toEqual( [ [ 'Add capacity', ADD_ONS ] ] );
		expect( searches.textContent ).toContain( 'Spent for this month. The account owner can add capacity to keep this working.' );
		expect( documents.textContent ).toContain( 'Close to the limit.' );
	} );

	it( 'offers nothing beside an allowance that is fine', async () => {
		await render( { billing: BILLING, upgradeUrl: UPGRADE } );

		expect( linksOf( rows()[ 2 ] ) ).toEqual( [] );
	} );

	it( 'keeps the plan\'s own page where the plan sells no add-on right now', async () => {
		await render( { billing: { ...BILLING, add_ons_available: false }, upgradeUrl: UPGRADE } );

		const [ searches, documents ] = rows();

		expect( linksOf( searches ) ).toEqual( [ [ 'Upgrade your plan', UPGRADE ] ] );
		expect( linksOf( documents ) ).toEqual( [ [ 'Upgrade your plan', UPGRADE ] ] );
		expect( searches.textContent ).toContain( 'Spent for this month. Upgrade to keep this working.' );
	} );

	it( 'keeps the plan\'s own page for a service that sends no billing', async () => {
		await render( { upgradeUrl: UPGRADE } );

		expect( linksOf( rows()[ 0 ] ) ).toEqual( [ [ 'Upgrade your plan', UPGRADE ] ] );
	} );

	it( 'gives no link where there is nowhere to go, and says what it said before', async () => {
		await render( {} );

		expect( linksOf( rows()[ 0 ] ) ).toEqual( [] );
		expect( rows()[ 0 ].textContent ).toContain( 'Spent for this month. Upgrade to keep this working.' );
	} );

	it( 'opens the dashboard in a new tab', async () => {
		await render( { billing: BILLING, upgradeUrl: UPGRADE } );

		expect( rows()[ 0 ].querySelector( 'a' ).getAttribute( 'target' ) ).toBe( '_blank' );
	} );
} );
