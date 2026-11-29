import { useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Notice } from '@wordpress/ui';

import { aiCreditIsShort, dismissAiCredit, dismissedAiCredit, forgetAiCredit } from '../billing';
import { useBilling } from '../plan';

/**
 * Says when the AI credit of the account is low or used up, where the owner
 * tops it up. It is a state of the account, not an offer, so it is shown on
 * the plugin's own screens only, while it holds, and it can be dismissed: a
 * dismissed state stays away until the state changes (low to empty) or the
 * credit has been fine in between.
 *
 * The notice names no amount and offers no purchase. The person reading it
 * may hold a key without being the owner, so it says who can act, and the
 * link leads to the dashboard, where the owner signs in.
 */
const BillingNotice = () => {
	const billing = useBilling();
	const state = billing?.ai_credit || '';
	const short = aiCreditIsShort( billing );
	const [ dismissed, setDismissed ] = useState( dismissedAiCredit );

	useEffect( () => {
		if ( billing && ! short ) {
			forgetAiCredit();
			setDismissed( '' );
		}
	}, [ billing, short ] );

	if ( ! short || dismissed === state ) {
		return null;
	}

	const empty = 'empty' === state;

	return (
		<Notice.Root intent={ empty ? 'warning' : 'info' } className="searcio-billing-notice">
			<Notice.Title>
				{ empty ? __( 'Your AI credit is used up', 'searcio' ) : __( 'Your AI credit is low', 'searcio' ) }
			</Notice.Title>
			<Notice.Description>
				{ empty
					? __( 'AI answers stop at your plan\'s allowance until credit is added. The account owner can top it up.', 'searcio' )
					: __( 'At the monthly spend you set, the credit will not last the month. The account owner can top it up.', 'searcio' ) }
			</Notice.Description>
			{ billing.wallet_url && (
				<Notice.Actions>
					<Notice.ActionLink href={ billing.wallet_url } openInNewTab>
						{ __( 'Top up AI credit', 'searcio' ) }
					</Notice.ActionLink>
				</Notice.Actions>
			) }
			<Notice.CloseIconButton
				onClick={ () => {
					dismissAiCredit( state );
					setDismissed( state );
				} }
			/>
		</Notice.Root>
	);
};

export default BillingNotice;
