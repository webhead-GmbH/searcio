/**
 * The question asked when somebody switches the plugin off: a list of reasons,
 * room for a comment, a line of help for somebody for whom it does not work,
 * and the line that says what is sent.
 */
// eslint-disable-next-line import/no-extraneous-dependencies -- `@wordpress/element` does not export `act`.
import { act } from 'react';
import { createRoot } from '@wordpress/element';

import FeedbackForm from './FeedbackForm';

const REASONS = [
	{ value: 'temporary', label: 'Only for now', support: false },
	{ value: 'not_working', label: 'It does not work for me', support: true },
	{ value: 'other', label: 'Something else', support: false },
];

let container;
let root;

const draw = ( props = {} ) => act( () => root.render(
	<FeedbackForm
		prompt="Why are you leaving?"
		reasons={ REASONS }
		reason=""
		onReasonChange={ () => {} }
		comment=""
		onCommentChange={ () => {} }
		supportUrl="https://searcio.test/support"
		{ ...props }
	/>
) );

const radios = () => [ ...container.querySelectorAll( '[role="radio"]' ) ];
// A reason's words are the label its radio is named by.
const nameOf = ( radio ) => document.getElementById( radio.getAttribute( 'aria-labelledby' ) ).textContent.trim();

beforeEach( () => {
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
	// A radio of the design system is clicked with a pointer event, which jsdom does not have.
	window.PointerEvent = window.PointerEvent || window.MouseEvent;
	container = document.createElement( 'div' );
	document.body.appendChild( container );
	root = createRoot( container );
} );

afterEach( () => {
	act( () => root.unmount() );
	document.body.innerHTML = '';
} );

describe( 'FeedbackForm', () => {
	it( 'lists every reason under the question, none of them chosen', async () => {
		await draw();

		expect( radios().map( nameOf ) ).toEqual( [
			'Only for now',
			'It does not work for me',
			'Something else',
		] );
		expect( radios().every( ( radio ) => 'false' === radio.getAttribute( 'aria-checked' ) ) ).toBe( true );
		expect( container.textContent ).toContain( 'Why are you leaving?' );
	} );

	it( 'hands over the code of the reason that was chosen', async () => {
		const onReasonChange = jest.fn();

		await draw( { onReasonChange } );
		await act( () => radios()[ 2 ].click() );

		expect( onReasonChange ).toHaveBeenCalledWith( 'other', expect.anything() );
	} );

	it( 'shows the chosen reason as chosen', async () => {
		await draw( { reason: 'temporary' } );

		expect( radios().map( ( radio ) => radio.getAttribute( 'aria-checked' ) ) ).toEqual( [ 'true', 'false', 'false' ] );
	} );

	it( 'offers help to somebody for whom it does not work, and to nobody else', async () => {
		await draw( { reason: 'not_working' } );

		const link = container.querySelector( 'a' );

		expect( link.getAttribute( 'href' ) ).toBe( 'https://searcio.test/support' );
		expect( container.textContent ).toContain( 'Searcio support can help before you go' );

		await draw( { reason: 'other' } );

		expect( container.querySelector( 'a' ) ).toBeNull();
	} );

	it( 'offers no help where it has no address to send them to', async () => {
		await draw( { reason: 'not_working', supportUrl: '' } );

		expect( container.querySelector( 'a' ) ).toBeNull();
		expect( container.textContent ).not.toContain( 'can help before you go' );
	} );

	it( 'takes a comment of at most as many letters as Searcio keeps', async () => {
		await draw();

		const field = container.querySelector( 'textarea' );

		expect( field.getAttribute( 'maxlength' ) ).toBe( '1000' );
		expect( container.textContent ).toContain( 'Anything you want to add? (optional)' );
	} );

	it( 'says what is sent and that it is linked to the site, and says no more', async () => {
		await draw();

		expect( container.textContent ).toContain(
			'Sends your answer and the plugin version, linked to this site by its Searcio connection. Nothing else is sent.'
		);
		expect( container.textContent.toLowerCase() ).not.toContain( 'anonym' );
	} );

	it( 'cannot be changed while the answer is being sent', async () => {
		await draw( { disabled: true } );

		expect( container.querySelector( 'textarea' ).disabled ).toBe( true );
		expect( [ ...container.querySelectorAll( 'input[type="radio"]' ) ].every( ( input ) => input.disabled ) ).toBe( true );
	} );
} );
