/**
 * The Save of the tab in front, drawn by the page shell.
 *
 * The shell draws a page's one Save in a bar at the end of the screen
 * (`AdminPage save={ … }`), and it is owned by the settings screen. A tab that
 * collects its changes behind a Save of its own says here what that Save is,
 * and the screen hands the one of the tab in front to the shell.
 */
import { createContext, useContext, useEffect, useRef } from '@wordpress/element';

/** `( key: string, save: Object|null ) => void`, given by the settings screen. */
export const ShellSaveContext = createContext( () => {} );

/**
 * Put the Save of the tab `key` in the shell, or take it away.
 *
 * @param {string}      key     The tab's name.
 * @param {Object|null} save    What the button says and whether it can be
 *                              pressed, or null while the tab has nothing to
 *                              save from: it is loading, or failed to.
 * @param {string}      save.label
 * @param {boolean}     save.disabled
 * @param {boolean}     save.isBusy
 * @param {Object}      save.ref    Gets the button, to move the focus to it.
 * @param {Function}    onClick What pressing it does.
 */
export const useShellSave = ( key, save, onClick ) => {
	const report = useContext( ShellSaveContext );
	// Read when the button is pressed, so the newest one runs without the
	// shell being told again at every render.
	const click = useRef( onClick );
	click.current = onClick;

	const { label, disabled, isBusy, ref } = save || {};

	useEffect( () => {
		report( key, label ? { label, disabled, isBusy, ref, onClick: () => click.current() } : null );
	}, [ key, label, disabled, isBusy, ref, report ] );

	// A tab that goes away has no Save any more.
	useEffect( () => () => report( key, null ), [ key, report ] );
};
