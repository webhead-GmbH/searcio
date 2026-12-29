/**
 * What the Connection tab reads out while an email that already has an account
 * waits for its link. The tab connects by itself then, so asking for pasted
 * keys belongs only to the states where it cannot.
 */
// eslint-disable-next-line import/no-extraneous-dependencies -- `@wordpress/element` does not export `act`.
import { act } from 'react';
import { createRoot } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import { speak } from '@wordpress/a11y';

import SettingsContext from '../../../../settings/store/context';
import ConnectionTab from './ConnectionTab';

// `@wordpress/components` loads packages that ship as ES modules only, which this
// suite does not run through Babel.
jest.mock( '@wordpress/components', () => {
	const { createElement } = require( '@wordpress/element' );

	return {
		Button: ( { children, onClick } ) => createElement( 'button', { type: 'button', onClick }, children ),
	};
} );
jest.mock( '@wordpress/api-fetch', () => jest.fn() );
jest.mock( '@wordpress/a11y', () => ( { speak: jest.fn() } ) );
jest.mock( '../../remote', () => ( { readOnce: jest.fn( () => Promise.resolve( {} ) ), forgetAll: jest.fn() } ) );
jest.mock( '../../../../toast', () => ( { showToast: jest.fn() } ) );
jest.mock( '../../../../components/Modal', () => () => null );
jest.mock( '../TabIntro', () => () => null );
jest.mock( './ConnectionExplainer', () => () => null );
jest.mock( './ConnectionResultNotice', () => ( { __esModule: true, default: () => null, accountRefusal: () => null } ) );
jest.mock( './ManualConnectionEntry', () => () => null );
jest.mock( './UsageCard', () => () => null );
jest.mock( '../BillingNotice', () => () => null );
jest.mock( '../../../feedback/FeedbackForm', () => () => null );

let container;
let root;

const WAITING = { connect_pending_claim: true, connect_pending_email: 'owner@example.com' };

const draw = async ( settings, isLoading ) => {
	await act( async () => root.render(
		<SettingsContext.Provider value={ { settings, isLoading, reloadSettings: jest.fn() } }>
			<ConnectionTab />
		</SettingsContext.Provider>
	) );
	await act( () => jest.advanceTimersByTimeAsync( 0 ) );
};

// As the screen opens it: the settings arrive after the first render, which is
// the one `useAnnounce` keeps quiet about.
const open = async () => {
	await draw( {}, true );
	await draw( WAITING, false );
};

const spoken = () => speak.mock.calls.map( ( [ message ] ) => message ).join( '\n' );

beforeAll( () => {
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
} );

beforeEach( () => {
	jest.useFakeTimers();
	speak.mockClear();
	apiFetch.mockReset();
	container = document.createElement( 'div' );
	document.body.appendChild( container );
	root = createRoot( container );
} );

afterEach( () => {
	act( () => root.unmount() );
	document.body.innerHTML = '';
	jest.useRealTimers();
} );

it( 'reads out only the way ahead while it waits for the link', async () => {
	apiFetch.mockResolvedValue( { flow: 'waiting' } );

	await open();

	expect( spoken() ).toContain( 'This page then connects by itself.' );
	expect( spoken() ).not.toContain( 'paste' );
} );

it.each( [
	[ 'manual', 'paste the resulting keys below' ],
	[ 'expired', 'The time to connect by itself has run out.' ],
	[ 'unproven', 'Searcio could not reach this site to confirm it.' ],
] )( 'prints and reads out why the keys are pasted in (%s)', async ( flow, words ) => {
	apiFetch.mockResolvedValue( { flow } );

	await open();

	expect( container.textContent ).toContain( words );
	expect( spoken() ).toContain( words );
} );
