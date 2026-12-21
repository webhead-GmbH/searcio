import { __ } from '@wordpress/i18n';

import { docsUrl } from './docs';

/**
 * The guided tours of the settings screen, by the name the framework keeps
 * them under: one per tab, `settings.<tab>`. The shell draws a tour with the
 * framework's `Tour`. The tour of the Sync tab is for a person who has just
 * connected and is watching the first sync, so it never starts by itself
 * (`autoStart: false`): the link under Help starts it.
 *
 * A step names the part it is about by the `data-tour` that part carries. It
 * may link to the page of the documentation it is about (`docs`), and say on
 * which side of a part beside a narrow column its note is drawn (`placement`).
 *
 * A function, so the words are asked for when a tour is drawn and not when the
 * script loads, and the addresses are the ones for this person's language.
 *
 * @return {Object<string, Array<{target: string, title: string, text: string, docs?: string, placement?: string}>>} The steps of each tour.
 */
export const tours = () => ( {
	// A site that is connected: what was switched on, what is happening with it,
	// what comes after, and the setup a paid plan includes for those who would
	// rather not do it themselves.
	'settings.sync': [
		{
			target: '[data-tour="sync-content"]',
			title: __( 'What is sent', 'searcio' ),
			text: __( 'These are the content types that were switched on for you, with how many items each has. You can change them on the Indexing tab at any time.', 'searcio' ),
			docs: docsUrl( 'indexing' ),
		},
		{
			target: '[data-tour="sync-start"]',
			title: __( 'Sending your content', 'searcio' ),
			text: __( 'Connecting starts the first sync by itself. Searcio reads your content in the background: about a minute for a small site, longer for a big one. You can leave this page, it keeps going. Later changes are sent by themselves.', 'searcio' ),
			docs: docsUrl( 'sync' ),
		},
		{
			target: '[data-tour="tab-placement"]',
			title: __( 'Then put the search on your site', 'searcio' ),
			text: __( 'When your content is in Searcio, this tab offers to switch the search on in one click. Under Placement you choose exactly where it appears. Until then, your visitors still see the search WordPress comes with.', 'searcio' ),
			docs: docsUrl( 'placement' ),
		},
		{
			target: '[data-tour="sync-intro"]',
			title: __( 'Rather not set it up yourself?', 'searcio' ),
			text: __( 'On every paid plan, we install and set up Searcio on your site for you, free of charge. Help, at the top of this screen, says how to ask us.', 'searcio' ),
		},
	],
} );

/**
 * The tour of a tab, if it has one. The Connection tab has none: a tour that
 * starts by itself stood between a new person and the button they came for.
 *
 * @param {string}  tab       The tab.
 * @param {boolean} connected Whether the site is connected: one that is not has
 *                            nothing to sync yet.
 * @return {string} Its name, or '' for a tab with no tour.
 */
export const tourFor = ( tab, connected ) => ( 'sync' === tab && connected ? 'settings.sync' : '' );
