import {Button} from '@wordpress/components';
import {Stack, Text} from '@wordpress/ui';
import {__, sprintf} from '@wordpress/i18n';

import {useAnnounce} from '../../../../utils/announce';

/**
 * What the Connection tab shows while the link sent to an email that already
 * has a Searcio account waits to be pressed. There is one thing to do, and it
 * is in the inbox: the tab connects by itself once it is done.
 *
 * @param {Object}   props
 * @param {string}   props.email    Where the link was sent.
 * @param {boolean}  props.isBusy   Whether another email is being asked for.
 * @param {Function} props.onResend Asks for another email.
 * @param {Function} props.onChange Goes back to choosing the email.
 */
const AwaitingConfirmation = ({email, isBusy, onResend, onChange}) => {
	const instruction = sprintf(
		/* translators: %s: the email address a confirmation link was sent to. */
		__('%s already has a Searcio account. Open the email we sent there and press the link. This page then connects by itself.', 'searcio'),
		email
	);

	useAnnounce(instruction);

	return (
		<Stack direction="column" align="center" gap="3xl" className="searcio-connect-hero">
			<Stack direction="column" align="center" gap="md">
				<Text render={<h3/>} variant="heading-lg">
					{__('Check your email', 'searcio')}
				</Text>
				<Text render={<p/>} variant="body-md" className="searcio-connection-hint">
					{instruction}
				</Text>
				<Text render={<p/>} variant="body-sm" className="searcio-connection-hint">
					{__('Waiting for your confirmation…', 'searcio')}
				</Text>
			</Stack>

			<Stack direction="row" gap="lg" justify="center" align="center" wrap="wrap">
				<Button
					__next40pxDefaultSize
					accessibleWhenDisabled
					variant="secondary"
					isBusy={isBusy}
					disabled={isBusy}
					onClick={onResend}
				>
					{__('Send the email again', 'searcio')}
				</Button>
				<Button variant="link" onClick={onChange}>
					{__('Use another email', 'searcio')}
				</Button>
			</Stack>
		</Stack>
	);
};

export default AwaitingConfirmation;
