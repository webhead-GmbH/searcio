import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import { __ } from '@wordpress/i18n';

import Modal from '../../components/Modal';
import FeedbackForm from '../feedback/FeedbackForm';
import { navigate } from './navigate';

// How long the answer is waited for. The server asks Searcio for three seconds
// at most; this is the same wait seen from the browser, with a little over.
const SEND_TIMEOUT = 4000;

/**
 * The row of this plugin on the Plugins screen, and its Deactivate link, when
 * the click landed on that link.
 *
 * @param {EventTarget|null} target The element that was clicked.
 * @param {string}           plugin The plugin file, as WordPress names the row.
 * @return {HTMLAnchorElement|null}
 */
const deactivateLinkOf = ( target, plugin ) => {
	const row = target?.closest?.( 'tr[data-plugin]' );

	if ( ! row || plugin !== row.getAttribute( 'data-plugin' ) ) {
		return null;
	}

	const link = row.querySelector( '.deactivate a' );

	return link && link.contains( target ) ? link : null;
};

/**
 * The question asked when somebody presses Deactivate on this plugin's row.
 *
 * Pressing the link opens the dialog instead of following it. "Skip and
 * deactivate" follows the link at once and sends nothing. "Send and deactivate"
 * sends the answer and follows the link when the answer has been taken or has
 * not within a few seconds, whichever comes first: deactivating never waits
 * for Searcio and never stops on it. Closing the dialog leaves the plugin
 * active. A click that opens the link elsewhere (a new tab, with a modifier
 * key) is not asked about, and neither is a deactivation that does not come
 * through this link.
 *
 * @param {Object} props
 * @param {Object} props.data The page's data: `plugin`, `path`, `reasons` and `supportUrl`.
 */
const DeactivationFeedback = ( { data } ) => {
	// The address the Deactivate link goes to, while the dialog is open.
	const [ href, setHref ] = useState( null );
	const [ reason, setReason ] = useState( '' );
	const [ comment, setComment ] = useState( '' );
	const [ isSending, setIsSending ] = useState( false );
	const sending = useRef( false );

	useEffect( () => {
		const onClick = ( event ) => {
			if ( event.defaultPrevented || 0 !== event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ) {
				return;
			}

			const link = deactivateLinkOf( event.target, data.plugin );

			if ( ! link ) {
				return;
			}

			event.preventDefault();
			setReason( '' );
			setComment( '' );
			setHref( link.href );
		};

		document.addEventListener( 'click', onClick );

		return () => document.removeEventListener( 'click', onClick );
	}, [ data.plugin ] );

	// Stable, and a no-op while the answer is on its way: the dialog's own
	// effect runs again whenever this changes, and moves focus when it does.
	const close = useCallback( () => {
		if ( ! sending.current ) {
			setHref( null );
		}
	}, [] );

	const deactivate = () => {
		navigate( href );
	};

	const sendAndDeactivate = async () => {
		sending.current = true;
		setIsSending( true );

		const controller = new AbortController();
		const timer = window.setTimeout( () => controller.abort(), SEND_TIMEOUT );

		try {
			await apiFetch( {
				path: data.path,
				method: 'POST',
				data: { reason, comment },
				signal: controller.signal,
			} );
		} catch ( error ) {
			// Nothing is shown for a question that was answered by choice: the
			// plugin is deactivated all the same.
		} finally {
			window.clearTimeout( timer );
		}

		deactivate();
	};

	return (
		<Modal
			isOpen={ null !== href }
			onClose={ close }
			title={ __( 'Deactivate Searcio', 'searcio' ) }
			size="medium"
			actions={ [
				{
					key: 'skip',
					label: __( 'Skip and deactivate', 'searcio' ),
					variant: 'tertiary',
					closeOnClick: false,
					onClick: deactivate,
					buttonProps: { disabled: isSending },
				},
				{
					key: 'send',
					label: __( 'Send and deactivate', 'searcio' ),
					variant: 'primary',
					closeOnClick: false,
					onClick: sendAndDeactivate,
					buttonProps: { disabled: '' === reason || isSending, isBusy: isSending },
				},
			] }
		>
			<FeedbackForm
				prompt={ __( 'If you have a moment, tell us why you are deactivating Searcio.', 'searcio' ) }
				reasons={ data.reasons || [] }
				reason={ reason }
				onReasonChange={ setReason }
				comment={ comment }
				onCommentChange={ setComment }
				supportUrl={ data.supportUrl }
				disabled={ isSending }
			/>
		</Modal>
	);
};

export default DeactivationFeedback;
