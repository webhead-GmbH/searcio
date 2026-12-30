/**
 * The language a new quiz is made in. It starts in the one the admin works in,
 * although the site's languages may arrive after the dialog is open, and it
 * stays what was picked in the dialog.
 */
// eslint-disable-next-line import/no-extraneous-dependencies -- `@wordpress/element` does not export `act`.
import { act } from 'react';
import { createRoot } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';

import NewQuizModal from './NewQuizModal';

jest.mock( '@wordpress/api-fetch', () => jest.fn() );

// The house modal brings its motion and `@wordpress/components`. What is read
// here is what the dialog holds, and what its buttons do.
jest.mock( '../../../../components/Modal', () => ( { isOpen, children, actions } ) => (
	isOpen ? (
		<div role="dialog">
			{ children }
			{ actions.map( ( action ) => (
				<button type="button" key={ action.label } disabled={ action.disabled } aria-busy={ action.buttonProps?.isBusy } onClick={ action.onClick }>
					{ action.label }
				</button>
			) ) }
		</div>
	) : null
) );

const LANGUAGES = [
	{ code: 'en', name: 'English' },
	{ code: 'de', name: 'Deutsch' },
];

let container;
let root;

beforeAll( () => {
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
} );

beforeEach( () => {
	apiFetch.mockReset();
	apiFetch.mockResolvedValue( { id: 7 } );
	container = document.createElement( 'div' );
	document.body.appendChild( container );
	root = createRoot( container );
} );

afterEach( () => {
	act( () => root.unmount() );
	document.body.innerHTML = '';
} );

const render = ( props ) =>
	act( async () => root.render( <NewQuizModal onClose={ () => {} } onCreated={ () => {} } { ...props } /> ) );

const button = ( label ) => [ ...document.querySelectorAll( 'button' ) ].find( ( item ) => label === item.textContent );

const languageSelect = () => document.querySelector( '[role="combobox"]' );

const pick = async ( label ) => {
	await act( async () => languageSelect().click() );

	const option = [ ...document.querySelectorAll( '[role="option"]' ) ].find( ( element ) => label === element.textContent );

	await act( async () => {
		option.dispatchEvent( new MouseEvent( 'pointerdown', { bubbles: true } ) );
		option.click();
	} );
};

const addTheQuiz = async () => {
	const input = document.querySelector( 'input:not([type="hidden"]):not([aria-hidden="true"])' );
	const setValue = Object.getOwnPropertyDescriptor( window.HTMLInputElement.prototype, 'value' ).set;

	await act( async () => {
		setValue.call( input, 'Gift finder' );
		input.dispatchEvent( new Event( 'input', { bubbles: true } ) );
	} );
	await act( async () => button( 'Add the quiz' ).click() );
};

const sentLanguage = () => apiFetch.mock.calls[ 0 ][ 0 ].data.quiz.lang;

describe( 'NewQuizModal', () => {
	// The tab draws the dialog closed, before it knows the site's languages.
	const openWithoutLanguages = async () => {
		await render( { isOpen: false, languages: [] } );
		await render( { isOpen: true, languages: [] } );
	};

	it( 'starts in the admin\'s language when the languages arrive after it opened', async () => {
		await openWithoutLanguages();
		await render( { isOpen: true, languages: LANGUAGES, defaultLanguage: 'de' } );

		expect( languageSelect().textContent ).toBe( 'Deutsch (de)' );

		await addTheQuiz();

		expect( sentLanguage() ).toBe( 'de' );
	} );

	it( 'keeps "Every language" picked in the dialog', async () => {
		await openWithoutLanguages();
		await render( { isOpen: true, languages: LANGUAGES, defaultLanguage: 'de' } );
		await pick( 'Every language' );
		await render( { isOpen: true, languages: [ ...LANGUAGES ], defaultLanguage: 'de' } );

		expect( languageSelect().textContent ).toBe( 'Every language' );

		await addTheQuiz();

		expect( sentLanguage() ).toBeNull();
	} );

	it( 'starts anew in the admin\'s language when it is opened again', async () => {
		await render( { isOpen: true, languages: LANGUAGES, defaultLanguage: 'de' } );
		await pick( 'English (en)' );
		await render( { isOpen: false, languages: LANGUAGES, defaultLanguage: 'de' } );
		await render( { isOpen: true, languages: LANGUAGES, defaultLanguage: 'de' } );

		expect( languageSelect().textContent ).toBe( 'Deutsch (de)' );
	} );

	it( 'adds no quiz while the languages are still being read', async () => {
		await render( { isOpen: true, languages: [], isLoading: true } );

		expect( button( 'Add the quiz' ).disabled ).toBe( true );
		expect( button( 'Add the quiz' ).getAttribute( 'aria-busy' ) ).toBe( 'true' );

		// Enter in the name asks for the same, without the button.
		await addTheQuiz();
		await act( async () => {
			document.querySelector( 'input' ).dispatchEvent( new KeyboardEvent( 'keydown', { key: 'Enter', bubbles: true } ) );
		} );

		expect( apiFetch ).not.toHaveBeenCalled();
	} );
} );
