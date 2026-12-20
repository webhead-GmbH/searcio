import {createInterpolateElement, useCallback, useContext, useEffect, useRef, useState} from '@wordpress/element';
import {Button} from '@wordpress/components';
import {Card, CollapsibleCard, InputControl, Link, Notice, Skeleton, Stack, Text} from '@wordpress/ui';
import {__, sprintf} from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';

import SettingsContext from '../../../../settings/store/context';
import {Grid} from '../../../../components/Layout';
import Modal from '../../../../components/Modal';
import {showToast} from '../../../../toast';
import TabIntro from '../TabIntro';
import ConnectionExplainer from './ConnectionExplainer';
import ConnectionResultNotice, {accountRefusal} from './ConnectionResultNotice';
import UsageCard from './UsageCard';
import BillingNotice from '../BillingNotice';
import ManualConnectionEntry from './ManualConnectionEntry';
import FeedbackForm from '../../../feedback/FeedbackForm';
import AwaitingConfirmation from './AwaitingConfirmation';
import useClaimPickup, {ENDS} from './useClaimPickup';
import {useAnnounce} from '../../../../utils/announce';
import {forgetAll, readOnce} from '../../remote';
import {checkSearchKey} from '../../searchKeyCheck';
import {tabDocsUrl} from '../../docs';

const pluginData = window.searcioData || {};
const CONNECT_PATH = pluginData?.api?.connectPath || '/searcio/v1/connection/connect';
const DISCONNECT_PATH = pluginData?.api?.disconnectPath || '/searcio/v1/connection/disconnect';
const TEST_CONNECTION_PATH = pluginData?.api?.testConnectionPath || '/searcio/v1/connection/test';
const CONNECTION_LEGAL_PATH = pluginData?.api?.connectionLegalPath || '/searcio/v1/connection/legal';
const CONNECTION_DEFAULTS = pluginData?.connection?.defaults || {};
const FALLBACK_LEGAL_LINKS = {
	termsUrl: pluginData?.legal?.termsUrl || '',
	privacyUrl: pluginData?.legal?.privacyUrl || '',
	dpaUrl: pluginData?.legal?.dpaUrl || '',
};

const FEEDBACK_REASONS = pluginData?.feedback?.reasons || [];

const GENERIC_CONNECT_ERROR = __('The connection request failed.', 'searcio');

/**
 * Connection tab: zero-friction Connect (docs/api/building-a-plugin.md
 * "Zero-friction connect") as the primary path, with manual key entry
 * collapsed underneath for the `pending_claim` follow-up and key rotation.
 *
 * @param {Object}   props
 * @param {Function} [props.onConnected] Called once when this page has taken a site that was not connected to one that is, by either path.
 */
const ConnectionTab = ({onConnected}) => {
	const {settings, isLoading, reloadSettings} = useContext(SettingsContext);

	const [showEmailOverride, setShowEmailOverride] = useState(false);
	const [overrideEmail, setOverrideEmail] = useState('');
	const [overrideAdminName, setOverrideAdminName] = useState('');
	const [overrideCompanyName, setOverrideCompanyName] = useState('');
	const [isConnecting, setIsConnecting] = useState(false);
	const [connectError, setConnectError] = useState(null);
	const [connectedResult, setConnectedResult] = useState(null);
	const [manualEntryExpanded, setManualEntryExpanded] = useState(false);
	const [isDisconnecting, setIsDisconnecting] = useState(false);
	const [disconnectConfirmOpen, setDisconnectConfirmOpen] = useState(false);
	const [leaveReason, setLeaveReason] = useState('');
	const [leaveComment, setLeaveComment] = useState('');
	// Stable: the dialog moves focus to its first control whenever this changes,
	// which would take it out of the comment field with every letter typed there.
	const closeDisconnectConfirm = useCallback(() => setDisconnectConfirmOpen(false), []);
	const [legalLinks, setLegalLinks] = useState(FALLBACK_LEGAL_LINKS);
	// Every confirmation email sent is waited for anew.
	const [claimAttempt, setClaimAttempt] = useState(0);
	const [changingEmail, setChangingEmail] = useState(false);

	const isConnected = Boolean(settings.write_key) && Boolean(settings.write_secret);
	const pendingClaim = Boolean(settings.connect_pending_claim);
	const pendingClaimEmail = settings.connect_pending_email || '';
	const effectiveEmail = showEmailOverride && overrideEmail
		? overrideEmail
		: (CONNECTION_DEFAULTS.email || '');

	// Auto-run the health check the moment credentials exist - freshly
	// connected or from a prior session - so the Connected card shows without
	// a manual "Test connection" click.
	useEffect(() => {
		if (isLoading || connectedResult || !isConnected) {
			return undefined;
		}

		let cancelled = false;

		(async () => {
			try {
				const response = await checkSearchKey(await readOnce({path: TEST_CONNECTION_PATH, method: 'POST'}));

				if (!cancelled) {
					setConnectedResult(response);
				}
			} catch (error) {
				if (!cancelled) {
					setConnectedResult({
						ok: false,
						message: error?.message || __('The test request failed.', 'searcio'),
					});
				}
			}
		})();

		return () => {
			cancelled = true;
		};
	}, [isLoading, isConnected, connectedResult]);

	// A site that was not connected when this page opened, and now is and has
	// been checked: connected by the button or by keys pasted in. Said once, to
	// the screen, which takes the person on to the next step. A page that opens
	// on a connected site says nothing: it was not connected here.
	const sawDisconnected = useRef(false);

	useEffect(() => {
		if (isLoading) {
			return;
		}

		if (!isConnected) {
			sawDisconnected.current = true;

			return;
		}

		if (sawDisconnected.current && connectedResult?.ok) {
			sawDisconnected.current = false;
			onConnected?.();
		}
	}, [isLoading, isConnected, connectedResult, onConnected]);

	// Keys saved by hand are checked at once, from Searcio and not from what
	// the page or the server kept: the first check's answer stayed, and wrong
	// keys saved before the right ones kept saying "wrong" until a reload.
	const recheck = async () => {
		forgetAll();

		try {
			setConnectedResult(await checkSearchKey(await apiFetch({path: TEST_CONNECTION_PATH, method: 'POST', data: {fresh: true}})));
		} catch (error) {
			setConnectedResult({
				ok: false,
				message: error?.message || __('The test request failed.', 'searcio'),
			});
		}
	};

	// A connect that failed, and one that found an account for the email,
	// are read out as their notices appear.
	useAnnounce(connectError ? String(connectError) : '', 'assertive');
	useAnnounce(pendingClaim ? sprintf(
		/* translators: %s: the email address a confirmation link was sent to. */
		__(
			'An account already exists for %s. Check that inbox for a confirmation link, finish connecting on the Searcio dashboard, then paste the resulting keys below.',
			'searcio'
		),
		pendingClaimEmail
	) : '');

	// Live Searcio-configured legal links (GET /connect), fetched here
	// rather than localized on page load so an unreachable Searcio never
	// delays opening any other settings tab. The plugin's own constants keep
	// the consents usable in the meantime.
	useEffect(() => {
		let cancelled = false;

		(async () => {
			try {
				const response = await readOnce({path: CONNECTION_LEGAL_PATH});

				if (!cancelled && response) {
					setLegalLinks({
						termsUrl: response.terms || FALLBACK_LEGAL_LINKS.termsUrl,
						privacyUrl: response.privacy || FALLBACK_LEGAL_LINKS.privacyUrl,
						dpaUrl: response.dpa || FALLBACK_LEGAL_LINKS.dpaUrl,
					});
				}
			} catch (error) {
				// Keep the fallback links - non-fatal.
			}
		})();

		return () => {
			cancelled = true;
		};
	}, []);

	const handleConnectOutcome = async (outcome) => {
		if ('pending_claim' === outcome?.flow) {
			setChangingEmail(false);
			setClaimAttempt((attempt) => attempt + 1);
			await reloadSettings();

			return;
		}

		if ('connected' === outcome?.flow) {
			setConnectedResult(outcome);
			await reloadSettings();

			return;
		}

		setConnectError(outcome?.message || GENERIC_CONNECT_ERROR);

		if (outcome?.reveal_manual_entry) {
			setManualEntryExpanded(true);
		}
	};

	const claim = useClaimPickup({
		active: !isLoading && !isConnected && pendingClaim,
		attempt: claimAttempt,
		onConnected: (answer) => {
			forgetAll();
			void handleConnectOutcome(answer);
		},
	});

	// Where the page cannot connect by itself, the keys are pasted in.
	const pasteNeeded = pendingClaim && ENDS.includes(claim);

	useEffect(() => {
		if (pasteNeeded) {
			setManualEntryExpanded(true);
		}
	}, [pasteNeeded]);

	// Another email goes to the address the last one went to.
	const onConnect = async (sameEmail) => {
		setIsConnecting(true);
		setConnectError(null);

		try {
			const response = await apiFetch({
				path: CONNECT_PATH,
				method: 'POST',
				data: {
					email: sameEmail || (showEmailOverride ? overrideEmail : ''),
					admin_name: showEmailOverride ? overrideAdminName : '',
					site_name: showEmailOverride ? overrideCompanyName : '',
					// Pressing the button accepts the three documents the line
					// under it names; there is nothing else to tick.
					terms_privacy: true,
					dpa: true,
				},
			});

			forgetAll();
			await handleConnectOutcome(response);
		} catch (error) {
			await handleConnectOutcome(error);
		} finally {
			setIsConnecting(false);
		}
	};

	// The answer to "why are you disconnecting" goes with the request that
	// disconnects, so the server sends it before the site and its keys are gone.
	// Skipping sends no reason, and the request is the one it always was.
	const onDisconnect = async (withAnswer) => {
		setIsDisconnecting(true);

		try {
			await apiFetch({
				path: DISCONNECT_PATH,
				method: 'POST',
				data: withAnswer && leaveReason ? {reason: leaveReason, comment: leaveComment} : {},
			});
			forgetAll();
			await reloadSettings();

			setConnectedResult(null);
			setManualEntryExpanded(false);
			setShowEmailOverride(false);

			showToast(__('Disconnected from Searcio.', 'searcio'), 'success');
		} catch (error) {
			showToast(
				error?.message || __('Could not disconnect.', 'searcio'),
				'error'
			);
		} finally {
			setIsDisconnecting(false);
		}
	};

	const legalDocument = (url) => (url ? <Link href={url} tone="neutral" openInNewTab/> : <span/>);
	const acceptance = createInterpolateElement(
		/* translators: the tags wrap the names of the three legal documents, which link to them. */
		__('By connecting, you accept the <terms>Terms of Service</terms>, <privacy>Privacy Policy</privacy> and <dpa>Data Processing Agreement</dpa>.', 'searcio'),
		{
			terms: legalDocument(legalLinks.termsUrl),
			privacy: legalDocument(legalLinks.privacyUrl),
			dpa: legalDocument(legalLinks.dpaUrl),
		}
	);

	const connectLabel = isConnecting
		? __('Connecting…', 'searcio')
		: __('Connect for free', 'searcio');

	// One disclosure for the pasted-keys path, whichever state the tab is in.
	const manualEntry = (
		<CollapsibleCard.Root
			open={manualEntryExpanded}
			onOpenChange={setManualEntryExpanded}
			className="whsc-card whsc-card--dotted searcio-manual-entry-card"
		>
			<CollapsibleCard.Header role="heading" aria-level={3}>
				<Text variant="heading-md">
					{isConnected
						? __('Advanced: manual key entry / rotate keys', 'searcio')
						: __('Advanced: manual key entry', 'searcio')}
				</Text>
			</CollapsibleCard.Header>
			<CollapsibleCard.Content className="whsc-card__content">
				<ManualConnectionEntry pendingClaim={!isConnected && pendingClaim} onSaved={recheck}/>
			</CollapsibleCard.Content>
		</CollapsibleCard.Root>
	);

	return (
		<Stack direction="column" gap="lg" className="searcio-connection">
			<TabIntro
				title={__('Searcio connection', 'searcio')}
				docs={tabDocsUrl('connection', isConnected)}
				description={isConnected
					? __('This site is connected to Searcio.', 'searcio')
					: __('Connect this site to switch on the search. It takes about a minute, and the Free plan needs no payment details.', 'searcio')}
			/>

			{isConnected ? (
				<>
					<ConnectionResultNotice result={connectedResult}/>

					<BillingNotice/>

					{/* The same health response the notice above reads. A spent
					    allowance is why a storefront stops returning results, so it
					    belongs where an admin looks when search "breaks". An account
					    that is refused altogether has no allowance to spend: without
					    a plan every limit reads 0, and the notice says why. */}
					{!accountRefusal(connectedResult) && (
						<UsageCard
							usage={connectedResult?.usage}
							statisticsUrl={connectedResult?.statistics_url}
							billing={connectedResult?.billing}
							upgradeUrl={connectedResult?.plan?.upgrade_url}
						/>
					)}

					<Stack direction="row" gap="sm" align="center" wrap="wrap">
						<Button
							__next40pxDefaultSize
							variant="secondary"
							isDestructive
							isBusy={isDisconnecting}
							disabled={isDisconnecting}
							onClick={() => {
								setLeaveReason('');
								setLeaveComment('');
								setDisconnectConfirmOpen(true);
							}}
						>
							{__('Disconnect', 'searcio')}
						</Button>
					</Stack>

					{manualEntry}
				</>
			) : (
				<>
					{'manual' === claim && (
						<Notice.Root intent="info">
							<Notice.Description>
								{sprintf(
									/* translators: %s: the email address a confirmation link was sent to. */
									__(
										'An account already exists for %s. Check that inbox for a confirmation link, finish connecting on the Searcio dashboard, then paste the resulting keys below.',
										'searcio'
									),
									pendingClaimEmail
								)}
							</Notice.Description>
						</Notice.Root>
					)}

					{'expired' === claim && (
						<Notice.Root intent="warning">
							<Notice.Description>
								{sprintf(
									/* translators: %s: the email address a confirmation link was sent to. */
									__(
										'The time to connect by itself has run out. Press Connect for free to get a new email at %s, or paste the keys from your Searcio dashboard below.',
										'searcio'
									),
									pendingClaimEmail
								)}
							</Notice.Description>
						</Notice.Root>
					)}

					{'unproven' === claim && (
						<Notice.Root intent="warning">
							<Notice.Description>
								{__(
									'Searcio could not reach this site to confirm it. Copy the keys of the site from your Searcio dashboard and paste them below.',
									'searcio'
								)}
							</Notice.Description>
						</Notice.Root>
					)}

					{connectError && (
						<Notice.Root intent="error">
							<Notice.Description>{connectError}</Notice.Description>
						</Notice.Root>
					)}

					{/* Nothing is offered until it is known whether an email is
					    being waited for. */}
					{pendingClaim && '' === claim ? (
						<Skeleton className="whsc-skeleton__line"/>
					) : 'waiting' === claim && !changingEmail ? (
						<AwaitingConfirmation
							email={pendingClaimEmail}
							isBusy={isConnecting}
							onResend={() => void onConnect(pendingClaimEmail)}
							onChange={() => {
								setChangingEmail(true);
								setShowEmailOverride(true);
							}}
						/>
					) : (
					/* The one column that centres what is in it, in the order it is
					   read: who the account is for, then the action, set apart. */
					<Stack direction="column" align="center" gap="3xl" className="searcio-connect-hero">
						<Stack direction="column" align="center" gap="md" className="searcio-connect-account">
							<Text render={<p/>} variant="body-md" className="searcio-connection-hint">
								{effectiveEmail
									? sprintf(
										/* translators: %s: the email address used to connect. */
										__("You'll connect using %s. An account is created if it has none yet.", 'searcio'),
										effectiveEmail
									)
									: __('An admin email is required to connect.', 'searcio')}
							</Text>

							<Stack direction="row" gap="lg" justify="center" align="center" wrap="wrap">
								<Button
									variant="link"
									className="searcio-email-override-toggle"
									aria-expanded={showEmailOverride}
									onClick={() => setShowEmailOverride((open) => !open)}
								>
									{showEmailOverride
										? __('Use the default email instead', 'searcio')
										: __('Not this email?', 'searcio')}
								</Button>
								<ConnectionExplainer legal={legalLinks}/>
							</Stack>

							{showEmailOverride && (
								<Card.Root className="whsc-card whsc-card--dotted searcio-email-override">
									<Card.Content className="whsc-card__content">
										<Grid minColumnWidth={{base: 200, md: 220}} gap="var(--wpds-dimension-gap-md)" align="start">
											<InputControl
												type="email"
												label={__('Email', 'searcio')}
												value={overrideEmail}
												onValueChange={setOverrideEmail}
											/>
											<InputControl
												label={__('Your name (optional)', 'searcio')}
												value={overrideAdminName}
												onValueChange={setOverrideAdminName}
											/>
											<InputControl
												label={__('Company name (optional)', 'searcio')}
												description={__('Used as the Searcio account name.', 'searcio')}
												value={overrideCompanyName}
												onValueChange={setOverrideCompanyName}
											/>
										</Grid>
									</Card.Content>
								</Card.Root>
							)}
						</Stack>

						{/* One group: the button and, close under it, what pressing it
						    accepts and starts. */}
						<Stack direction="column" align="center" gap="md">
							<Button
								__next40pxDefaultSize
								accessibleWhenDisabled
								variant="primary"
								isBusy={isConnecting}
								disabled={isConnecting}
								onClick={() => void onConnect()}
								className="searcio-connect-cta"
							>
								{connectLabel}
							</Button>

							<Stack direction="column" align="center" gap="xs">
								<Text render={<p/>} variant="body-sm" className="searcio-connection-hint">
									{acceptance}
								</Text>
								<Text render={<p/>} variant="body-sm" className="searcio-connection-hint">
									{__('Your published content is then sent to Searcio so that it can be searched. You can disconnect at any time.', 'searcio')}
								</Text>
							</Stack>
						</Stack>
					</Stack>
					)}

					{manualEntry}
				</>
			)}

			{/* Disconnecting deletes the site and its index on Searcio, which
			    no click undoes, so it is asked about in a dialog that only its own
			    buttons close, and the one that goes ahead says what it deletes. */}
			<Modal
				isOpen={disconnectConfirmOpen}
				onClose={closeDisconnectConfirm}
				title={__('Disconnect from Searcio?', 'searcio')}
				size="medium"
				showCloseButton={false}
				closeOnEscape={false}
				closeOnBackdropClick={false}
				actions={[
					{
						label: __('Cancel', 'searcio'),
						variant: 'tertiary',
					},
					{
						key: 'skip',
						label: __('Skip and disconnect', 'searcio'),
						variant: 'secondary',
						isDestructive: true,
						onClick: () => onDisconnect(false),
					},
					{
						key: 'send',
						label: __('Send and disconnect', 'searcio'),
						variant: 'primary',
						isDestructive: true,
						onClick: () => onDisconnect(true),
						buttonProps: {disabled: '' === leaveReason},
					},
				]}
			>
				<Stack direction="column" gap="lg">
					<Text>
						{__(
							"This removes the site from Searcio and permanently deletes its search index there. The storefront falls back to WordPress's own search until you connect again and run a sync. Nothing in WordPress is deleted.",
							'searcio'
						)}
					</Text>
					<FeedbackForm
						prompt={__('If you have a moment, tell us why you are disconnecting Searcio.', 'searcio')}
						reasons={FEEDBACK_REASONS}
						reason={leaveReason}
						onReasonChange={setLeaveReason}
						comment={leaveComment}
						onCommentChange={setLeaveComment}
						supportUrl={connectedResult?.account?.support_url || ''}
					/>
				</Stack>
			</Modal>
		</Stack>
	);
};

export default ConnectionTab;
