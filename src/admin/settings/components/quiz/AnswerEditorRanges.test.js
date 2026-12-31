/**
 * The ranges of an answer: one to a field. Of two on the same field only the
 * last one applies to the search, so the editor does not let a second one be
 * made, and shows both of a quiz that was saved with them.
 */
// eslint-disable-next-line import/no-extraneous-dependencies -- `@wordpress/element` does not export `act`.
import { act } from 'react';
import { createRoot, useState } from '@wordpress/element';

import AnswerEditor from './AnswerEditor';

// `@wordpress/components` loads packages that ship as ES modules only, which
// this suite does not run through Babel. The editor takes only buttons from it,
// and one that is disabled but accessible takes no click.
jest.mock( '@wordpress/components', () => ( {
	Button: ( { children, label, disabled, accessibleWhenDisabled, onClick } ) => (
		<button
			type="button"
			aria-label={ label }
			aria-disabled={ disabled && accessibleWhenDisabled ? true : undefined }
			disabled={ disabled && ! accessibleWhenDisabled }
			onClick={ disabled ? undefined : onClick }
		>
			{ children }
		</button>
	),
} ) );

const numbers = [ { value: '10', count: 1 } ];
const FACETS = { price: numbers, weight: numbers, length: numbers, color: [ { value: 'red', count: 1 } ] };

let container;
let root;
let stored;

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
	document.body.innerHTML = '';
} );

const Answer = ( { ranges, facetValues } ) => {
	const [ option, setOption ] = useState( { label: 'Cheap', next_question_id: null, tags_matched: [], keywords: '', ranges_matched: ranges } );

	stored = option;

	return (
		<AnswerEditor
			option={ option }
			index={ 0 }
			question={ { id: 'budget' } }
			questions={ [ { id: 'budget' } ] }
			facetValues={ facetValues }
			listPrefix="values"
			onChange={ setOption }
			onRemove={ () => {} }
		/>
	);
};

const draw = ( ranges = [], facetValues = FACETS ) =>
	act( async () => root.render( <Answer ranges={ ranges } facetValues={ facetValues } /> ) );

const addButton = () => [ ...container.querySelectorAll( 'button' ) ].find( ( button ) => 'Add a range' === button.textContent );
const addARange = () => act( async () => addButton().click() );
const fieldSelects = () => [ ...container.querySelectorAll( '.whsc-quiz-condition [role="combobox"]' ) ];
const open = ( at ) => act( async () => fieldSelects()[ at ].click() );
// The list of one select: a list closed before stays in the document here.
const options = ( at ) =>
	[ ...document.getElementById( fieldSelects()[ at ].getAttribute( 'aria-controls' ) ).querySelectorAll( '[role="option"]' ) ];
const rangedFields = () => stored.ranges_matched.map( ( range ) => range.field );

const pick = async ( at, label ) => {
	const option = options( at ).find( ( element ) => label === element.textContent );

	await act( async () => {
		option.dispatchEvent( new MouseEvent( 'pointerdown', { bubbles: true } ) );
		option.click();
	} );
};

describe( 'the ranges of an answer', () => {
	it( 'gives each new range a field that has none yet, until every numeric field has one', async () => {
		await draw();

		await addARange();
		await addARange();

		expect( rangedFields() ).toEqual( [ 'price', 'weight' ] );
		expect( addButton().getAttribute( 'aria-disabled' ) ).toBeNull();

		await addARange();

		expect( rangedFields() ).toEqual( [ 'price', 'weight', 'length' ] );
		expect( addButton().getAttribute( 'aria-disabled' ) ).toBe( 'true' );

		await addARange();

		expect( rangedFields() ).toEqual( [ 'price', 'weight', 'length' ] );
	} );

	it( 'does not offer a range the fields of the others', async () => {
		await draw( [ { field: 'price', min: 1, max: 2 }, { field: 'weight', min: 3, max: 4 } ] );

		await open( 0 );
		expect( options( 0 ).map( ( option ) => option.textContent ) ).toEqual( [ 'Price', 'Length' ] );
		await pick( 0, 'Length' );
		expect( rangedFields() ).toEqual( [ 'length', 'weight' ] );

		// The price is free again, for this range as for a new one.
		await open( 1 );
		expect( options( 1 ).map( ( option ) => option.textContent ) ).toEqual( [ 'Price', 'Weight' ] );
	} );

	it( 'shows both of two ranges saved on one field, so the extra one can be removed', async () => {
		await draw( [ { field: 'price', min: null, max: 50 }, { field: 'price', min: 100, max: null } ], { price: numbers } );

		expect( fieldSelects().map( ( select ) => select.textContent ) ).toEqual( [ 'Price', 'Price' ] );
		expect( addButton().getAttribute( 'aria-disabled' ) ).toBe( 'true' );

		await act( async () => container.querySelectorAll( 'button[aria-label="Remove the range"]' )[ 0 ].click() );

		expect( stored.ranges_matched ).toEqual( [ { field: 'price', min: 100, max: null } ] );
		expect( [ ...container.querySelectorAll( 'input[type="number"]' ) ].map( ( input ) => input.value ) ).toEqual( [ '100', '' ] );
	} );
} );
