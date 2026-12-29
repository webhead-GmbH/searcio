/**
 * The search window's field while the visitor types: a search that runs as
 * they go (`searchTrigger` = `type`) never writes over what is in it.
 */
// eslint-disable-next-line import/no-extraneous-dependencies -- `@wordpress/element` wraps this React and does not pass `act` on.
import { act } from 'react';
import { createRoot } from '@wordpress/element';

import SearchModal from './SearchModal';
import { search, suggest } from '../../../utils/api';

jest.mock( '../../../utils/api', () => ( {
	currentLangFilter: () => '',
	fetchCardTemplates: jest.fn( () => Promise.resolve( { templates: [] } ) ),
	fetchHighlights: jest.fn( () => Promise.resolve( { hits: [] } ) ),
	fetchPopularSearches: jest.fn( () => Promise.resolve( { popular: [] } ) ),
	fetchStorefrontConfig: jest.fn( () => Promise.resolve( { capabilities: {} } ) ),
	getConfig: () => ( {} ),
	isConfigured: () => true,
	isLanguageSupported: () => true,
	isPreview: () => false,
	search: jest.fn( () => Promise.resolve( { hits: [], total: 0 } ) ),
	suggest: jest.fn( () => Promise.resolve( { suggestions: [] } ) ),
	trackClick: jest.fn(),
	visualSearch: jest.fn(),
} ) );

let container;
let root;

beforeEach( () => {
	jest.useFakeTimers();
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
	container = document.createElement( 'div' );
	document.body.appendChild( container );
	root = createRoot( container );
	window.matchMedia = () => ( {
		matches: true,
		addEventListener() {},
		removeEventListener() {},
		addListener() {},
		removeListener() {},
	} );
	search.mockClear();
} );

afterEach( () => {
	act( () => root.unmount() );
	container.remove();
	document.body.className = '';
	jest.useRealTimers();
} );

const field = () => document.querySelector( '.whsc-search-input__field' );

// React tracks the value of a field: assigned directly, it never hears of it.
const setNativeValue = Object.getOwnPropertyDescriptor( window.HTMLInputElement.prototype, 'value' ).set;

const type = ( value ) => act( () => {
	setNativeValue.call( field(), value );
	field().dispatchEvent( new Event( 'input', { bubbles: true } ) );
} );

const advance = ( ms ) => act( async () => {
	await jest.advanceTimersByTimeAsync( ms );
} );

const render = () => act( () => root.render(
	<SearchModal
		scopeType=""
		placeholder="Search"
		searchTrigger="type"
		instanceClass=""
		onRequestClose={ () => {} }
	/>
) );

describe( 'SearchModal while typing', () => {
	it( 'keeps a space typed before the live search of the word goes out', async () => {
		render();

		type( 'Jacke' );
		await advance( 90 );
		type( 'Jacke ' );
		await advance( 300 );

		expect( search ).toHaveBeenCalledTimes( 1 );
		expect( search ).toHaveBeenCalledWith( 'Jacke', expect.objectContaining( { live: true } ) );
		expect( field().value ).toBe( 'Jacke ' );
	} );

	it( 'puts the words of a suggestion the visitor picks in the field', async () => {
		suggest.mockResolvedValueOnce( { suggestions: [ 'jacket damen' ] } );
		render();

		type( 'jac' );
		await advance( 150 );
		await act( async () => {
			document.querySelector( '.whsc-suggestion' ).click();
		} );
		await advance( 300 );

		expect( field().value ).toBe( 'jacket damen' );
		expect( search ).toHaveBeenCalledWith( 'jacket damen', expect.objectContaining( { live: false } ) );
	} );
} );
