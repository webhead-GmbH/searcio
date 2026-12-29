import {useState} from '@wordpress/element';
import {Button} from '@wordpress/components';
import {Text} from '@wordpress/ui';
import {__} from '@wordpress/i18n';

import Modal from '../../../../components/Modal';
import LegalLinks from './LegalLinks';

/**
 * A link-styled button under the connect action that opens the full
 * account-creation-vs-linking explanation (long enough to need paragraphs) in
 * a modal.
 *
 * @param {Object} props
 * @param {{termsUrl: string, privacyUrl: string, dpaUrl: string}} props.legal Live-or-fallback legal links, owned by the parent Connection tab.
 */
const ConnectionExplainer = ({legal}) => {
	const [isModalOpen, setIsModalOpen] = useState(false);
	const links = [
		{url: legal.termsUrl, label: __('Terms of Service', 'searcio')},
		{url: legal.privacyUrl, label: __('Privacy Policy', 'searcio')},
		{url: legal.dpaUrl, label: __('Data Processing Agreement', 'searcio')},
	];

	return (
		<>
			<Button
				variant="link"
				className="searcio-connection-explainer-link"
				onClick={() => setIsModalOpen(true)}
			>
				{__('How connecting works', 'searcio')}
			</Button>

			<Modal
				isOpen={isModalOpen}
				onClose={() => setIsModalOpen(false)}
				title={__('How connecting to Searcio works', 'searcio')}
				size="medium"
				className="searcio-connection-explainer-modal"
			>
				<Text render={<p/>} variant="body-md">
					{__(
						'Clicking Connect sends Searcio this site\'s name and address, whether it runs WooCommerce, the email address shown on the Connection tab (or the one you enter under "Not this email?"), your name, which agreements you accept and an address on this site with a one-time code. Searcio uses them to create your account, or to find the one you have, and calls that address to confirm that the site is yours.',
						'searcio'
					)}
				</Text>
				<Text render={<p/>} variant="body-md">
					{__(
						'If that email has no Searcio account yet, one is created automatically and this site is connected right away - no further steps.',
						'searcio'
					)}
				</Text>
				<Text render={<p/>} variant="body-md">
					{__(
						'If that email already has a Searcio account, nothing is created or changed yet. Searcio emails a confirmation link to that address; once its owner opens it and chooses which account to connect this site to, the Connection tab finishes connecting by itself. Should it not, paste the keys from your Searcio dashboard into "Advanced: manual key entry" below.',
						'searcio'
					)}
				</Text>
				<Text render={<p/>} variant="body-md">
					{__(
						'Once the site is connected, its published content is sent to Searcio by itself, so that it can be searched: posts, and products if you use WooCommerce, unless you chose other content on the Indexing tab. Every later change follows.',
						'searcio'
					)}
				</Text>
				<Text render={<p/>} variant="body-md">
					{__(
						'Clicking Connect also accepts the Terms of Service, the Privacy Policy and the Data Processing Agreement.',
						'searcio'
					)}
				</Text>
				{links.some((link) => link.url) && (
					<Text render={<p/>} variant="body-sm">
						<LegalLinks links={links}/>
					</Text>
				)}
			</Modal>
		</>
	);
};

export default ConnectionExplainer;
