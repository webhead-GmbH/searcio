/**
 * The tours of the settings screen: what each says, which tab has which, and
 * that every note points at a part the screen really has.
 */
import fs from 'fs';
import path from 'path';

import { tourFor, tours } from './tours';

/** Every source file of the settings screen that draws something, joined. */
const screen = () => {
	const files = [];
	const walk = ( directory ) => {
		fs.readdirSync( directory, { withFileTypes: true } ).forEach( ( entry ) => {
			const full = path.join( directory, entry.name );

			if ( entry.isDirectory() ) {
				walk( full );
			} else if ( /\.js$/.test( entry.name ) && ! /\.test\.js$/.test( entry.name ) ) {
				files.push( fs.readFileSync( full, 'utf8' ) );
			}
		} );
	};

	walk( path.join( __dirname ) );

	return files.join( '\n' );
};

describe( 'tourFor', () => {
	it( 'is the tour of how to connect for the Connection tab of a site that is not connected', () => {
		expect( tourFor( 'connection', false ) ).toBe( 'settings.connection' );
	} );

	it( 'is none for the Connection tab of a site that is connected: it needs no telling how', () => {
		expect( tourFor( 'connection', true ) ).toBe( '' );
	} );

	it( 'is the tour of the first sync for the Sync tab of a site that is connected, and none before', () => {
		expect( tourFor( 'sync', true ) ).toBe( 'settings.sync' );
		expect( tourFor( 'sync', false ) ).toBe( '' );
	} );

	it( 'is none for a tab with no tour', () => {
		[ 'indexing', 'search-config', 'quizzes', 'placement', 'general' ].forEach( ( tab ) => {
			expect( tourFor( tab, true ) ).toBe( '' );
			expect( tourFor( tab, false ) ).toBe( '' );
		} );
	} );

	it( 'names tours that exist', () => {
		const all = tours();

		[ tourFor( 'connection', false ), tourFor( 'sync', true ) ].forEach( ( name ) => {
			expect( Array.isArray( all[ name ] ) ).toBe( true );
			expect( all[ name ].length ).toBeGreaterThan( 0 );
		} );
	} );
} );

describe( 'tours', () => {
	const all = tours();
	const steps = Object.entries( all ).flatMap( ( [ name, list ] ) => list.map( ( step ) => ( { name, ...step } ) ) );

	it( 'give each note a part, a title and words, with the words short enough to read at a glance', () => {
		steps.forEach( ( step ) => {
			expect( typeof step.target ).toBe( 'string' );
			expect( step.target ).not.toBe( '' );
			expect( step.title.trim() ).not.toBe( '' );
			expect( step.text.trim() ).not.toBe( '' );
			expect( step.text.length ).toBeLessThan( 320 );
		} );
	} );

	it( 'give a step only what the framework\'s tour reads', () => {
		steps.forEach( ( { name, ...step } ) => {
			Object.keys( step ).forEach( ( key ) => {
				expect( [ name, key ] ).toEqual( [ name, expect.stringMatching( /^(target|title|text|docs|placement)$/ ) ] );
			} );
		} );
	} );

	it( 'link only to the documentation, as pages and not as headings', () => {
		const linked = steps.filter( ( step ) => step.docs );

		expect( linked.length ).toBeGreaterThan( 0 );
		linked.forEach( ( step ) => {
			expect( step.docs ).toMatch( /^https:\/\/searcio\.com\/(en\/)?docs\/wordpress\/[a-z-]+$/ );
		} );
	} );

	it( 'ask for a side only that the Popover knows', () => {
		const sides = [ 'top', 'right', 'bottom', 'left' ].flatMap( ( side ) => [ side, `${ side }-start`, `${ side }-end` ] );

		steps.filter( ( step ) => step.placement ).forEach( ( step ) => {
			expect( sides ).toContain( step.placement );
		} );
	} );

	it( 'are named per tab, in a way the framework keeps', () => {
		Object.keys( all ).forEach( ( name ) => {
			expect( name ).toMatch( /^settings\.[a-z-]+$/ );
			expect( name ).toMatch( /^[a-z0-9][a-z0-9._-]{0,39}$/ );
		} );
	} );

	it( 'name each part by the data-tour it carries', () => {
		steps.forEach( ( step ) => {
			expect( step.target ).toMatch( /^\[data-tour="[a-z-]+"\]$/ );
		} );
	} );

	it( 'point at parts the screen draws: every data-tour a note names is on a component', () => {
		const source = screen();

		steps
			.map( ( step ) => /^\[data-tour="([a-z-]+)"\]$/.exec( step.target )?.[ 1 ] )
			.filter( ( part ) => part && ! part.startsWith( 'tab-' ) )
			.forEach( ( part ) => {
				expect( source ).toMatch( new RegExp( `(data-tour|tour)="${ part }"` ) );
			} );
	} );

	it( 'point at the Placement tab by the data-tour the tab strip gives each tab', () => {
		const source = screen();

		expect( steps.some( ( step ) => step.target === '[data-tour="tab-placement"]' ) ).toBe( true );
		expect( source ).toContain( "const PLACEMENT_TAB = 'placement';" );
		expect( source ).toContain( 'data-tour={`tab-${tab.name}`}' );
	} );

	it( 'say where the email is changed, which is what people did not see', () => {
		expect( all[ 'settings.connection' ].some( ( step ) => step.target === '[data-tour="connect-change-email"]' ) ).toBe( true );
	} );

	it( 'end the tour of how to connect with the setup a paid plan includes, for those who would rather not', () => {
		const connection = all[ 'settings.connection' ];
		const last = connection[ connection.length - 1 ];

		expect( last.target ).toBe( '[data-tour="connect-intro"]' );
		expect( last.text ).toMatch( /paid plan/ );
		expect( last.text ).toMatch( /free of charge/ );
	} );

	it( 'end the tour of the first sync on what comes after it: the search goes on the site', () => {
		const sync = all[ 'settings.sync' ];

		expect( sync[ sync.length - 1 ].target ).toBe( '[data-tour="tab-placement"]' );
		expect( sync.map( ( step ) => step.target ) ).toContain( '[data-tour="sync-start"]' );
	} );
} );
