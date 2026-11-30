import { useEffect, useState } from '@wordpress/element';
import { ToggleControl } from '@wordpress/components';
import { Card, Link, Notice, Stack, Text } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';

import { showToast } from '../../../../toast';
import { useAnnounce } from '../../../../utils/announce';

const pluginData = window.searcioData || {};
const DIAGNOSTICS_PATH = pluginData?.api?.diagnosticsPath || '/searcio/v1/diagnostics/consent';
const PRIVACY_URL = pluginData?.legal?.privacyUrl || '';

/**
 * Technical diagnostics: the versions of the plugin and its surroundings and
 * the errors the plugin itself raised, sent to Searcio once a day so that
 * problems are found by the people who fix them.
 *
 * It is off until the site turns it on, and it says what it sends and that it
 * is linked to this site. It is not anonymous and does not call itself so.
 *
 * The switch is the answer to a question Searcio has to agree to, so it is not
 * saved with the other settings. Pressing it asks Searcio, and the card shows
 * the state Searcio confirmed: when Searcio cannot be reached the switch stays
 * where it was and the card says so beside it.
 *
 * @param {Object}  props
 * @param {boolean} props.isConnected Whether the site is connected: without a connection there is nobody to tell.
 */
const DiagnosticsCard = ( { isConnected } ) => {
	const [ enabled, setEnabled ] = useState( Boolean( pluginData?.diagnostics?.enabled ) );
	const [ isSaving, setIsSaving ] = useState( false );
	const [ error, setError ] = useState( '' );

	// A site that is disconnected, or connected anew, has made no choice there.
	useEffect( () => {
		if ( ! isConnected ) {
			setEnabled( false );
			setError( '' );
		}
	}, [ isConnected ] );

	useAnnounce( error, 'assertive' );

	const change = async ( next ) => {
		setIsSaving( true );
		setError( '' );

		try {
			const response = await apiFetch( { path: DIAGNOSTICS_PATH, method: 'PUT', data: { enabled: next } } );
			const confirmed = true === response?.enabled;

			setEnabled( confirmed );
			showToast(
				confirmed ? __( 'Technical diagnostics are on.', 'searcio' ) : __( 'Technical diagnostics are off.', 'searcio' ),
				'success'
			);
		} catch ( failure ) {
			setError( failure?.message || __( 'The setting could not be saved. Try again.', 'searcio' ) );
		} finally {
			setIsSaving( false );
		}
	};

	return (
		<Card.Root className="whsc-settings-card whsc-card whsc-card--dotted searcio-diagnostics">
			<Card.Header className="whsc-settings-card-header">
				<div className="whsc-settings-card-copy">
					<Card.Title render={ <h2 /> }>
						{ __( 'Technical diagnostics', 'searcio' ) }
					</Card.Title>
					<Text render={ <p /> } variant="body-sm">
						{ __(
							'Sends technical information about this site to Searcio, linked to this site, so problems can be fixed sooner. You can turn it off at any time; what was sent is then deleted.',
							'searcio'
						) }
					</Text>
				</div>
				{ /* A switch is the answer to the question its title asks, so it sits on that row. */ }
				<div className="whsc-settings-card-switch">
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'Send technical diagnostics', 'searcio' ) }
						hideLabelFromVision
						checked={ isConnected && enabled }
						disabled={ ! isConnected || isSaving }
						onChange={ change }
					/>
				</div>
			</Card.Header>
			<Card.Content className="whsc-settings-card-content">
				<Stack direction="column" gap="md">
					<Text render={ <p /> } variant="body-sm" className="searcio-diagnostics__lead">
						{ __( 'What is sent', 'searcio' ) }
					</Text>
					<ul className="searcio-diagnostics__list">
						<li>{ __( 'The versions of this plugin, WordPress, PHP, your database and WooCommerce', 'searcio' ) }</li>
						<li>{ __( 'The language of the site and its memory limit', 'searcio' ) }</li>
						<li>{ __( 'Error messages raised by this plugin, with the plugin file they came from', 'searcio' ) }</li>
					</ul>
					<Text render={ <p /> } variant="body-sm">
						{ __( 'No content, customer, order or search data is sent.', 'searcio' ) }
						{ PRIVACY_URL && (
							<>
								{ ' ' }
								<Link href={ PRIVACY_URL } openInNewTab>
									{ __( 'Privacy information', 'searcio' ) }
								</Link>
							</>
						) }
					</Text>

					{ ! isConnected && (
						<Notice.Root intent="info">
							<Notice.Description>
								{ __( 'Connect this site to Searcio to turn this on.', 'searcio' ) }
							</Notice.Description>
						</Notice.Root>
					) }

					{ error && (
						<Notice.Root intent="error">
							<Notice.Description>{ error }</Notice.Description>
							<Notice.CloseIconButton onClick={ () => setError( '' ) } />
						</Notice.Root>
					) }
				</Stack>
			</Card.Content>
		</Card.Root>
	);
};

export default DiagnosticsCard;
