/**
 * "How connecting works": what it says is sent has to be what connecting sends
 * (`Connect_Request` and `Connection_Endpoint::connect()`), and an email that
 * already has an account is finished by the Connection tab itself.
 */
// eslint-disable-next-line import/no-extraneous-dependencies -- `@wordpress/element` does not export `act`.
import { act } from 'react';
import { createRoot } from '@wordpress/element';

import ConnectionExplainer from './ConnectionExplainer';

// `@wordpress/components` loads packages that ship as ES modules only, which this
// suite does not run through Babel. The explainer takes only its button from there.
jest.mock( '@wordpress/components', () => {
	const { createElement } = require( '@wordpress/element' );

	return {
		Button: ( { children, onClick } ) => createElement( 'button', { type: 'button', onClick }, children ),
	};
} );

// The house modal animates; what it holds while open is what is read here.
jest.mock( '../../../../components/Modal', () => ( { isOpen, children } ) => ( isOpen ? children : null ) );

let container;
let root;

beforeAll( () => {
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
} );

beforeEach( async () => {
	container = document.createElement( 'div' );
	document.body.appendChild( container );
	root = createRoot( container );

	await act( async () => root.render( <ConnectionExplainer legal={ { termsUrl: '', privacyUrl: '', dpaUrl: '' } } /> ) );
	await act( async () => container.querySelector( 'button' ).click() );
} );

afterEach( () => {
	act( () => root.unmount() );
	document.body.innerHTML = '';
} );

it( 'names everything the connect request carries', () => {
	[
		"this site's name and address",
		'whether it runs WooCommerce',
		'email address',
		'your name',
		'which agreements you accept',
		'an address on this site with a one-time code',
	].forEach( ( sent ) => expect( container.textContent ).toContain( sent ) );
} );

it( 'says the tab connects by itself, and keeps pasting the keys for when it does not', () => {
	expect( container.textContent ).toContain( 'the Connection tab finishes connecting by itself' );
	expect( container.textContent ).toContain( 'Should it not, paste the keys' );
} );
