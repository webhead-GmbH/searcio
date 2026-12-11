/**
 * The tour: a note beside the part of a tab it is about.
 *
 * The Popover is a stand-in that draws its children in place, since where the
 * note is put is the browser's to say and what the note says and when it comes
 * and goes is the tour's.
 */
// eslint-disable-next-line import/no-extraneous-dependencies -- `@wordpress/element` wraps this React and does not pass `act` on.
import { act } from 'react';
import { createRoot } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';

jest.mock( '@wordpress/api-fetch', () => jest.fn( () => Promise.resolve( {} ) ) );
// The components package cannot be loaded by this suite (one of its dependencies is an ES module), and the
// tour needs only two of them: a button, and a note that is drawn where it is put.
const mockPlacements = [];

jest.mock( '@wordpress/components', () => {
	const { createElement, forwardRef } = require( '@wordpress/element' );

	return {
		Button: forwardRef( ( { children, onClick }, ref ) => createElement( 'button', { type: 'button', onClick, ref }, children ) ),
		Popover: ( { children, className, placement } ) => {
			mockPlacements.push( placement );

			return createElement( 'div', { className }, children );
		},
	};
} );

window.searcioData = { api: { toursPath: '/searcio/v1/tours/seen' } };

const GuidedTour = require( './GuidedTour' ).default;

const STEPS = [
	{ target: '[data-tour="one"]', title: 'First part', text: 'About the first part.' },
	{ target: '[data-tour="two"]', title: 'Second part', text: 'About the second part.', docs: 'https://searcio.com/en/docs/wordpress/sync' },
	{ target: '[data-tour="three"]', title: 'Third part', text: 'About the third part.' },
];

let container;
let root;
let count = 0;

/** A name of its own for each test: what a person has finished is kept for the page. */
const fresh = () => `tour-${ ++count }`;

const settle = () => act( async () => {
	await new Promise( ( resolve ) => setTimeout( resolve, 30 ) );
} );

const parts = ( ...names ) => {
	document.body.insertAdjacentHTML( 'beforeend', names.map( ( name ) => `<div data-tour="${ name }">${ name }</div>` ).join( '' ) );
};

const title = () => container.querySelector( '.searcio-guided-tour__title' )?.textContent ?? null;
const countText = () => container.querySelector( '.searcio-guided-tour__count' )?.textContent ?? null;
const button = ( label ) => [ ...container.querySelectorAll( 'button' ) ].find( ( candidate ) => candidate.textContent === label );
// Inside an act that waits a beat: the tour watches the document, and what it does about a change comes
// a microtask after the change.
const beat = () => new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

const click = ( label ) => act( async () => {
	button( label ).click();
	await beat();
} );

const mount = ( props ) => act( async () => {
	root.render( <GuidedTour steps={ STEPS } { ...props } /> );
	await beat();
} );

beforeEach( () => {
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
	window.HTMLElement.prototype.scrollIntoView = jest.fn();
	container = document.createElement( 'div' );
	document.body.appendChild( container );
	root = createRoot( container );
	apiFetch.mockClear();
} );

afterEach( () => {
	act( () => root.unmount() );
	document.body.innerHTML = '';
	window.history.replaceState( {}, '', '/' );
} );

describe( 'GuidedTour', () => {
	it( 'does not start by itself unless the screen says it is owed', async () => {
		parts( 'one', 'two', 'three' );
		await mount( { name: fresh() } );
		await settle();

		expect( title() ).toBeNull();
	} );

	it( 'starts by itself, at the first part, when it is owed', async () => {
		parts( 'one', 'two', 'three' );
		await mount( { name: fresh(), auto: true } );
		await settle();

		expect( title() ).toBe( 'First part' );
		expect( countText() ).toBe( '1 of 3' );
		expect( button( 'Back' ) ).toBeUndefined();
		expect( button( 'Skip the tour' ) ).toBeDefined();
	} );

	it( 'goes on and back, and says how far along it is', async () => {
		parts( 'one', 'two', 'three' );
		await mount( { name: fresh(), auto: true } );
		await settle();

		await click( 'Next' );
		expect( title() ).toBe( 'Second part' );
		expect( countText() ).toBe( '2 of 3' );

		await click( 'Back' );
		expect( title() ).toBe( 'First part' );
	} );

	it( 'ends on its last note with Done, and tells the server and the screen', async () => {
		const onFinish = jest.fn();
		const name = fresh();

		parts( 'one', 'two', 'three' );
		await mount( { name, auto: true, onFinish } );
		await settle();

		await click( 'Next' );
		await click( 'Next' );

		expect( title() ).toBe( 'Third part' );
		expect( button( 'Skip the tour' ) ).toBeUndefined();

		await click( 'Done' );

		expect( title() ).toBeNull();
		expect( onFinish ).toHaveBeenCalledWith( name );
		expect( apiFetch ).toHaveBeenCalledWith( {
			path: '/searcio/v1/tours/seen',
			method: 'POST',
			data: { tour: name },
			keepalive: true,
		} );
	} );

	it( 'is as good as finished when it is skipped', async () => {
		const onFinish = jest.fn();
		const name = fresh();

		parts( 'one', 'two', 'three' );
		await mount( { name, auto: true, onFinish } );
		await settle();
		await click( 'Skip the tour' );

		expect( title() ).toBeNull();
		expect( onFinish ).toHaveBeenCalledWith( name );
		expect( apiFetch ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not start by itself again once it has been finished in this page', async () => {
		const name = fresh();

		parts( 'one' );
		await mount( { name, auto: true, steps: [ STEPS[ 0 ] ] } );
		await settle();
		await click( 'Done' );

		await mount( { name, auto: true, steps: [ STEPS[ 0 ] ], ask: 0 } );
		await settle();

		expect( title() ).toBeNull();
	} );

	it( 'passes over a part that is not on the screen, and counts only the ones that are', async () => {
		parts( 'one', 'three' );
		await mount( { name: fresh(), auto: true } );
		await settle();

		expect( countText() ).toBe( '1 of 2' );

		await click( 'Next' );

		expect( title() ).toBe( 'Third part' );
		expect( countText() ).toBe( '2 of 2' );
	} );

	it( 'waits for the part its first note is about, and starts when it arrives', async () => {
		await mount( { name: fresh(), auto: true } );
		await settle();

		expect( title() ).toBeNull();

		parts( 'one', 'two', 'three' );
		await settle();

		expect( title() ).toBe( 'First part' );
	} );

	/** The tab strip is there before the tab's own parts are: a tour that began at its pointer would skip everything. */
	it( 'never begins at a note that only points on, however long it waits', async () => {
		jest.useFakeTimers();

		try {
			const steps = [ STEPS[ 0 ], STEPS[ 1 ], { ...STEPS[ 2 ], follows: true } ];

			parts( 'three' );
			await act( async () => {
				root.render( <GuidedTour name={ fresh() } auto steps={ steps } /> );
				await Promise.resolve();
			} );
			await act( async () => {
				jest.advanceTimersByTime( 10000 );
				await Promise.resolve();
			} );

			expect( title() ).toBeNull();

			parts( 'two' );
			await act( async () => {
				await Promise.resolve();
			} );

			expect( title() ).toBe( 'Second part' );
			expect( countText() ).toBe( '1 of 2' );

			await act( async () => {
				button( 'Next' ).click();
				await Promise.resolve();
			} );

			expect( title() ).toBe( 'Third part' );
		} finally {
			jest.useRealTimers();
		}
	} );

	it( 'begins at the first part that is there once it has waited long enough for the first', async () => {
		jest.useFakeTimers();

		try {
			parts( 'two', 'three' );
			await act( async () => {
				root.render( <GuidedTour name={ fresh() } auto steps={ STEPS } /> );
				await Promise.resolve();
			} );

			expect( title() ).toBeNull();

			await act( async () => {
				jest.advanceTimersByTime( 5000 );
				await Promise.resolve();
			} );

			expect( title() ).toBe( 'Second part' );
		} finally {
			jest.useRealTimers();
		}
	} );

	it( 'puts its note on the side a step asks for, and under the part otherwise', async () => {
		mockPlacements.length = 0;

		parts( 'one', 'two' );
		await mount( { name: fresh(), auto: true, steps: [ { ...STEPS[ 0 ], placement: 'right' }, STEPS[ 1 ] ] } );
		await settle();

		expect( mockPlacements.pop() ).toBe( 'right' );

		await click( 'Next' );

		expect( mockPlacements.pop() ).toBe( 'bottom-start' );
	} );

	it( 'marks the part a note is about, and takes the mark off when it moves on', async () => {
		parts( 'one', 'two', 'three' );
		await mount( { name: fresh(), auto: true } );
		await settle();

		expect( document.querySelector( '[data-tour="one"]' ).classList.contains( 'searcio-guided-tour-target' ) ).toBe( true );

		await click( 'Next' );

		expect( document.querySelector( '[data-tour="one"]' ).classList.contains( 'searcio-guided-tour-target' ) ).toBe( false );
		expect( document.querySelector( '[data-tour="two"]' ).classList.contains( 'searcio-guided-tour-target' ) ).toBe( true );
	} );

	it( 'offers the page of the documentation that a note names, in a new tab', async () => {
		parts( 'one', 'two', 'three' );
		await mount( { name: fresh(), auto: true } );
		await settle();

		expect( container.querySelector( '.searcio-guided-tour__docs a' ) ).toBeNull();

		await click( 'Next' );

		const link = container.querySelector( '.searcio-guided-tour__docs a' );

		expect( link.getAttribute( 'href' ) ).toBe( 'https://searcio.com/en/docs/wordpress/sync' );
		expect( link.getAttribute( 'target' ) ).toBe( '_blank' );
	} );

	/** A button that opens a dialog is what a note points at: the note must not be drawn over the dialog. */
	it( 'stands aside while a dialog is open, and comes back when it closes', async () => {
		parts( 'one', 'two', 'three' );
		await mount( { name: fresh(), auto: true } );
		await settle();

		expect( title() ).toBe( 'First part' );

		document.body.insertAdjacentHTML( 'beforeend', '<div class="components-modal__screen-overlay"></div>' );
		await settle();

		expect( title() ).toBeNull();

		document.querySelector( '.components-modal__screen-overlay' ).remove();
		await settle();

		expect( title() ).toBe( 'First part' );
	} );

	/** The button that starts a sync is replaced by what it started. */
	it( 'goes on to the next part when the one it points at has left the screen', async () => {
		parts( 'one', 'two', 'three' );
		await mount( { name: fresh(), auto: true } );
		await settle();

		await click( 'Next' );
		expect( title() ).toBe( 'Second part' );

		document.querySelector( '[data-tour="two"]' ).remove();
		await settle();

		expect( title() ).toBe( 'Third part' );
	} );

	it( 'ends when the part it points at has left the screen and no part is left', async () => {
		const onFinish = jest.fn();

		parts( 'one' );
		await mount( { name: fresh(), auto: true, steps: [ STEPS[ 0 ] ], onFinish } );
		await settle();

		document.querySelector( '[data-tour="one"]' ).remove();
		await settle();

		expect( title() ).toBeNull();
		expect( onFinish ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'starts again, from the first note, when somebody asks for it', async () => {
		const name = fresh();

		parts( 'one', 'two', 'three' );
		await mount( { name, auto: true, ask: 0 } );
		await settle();
		await click( 'Next' );
		await click( 'Skip the tour' );

		expect( title() ).toBeNull();

		await mount( { name, auto: true, ask: 1 } );
		await settle();

		expect( title() ).toBe( 'First part' );
	} );

	it( 'starts when the address asks for it, and takes the request out of the address', async () => {
		window.history.replaceState( {}, '', '/?page=searcio&tour=1' );
		parts( 'one', 'two', 'three' );

		await mount( { name: fresh() } );
		await settle();

		expect( title() ).toBe( 'First part' );

		await click( 'Skip the tour' );

		expect( window.location.search ).toBe( '?page=searcio' );
	} );
} );
