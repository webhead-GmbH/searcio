/**
 * What an answer's editor says, read with the translations the plugin ships.
 *
 * The lower end of a range and the source of a field on the Indexing tab are
 * both "From" in English. They shared one translation, so the range was
 * labelled "source" in every other language.
 */
// eslint-disable-next-line import/no-extraneous-dependencies -- `@wordpress/element` does not export `act`.
import { act } from 'react';
import { createRoot } from '@wordpress/element';
import { resetLocaleData } from '@wordpress/i18n';

import AnswerEditor from './AnswerEditor';
import { CustomFieldRow } from '../tabs/IndexingTab';

const fs = require( 'fs' );
const path = require( 'path' );
const { createHash } = require( 'crypto' );

// `@wordpress/components` loads packages that ship as ES modules only, which
// this suite does not run through Babel. The editor takes only buttons from it.
jest.mock( '@wordpress/components', () => ( {
	Button: ( { children, label } ) => <button type="button" aria-label={ label }>{ children }</button>,
	ToggleControl: () => null,
} ) );

const HINT = 'A product has to match every condition of the answer. Of several values of one filter it needs only one, unless Search Config sets that filter to All (AND).';

// Each locale's words for the lower end of a range and for a field's source.
const WORDS = {
	de_DE: [ 'Von', 'Quelle' ],
	de_DE_formal: [ 'Von', 'Quelle' ],
	de_AT: [ 'Von', 'Quelle' ],
	de_CH: [ 'Von', 'Quelle' ],
	de_CH_informal: [ 'Von', 'Quelle' ],
	es_ES: [ 'Desde', 'Origen' ],
	fr_FR: [ 'De', 'Source' ],
	it_IT: [ 'Da', 'Origine' ],
	pl_PL: [ 'Od', 'Źródło' ],
};

const LANGUAGES = path.resolve( __dirname, '../../../../../languages' );
const BUNDLE = createHash( 'md5' ).update( 'public/bundle.settings.js' ).digest( 'hex' );

const shipped = ( locale ) =>
	JSON.parse( fs.readFileSync( path.join( LANGUAGES, `searcio-${ locale }-${ BUNDLE }.json` ), 'utf8' ) ).locale_data.messages;

const ANSWER = {
	label: 'Cheap',
	next_question_id: null,
	tags_matched: [],
	keywords: '',
	ranges_matched: [ { field: 'price', min: 10, max: 50 } ],
};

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
	document.body.innerHTML = '';
	resetLocaleData( {}, 'searcio' );
} );

const drawAnswer = () =>
	act( async () => root.render(
		<AnswerEditor
			option={ ANSWER }
			index={ 0 }
			question={ { id: 'budget' } }
			questions={ [ { id: 'budget' } ] }
			facetValues={ { price: [ { value: '10', count: 1 } ] } }
			listPrefix="values"
			onChange={ () => {} }
			onRemove={ () => {} }
		/>
	) );

/** The labels of the number fields: the two ends of the range. */
const rangeLabels = () =>
	[ ...container.querySelectorAll( 'input[type="number"]' ) ].map( ( input ) => input.labels[ 0 ].textContent );

const hint = () => container.querySelector( '.whsc-quiz-conditions__hint' ).textContent;

describe( 'AnswerEditor', () => {
	it( 'labels the range and says what a product has to match', async () => {
		await drawAnswer();

		expect( rangeLabels() ).toEqual( [ 'From', 'To' ] );
		expect( hint() ).toBe( HINT );
	} );

	it.each( Object.entries( WORDS ) )( 'does so in %s, with a word of its own for the lower end', async ( locale, [ lower, source ] ) => {
		const messages = shipped( locale );

		resetLocaleData( messages, 'searcio' );
		await drawAnswer();

		expect( rangeLabels()[ 0 ] ).toBe( lower );
		expect( messages[ HINT ] ).toBeDefined();
		expect( hint() ).toBe( messages[ HINT ][ 0 ] );

		await act( async () => root.render( <CustomFieldRow field={ { as: 'brand', source: 'meta:' } } taxonomies={ [] } onChange={ () => {} } onRemove={ () => {} } /> ) );

		const labelled = container.querySelector( '[role="combobox"]' ).getAttribute( 'aria-labelledby' ).split( ' ' );

		expect( labelled.map( ( id ) => document.getElementById( id )?.textContent ?? '' ).join( ' ' ).trim() ).toBe( source );
	} );
} );
