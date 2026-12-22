import {useCallback, useEffect, useRef, useState} from '@wordpress/element';
import {__experimentalConfirmDialog as ConfirmDialog, Button, ProgressBar} from '@wordpress/components';
import {Badge, Card, Link, Notice, Stack, Text} from '@wordpress/ui';
import {__, sprintf} from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';

import {showToast} from '../../../../toast';
import {Grid} from '../../../../components/Layout';
import {statusIntent, statusLabels} from '../../syncStatus';
import {formatNumber} from '../../../../utils/number';
import TabIntro from '../TabIntro';
import BillingNotice from '../BillingNotice';
import {tabDocsUrl} from '../../docs';
import SyncSkeleton from './SyncSkeleton';
import SyncHistory from './SyncHistory';
import ShowSearchCard from './ShowSearchCard';
import {useAnnounce} from '../../../../utils/announce';

const pluginData = window.searcioData || {};
const SYNC_BASE = pluginData?.api?.syncBase || '/searcio/v1/sync';
const CAN_RUN_SYNC = pluginData?.caps?.runSync !== false;
const CAN_MANAGE_SETTINGS = pluginData?.caps?.manageSettings !== false;
const SUMMARY_PATH = pluginData?.api?.indexingSummaryPath || '/searcio/v1/indexing/summary';
const STARTER_PATH = pluginData?.api?.indexingStarterPath || '/searcio/v1/indexing/starter';

const tabUrl = (tab) => {
	const url = new URL(window.location.href);
	url.searchParams.set('tab', tab);

	return url.toString();
};

const Counter = ({label, value}) => (
	<Stack direction="column" gap="xs" className="whsc-counter">
		<Text variant="heading-lg">{formatNumber(value || 0)}</Text>
		<Text variant="body-sm" className="whsc-counter__label">{label}</Text>
	</Stack>
);

// Copy for the confirmation dialog shown before Start / Re-sync everything /
// Cancel actually run.
const CONFIRM_COPY = {
	start: {
		title: __('Start sync?', 'searcio'),
		body: __('This sends new and changed content to Searcio. Continue?', 'searcio'),
		confirmLabel: __('Start sync', 'searcio'),
	},
	force: {
		title: __('Re-sync everything?', 'searcio'),
		body: __('This re-sends your entire catalog to Searcio, ignoring what’s already indexed. It can take a while and uses more of your document quota. Continue?', 'searcio'),
		confirmLabel: __('Re-sync everything', 'searcio'),
	},
	cancel: {
		title: __('Cancel this sync?', 'searcio'),
		body: __('This stops the current run. Progress made so far is kept, and you can start a new sync anytime. Continue?', 'searcio'),
		confirmLabel: __('Cancel sync', 'searcio'),
	},
};

const SyncTab = () => {
	const [status, setStatus] = useState(null);
	const [loading, setLoading] = useState(true);
	const [busy, setBusy] = useState(false);
	const [historyKey, setHistoryKey] = useState(0);
	const [nextStepShown, setNextStepShown] = useState(false);
	const [confirmAction, setConfirmAction] = useState(null);
	// What a sync would send: the types switched on with how many items each has,
	// and the names of the types a site with none on could be given.
	const [summary, setSummary] = useState(null);

	const activeRef = useRef(false);
	const prevActiveId = useRef(null);

	const fetchStatus = useCallback(async () => {
		try {
			const response = await apiFetch({path: `${SYNC_BASE}/status`});

			setStatus(response);

			const activeId = response.active?.id ?? null;
			activeRef.current = activeId !== null;

			// A run just finished: refresh the history table.
			if (prevActiveId.current !== null && activeId === null) {
				setHistoryKey((value) => value + 1);
			}

			prevActiveId.current = activeId;
		} finally {
			setLoading(false);
		}
	}, []);

	const loadSummary = useCallback(async () => {
		try {
			setSummary(await apiFetch({path: SUMMARY_PATH}));
		} catch (error) {
			// The tab works without it: it only says how big the sync will be.
			setSummary({types: [], starter: []});
		}
	}, []);

	useEffect(() => {
		void loadSummary();
	}, [loadSummary]);

	useEffect(() => {
		let timer;
		let stopped = false;

		const loop = async () => {
			await fetchStatus();

			if (stopped) {
				return;
			}

			timer = setTimeout(loop, activeRef.current ? 3000 : 8000);
		};

		void loop();

		return () => {
			stopped = true;
			clearTimeout(timer);
		};
	}, [fetchStatus]);

	const post = async (path, data, successMessage) => {
		setBusy(true);

		try {
			const response = await apiFetch({path: `${SYNC_BASE}${path}`, method: 'POST', data});

			if (successMessage) {
				showToast(successMessage, 'success');
			}

			await fetchStatus();

			return response;
		} catch (error) {
			showToast(
				error?.message || __('That action could not be completed.', 'searcio'),
				'error'
			);

			return null;
		} finally {
			setBusy(false);
		}
	};

	// Posts, and products where WooCommerce is there, for a site that has chosen
	// nothing yet. A sync is not started: that is the next click, and the admin's.
	const switchOnStarter = async () => {
		setBusy(true);

		try {
			const result = await apiFetch({path: STARTER_PATH, method: 'POST'});

			await Promise.all([fetchStatus(), loadSummary()]);

			// Somebody else chose in the meantime: the tab shows what they chose.
			if (result?.applied) {
				showToast(__('Switched on. Start the sync when you are ready.', 'searcio'), 'success');
			}
		} catch (error) {
			showToast(error?.message || __('That action could not be completed.', 'searcio'), 'error');
		} finally {
			setBusy(false);
		}
	};

	// Start / Re-sync everything / Cancel only run after the user confirms in
	// the dialog below - `confirmAction` holds which one is pending.
	const runConfirmedAction = async () => {
		const action = confirmAction;

		setConfirmAction(null);

		if (!action) {
			return;
		}

		if ('cancel' === action.type) {
			await post('/cancel', {}, null);

			return;
		}

		await post(
			'/start',
			{force: 'force' === action.type},
			'force' === action.type
				? __('Full re-sync started.', 'searcio')
				: __('Sync started.', 'searcio')
		);
	};

	// What a run says about itself is read out as it says it: a wait before
	// a retry politely, a failure at once.
	useAnnounce(
		status?.active?.last_error ? String(status.active.last_error) : '',
		'running' === status?.active?.status && status?.active?.cursor?.retries > 0 ? 'polite' : 'assertive'
	);

	// The summary is part of what the tab draws: the parts a tour points at arrive together.
	if (loading || !status || null === summary) {
		return <SyncSkeleton/>;
	}

	const labels = statusLabels();
	const active = status.active;
	const configured = Boolean(status.configured);
	const hasTypes = Array.isArray(status.indexable) && status.indexable.length > 0;
	const percent =
		active && active.total_estimated > 0
			? Math.min(100, Math.round((active.processed / active.total_estimated) * 100))
			: null;
	// No estimate yet: a running sync moves without a number, a waiting one
	// stands at nothing.
	const progressValue = null === percent && 'running' !== active?.status ? 0 : percent ?? undefined;

	return (
		<>
			<Stack direction="column" gap="lg" className="searcio-sync">
				<TabIntro
					title={__('Sync', 'searcio')}
					docs={tabDocsUrl('sync')}
					tour="sync-intro"
					description={__(
						'Your content is sent to Searcio when the site connects, and every later change follows by itself. The buttons here send it again by hand.',
						'searcio'
					)}
				/>

				<BillingNotice/>

				{configured && CAN_MANAGE_SETTINGS && <ShowSearchCard signal={historyKey} onShown={setNextStepShown}/>}

				{!configured && (
					<Notice.Root intent="warning">
						<Notice.Description>
							{__('Connect this site to Searcio first.', 'searcio')}
						</Notice.Description>
						<Notice.Actions>
							<Notice.ActionLink href={tabUrl('connection')}>
								{__('Go to Connection', 'searcio')}
							</Notice.ActionLink>
						</Notice.Actions>
					</Notice.Root>
				)}

				{configured && !hasTypes && (
					<Notice.Root intent="info">
						<Notice.Description>
							{__('No content types are enabled for indexing yet.', 'searcio')}
						</Notice.Description>
						<Notice.Actions>
							{CAN_MANAGE_SETTINGS && summary?.starter?.length > 0 && (
								<Notice.ActionButton disabled={busy} onClick={switchOnStarter}>
									{1 === summary.starter.length
										? sprintf(
											/* translators: %s: a content type, such as Posts. */
											__('Switch on %s', 'searcio'),
											summary.starter[0]
										)
										: sprintf(
											/* translators: 1: a content type, such as Posts. 2: another, such as Products. */
											__('Switch on %1$s and %2$s', 'searcio'),
											summary.starter.slice(0, -1).join(', '),
											summary.starter[summary.starter.length - 1]
										)}
								</Notice.ActionButton>
							)}
							<Notice.ActionLink href={tabUrl('indexing')}>
								{__('Go to Indexing', 'searcio')}
							</Notice.ActionLink>
						</Notice.Actions>
					</Notice.Root>
				)}

				{configured && hasTypes && summary?.types?.length > 0 && (
					<Stack direction="row" gap="sm" align="center" wrap="wrap" className="whsc-sync-content" data-tour="sync-content">
						<Text variant="body-md">
							{sprintf(
								/* translators: %s: the content types switched on for indexing, each with how many items it has, such as "Posts (120), Products (340)". */
								__('Content sent to Searcio: %s.', 'searcio'),
								summary.types
									.map((type) => sprintf(
										/* translators: 1: a content type, such as Posts. 2: how many items of it there are. */
										__('%1$s (%2$s)', 'searcio'),
										type.label,
										formatNumber(type.count)
									))
									.join(', ')
							)}
						</Text>
						{CAN_MANAGE_SETTINGS && <Link href={tabUrl('indexing')}>{__('Change what is sent', 'searcio')}</Link>}
					</Stack>
				)}

				{active ? (
					<Card.Root className="whsc-card whsc-card--dotted whsc-sync-run" data-tour="sync-start">
						<Card.Header className="whsc-card__header">
							<Stack direction="row" gap="md" justify="space-between" align="center" wrap="wrap">
								<Card.Title render={<h3/>}>{__('Current run', 'searcio')}</Card.Title>
								<Stack direction="row" gap="sm" align="center">
									<Badge intent={statusIntent(active.status)}>
										{labels[active.status] || String(active.status)}
									</Badge>
									{active.force && (
										<Badge>{__('Full re-sync', 'searcio')}</Badge>
									)}
								</Stack>
							</Stack>
						</Card.Header>
						<Card.Content className="whsc-card__content">
							<Stack direction="column" gap="lg">
								<Stack direction="column" gap="sm">
									<ProgressBar className="whsc-sync-progress" value={progressValue}/>
									<Text variant="body-sm" className="whsc-progress-label">
										{percent === null
											? sprintf(
												/* translators: %d: processed item count. */
												__('%d items processed…', 'searcio'),
												active.processed
											)
											: sprintf(
												/* translators: 1: processed, 2: estimated total, 3: percentage. */
												__('%1$s of ~%2$s processed (%3$d%%)', 'searcio'),
												formatNumber(active.processed),
												formatNumber(active.total_estimated),
												percent
											)}
									</Text>
								</Stack>

								<Grid auto={{base: 120, md: 160}} gap="var(--wpds-dimension-gap-md)" align="start">
									<Counter label={__('Pushed', 'searcio')} value={active.pushed}/>
									<Counter label={__('Skipped', 'searcio')} value={active.skipped}/>
									<Counter label={__('Deleted', 'searcio')} value={active.deleted}/>
									<Counter label={__('Failed', 'searcio')} value={active.failed_count}/>
								</Grid>

								{active.last_error && (
									// A run that is waiting to send a batch again is still
									// running, and says when it tries: that is a warning.
									// Anything else a run says about itself is an error.
									<Notice.Root intent={active.status === 'running' && active.cursor?.retries > 0 ? 'warning' : 'error'}>
										<Notice.Description>{active.last_error}</Notice.Description>
									</Notice.Root>
								)}

								{active.status === 'paused' && (
									<Notice.Root intent="info">
										<Notice.Description>
											{__('While a sync is paused, changes in your shop are not sent to Searcio. The next scheduled sync continues it, if nobody resumes it before.', 'searcio')}
										</Notice.Description>
									</Notice.Root>
								)}

								{/* WP-Cron only runs while the site is visited, or when the server calls it: a run stood at 0 of 539 for twenty minutes and said nothing. */}
								{'running' === active.status && status.stalled && (
									<Notice.Root intent="warning" className="whsc-sync-stalled">
										<Notice.Description>
											{sprintf(
												/* translators: %d: how many minutes the sync has not moved. */
												__('This sync has not moved for %d minutes. WordPress runs it through WP-Cron, which only works while the site is visited, or when the server calls it. Run the next step here, or ask your host to call "wp cron event run --due-now" from the server every minute.', 'searcio'),
												Math.floor(Number(status.stalled.seconds) / 60)
											)}
										</Notice.Description>
									</Notice.Root>
								)}

								<Stack direction="row" gap="sm" align="center" wrap="wrap">
									{'running' === active.status && status.stalled && (
										<Button __next40pxDefaultSize variant="primary" isBusy={busy} disabled={busy || !CAN_RUN_SYNC} onClick={() => post('/nudge', {}, null)}>
											{__('Run the next step now', 'searcio')}
										</Button>
									)}
									{active.status === 'running' && (
										<Button __next40pxDefaultSize variant="secondary" isBusy={busy} disabled={busy || !CAN_RUN_SYNC} onClick={() => post('/pause', {}, null)}>
											{__('Pause', 'searcio')}
										</Button>
									)}
									{active.status === 'paused' && (
										<Button __next40pxDefaultSize variant="primary" isBusy={busy} disabled={busy || !CAN_RUN_SYNC} onClick={() => post('/resume', {}, null)}>
											{__('Resume', 'searcio')}
										</Button>
									)}
									<Button __next40pxDefaultSize variant="tertiary" isDestructive isBusy={busy} disabled={busy || !CAN_RUN_SYNC}
									        onClick={() => setConfirmAction({type: 'cancel'})}>
										{__('Cancel', 'searcio')}
									</Button>
								</Stack>
							</Stack>
						</Card.Content>
					</Card.Root>
				) : (
					<Stack direction="row" gap="sm" align="center" wrap="wrap" className="whsc-sync-start" data-tour="sync-start">
						<Button
							// The next step's own button is the primary one while
							// it is offered: two would leave the choice to a guess.
							variant={nextStepShown ? 'secondary' : 'primary'}
							__next40pxDefaultSize
							isBusy={busy}
							disabled={busy || !configured || !hasTypes || !CAN_RUN_SYNC}
							onClick={() => setConfirmAction({type: 'start'})}
						>
							{__('Start sync', 'searcio')}
						</Button>
						<Button
							variant="secondary"
							__next40pxDefaultSize
							isBusy={busy}
							disabled={busy || !configured || !hasTypes || !CAN_RUN_SYNC}
							onClick={() => setConfirmAction({type: 'force'})}
						>
							{__('Re-sync everything', 'searcio')}
						</Button>
					</Stack>
				)}

				<SyncHistory
					apiBase={SYNC_BASE}
					refreshSignal={historyKey}
					onChanged={() => setHistoryKey((value) => value + 1)}
				/>
			</Stack>
			{/* The dialog draws no title of its own, so the body asks the question. */}
			<ConfirmDialog
				isOpen={!!confirmAction}
				onConfirm={runConfirmedAction}
				onCancel={() => setConfirmAction(null)}
				confirmButtonText={confirmAction ? CONFIRM_COPY[confirmAction.type].confirmLabel : undefined}
				cancelButtonText={__('Not now', 'searcio')}
			>
				{confirmAction && (
					<Stack direction="column" gap="sm">
						<Text variant="heading-md">{CONFIRM_COPY[confirmAction.type].title}</Text>
						<Text>{CONFIRM_COPY[confirmAction.type].body}</Text>
					</Stack>
				)}
			</ConfirmDialog>
		</>
	);
};

export default SyncTab;
