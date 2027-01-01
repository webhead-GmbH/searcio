/**
 * The values answers pick from are counted in the quiz's language: a German
 * quiz showed the counts of the English products too.
 */
// eslint-disable-next-line import/no-extraneous-dependencies -- `@wordpress/element` does not export `act`.
import { act } from 'react';
import { createRoot } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';

import { forgetAll } from '../../remote';
import useFacetValues from './useFacetValues';

jest.mock( '@wordpress/api-fetch', () => jest.fn() );

const PATH = '/searcio/v1/quizzes/facet-values';
const values = ( count ) => ( { values: { categories: [ { value: 'Camping', count } ] } } );

let root;
let seen;

const Probe = ( { lang } ) => {
	seen = useFacetValues( lang );

	return null;
};

const draw = ( lang ) => act( async () => root.render( <Probe lang={ lang } /> ) );

beforeAll( () => {
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
} );

beforeEach( () => {
	root = createRoot( document.createElement( 'div' ) );
	apiFetch.mockReset();
	forgetAll();
} );

afterEach( () => act( () => root.unmount() ) );

describe( 'useFacetValues', () => {
	it( 'waits for the quiz, then asks in its language', async () => {
		apiFetch.mockResolvedValue( values( 3 ) );

		await draw( undefined );
		expect( apiFetch ).not.toHaveBeenCalled();
		expect( seen ).toBeNull();

		await draw( 'de' );
		expect( apiFetch ).toHaveBeenCalledWith( { path: `${ PATH }?lang=de` } );
		expect( seen ).toEqual( values( 3 ).values );
	} );

	it( 'asks for every language without naming one', async () => {
		apiFetch.mockResolvedValue( values( 5 ) );

		await draw( null );

		expect( apiFetch ).toHaveBeenCalledWith( { path: PATH } );
	} );

	it( 'counts anew in another language, with the earlier counts on screen until then', async () => {
		let answer;
		apiFetch.mockResolvedValueOnce( values( 3 ) ).mockImplementationOnce( () => new Promise( ( resolve ) => {
			answer = resolve;
		} ) );

		await draw( 'de' );
		await draw( 'en' );

		expect( apiFetch ).toHaveBeenLastCalledWith( { path: `${ PATH }?lang=en` } );
		expect( seen ).toEqual( values( 3 ).values );

		await act( async () => answer( values( 7 ) ) );

		expect( seen ).toEqual( values( 7 ).values );
	} );

	it( 'leaves the editor without values when they cannot be read', async () => {
		apiFetch.mockRejectedValue( new Error( 'Unavailable' ) );

		await draw( 'de' );

		expect( seen ).toEqual( {} );
	} );
} );
