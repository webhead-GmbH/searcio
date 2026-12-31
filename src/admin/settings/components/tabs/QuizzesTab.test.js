/**
 * "Add a quiz" can be pressed before the site's languages have arrived. The
 * dialog learns that they are still on their way, and then which one the
 * admin works in.
 */
// eslint-disable-next-line import/no-extraneous-dependencies -- `@wordpress/element` does not export `act`.
import { act } from 'react';
import { createRoot } from '@wordpress/element';

import QuizzesTab from './QuizzesTab';
import { readOnce } from '../../remote';

jest.mock( '../../remote', () => ( { readOnce: jest.fn() } ) );
jest.mock( '../TabIntro', () => () => null );
jest.mock( '../quiz/QuizEditor', () => () => null );
jest.mock( '../quiz/QuizList', () => ( { onCreate } ) => <button type="button" onClick={ onCreate }>Add a quiz</button> );
jest.mock( '../quiz/NewQuizModal', () => ( { isOpen, isLoading, languages, defaultLanguage } ) => (
	isOpen ? <output>{ JSON.stringify( { isLoading, languages: languages.length, defaultLanguage } ) }</output> : null
) );

let container;
let root;

beforeAll( () => {
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
} );

beforeEach( () => {
	container = document.createElement( 'div' );
	document.body.appendChild( container );
	root = createRoot( container );
} );

afterEach( () => {
	act( () => root.unmount() );
	container.remove();
} );

const dialog = () => JSON.parse( container.querySelector( 'output' ).textContent );

const openBeforeTheCatalog = async () => {
	let answer;
	let refuse;

	readOnce.mockReturnValue( new Promise( ( resolve, reject ) => {
		answer = resolve;
		refuse = reject;
	} ) );

	await act( async () => root.render( <QuizzesTab /> ) );
	await act( async () => container.querySelector( 'button' ).click() );

	return { answer, refuse };
};

describe( 'QuizzesTab', () => {
	it( 'hands the dialog the languages and the admin\'s own once they are read', async () => {
		const { answer } = await openBeforeTheCatalog();

		expect( dialog() ).toEqual( { isLoading: true, languages: 0, defaultLanguage: null } );

		await act( async () => answer( { languages: { active: true, current: 'de', available: [ { code: 'en' }, { code: 'de' } ] } } ) );

		expect( dialog() ).toEqual( { isLoading: false, languages: 2, defaultLanguage: 'de' } );
	} );

	it( 'stops waiting when the languages cannot be read', async () => {
		const { refuse } = await openBeforeTheCatalog();

		await act( async () => refuse( new Error( 'offline' ) ) );

		expect( dialog() ).toEqual( { isLoading: false, languages: 0, defaultLanguage: null } );
	} );
} );
