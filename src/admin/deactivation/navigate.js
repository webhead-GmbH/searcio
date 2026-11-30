/**
 * Follows a link the dialog held back. A module of its own so that a test can
 * stand in for it: a page cannot be navigated away from in a test.
 *
 * @param {string} href Where the link goes.
 */
export const navigate = ( href ) => {
	window.location.assign( href );
};
