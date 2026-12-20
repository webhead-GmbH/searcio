import { Notice, Stack } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';

import TabIntro from './TabIntro';
import { tabDocsUrl } from '../docs';

/**
 * A tab that shows what is on Searcio has nothing to show on a site that is not
 * connected. It said so as an error of the request it made, or as missing
 * "credentials"; this says what to do instead, and where.
 *
 * @param {Object}   props
 * @param {string}   props.title       The tab's heading.
 * @param {string}   props.description What the tab is for.
 * @param {string}   props.tab         The tab, for its documentation page.
 * @param {Function} [props.onConnect] Opens the Connection tab. Not given to someone who may not connect.
 */
const ConnectFirst = ( { title, description, tab, onConnect } ) => (
	<Stack direction="column" gap="lg" className="searcio-connect-first">
		<TabIntro title={ title } description={ description } docs={ tabDocsUrl( tab ) } />

		<Notice.Root intent="info">
			<Notice.Description>
				{ onConnect
					? __( 'Connect this site to Searcio first. It takes about a minute, and the Free plan needs no payment details.', 'searcio' )
					: __( 'This site is not connected to Searcio yet. Ask an administrator to connect it.', 'searcio' ) }
			</Notice.Description>
			{ onConnect && (
				<Notice.Actions>
					<Notice.ActionButton onClick={ onConnect }>
						{ __( 'Connect this site', 'searcio' ) }
					</Notice.ActionButton>
				</Notice.Actions>
			) }
		</Notice.Root>
	</Stack>
);

export default ConnectFirst;
