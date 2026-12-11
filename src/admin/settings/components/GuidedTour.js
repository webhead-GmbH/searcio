import { Button, Popover } from '@wordpress/components';
import { Link } from '@wordpress/ui';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { getQueryArg, removeQueryArgs } from '@wordpress/url';
import apiFetch from '@wordpress/api-fetch';

import { NARROW, useMediaQuery } from '../../../utils/mediaQuery';

const pluginData = window.searcioData || {};

// What this person finished or skipped since the page loaded; the page only
// knows what was true when it loaded.
const seenHere = new Set();

const on = ( step ) => ( step ? document.querySelector( step.target ) : null );

// Whether a tour may begin at this step. One that only points on (`follows`: the tab a
// next step is about) never begins a tour: the tab strip is there before the tab's own
// parts are, and a tour that began at it would skip everything it came to say.
const startable = ( step ) => Boolean( on( step ) ) && ! step.follows;

// How much of a part too tall for the window a note is set against: its top
// edge, and this much under it.
const EDGE = 48;

// How long a tour waits for the part its first step is about, in milliseconds.
const PATIENCE = 4000;

// What a dialog draws over the screen, which a note must not compete with.
const DIALOG = '.components-modal__screen-overlay';

const fits = ( part ) => part.getBoundingClientRect().height <= window.innerHeight / 2;

/**
 * What a note is set against. A part that fits in the window is pointed at
 * whole. One that does not - a table of a hundred rows - is pointed at by its
 * top, or the note would be put under its last row, out of sight. Asked each
 * time the note is placed, because a table is short until its rows arrive.
 */
const pointedAt = ( part ) => ( {
	contextElement: part,
	getBoundingClientRect: () => {
		const whole = part.getBoundingClientRect();

		return fits( part ) ? whole : new DOMRect( whole.left, whole.top, whole.width, EDGE );
	},
} );

/**
 * Whether a dialog is open. A tour that points at a button which opens one
 * stands aside while it is, and goes on when it is closed: a note drawn over a
 * dialog takes the focus and the clicks away from it.
 */
const useDialogOpen = () => {
	const [ open, setOpen ] = useState( () => Boolean( document.querySelector( DIALOG ) ) );

	useEffect( () => {
		const look = () => setOpen( Boolean( document.querySelector( DIALOG ) ) );
		const changes = new MutationObserver( look );

		changes.observe( document.body, { childList: true, subtree: true } );

		return () => changes.disconnect();
	}, [] );

	return open;
};

/**
 * A short walk around a tab: a few notes, each pointing at the part it is
 * about, and a link to the documentation where a note has one.
 *
 * It starts by itself when the screen says it is owed (`auto`: a site that is
 * not connected yet, a site that has just been connected) and whenever it is
 * asked for: `ask` goes up each time somebody does, and the address can ask
 * with `?tour=1`. A step whose part is not on the screen is passed over, so a
 * tour never points at nothing, and one that points at a button which has gone
 * (a sync that was started) goes on to the next. Finishing it and skipping it
 * are the same to the server: this person has been shown it.
 *
 * Drawn at the end of the document, outside the surface of the page, which
 * clips what leaves it.
 *
 * @param {Object}   props
 * @param {string}   props.name      What the server calls this tour; kept for the person who was shown it.
 * @param {Array<{target: string, title: string, text: string, docs?: string, follows?: boolean, placement?: string}>} props.steps The notes, by the part each is about. `follows`: a note that only points on, which never begins a tour; `placement`: the side of the part its note goes on, where under it covers something the next note is about.
 * @param {boolean}  [props.auto]    Whether it starts by itself.
 * @param {number}   [props.ask]     Goes up each time somebody asks for the tour.
 * @param {Function} [props.onFinish] Called with the name when the tour is finished or skipped.
 */
function GuidedTour( { name, steps, auto = false, ask = 0, onFinish } ) {
	const asked = Boolean( getQueryArg( window.location.href, 'tour' ) );
	const owed = auto && ! seenHere.has( name );

	const [ over, setOver ] = useState( ! ( asked || owed ) );
	const [ at, setAt ] = useState( null );
	const [ anchor, setAnchor ] = useState( null );
	const onward = useRef( null );
	const asks = useRef( ask );
	const dialogOpen = useDialogOpen();
	// Beside a part there is no room for a note on a phone: it goes under the part there.
	const narrow = useMediaQuery( NARROW );

	// Somebody asked for it again, from the header: from its first step.
	useEffect( () => {
		if ( asks.current === ask ) {
			return;
		}

		asks.current = ask;
		setAnchor( null );
		setAt( null );
		setOver( false );
	}, [ ask ] );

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
			const first = patient ? ( startable( steps[ 0 ] ) ? 0 : -1 ) : steps.findIndex( startable );

			if ( -1 !== first ) {
				setAt( first );
			}
		};

		begin();

		const arrivals = new MutationObserver( begin );

		arrivals.observe( document.body, { childList: true, subtree: true } );

		const waited = setTimeout( () => {
			patient = false;
			begin();
		}, PATIENCE );

		return () => {
			arrivals.disconnect();
			clearTimeout( waited );
		};
	}, [ over, at, steps ] );

	const finish = useCallback( () => {
		seenHere.add( name );
		setOver( true );
		setAnchor( null );
		onFinish?.( name );

		if ( pluginData.api?.toursPath ) {
			apiFetch( {
				path: pluginData.api.toursPath,
				method: 'POST',
				data: { tour: name },
				// Somebody who skips a tour is usually on their way somewhere: the note outlives the page.
				keepalive: true,
			} ).catch( () => {} );
		}

		if ( asked ) {
			window.history.replaceState( {}, '', removeQueryArgs( window.location.href, 'tour' ) );
		}
	}, [ name, asked, onFinish ] );

	const move = useCallback( ( from, by ) => {
		for ( let next = from + by; next >= 0 && next < steps.length; next += by ) {
			if ( on( steps[ next ] ) ) {
				return setAt( next );
			}
		}

		return by > 0 ? finish() : undefined;
	}, [ steps, finish ] );

	useEffect( () => {
		if ( over || null === at ) {
			return undefined;
		}

		const part = on( steps[ at ] );

		if ( ! part ) {
			move( at, 1 );

			return undefined;
		}

		part.classList.add( 'searcio-guided-tour-target' );
		part.scrollIntoView( { block: fits( part ) ? 'center' : 'start' } );
		setAnchor( pointedAt( part ) );

		return () => part.classList.remove( 'searcio-guided-tour-target' );
	}, [ over, at, steps, move ] );

	// The part a step is about can leave the screen under the note (a button
	// that starts something is replaced by what it started): the tour goes on to
	// the next part it can point at, or ends when there is none.
	useEffect( () => {
		if ( over || null === at ) {
			return undefined;
		}

		const gone = new MutationObserver( () => {
			if ( ! on( steps[ at ] ) ) {
				move( at, 1 );
			}
		} );

		gone.observe( document.body, { childList: true, subtree: true } );

		return () => gone.disconnect();
	}, [ over, at, steps, move ] );

	// The way on is what a key pressed next should reach, and never the way out.
	useEffect( () => {
		onward.current?.focus();
	}, [ anchor, dialogOpen ] );

	if ( over || null === at || ! anchor || dialogOpen ) {
		return null;
	}

	const present = steps.filter( on );
	const step = steps[ at ];
	const place = present.indexOf( step );
	const last = place === present.length - 1;

	return (
		<Popover
			anchor={ anchor }
			placement={ narrow ? 'bottom' : ( step.placement || 'bottom-start' ) }
			offset={ 12 }
			noArrow={ false }
			// Moved to where there is room, never squeezed into what is left: a note cut short says nothing.
			resize={ false }
			focusOnMount={ false }
			className="searcio-guided-tour"
			onClose={ finish }
			// A tour is read beside the screen it is about; a click on that screen does not end it.
			onFocusOutside={ () => {} }
		>
			{ /* A note and not a dialog: it takes nothing of the screen away. Named by its own
			    title, and read out again when the step changes under a way on that kept the focus. */ }
			<div
				className="searcio-guided-tour__body"
				role="group"
				aria-live="polite"
				aria-labelledby="searcio-guided-tour-title"
				aria-describedby="searcio-guided-tour-text"
			>
				<h3 id="searcio-guided-tour-title" className="searcio-guided-tour__title">{ step.title }</h3>
				<p id="searcio-guided-tour-text" className="searcio-guided-tour__text">{ step.text }</p>

				{ step.docs ? (
					<p className="searcio-guided-tour__docs">
						<Link href={ step.docs } openInNewTab>
							{ __( 'Read more in the documentation', 'searcio' ) }
						</Link>
					</p>
				) : null }

				<div className="searcio-guided-tour__foot">
					<span className="searcio-guided-tour__count">
						{ sprintf(
							/* translators: 1: which step of a tour this is, 2: how many steps the tour has. */
							__( '%1$d of %2$d', 'searcio' ),
							place + 1,
							present.length
						) }
					</span>

					{ ! last && (
						<Button variant="tertiary" onClick={ finish }>
							{ __( 'Skip the tour', 'searcio' ) }
						</Button>
					) }

					{ place > 0 && (
						<Button variant="secondary" onClick={ () => move( at, -1 ) }>
							{ __( 'Back', 'searcio' ) }
						</Button>
					) }

					<Button ref={ onward } variant="primary" onClick={ () => move( at, 1 ) }>
						{ last ? __( 'Done', 'searcio' ) : __( 'Next', 'searcio' ) }
					</Button>
				</div>
			</div>
		</Popover>
	);
}

export default GuidedTour;
