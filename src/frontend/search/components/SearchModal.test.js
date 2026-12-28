/**
 * The counts on the type buttons are those of the search on screen. Asked for
 * one type, Searcio counts that type alone, so the others are asked for apart.
 */
const CATALOGUE = {
	'': { product: 40, post: 20, page: 6 },
	wool: { product: 13, post: 3 },
	headp: { product: 8, post: 2 },
	headphones: { product: 5, post: 1 },
	speakers: { product: 4, page: 2 },
};

/** What the service counts with the brand picked, for the same words. */
const WITH_BRAND = { product: 2 };

let act;
let createElement;
let SearchModal;
let root;
let requests;
let held;
let refuseCounts;
let brands;
// Which answers rank by meaning, as AI search does: their counts are not exact.
let byMeaning;

const sleep = ( ms ) => new Promise( ( resolve ) => window.setTimeout( resolve, ms ) );

const settle = ( ms = 10 ) => act( () => sleep( ms ) );

/** Waits for `check` to stop throwing, as long as a slow machine needs. */
const until = async ( check ) => {
	const deadline = Date.now() + 3000;

	while ( Date.now() < deadline ) {
		try {
			check();

			return;
		} catch ( error ) {
			await settle();
		}
	}

	check();
};

/** `/search` as the service answers it: `facets.types` covers the types asked for. */
const searchAnswer = ( url ) => {
	const words = url.searchParams.get( 'q' ) || '';
	const counts = url.searchParams.get( 'filter[brand]' ) ? WITH_BRAND : CATALOGUE[ words ] || {};
	const asked = url.searchParams.get( 'type' )?.split( ',' ) || Object.keys( counts );
	const types = asked.filter( ( value ) => counts[ value ] ).map( ( value ) => ( { value, count: counts[ value ] } ) );

	return {
		query: words,
		search_id: 'search-test',
		total: types.reduce( ( sum, { count } ) => sum + count, 0 ),
		total_exact: ! byMeaning( url ),
		page: 1,
		hits: types.map( ( { value } ) => ( { id: `${ words }-${ value }`, source: { type: value, title: `${ words } ${ value }`, url: 'https://shop.test/hit' } } ) ),
		facets: { types, ...( brands ? { brand: [ { value: 'Acme', count: 2 } ] } : {} ) },
	};
};

const respond = ( body, status = 200 ) => ( { ok: status < 400, status, json: async () => body } );

/** A count: the search on screen again, with no type and for one result. */
const isCount = ( url ) => '1' === url.searchParams.get( 'per_page' );

const counted = () => requests.filter( isCount );

const fakeFetch = async ( address, { signal } = {} ) => {
	const url = new URL( address );
	const path = url.pathname.replace( '/api/v1', '' );

	if ( '/search' !== path ) {
		return respond( { capabilities: {}, popular: [], suggestions: [] } );
	}

	requests.push( url );

	// A second request is answered after the screen has drawn the first, as
	// one over a network is.
	if ( isCount( url ) ) {
		await sleep( 30 );
	}

	if ( held?.matches( url ) ) {
		await new Promise( ( resolve, reject ) => {
			held.gate.then( resolve );
			signal?.addEventListener( 'abort', () => reject( new DOMException( 'Aborted', 'AbortError' ) ) );
		} );
	}

	if ( refuseCounts && isCount( url ) ) {
		return respond( { message: 'Too many requests.' }, 429 );
	}

	return respond( searchAnswer( url ) );
};

/** Holds the answers of the requests that match until `release()` is called. */
const hold = ( matches ) => {
	let release;

	held = { matches, gate: new Promise( ( resolve ) => {
		release = resolve;
	} ) };

	return release;
};

const field = () => document.querySelector( '.whsc-search-input__field' );

const typeButton = ( label ) => [ ...document.querySelectorAll( '.whsc-type' ) ]
	.find( ( button ) => button.querySelector( '.whsc-facet__label' ).textContent === label );

/** The number on a type button, or `null` where it shows none. */
const countOn = ( label ) => typeButton( label ).querySelector( '.whsc-facet__count' )?.textContent ?? null;

const type = ( words ) => act( () => {
	const { set } = Object.getOwnPropertyDescriptor( window.HTMLInputElement.prototype, 'value' );

	set.call( field(), words );
	field().dispatchEvent( new window.Event( 'input', { bubbles: true } ) );
} );

const click = ( element ) => act( () => element.click() );

const searchFor = async ( words ) => {
	await type( words );
	await act( async () => {
		field().dispatchEvent( new window.KeyboardEvent( 'keydown', { key: 'Enter', bubbles: true } ) );
	} );
	await until( () => expect( document.querySelector( '.whsc-results' )?.textContent ).toContain( `${ words } product` ) );
};

/** Searches all types, then presses "Products". */
const searchWithinProducts = async ( words ) => {
	await searchFor( words );
	await click( typeButton( 'Products' ) );
	await until( () => expect( typeButton( 'Products' ).getAttribute( 'aria-pressed' ) ).toBe( 'true' ) );
	await until( () => expect( requests.some( ( url ) => 'product' === url.searchParams.get( 'type' ) && words === url.searchParams.get( 'q' ) ) ).toBe( true ) );
	await until( () => expect( document.querySelector( '.whsc-results' ).textContent ).not.toContain( `${ words } post` ) );
};

const open = async ( { searchTrigger = 'submit', facets = [], config = {}, ...props } = {} ) => {
	brands = facets.length > 0;
	window.searcioFrontend = {
		endpoint: 'https://searcio.test/api/v1',
		searchKey: 'sk_test',
		typeLabels: { product: 'Products', post: 'Posts', page: 'Pages' },
		hasProducts: true,
		documentTypes: { product: 'product' },
		facets,
		...config,
	};

	jest.resetModules();
	( { act } = require( 'react' ) );

	const element = require( '@wordpress/element' );

	createElement = element.createElement;
	SearchModal = require( './SearchModal' ).default;

	const container = document.body.appendChild( document.createElement( 'div' ) );

	root = element.createRoot( container );

	await act( async () => root.render(
		createElement( SearchModal, {
			searchTrigger,
			showCount: true,
			placeholder: 'Search',
			onRequestClose: () => {},
			...props,
		} )
	) );
};

beforeEach( () => {
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
	requests = [];
	held = null;
	refuseCounts = false;
	brands = false;
	byMeaning = () => false;
	window.localStorage.clear();
	window.sessionStorage.clear();
	window.matchMedia = () => ( { matches: false, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} } );
	global.fetch = jest.fn( fakeFetch );
} );

afterEach( async () => {
	await act( async () => root.unmount() );
	document.body.innerHTML = '';
	delete window.searcioFrontend;
} );

describe( 'SearchModal type counts', () => {
	// Real timers: a pick, a search as you type and a count each wait a moment.
	jest.setTimeout( 30000 );

	it( 'counts every type for the words on screen while a type is pressed', async () => {
		await open();
		await searchWithinProducts( 'wool' );
		await searchFor( 'headphones' );

		await until( () => expect( [ countOn( 'Products' ), countOn( 'Posts' ) ] ).toEqual( [ '5', '1' ] ) );
		expect( typeButton( 'Posts' ).disabled ).toBe( false );
		expect( counted() ).toHaveLength( 1 );
		expect( Object.fromEntries( counted()[ 0 ].searchParams ) ).toMatchObject( { q: 'headphones', live: '1', sort: 'newest' } );
		expect( counted()[ 0 ].searchParams.has( 'type' ) ).toBe( false );
	} );

	it( 'asks for no counts a search has given already', async () => {
		await open();
		await searchWithinProducts( 'wool' );
		await settle( 50 );

		expect( [ countOn( 'Products' ), countOn( 'Posts' ) ] ).toEqual( [ '13', '3' ] );
		expect( counted() ).toHaveLength( 0 );
	} );

	it( 'shows no number while a count is on its way, and keeps the type open', async () => {
		await open();
		await searchWithinProducts( 'wool' );

		const release = hold( isCount );

		await searchFor( 'headphones' );
		await until( () => expect( counted() ).toHaveLength( 1 ) );

		expect( countOn( 'Products' ) ).toBe( '5' );
		expect( countOn( 'Posts' ) ).toBeNull();
		expect( typeButton( 'Posts' ).disabled ).toBe( false );

		await act( async () => release() );
		await until( () => expect( countOn( 'Posts' ) ).toBe( '1' ) );
	} );

	it( 'leaves the number off when the count is refused, and says nothing of it', async () => {
		await open();
		await searchWithinProducts( 'wool' );
		refuseCounts = true;
		await searchFor( 'headphones' );
		await until( () => expect( counted() ).toHaveLength( 1 ) );
		await settle( 50 );

		expect( countOn( 'Products' ) ).toBe( '5' );
		expect( countOn( 'Posts' ) ).toBeNull();
		expect( document.querySelector( '.whsc-search-error' ) ).toBeNull();
	} );

	it( 'drops the count of a search that has been left behind', async () => {
		await open();
		await searchWithinProducts( 'wool' );

		const release = hold( ( url ) => isCount( url ) && 'headphones' === url.searchParams.get( 'q' ) );

		await searchFor( 'headphones' );
		await until( () => expect( counted() ).toHaveLength( 1 ) );
		await searchFor( 'wool' );
		await act( async () => release() );
		await settle( 50 );

		expect( [ countOn( 'Products' ), countOn( 'Posts' ) ] ).toEqual( [ '13', '3' ] );
	} );

	it( 'offers a type only the new search has', async () => {
		await open();
		await searchWithinProducts( 'wool' );
		await searchFor( 'speakers' );

		await until( () => expect( countOn( 'Pages' ) ).toBe( '2' ) );
		expect( countOn( 'Posts' ) ).toBe( '0' );
		expect( typeButton( 'Posts' ).disabled ).toBe( true );
	} );

	it( 'counts a search by meaning by meaning too', async () => {
		byMeaning = () => true;
		await open();
		await searchWithinProducts( 'wool' );
		await searchFor( 'headphones' );

		await until( () => expect( countOn( 'Posts' ) ).toBe( '1' ) );
		expect( counted()[ 0 ].searchParams.has( 'sort' ) ).toBe( false );
	} );

	it( 'shows no number where the count was ranked another way than the results', async () => {
		byMeaning = isCount;
		await open();
		await searchWithinProducts( 'wool' );
		await searchFor( 'headphones' );
		await until( () => expect( counted() ).toHaveLength( 1 ) );
		await settle( 80 );

		expect( countOn( 'Products' ) ).toBe( '5' );
		expect( countOn( 'Posts' ) ).toBeNull();
	} );

	it( 'counts again when a filter is picked under a type', async () => {
		await open( { facets: [ { field: 'brand' } ] } );
		await searchWithinProducts( 'wool' );
		await click( document.querySelector( '.whsc-filter-btn[data-field="brand"]' ) );
		await click( document.querySelector( 'input[type="checkbox"]' ) );

		await until( () => expect( [ countOn( 'Products' ), countOn( 'Posts' ) ] ).toEqual( [ '2', '0' ] ) );
		expect( counted() ).toHaveLength( 1 );
		expect( counted()[ 0 ].searchParams.get( 'filter[brand]' ) ).toBe( 'Acme' );
	} );

	it( 'counts a search as you type once it has settled, not on the way to it', async () => {
		await open( { searchTrigger: 'type' } );
		await searchWithinProducts( 'wool' );

		await type( 'headp' );
		await until( () => expect( requests.some( ( url ) => 'headp' === url.searchParams.get( 'q' ) ) ).toBe( true ) );
		await type( 'headphones' );

		await until( () => expect( countOn( 'Posts' ) ).toBe( '1' ) );
		expect( counted().map( ( url ) => url.searchParams.get( 'q' ) ) ).toEqual( [ 'headphones' ] );
	} );

	it( 'keeps the counts of the last search off the highlights', async () => {
		await open();
		await searchFor( 'wool' );
		await type( '' );

		await until( () => expect( document.querySelector( '.whsc-results' ) ).toBeNull() );
		expect( [ countOn( 'Products' ), countOn( 'Posts' ) ] ).toEqual( [ null, null ] );
		expect( typeButton( 'Posts' ).disabled ).toBe( false );
	} );

	it( 'counts the highlights where they hold every type, as without a shop', async () => {
		await open( { config: { hasProducts: false, currentLang: 'de', enabledLanguages: [ 'de', 'en' ] } } );

		await until( () => expect( [ countOn( 'Products' ), countOn( 'Posts' ), countOn( 'Pages' ) ] ).toEqual( [ '40', '20', '6' ] ) );
		expect( requests[ 0 ].searchParams.get( 'filter[lang]' ) ).toBe( 'de' );
		expect( counted() ).toHaveLength( 0 );
	} );

	it( 'does not count a shop\'s highlights, which are products alone, as every type', async () => {
		// A link to one type, with no words: the highlights are loaded first.
		await open( { initialQuery: '', initialShare: { types: [ 'post' ] } } );

		await until( () => expect( typeButton( 'Pages' ) ).toBeDefined() );
		await until( () => expect( [ countOn( 'Products' ), countOn( 'Posts' ), countOn( 'Pages' ) ] ).toEqual( [ '40', '20', '6' ] ) );
	} );
} );
