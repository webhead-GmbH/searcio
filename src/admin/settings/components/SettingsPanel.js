import {useCallback, useContext, useEffect, useMemo, useRef, useState} from '@wordpress/element';
import {Button} from '@wordpress/components';
import {Notice, Skeleton, Stack, Tabs, Text} from '@wordpress/ui';
import {__, sprintf} from '@wordpress/i18n';
import {addQueryArgs} from '@wordpress/url';
import apiFetch from '@wordpress/api-fetch';
import {external, help} from '@wordpress/icons';
import {motion} from 'motion/react';

import AdminPage from '../../../components/AdminPage';
import Modal from '../../../components/Modal';
import GuidedTour from './GuidedTour';
import {showToast} from '../../../toast';
import {renderAnimatedTabTitle, useFadeInUpProps} from '../../../utils/animation';
import SettingsContext from '../../../settings/store/context';
import {useUpgradeAction} from '../upgradeAction';
import {useStatisticsAction} from '../statisticsAction';
import searcioIcon from '../searcioIcon';
import {docsHome} from '../docs';
import {tourFor, tours} from '../tours';
import SettingsSkeleton from './SettingsSkeleton';
import SettingsGroupTab from './tabs/SettingsGroupTab';
import CacheClearCard from './tabs/CacheClearCard';
import SupportSearcioCard from './tabs/SupportSearcioCard';
import DiagnosticsCard from './tabs/DiagnosticsCard';
import ConnectionTab from './tabs/ConnectionTab';
import IndexingTab from './tabs/IndexingTab';
import SyncTab from './tabs/SyncTab';
import SearchConfigTab from './tabs/SearchConfigTab';
import QuizzesTab from './tabs/QuizzesTab';
import PlacementTab from './tabs/PlacementTab';
import {useAnnounce} from '../../../utils/announce';
import {UnsavedChangesContext, useLeaveWarning} from '../unsavedChanges';

const pluginData = window.searcioData || {};

const STARTER_PATH = pluginData?.api?.indexingStarterPath || '/searcio/v1/indexing/starter';

const SYNC_TAB = 'sync';
const INDEXING_TAB = 'indexing';
const SEARCH_CONFIG_TAB = 'search-config';
const QUIZZES_TAB = 'quizzes';
const PLACEMENT_TAB = 'placement';
const CONNECTION_TAB = 'connection';
const SELF_MANAGED_TABS = [SYNC_TAB, INDEXING_TAB, SEARCH_CONFIG_TAB, QUIZZES_TAB, PLACEMENT_TAB, CONNECTION_TAB];
const CONNECTION_KEYS = pluginData.connectionKeys || [
	'search_key',
	'write_key',
	'write_secret',
	'connect_pending_claim',
	'connect_pending_email',
];
const POPULAR_SEARCHES_KEYS = pluginData.popularSearchesKeys || [
	'popular_searches',
	'category_filter',
	'category_filter_depth',
	'category_filter_order',
];
// Drawn by its own card on the General tab, which knows the plan.
const SUPPORT_SEARCIO_KEYS = ['support_searcio'];

// Defaults to the Connection tab whenever the site isn't connected yet, so a
// fresh install lands on "Connect" instead of an empty Sync tab.
const getInitialTabName = () => {
	const params = new URL(window.location.href).searchParams;
	const requestedTab = params.get('tab');

	if (requestedTab) {
		return requestedTab;
	}

	return pluginData?.connection?.isConnected === false ? CONNECTION_TAB : SYNC_TAB;
};

const SettingsPanel = () => {
	const {
		isLoading,
		isSaving,
		hasUnsavedChanges,
		loadError,
		saveError,
		clearSaveError,
		settingGroups,
		settings,
		retryLoad,
		saveSettings,
		updateSetting,
	} = useContext(SettingsContext);
	const [activeTab, setActiveTab] = useState(getInitialTabName);
	// The tabs that hold edits not saved yet, and the tab asked for while the
	// open one does.
	const [dirtyTabs, setDirtyTabs] = useState({});
	const [pendingTab, setPendingTab] = useState(null);
	const saveButtonRef = useRef(null);
	// The guided tours: asked for again from the header, which of them this
	// person has been shown, and whether the site was connected a moment ago, which
	// is when the tour of the Sync tab is owed.
	const [tourAsk, setTourAsk] = useState(0);
	const [seenTours, setSeenTours] = useState(pluginData?.tours?.seen || []);
	const [justConnected, setJustConnected] = useState(false);
	// A hook, so it can ask for the reduced-motion preference: called once here
	// rather than inline, since one of the panels renders inside a map.
	const panelMotion = useFadeInUpProps(0.04);
	const upgradeAction = useUpgradeAction();
	const statisticsAction = useStatisticsAction();
	const isConnected = Boolean(settings.write_key) && Boolean(settings.write_secret);
	const tourName = tourFor(activeTab, isConnected);
	const tourSteps = useMemo(() => (tourName ? tours()[tourName] : []), [tourName]);
	// The tour of how to connect is owed to a person who has not seen it, on a
	// site that is not connected; the tour of the Sync tab is owed once, right
	// after the site was connected. Each is shown again whenever it is asked for.
	const tourAuto = ('connect' === tourName && !seenTours.includes('connect')) || ('sync' === tourName && justConnected);
	const tourAction = tourName ? {
		key: 'tour',
		label: __('Guided tour', 'searcio'),
		icon: help,
		onClick: () => setTourAsk((count) => count + 1),
	} : null;
	// Every tab links to its own page in its intro; this one is the front page, for
	// a person who wants more than the tab in front of them.
	const docsAction = {
		key: 'docs',
		label: __('Documentation', 'searcio'),
		icon: external,
		onClick: () => window.open(docsHome(), '_blank', 'noopener,noreferrer'),
	};
	// The shell draws the first two outlined and solid, the statistics beside the
	// upgrade, which stays the stronger of the two, and puts the rest behind the
	// three dots. The documentation comes before the tour, which needs no place in
	// view: it sits in the menu where the statistics and the upgrade take the two
	// places, and on a site that is not connected, where neither exists, both fit.
	const headerActions = [statisticsAction, upgradeAction, docsAction, tourAction].filter(Boolean);

	// All settings tabs require manage-settings; a view/run-sync-only user
	// (e.g. a shop manager granted only "run sync") only sees the Sync tab.
	const canManageSettings = pluginData?.caps?.manageSettings !== false;

	// Connection and Popular searches render in their own tabs, and Support
	// Searcio in its own card; exclude them from the schema-driven groups so
	// they aren't shown twice.
	const excludedKeys = [...CONNECTION_KEYS, ...POPULAR_SEARCHES_KEYS, ...SUPPORT_SEARCIO_KEYS];
	const otherGroups = canManageSettings
		? settingGroups
			.map((group) => ({
				...group,
				fields: group.fields.filter((field) => !excludedKeys.includes(field.key)),
			}))
			.filter((group) => group.fields.length > 0)
		: [];

	const tabs = [
		{
			name: SYNC_TAB,
			title: renderAnimatedTabTitle(__('Sync', 'searcio'), '', 0.08),
		},
		...(canManageSettings ? [
			{
				name: INDEXING_TAB,
				title: renderAnimatedTabTitle(__('Indexing', 'searcio'), '', 0.04),
			},
			{
				name: SEARCH_CONFIG_TAB,
				title: renderAnimatedTabTitle(__('Search Config', 'searcio'), '', 0.16),
			},
			{
				name: QUIZZES_TAB,
				title: renderAnimatedTabTitle(__('Product finder', 'searcio'), '', 0.17),
			},
			{
				name: PLACEMENT_TAB,
				title: renderAnimatedTabTitle(__('Placement', 'searcio'), '', 0.18),
			},
			{
				name: CONNECTION_TAB,
				title: renderAnimatedTabTitle(__('Connection', 'searcio')),
			},
		] : []),
		...otherGroups.map((group, index) => ({
			name: group.name,
			title: renderAnimatedTabTitle(group.title, '', (index + 3) * 0.04),
		})),
	];

	// A tab built from the settings schema (General, and any group after it)
	// does not exist until that schema has loaded, so nothing is decided about
	// the requested tab before then: falling back early sent every link to one
	// of them - and every reload while on one - to Sync.
	const isKnownTab = tabs.some((tab) => tab.name === activeTab);

	useEffect(() => {
		if (isLoading || loadError || isKnownTab) {
			return;
		}

		setActiveTab(SYNC_TAB);
	}, [activeTab, isKnownTab, isLoading, loadError]);

	useEffect(() => {
		// Only a tab that exists is written into the URL: until the schema has
		// loaded, `activeTab` is whatever the URL said or a guess.
		if (isLoading || !isKnownTab) {
			return;
		}

		const newUrl = addQueryArgs(window.location.href, {tab: activeTab});

		window.history.replaceState({}, '', newUrl);
	}, [activeTab, isKnownTab, isLoading]);

	// The reason a save failed belongs to the tab it failed on. Two other tabs
	// save through the same store and report in their own place.
	useEffect(() => {
		clearSaveError();
	}, [activeTab, clearSaveError]);

	// A failed load and a failed save are read out as they appear, in the
	// words their notices print.
	useAnnounce(loadError ? sprintf(
		/* translators: %s: reason the settings request failed. */
		__('The settings could not be loaded: %s', 'searcio'),
		loadError
	) : '', 'assertive');
	useAnnounce(saveError ? sprintf(
		/* translators: %s: reason the settings could not be saved, as reported by the REST API. */
		__('The settings could not be saved: %s', 'searcio'),
		saveError
	) : '', 'assertive');

	// The site was just connected. Posts, and products where WooCommerce is
	// there, are switched on first, so that the Sync tab opens with something to
	// send and its button ready, and then the tab opens with its tour. The
	// starter is awaited: the tab reads what is switched on when it opens, and a
	// failure of it is the tab's to say, with a button that tries again.
	const handleConnected = useCallback(async () => {
		try {
			await apiFetch({path: STARTER_PATH, method: 'POST'});
		} catch (error) {
			// Said on the Sync tab.
		}

		setJustConnected(true);
		setActiveTab(SYNC_TAB);
	}, []);

	const handleTourFinished = useCallback((name) => {
		setSeenTours((seen) => (seen.includes(name) ? seen : [...seen, name]));

		if ('sync' === name) {
			setJustConnected(false);
		}
	}, []);

	// Each tab with a Save button of its own says whether it holds unsaved edits.
	const reportUnsaved = useCallback((key, dirty) => {
		setDirtyTabs((current) => (Boolean(current[key]) === dirty ? current : {...current, [key]: dirty}));
	}, []);

	// The browser warns before the page is left with edits that are not saved:
	// those of the settings tabs, one draft for all of them, and those of a tab
	// with a Save button of its own.
	useLeaveWarning(hasUnsavedChanges || Object.values(dirtyTabs).some(Boolean));

	// A tab that is not shown is not kept, and its edits went with it unsaid:
	// switching away from one that holds unsaved edits asks first. The settings
	// tabs share one draft that stays, so switching between them loses nothing.
	const switchTab = (next) => {
		if (next !== activeTab && dirtyTabs[activeTab]) {
			setPendingTab(next);

			return;
		}

		setActiveTab(next);
	};

	const handleSave = async () => {
		const success = await saveSettings();

		// A failure is reported by the error Notice at the top of the form, from
		// `saveError`; a toast here would stack a second message over it.
		if (!success) {
			return;
		}

		showToast(__('Settings saved successfully.', 'searcio'), 'success');
	};

	// "Try again" goes away with the notice it is in, so the focus moves to the
	// Save button first rather than falling back to the page.
	const handleRetry = () => {
		saveButtonRef.current?.focus();
		handleSave();
	};

	// Disabled only while there is nothing to save, which needs no explanation,
	// and none is given: a tooltip reaches neither a screen reader nor a touch
	// screen.
	const isSaveDisabled = isSaving || isLoading || !hasUnsavedChanges;
	const saveButtonLabel = isSaving
		? __('Saving...', 'searcio')
		: __('Save Settings', 'searcio');
	const hasSaveButton = !isLoading && !loadError && isKnownTab && !SELF_MANAGED_TABS.includes(activeTab);

	// A save that failed keeps every edit and says why at the top of the form,
	// with a way to try again. The reason is the REST API's own.
	const saveErrorNotice = saveError ? (
		<Notice.Root intent="error">
			<Notice.Description>
				{sprintf(
					/* translators: %s: reason the settings could not be saved, as reported by the REST API. */
					__('The settings could not be saved: %s', 'searcio'),
					saveError
				)}
			</Notice.Description>
			<Notice.Actions>
				<Notice.ActionButton onClick={handleRetry}>
					{__('Try again', 'searcio')}
				</Notice.ActionButton>
			</Notice.Actions>
			<Notice.CloseIconButton onClick={clearSaveError}/>
		</Notice.Root>
	) : null;

	return (
		// The same shell as every other screen of the plugin. It draws the header,
		// the surface and the page padding, so this component owns only what is
		// particular to settings: the tabs and the save action.
		<UnsavedChangesContext.Provider value={reportUnsaved}>
		<AdminPage
			className="settings"
			title={__('Searcio', 'searcio')}
			description={pluginData?.plugin?.description || __('Configure the plugin settings from one shared admin surface.', 'searcio')}
			icon={searcioIcon}
			actions={headerActions.length > 0 ? headerActions : undefined}
			// The tab strip sits directly under the header. A load that failed has
			// no strip, and its error notice wants the padding back.
			tabbed={!loadError}
		>
			{isLoading ? (
				// The strip cannot be complete before the schema names its
				// sections, so it is a skeleton until then rather than a set of
				// tabs that grows after the page has settled.
				<div className="settings-tabs settings-tabs--loading">
					<div className="settings-tabs__list searcio-admin-page__tab-strip" aria-hidden="true">
						<Skeleton className="settings-tabs__tab-placeholder"/>
						<Skeleton className="settings-tabs__tab-placeholder"/>
						<Skeleton className="settings-tabs__tab-placeholder"/>
						<Skeleton className="settings-tabs__tab-placeholder"/>
					</div>
					<div className="tab-content">
						<SettingsSkeleton/>
					</div>
				</div>
			) : loadError ? (
				// A load that failed leaves no groups. Say what happened, why,
				// and leave one thing to try.
				<Notice.Root intent="error">
					<Notice.Description>
						{sprintf(
							/* translators: %s: reason the settings request failed. */
							__('The settings could not be loaded: %s', 'searcio'),
							loadError
						)}
					</Notice.Description>
					<Notice.Actions>
						<Notice.ActionButton onClick={retryLoad}>
							{__('Try again', 'searcio')}
						</Notice.ActionButton>
					</Notice.Actions>
				</Notice.Root>
			) : (
				// No key here. Tabs.Root is controlled through `value`; keying it
				// on the active tab remounts the whole tree on every switch,
				// which replays every entrance animation and reads as a flicker.
				<Tabs.Root
					className="settings-tabs"
					value={activeTab}
					onValueChange={switchTab}
				>
					<Tabs.List className="settings-tabs__list">
						{tabs.map((tab) => (
							<Tabs.Tab
								key={tab.name}
								value={tab.name}
								className={`settings-tabs__tab tab-${tab.name}`}
							>
								{tab.title}
							</Tabs.Tab>
						))}
					</Tabs.List>

					<Tabs.Panel value={SYNC_TAB} className="tab-content">
						<motion.div {...panelMotion}>
							<SyncTab/>
						</motion.div>
					</Tabs.Panel>

					{canManageSettings && (
						<Tabs.Panel value={INDEXING_TAB} className="tab-content">
							<motion.div {...panelMotion}>
								<IndexingTab/>
							</motion.div>
						</Tabs.Panel>
					)}

					{canManageSettings && (
						<Tabs.Panel value={SEARCH_CONFIG_TAB} className="tab-content">
							<motion.div {...panelMotion}>
								<SearchConfigTab/>
							</motion.div>
						</Tabs.Panel>
					)}

					{canManageSettings && (
						<Tabs.Panel value={QUIZZES_TAB} className="tab-content">
							<motion.div {...panelMotion}>
								<QuizzesTab/>
							</motion.div>
						</Tabs.Panel>
					)}

					{canManageSettings && (
						<Tabs.Panel value={PLACEMENT_TAB} className="tab-content">
							<motion.div {...panelMotion}>
								<PlacementTab/>
							</motion.div>
						</Tabs.Panel>
					)}

					{canManageSettings && (
						<Tabs.Panel value={CONNECTION_TAB} className="tab-content">
							<motion.div {...panelMotion}>
								<ConnectionTab onConnected={handleConnected}/>
							</motion.div>
						</Tabs.Panel>
					)}

					{otherGroups.map((group) => (
						<Tabs.Panel key={group.name} value={group.name} className="tab-content">
							<motion.div {...panelMotion}>
								<Stack direction="column" gap="lg">
								{saveErrorNotice}
								<SettingsGroupTab
									fields={group.fields || []}
									settings={settings}
									updateSetting={updateSetting}
								>
									{'general' === group.name && (
										<>
											<SupportSearcioCard settings={settings} updateSetting={updateSetting}/>
											<DiagnosticsCard isConnected={isConnected}/>
											<CacheClearCard/>
										</>
									)}
								</SettingsGroupTab>
								</Stack>
							</motion.div>
						</Tabs.Panel>
					))}
				</Tabs.Root>
			)}
			{/* The note of the tour is drawn at the end of the document, outside the surface, which clips what leaves it. */}
			{tourName && !isLoading && !loadError && isKnownTab && (
				<GuidedTour
					key={tourName}
					name={tourName}
					steps={tourSteps}
					auto={tourAuto}
					ask={tourAsk}
					onFinish={handleTourFinished}
				/>
			)}
			{hasSaveButton && (
				// Its own row, so the column does not stretch the button.
				<Stack direction="row" gap="sm">
					<Button
						ref={saveButtonRef}
						__next40pxDefaultSize
						accessibleWhenDisabled
						variant="primary"
						isBusy={isSaving}
						disabled={isSaveDisabled}
						onClick={handleSave}
					>
						{saveButtonLabel}
					</Button>
				</Stack>
			)}
			{/* Switching away drops the edits of the tab for good, so it is asked
			    in a dialog that only its own buttons close. */}
			<Modal
				isOpen={null !== pendingTab}
				onClose={() => setPendingTab(null)}
				title={__('Leave without saving?', 'searcio')}
				size="small"
				showCloseButton={false}
				closeOnEscape={false}
				closeOnBackdropClick={false}
				actions={[
					{label: __('Keep editing', 'searcio'), variant: 'tertiary'},
					{
						label: __('Leave without saving', 'searcio'),
						variant: 'primary',
						isDestructive: true,
						onClick: () => {
							setDirtyTabs((current) => ({...current, [activeTab]: false}));
							setActiveTab(pendingTab);
						},
					},
				]}
			>
				<Text>{__('The changes on this tab since it was last saved are lost.', 'searcio')}</Text>
			</Modal>
		</AdminPage>
		</UnsavedChangesContext.Provider>
	);
};

export default SettingsPanel;
