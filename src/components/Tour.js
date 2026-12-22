/**
 * Webhead scaffold managed file. scaffold:update may refresh this file.
 *
 * A guided tour: a few notes on a screen, each pointing at the part it is
 * about. `AdminPage` draws it when a screen passes `tour`:
 *
 *     <AdminPage title={ … } tour={ { name: 'settings.general', steps: tourSteps() } }>
 *
 *     // A function, so the words are asked for when the tour is drawn and
 *     // not when the script loads.
 *     const tourSteps = () => [
 *         {
 *             target: '[data-tour="sender"]',
 *             title: __( 'Who the mail comes from', 'text-domain' ),
 *             text: __( 'The name and address every message is sent with.', 'text-domain' ),
 *         },
 *     ];
 *
 * A step names the part it is about by the `data-tour` that part carries. Two
 * things a step may say besides:
 *
 *     {
 *         …,
 *         // Where the note is drawn against its part, for a part beside a
 *         // narrow column: `right-start`, `left`, `top-end`, … The note is
 *         // under the part, from its start, when a step says nothing.
 *         placement: 'right-start',
 *         // The page of the documentation the step is about, a link under
 *         // its text that opens in a new tab.
 *         docs: 'https://example.com/docs/sender',
 *     }
 *
 * The page's PHP class says it has a tour (`has_tour()`): the server then offers
 * it under Help and prints on the screen's root element whether to start it
 * by itself and where to note that it was seen.
 *
 * It starts by itself once for each person, on a site that started using the
 * plugin with tours, and whenever it is asked for: by the link under Help,
 * which starts the tour of what is on the screen at that moment, or by
 * `tour=1` in the address. A screen somebody reaches in the middle of a task,
 * where a note would cover what they came to watch, passes `autoStart: false`:
 *
 *     <AdminPage tour={ { name: 'sync', steps: tourSteps(), autoStart: false } }>
 *
 * Its tour is offered under Help and by `tour=1`, and never starts by itself. A step whose part is not on the screen is passed
 * over, so a tour never points at nothing. Finishing it and skipping it are
 * the same to the server: this person has been shown it.
 *
 * A step can point at a button that opens a dialog. While a dialog is open
 * the note stands aside, and it comes back when the dialog closes. On a
 * narrow screen the note moves along its part until it fits the window.
 */
import { Button, Popover } from '@wordpress/components';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Link, Stack, Text } from '@wordpress/ui';

import './tour.scss';

// Where `Page::render()` prints what the tour needs (`Page::TOUR_ATTRIBUTE`).
const STATE = 'data-webhead-tour';

// What the link under Help carries (`Page::TOUR_LINK_ATTRIBUTE`), with the
// value `only` when it is all the Help panel holds.
const LINK = 'data-webhead-tour-start';
const ASKS = `[${ LINK }]`;

// The line drawn around the part a step is about.
const TARGET = 'searcio-tour-target';

// How much of a part too tall for the window a note is set against: its top
// edge, and this much under it.
const EDGE = 48;

// How long a tour waits for the part its first step is about, in milliseconds.
const PATIENCE = 4000;

// Where a note may be drawn against its part. Under it, from its start, when
// a step names none of these.
const PLACEMENTS = [ 'top', 'top-start', 'top-end', 'right', 'right-start', 'right-end', 'bottom', 'bottom-start', 'bottom-end', 'left', 'left-start', 'left-end' ];

const placed = ( step ) => ( PLACEMENTS.includes( step.placement ) ? step.placement : 'bottom-start' );

// The address of the documentation a step links to, a web address only.
const docsOf = ( step ) => ( 'string' === typeof step.docs && /^https?:\/\//i.test( step.docs ) ? step.docs : null );

// What a dialog of WordPress's components is drawn in, the house modal and
// `ConfirmDialog` included, and any other dialog that says it is modal.
const DIALOG = '.components-modal__screen-overlay, [aria-modal="true"]';

const dialogOpen = () => null !== document.querySelector( DIALOG );

// What this person finished or skipped since the page loaded; the page only
// knows what was true when it was drawn.
const seenHere = new Set();

const on = ( step ) => ( step ? document.querySelector( step.target ) : null );

const fits = ( part ) => part.getBoundingClientRect().height <= window.innerHeight / 2;

/**
 * What a note is set against. A part that fits in the window is pointed at
 * whole. One that does not, a table of a hundred rows, is pointed at by its
 * top, or the note would be put under its last row, out of sight. Asked each
 * time the note is placed, because a table is short until its rows arrive.
 */
const pointedAt = ( part ) => ( {
	contextElement: part,
	getBoundingClientRect: () => {
		const whole = part.getBoundingClientRect();

		return fits( part ) ? whole : new window.DOMRect( whole.left, whole.top, whole.width, EDGE );
	},
} );

function readState() {
	const holder = document.querySelector( `[${ STATE }]` );

	if ( ! holder ) {
		return null;
	}

	try {
		return JSON.parse( holder.getAttribute( STATE ) );
	} catch ( error ) {
		return null;
	}
}

const askedFor = () => new window.URL( window.location.href ).searchParams.has( 'tour' );

/**
 * Closes WordPress's Help panel if it is open, or opening. The toggle says it
 * is open only once the panel has finished sliding down, and someone quick
 * takes the link before that; the panel being on the screen is what counts.
 */
function closeHelp() {
	const panel = document.getElementById( 'contextual-help-wrap' );

	if ( panel && panel.getClientRects().length > 0 ) {
		document.getElementById( 'contextual-help-link' )?.click();
	}
}

/**
 * Tells the server this person has been shown the tour. Somebody who skips a
 * tour is usually on their way somewhere, so the request outlives the page.
 */
function note( state, name ) {
	if ( ! state?.url ) {
		return;
	}

	window
		.fetch( state.url, {
			method: 'POST',
			credentials: 'same-origin',
			keepalive: true,
			headers: {
				'Content-Type': 'application/json',
				'X-WP-Nonce': state.nonce,
			},
			body: JSON.stringify( { tour: name } ),
		} )
		.catch( () => {} );
}

/**
 * The link under Help is printed for the page, and a screen of it may draw no
 * tour: another view, or a tab without one. The shell calls this with whether
 * the screen draws one; where it does not, the link is hidden, and so is the
 * Help button when the link is all its panel holds. Nothing on a screen offers
 * a tour that is not there.
 */
export function useTourLink( drawn ) {
	useEffect( () => {
		if ( drawn ) {
			return undefined;
		}

		const links = [ ...document.querySelectorAll( ASKS ) ];
		const hidden = links.map( ( link ) => link.closest( 'p' ) || link );

		if ( links.some( ( link ) => 'only' === link.getAttribute( LINK ) ) ) {
			const help = document.getElementById( 'contextual-help-link-wrap' );

			// A panel left open would stay open with nothing to close it.
			closeHelp();
			hidden.push( help );
		}

		const present = hidden.filter( Boolean );

		present.forEach( ( element ) => element.style.setProperty( 'display', 'none' ) );

		return () => present.forEach( ( element ) => element.style.removeProperty( 'display' ) );
	}, [ drawn ] );
}

export default function Tour( { name, steps: given, autoStart = true } ) {
	// Fixed for this tour: a screen that builds its steps on every render must
	// not restart the search for the part a step is about.
	const [ steps ] = useState( () => ( Array.isArray( given ) ? given : [] ) );
	const [ state ] = useState( readState );
	const [ asked ] = useState( askedFor );
	const [ over, setOver ] = useState( () => {
		// Owed once to whoever has not seen it, unless the screen offers it on
		// request only.
		const owed = autoStart && Boolean( state?.offered ) && ! ( state?.seen || [] ).includes( name ) && ! seenHere.has( name );

		return 0 === steps.length || ! ( asked || owed );
	} );
	const [ at, setAt ] = useState( null );
	const [ anchor, setAnchor ] = useState( null );
	const [ aside, setAside ] = useState( dialogOpen );
	const onward = useRef( null );

	// The link under Help is drawn by the server when the page loads, and a tab
	// chosen since then is not in it. Taken here, it starts the tour of what is
	// on the screen, from its first step.
	useEffect( () => {
		const start = ( event ) => {
			if ( ! ( event.target instanceof window.Element ) || ! event.target.closest( ASKS ) || 0 === steps.length ) {
				return;
			}

			event.preventDefault();

			// WordPress's Help panel pushes the screen down while it is open.
			closeHelp();

			setAnchor( null );
			setAt( null );
			setOver( false );
		};

		document.addEventListener( 'click', start );

		return () => document.removeEventListener( 'click', start );
	}, [ steps ] );

	// A screen draws its parts as their data arrives, and a header is there
	// before a table is. So a tour waits for the part its first step is about,
	// and only so long: a part some sites never draw must not keep the rest of
	// the tour from them.
	useEffect( () => {
		if ( over || null !== at ) {
			return undefined;
		}

		let patient = true;

		const begin = () => {
			const first = patient ? ( on( steps[ 0 ] ) ? 0 : -1 ) : steps.findIndex( on );

			if ( -1 !== first ) {
				setAt( first );
			}
		};

		begin();

		const arrivals = new window.MutationObserver( begin );

		arrivals.observe( document.body, { childList: true, subtree: true } );

		const waited = window.setTimeout( () => {
			patient = false;
			begin();
		}, PATIENCE );

		return () => {
			arrivals.disconnect();
			window.clearTimeout( waited );
		};
	}, [ over, at, steps ] );

	const finish = useCallback( () => {
		seenHere.add( name );
		setOver( true );
		setAnchor( null );
		note( state, name );

		if ( askedFor() ) {
			const address = new window.URL( window.location.href );

			address.searchParams.delete( 'tour' );
			window.history.replaceState( window.history.state, '', address.toString() );
		}
	}, [ name, state ] );

	const move = useCallback(
		( from, by ) => {
			for ( let next = from + by; next >= 0 && next < steps.length; next += by ) {
				if ( on( steps[ next ] ) ) {
					setAt( next );

					return;
				}
			}

			if ( by > 0 ) {
				finish();
			}
		},
		[ steps, finish ]
	);

	useEffect( () => {
		if ( over || null === at ) {
			return undefined;
		}

		const part = on( steps[ at ] );

		if ( ! part ) {
			move( at, 1 );

			return undefined;
		}

		part.classList.add( TARGET );
		part.scrollIntoView( { block: fits( part ) ? 'center' : 'start' } );
		setAnchor( pointedAt( part ) );

		return () => part.classList.remove( TARGET );
	}, [ over, at, steps, move ] );

	// A step can point at a button that opens a dialog, a confirmation that
	// asks before something is done. The note stands aside while a dialog is
	// open, under it or over it, and comes back as it was when it closes.
	useEffect( () => {
		if ( over || null === at ) {
			return undefined;
		}

		const look = () => setAside( dialogOpen() );

		look();

		const dialogs = new window.MutationObserver( look );

		dialogs.observe( document.body, { childList: true, subtree: true } );

		return () => dialogs.disconnect();
	}, [ over, at ] );

	// The way on is what a key pressed next should reach, and never the way out.
	useEffect( () => {
		onward.current?.focus();
	}, [ anchor ] );

	if ( over || null === at || ! anchor || aside ) {
		return null;
	}

	const present = steps.filter( on );
	const step = steps[ at ];
	const place = present.indexOf( step );
	const last = place === present.length - 1;
	const id = `searcio-tour-${ at }`;
	const docs = docsOf( step );

	return (
		<Popover
			inline
			anchor={ anchor }
			placement={ placed( step ) }
			offset={ 12 }
			noArrow={ false }
			// Moved to where there is room, never squeezed into what is left: a
			// note cut short says nothing.
			resize={ false }
			// And moved along its part to stay in the window: on a phone a part
			// that starts beside the edge put the end of every line, and the
			// way on, past the other one.
			shift
			focusOnMount={ false }
			className="searcio-tour"
			onClose={ finish }
			// A tour is read beside the screen it is about; a click on that
			// screen does not end it.
			onFocusOutside={ () => {} }
		>
			{ /* A note and not a dialog: it takes nothing of the screen away.
			     Named by its own title, and read out again when the step
			     changes under a way on that kept the focus. */ }
			<div
				className="searcio-tour__body"
				role="group"
				aria-live="polite"
				aria-labelledby={ `${ id }-title` }
				aria-describedby={ `${ id }-text` }
			>
				<Stack direction="column" gap="sm">
					<Text id={ `${ id }-title` } variant="heading-md">
						{ step.title }
					</Text>
					<Text id={ `${ id }-text` } variant="body-md">
						{ step.text }
					</Text>
					{ docs && (
						<Text variant="body-md">
							<Link href={ docs } openInNewTab>
								{ __( 'Read more in the documentation', 'searcio' ) }
							</Link>
						</Text>
					) }
					<Stack direction="row" align="center" justify="flex-end" gap="sm" wrap="wrap" className="searcio-tour__foot">
						<Text variant="body-sm" className="searcio-tour__count">
							{ sprintf(
								/* translators: 1: which step of a tour this is, 2: how many steps the tour has. */
								__( '%1$d of %2$d', 'searcio' ),
								place + 1,
								present.length
							) }
						</Text>

						{ ! last && (
							<Button __next40pxDefaultSize variant="tertiary" onClick={ finish }>
								{ __( 'Skip the tour', 'searcio' ) }
							</Button>
						) }

						{ place > 0 && (
							<Button __next40pxDefaultSize variant="secondary" onClick={ () => move( at, -1 ) }>
								{ __( 'Back', 'searcio' ) }
							</Button>
						) }

						<Button __next40pxDefaultSize ref={ onward } variant="primary" onClick={ () => move( at, 1 ) }>
							{ last ? __( 'Done', 'searcio' ) : __( 'Next', 'searcio' ) }
						</Button>
					</Stack>
				</Stack>
			</div>
		</Popover>
	);
}
