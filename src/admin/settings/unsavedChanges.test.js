/**
 * Unsaved edits across the tabs of the settings screen: a tab says whether it
 * holds any, takes it back when it goes, and the page warns while anything
 * would be lost.
 */
// eslint-disable-next-line import/no-extraneous-dependencies -- `@wordpress/element` does not export `act`.
import { act } from 'react';
import { createRoot } from '@wordpress/element';

import { UnsavedChangesContext, useLeaveWarning, useUnsavedChanges } from './unsavedChanges';

let container;
let root;

beforeEach( () => {
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
	container = document.createElement( 'div' );
	document.body.appendChild( container );
	root = createRoot( container );
} );

afterEach( () => {
	act( () => root.unmount() );
	container.remove();
} );

const Tab = ( { dirty } ) => {
	useUnsavedChanges( 'placement', dirty );

	return null;
};

const Warning = ( { active } ) => {
	useLeaveWarning( active );

	return null;
};

const leave = () => {
	const event = new window.Event( 'beforeunload', { cancelable: true } );

	window.dispatchEvent( event );

	return event.defaultPrevented;
};

describe( 'useUnsavedChanges', () => {
	it( 'says whether the tab holds unsaved edits, as they change', () => {
		const report = jest.fn();

		act( () => root.render( <UnsavedChangesContext.Provider value={ report }><Tab dirty={ false } /></UnsavedChangesContext.Provider> ) );
		expect( report ).toHaveBeenLastCalledWith( 'placement', false );

		act( () => root.render( <UnsavedChangesContext.Provider value={ report }><Tab dirty /></UnsavedChangesContext.Provider> ) );
		expect( report ).toHaveBeenLastCalledWith( 'placement', true );
	} );

	it( 'takes its edits back when the tab goes away', () => {
		const report = jest.fn();

		act( () => root.render( <UnsavedChangesContext.Provider value={ report }><Tab dirty /></UnsavedChangesContext.Provider> ) );
		act( () => root.render( <UnsavedChangesContext.Provider value={ report }>{ null }</UnsavedChangesContext.Provider> ) );

		expect( report ).toHaveBeenLastCalledWith( 'placement', false );
	} );
} );

describe( 'useLeaveWarning', () => {
	it( 'asks the browser to warn only while something would be lost', () => {
		act( () => root.render( <Warning active={ false } /> ) );
		expect( leave() ).toBe( false );

		act( () => root.render( <Warning active /> ) );
		expect( leave() ).toBe( true );

		act( () => root.render( <Warning active={ false } /> ) );
		expect( leave() ).toBe( false );
	} );
} );
