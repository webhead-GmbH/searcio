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
		expect( tourFor( 'connection', false ) ).toBe( 'connect' );
	} );

	it( 'is none for the Connection tab of a site that is connected: it needs no telling how', () => {
		expect( tourFor( 'connection', true ) ).toBe( '' );
	} );

	it( 'is the tour of the first sync for the Sync tab, connected or not', () => {
		expect( tourFor( 'sync', true ) ).toBe( 'sync' );
		expect( tourFor( 'sync', false ) ).toBe( 'sync' );
	} );

	it( 'is none for a tab with no tour', () => {
		[ 'indexing', 'search-config', 'quizzes', 'placement', 'general' ].forEach( ( tab ) => {
			expect( tourFor( tab, true ) ).toBe( '' );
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

	it( 'name what they call a tour in a way the server keeps', () => {
		Object.keys( all ).forEach( ( name ) => {
			expect( name ).toMatch( /^[a-z0-9][a-z0-9._-]{0,39}$/ );
		} );
	} );

	it( 'point at parts the screen draws: every data-tour a note names is on a component', () => {
		const source = screen();

		steps
			.map( ( step ) => /^\[data-tour="([a-z-]+)"\]$/.exec( step.target )?.[ 1 ] )
			.filter( Boolean )
			.forEach( ( part ) => {
				expect( source ).toContain( `data-tour="${ part }"` );
			} );
	} );

	it( 'point at the Placement tab by the class the tab strip gives it', () => {
		const source = screen();

		expect( steps.some( ( step ) => step.target === '[role="tab"].tab-placement' ) ).toBe( true );
		expect( source ).toContain( "const PLACEMENT_TAB = 'placement';" );
		expect( source ).toContain( 'tab-${tab.name}' );
	} );

	it( 'link only to the documentation, as pages and not as headings', () => {
		steps.filter( ( step ) => step.docs ).forEach( ( step ) => {
			expect( step.docs ).toMatch( /^https:\/\/searcio\.com\/(en\/)?docs\/wordpress\/[a-z-]+$/ );
		} );
	} );

	it( 'never begin a tour at a note that only points on', () => {
		Object.values( all ).forEach( ( list ) => {
			expect( list[ 0 ].follows ).toBeFalsy();
		} );

		expect( all.sync.find( ( step ) => step.target === '[role="tab"].tab-placement' ).follows ).toBe( true );
	} );

	it( 'ask for a side only that the Popover knows', () => {
		const sides = [ 'top', 'right', 'bottom', 'left' ].flatMap( ( side ) => [ side, `${ side }-start`, `${ side }-end` ] );

		steps.filter( ( step ) => step.placement ).forEach( ( step ) => {
			expect( sides ).toContain( step.placement );
		} );
	} );

	it( 'say where the email is changed, which is what people did not see', () => {
		const connect = all.connect;

		expect( connect.some( ( step ) => step.target === '[data-tour="connect-change-email"]' ) ).toBe( true );
	} );

	it( 'end the tour of the first sync on the step that follows it: the search goes on the site', () => {
		const sync = all.sync;

		expect( sync[ sync.length - 1 ].target ).toBe( '[role="tab"].tab-placement' );
		expect( sync.map( ( step ) => step.target ) ).toContain( '[data-tour="sync-start"]' );
	} );
} );
