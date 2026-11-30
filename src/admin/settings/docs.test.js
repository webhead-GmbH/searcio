/**
 * Where the documentation is: the page of a tab, in the language the screen was
 * told, and never a heading in it.
 */
const load = ( data ) => {
	let docs;

	jest.isolateModules( () => {
		window.searcioData = data;
		docs = require( './docs' );
	} );

	return docs;
};

afterEach( () => {
	delete window.searcioData;
} );

describe( 'docsUrl', () => {
	it( 'is the English documentation when the screen is not told otherwise', () => {
		expect( load( undefined ).docsUrl( 'sync' ) ).toBe( 'https://searcio.com/en/docs/wordpress/sync' );
	} );

	it( 'is the documentation of the language the screen is told', () => {
		const docs = load( { docs: { base: 'https://searcio.com/docs/wordpress/' } } );

		expect( docs.docsUrl( 'sync' ) ).toBe( 'https://searcio.com/docs/wordpress/sync' );
		expect( docs.docsHome() ).toBe( 'https://searcio.com/docs/wordpress/introduction' );
	} );
} );

describe( 'tabDocsUrl', () => {
	const docs = load( {} );

	it( 'is the page about each tab', () => {
		expect( docs.tabDocsUrl( 'sync' ) ).toBe( 'https://searcio.com/en/docs/wordpress/sync' );
		expect( docs.tabDocsUrl( 'indexing' ) ).toBe( 'https://searcio.com/en/docs/wordpress/indexing' );
		expect( docs.tabDocsUrl( 'search-config' ) ).toBe( 'https://searcio.com/en/docs/wordpress/search-config' );
		expect( docs.tabDocsUrl( 'quizzes' ) ).toBe( 'https://searcio.com/en/docs/wordpress/product-finder' );
		expect( docs.tabDocsUrl( 'placement' ) ).toBe( 'https://searcio.com/en/docs/wordpress/placement' );
		expect( docs.tabDocsUrl( 'general' ) ).toBe( 'https://searcio.com/en/docs/wordpress/general' );
	} );

	it( 'is "Install and connect" for the Connection tab of a site that is not connected, and "Account and connection" for one that is', () => {
		expect( docs.tabDocsUrl( 'connection', false ) ).toBe( 'https://searcio.com/en/docs/wordpress/installation' );
		expect( docs.tabDocsUrl( 'connection', true ) ).toBe( 'https://searcio.com/en/docs/wordpress/connection' );
		expect( docs.tabDocsUrl( 'connection' ) ).toBe( 'https://searcio.com/en/docs/wordpress/connection' );
	} );

	it( 'is nothing for a tab the documentation has no page about', () => {
		expect( docs.tabDocsUrl( 'something-else' ) ).toBe( '' );
	} );

	it( 'never names a heading of a page, which is called after its words and differs by language', () => {
		[ 'connection', 'indexing', 'sync', 'search-config', 'quizzes', 'placement', 'general' ].forEach( ( tab ) => {
			expect( docs.tabDocsUrl( tab ) ).not.toContain( '#' );
		} );
	} );
} );
