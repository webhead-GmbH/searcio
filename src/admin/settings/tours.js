import { __ } from '@wordpress/i18n';

import { docsUrl } from './docs';

/**
 * The guided tours of the settings screen, by name. A step names the part it is
 * about by the `data-tour` that part carries, or by a selector of the tab strip.
 *
 * A function, so the words are asked for when a tour is drawn and not when the
 * script loads, and the addresses are the ones for this person's language.
 *
 * @return {Object<string, Array<{target: string, title: string, text: string, docs?: string, follows?: boolean, placement?: string}>>} The steps of each tour.
 */
export const tours = () => ( {
	// A site that is not connected: what the tab asks for and what each part is
	// for, including the way out of a wrong email address, which people did not
	// see.
	connect: [
		{
			target: '[data-tour="connect-email"]',
			placement: 'right',
			title: __( 'The email this site connects with', 'searcio' ),
			text: __( 'This address is used for your Searcio account. If it has no account yet, a free one is created for it at once. If it has, Searcio sends you a confirmation email first.', 'searcio' ),
		},
		{
			target: '[data-tour="connect-change-email"]',
			placement: 'right',
			title: __( 'Not the right email?', 'searcio' ),
			text: __( 'Click here to connect with another address instead. You can also enter your name and a company name, which becomes the name of the Searcio account.', 'searcio' ),
			docs: docsUrl( 'installation' ),
		},
		{
			target: '[data-tour="connect-consent"]',
			placement: 'right',
			title: __( 'Accept the terms', 'searcio' ),
			text: __( 'The Terms of Service and the Privacy Policy are needed to connect. The data processing agreement is optional.', 'searcio' ),
		},
		{
			target: '[data-tour="connect-button"]',
			placement: 'right',
			title: __( 'Connect with one click', 'searcio' ),
			text: __( 'This connects the site in a few seconds. Searcio then switches on your posts, and your products if you run WooCommerce, and takes you to the Sync tab, where you start the first sync.', 'searcio' ),
		},
		{
			target: '[data-tour="connect-manual"]',
			title: __( 'Already have an account for this site?', 'searcio' ),
			text: __( 'If Searcio says this site is connected already, or sends a confirmation email, open this section and paste the keys from your Searcio dashboard.', 'searcio' ),
			docs: docsUrl( 'installation' ),
		},
	],
	// A site that has just been connected: what was switched on, how to send it,
	// and what comes after.
	sync: [
		{
			target: '[data-tour="sync-content"]',
			title: __( 'What will be sent', 'searcio' ),
			text: __( 'These are the content types that were switched on for you, with how many items each has. You can change them on the Indexing tab at any time.', 'searcio' ),
			docs: docsUrl( 'indexing' ),
		},
		{
			target: '[data-tour="sync-start"]',
			title: __( 'Send your content to Searcio', 'searcio' ),
			text: __( 'Click Start sync and confirm. Searcio reads your content in the background: about a minute for a small site, longer for a big one. You can leave this page, it keeps going. Later syncs only send what changed.', 'searcio' ),
			docs: docsUrl( 'sync' ),
		},
		{
			target: '[role="tab"].tab-placement',
			follows: true,
			title: __( 'Then put the search on your site', 'searcio' ),
			text: __( 'When the sync has finished, open Placement to add the search to your header, a page or a menu. Until you do, your visitors still see the search WordPress comes with.', 'searcio' ),
			docs: docsUrl( 'placement' ),
		},
	],
} );

/**
 * The tour of a tab, if it has one.
 *
 * @param {string}  tab       The tab.
 * @param {boolean} connected Whether the site is connected: a site that is
 *                            connected needs no tour of how to connect.
 * @return {string} Its name, or '' for a tab with no tour.
 */
export const tourFor = ( tab, connected ) => {
	if ( 'connection' === tab && ! connected ) {
		return 'connect';
	}

	return 'sync' === tab ? 'sync' : '';
};
