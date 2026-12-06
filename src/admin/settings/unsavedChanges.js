/**
 * Edits that are not saved yet, across the tabs of the settings screen.
 *
 * Each tab that collects its changes behind its own Save button says here
 * whether it holds any. The screen then warns before the page is left (the
 * browser's own `beforeunload` warning) and asks before a tab with unsaved
 * edits is closed by switching to another, since a tab that is not shown is
 * not kept, and its edits went with it unsaid. The design system's Save &
 * Submit pattern: leaving with unsaved edits asks first.
 */
import { createContext, useContext, useEffect } from '@wordpress/element';

/** `( key: string, dirty: boolean ) => void`, given by the settings screen. */
export const UnsavedChangesContext = createContext( () => {} );

/**
 * Tell the settings screen whether the tab `key` holds unsaved edits.
 *
 * @param {string}  key   The tab's name.
 * @param {boolean} dirty Whether it holds edits that are not saved.
 */
export const useUnsavedChanges = ( key, dirty ) => {
	const report = useContext( UnsavedChangesContext );

	useEffect( () => {
		report( key, Boolean( dirty ) );
	}, [ key, dirty, report ] );

	// A tab that goes away holds nothing any more.
	useEffect( () => () => report( key, false ), [ key, report ] );
};

/**
 * The browser's warning before the page is left, while `active`.
 *
 * @param {boolean} active Whether anything would be lost.
 */
export const useLeaveWarning = ( active ) => {
	useEffect( () => {
		if ( ! active ) {
			return undefined;
		}

		const warn = ( event ) => {
			event.preventDefault();
			event.returnValue = '';
		};

		window.addEventListener( 'beforeunload', warn );

		return () => window.removeEventListener( 'beforeunload', warn );
	}, [ active ] );
};
