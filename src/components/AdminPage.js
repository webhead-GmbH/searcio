/**
 * Webhead scaffold managed file. scaffold:update may refresh this file.
 *
 * The shell every admin screen sits in. Use it for **every** page this plugin
 * registers, so a second screen cannot drift from the first: the dark header,
 * the surface radius, the page padding, the entrance motion and the rhythm
 * between sections all live here rather than being rebuilt per page. The
 * generated settings screen is drawn by it too, which is what makes "the same
 * as the settings screen" true of any page that uses it.
 *
 *     <AdminPage
 *         title={ __( 'Reports', 'text-domain' ) }
 *         description={ __( 'What this screen is for.', 'text-domain' ) }
 *         icon={ ChartIcon }
 *         actions={ [
 *             { label: __( 'Refresh', 'text-domain' ), onClick: refresh, icon: UpdateIcon },
 *             { label: __( 'Add new', 'text-domain' ), onClick: create },
 *         ] }
 *     >
 *         …cards…
 *     </AdminPage>
 *
 * A page that saves passes `save`, `{ label, onClick, disabled, isBusy, ref }`,
 * and the shell draws its one Save in a bar at the end of the surface: under
 * the content, and at the bottom of the window while the page is longer than
 * the window. Never a Save of the screen's own, in a card or under one.
 *
 * A page whose content opens with a tab strip passes `tabbed`, and the strip
 * sits directly under the header instead of a padding below it.
 *
 * `width` is how wide the content may be: `full` (the default) for a table, a
 * grid of cards or a page of columns, which use the whole surface; `wide` (960px)
 * and `form` (720px) for a page that is one column, a form or a text, which is
 * then centred on the surface. Never cap a column at its left edge yourself.
 * Every tab panel arrives with the same short movement, which the shell draws.
 *
 * A screen the plugin's documentation from Central is written for passes
 * `help`, the keys Central's pages carry for it, the most precise first:
 * `help={ [ `settings.${ tab }`, 'settings' ] }` for a tab of the settings
 * screen. The shell adds a Help action that opens the page in a new tab, and
 * only while the site holds a page with one of those keys.
 *
 * A screen with a guided tour passes `tour`, its name and its steps, and the
 * page's PHP class says `has_tour()`. `autoStart: false` offers it under Help
 * and by `tour=1` only, for a screen reached in the middle of a task. A screen with tabs names a tour per tab
 * (`settings.general`, `settings.mail`): `Tour.js` says the rest.
 *
 * The shell is a *surface* and takes the `xl` radius; the cards inside it are
 * cards and take `lg`. The design system forbids a container and its immediate
 * child sharing a radius, which is why this component owns the outer one and
 * nothing inside it should set a surface radius of its own.
 */
import { Button, Dropdown, MenuGroup, MenuItem } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { help as HelpIcon, moreVertical, page as PageIcon } from '@wordpress/icons';
import { Icon } from '@wordpress/ui';
import { motion } from 'motion/react';

import { animateText, useFadeInUpProps } from '../utils/animation';
import Snackbars from './Snackbars';
import Tour, { useTourLink } from './Tour';

// The design tokens and the plugin's own variables, card variants and accent
// colours. Imported here and not left to the page's PHP class to enqueue: a
// page that named no shared stylesheet used to render with every token
// undefined, which is a header with no background and no padding anywhere.
import './Default';
import './admin-page.scss';

/**
 * The colour scheme WordPress gives `body`, kept there.
 *
 * The theme provider a screen is mounted in writes its colours onto `<html>`
 * (`isRoot`), and six of them are `--wp-admin-theme-color` and its shades,
 * worked out from the brand's black. WordPress writes the scheme the person
 * chose on `:root`, which a value on `<html>` outranks, and writes some schemes
 * again on `body.admin-color-*`: 6.8 none of them, 7.1 all but Fresh, 7.2 all.
 * On WordPress 6.8, whatever the scheme, and on 7.1 with the Fresh scheme,
 * `body` took the black, and with it what WordPress draws in that colour
 * around a screen: on 7.1 its own buttons, fields and links.
 *
 * So the values `body` has before any screen is drawn are written on it. This
 * runs when the module loads, which is before the provider writes anything. A
 * screen still has the house colours: `default.scss` sets them below `body`.
 */
const WORDPRESS_SCHEME = [
	'--wp-admin-theme-color',
	'--wp-admin-theme-color--rgb',
	'--wp-admin-theme-color-darker-10',
	'--wp-admin-theme-color-darker-10--rgb',
	'--wp-admin-theme-color-darker-20',
	'--wp-admin-theme-color-darker-20--rgb',
];

if ( 'undefined' !== typeof document && document.body ) {
	const scheme = window.getComputedStyle( document.body );

	for ( const property of WORDPRESS_SCHEME ) {
		const value = scheme.getPropertyValue( property ).trim();

		if ( value ) {
			document.body.style.setProperty( property, value );
		}
	}
}

/**
 * At most two buttons sit in the header; the rest go behind one menu.
 *
 * A header that grows a button per feature stops reading as a header. Two is
 * where a row still scans at a glance, so the third onwards is collapsed rather
 * than allowed to crowd the title.
 */
const HEADER_ACTION_LIMIT = 2;

function HeaderActions( { actions } ) {
	if ( ! actions || 0 === actions.length ) {
		return null;
	}

	const list = Array.isArray( actions ) ? actions : [ actions ];

	// Anything that is already an element is rendered as given.
	if ( list.some( ( action ) => ! action || 'object' !== typeof action || ! ( 'label' in action ) ) ) {
		return <div className="searcio-admin-page__actions">{ actions }</div>;
	}

	const inline = list.slice( 0, HEADER_ACTION_LIMIT );
	const overflow = list.slice( HEADER_ACTION_LIMIT );

	return (
		<div className="searcio-admin-page__actions">
			{ inline.map( ( action, index ) => (
				<Button
					__next40pxDefaultSize
					key={ action.key || action.label || index }
					// The first is outlined in white, the second is filled with
					// white and written in black. Both are `secondary` so WordPress does not
					// paint its own accent over them; the header stylesheet owns
					// the difference, keyed to position.
					variant="secondary"
					className={ [
						'searcio-admin-page__action',
						`searcio-admin-page__action--${ 0 === index ? 'outline' : 'solid' }`,
						// The overflow menu honours `isDestructive`, so a header
						// button that ignored it meant the same descriptor looked
						// dangerous in third position and ordinary in first.
						action.isDestructive ? 'searcio-admin-page__action--destructive' : '',
					].filter( Boolean ).join( ' ' ) }
					icon={ action.icon }
					disabled={ action.disabled }
					isBusy={ action.isBusy }
					onClick={ action.onClick }
				>
					{ action.label }
				</Button>
			) ) }

			{ overflow.length > 0 && (
				<Dropdown
					className="searcio-admin-page__overflow"
					popoverProps={ { placement: 'bottom-end' } }
					renderToggle={ ( { isOpen, onToggle } ) => (
						<Button
							// `compact` is what @wordpress/components documents for
							// toggle and icon buttons. The overflow toggle is both,
							// and at 40px it took as much room as a labelled button
							// for a control that is only a way in to the rest.
							size="compact"
							variant="tertiary"
							className="searcio-admin-page__action searcio-admin-page__action--ghost"
							icon={ moreVertical }
							label={ __( 'More actions', 'searcio' ) }
							aria-expanded={ isOpen }
							onClick={ onToggle }
						/>
					) }
					renderContent={ ( { onClose } ) => (
						<MenuGroup>
							{ overflow.map( ( action, index ) => (
								<MenuItem
									key={ action.key || action.label || index }
									icon={ action.icon }
									disabled={ action.disabled }
									isDestructive={ action.isDestructive }
									onClick={ () => {
										action.onClick?.();
										onClose();
									} }
								>
									{ action.label }
								</MenuItem>
							) ) }
						</MenuGroup>
					) }
				/>
			) }
		</div>
	);
}

/**
 * The Help action of a screen, or null: there is one only while the site holds
 * a page of the documentation with one of the screen's keys, which the
 * framework says on the plugin's own screens in `window.webheadDocs`.
 *
 * @param {string|string[]|null} help The screen's keys, the most precise first.
 * @return {Object|null} An action descriptor.
 */
function helpAction( help ) {
	const docs = window.webheadDocs?.[ 'searcio' ];
	const keys = ( Array.isArray( help ) ? help : [ help ] ).filter( ( key ) => 'string' === typeof key && '' !== key );

	if ( ! docs?.url || ! Array.isArray( docs.keys ) || ! keys.some( ( key ) => docs.keys.includes( key ) ) ) {
		return null;
	}

	const url = `${ docs.url }${ docs.url.includes( '?' ) ? '&' : '?' }help=${ encodeURIComponent( keys.join( ',' ) ) }`;

	return {
		key: 'help',
		label: __( 'Help', 'searcio' ),
		icon: HelpIcon,
		// In a tab of its own: what was being done on this screen stays.
		onClick: () => window.open( url, '_blank', 'noopener' ),
	};
}

function AdminPage( { title, description, icon = PageIcon, actions, save = null, tabbed = false, width = 'full', tour = null, help = null, children, className = '' } ) {
	// Both collapse to the finished state when the visitor has asked their
	// system for reduced motion.
	const headerMotion = useFadeInUpProps( 0, -12 );
	const contentMotion = useFadeInUpProps( 0.08 );
	const helpDescriptor = helpAction( help );
	const listed = Array.isArray( actions ) ? actions : [];
	// Last, so it is the first to go under More when the header is full. A
	// screen that draws its own action elements draws its help itself.
	const headerActions = helpDescriptor && ( ! actions || listed.length > 0 ) && listed.every( ( action ) => action && 'object' === typeof action && 'label' in action )
		? [ ...listed, helpDescriptor ]
		: actions;

	// The link under Help is the page's; this screen of it may draw no tour.
	useTourLink( Boolean( tour?.name ) );

	return (
		// `panel-container` is the class the plugin's own stylesheet scopes its
		// accent colours, card variants and badges to. The shell carries it so
		// every screen receives them, and not only the one whose root element
		// the stylesheet happens to name.
		<div className={ `searcio-admin-page panel-container ${ className }`.trim() }>
			<div className="searcio-admin-page__surface">
				<motion.div className="searcio-admin-page__header" { ...headerMotion }>
					<div className="searcio-admin-page__heading">
						{ /* The icon is not optional. A header without one reads as a
						     different plugin, so a page that passes none still gets a
						     neutral default rather than an empty slot. */ }
						<span className="searcio-admin-page__icon" aria-hidden="true">
							<Icon icon={ icon } />
						</span>
						<div className="searcio-admin-page__titles">
							<h1 className="searcio-admin-page__title">
								{ animateText( title ) }
							</h1>
							{ description ? (
								<p className="searcio-admin-page__description">
									{ animateText( description, 0.16 ) }
								</p>
							) : null }
						</div>
					</div>
					<HeaderActions actions={ headerActions } />
				</motion.div>
				<motion.div
					className={ [
						'searcio-admin-page__content',
						tabbed ? 'searcio-admin-page__content--tabbed' : '',
						[ 'form', 'wide' ].includes( width ) ? `searcio-admin-page__content--${ width }` : '',
					].filter( Boolean ).join( ' ' ) }
					{ ...contentMotion }
				>
					{ children }
				</motion.div>
				{ save ? (
					// One Save for the page, at the end of what it saves. The design
					// system's Settings Page pattern puts it in the `Page` header,
					// which stays in view while the content scrolls under it. In
					// wp-admin the whole page scrolls, and a Save in the header went
					// with it as soon as a form was longer than the window; a
					// header that stayed would take a third of a phone.
					<div className="searcio-admin-page__save">
						<Button
							ref={ save.ref }
							__next40pxDefaultSize
							// Reached and read while there is nothing to save.
							accessibleWhenDisabled
							variant="primary"
							isBusy={ save.isBusy }
							disabled={ save.disabled }
							onClick={ save.onClick }
						>
							{ save.label }
						</Button>
					</div>
				) : null }
			</div>
			{ /* What `showToast()` says, drawn once for the screen. */ }
			<Snackbars />
			{ /* Beside the surface and not inside it: the surface clips what
			     leaves it, and a note leaves it. A tour per name, so a tab
			     chosen since starts its own. */ }
			{ tour?.name ? <Tour key={ tour.name } name={ tour.name } steps={ tour.steps } autoStart={ false !== tour.autoStart } /> : null }
		</div>
	);
}

export default AdminPage;
