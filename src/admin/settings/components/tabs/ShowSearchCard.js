import {useEffect, useState} from '@wordpress/element';
import {Button} from '@wordpress/components';
import {Card, Link, Stack, Text} from '@wordpress/ui';
import {__} from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';

import {showToast} from '../../../../toast';
import {forget, readOnce} from '../../remote';
import {useAnnounce} from '../../../../utils/announce';

const pluginData = window.searcioData || {};
const PLACEMENT_PATH = pluginData?.api?.placementPath || '/searcio/v1/placement';
const TEST_CONNECTION_PATH = pluginData?.api?.testConnectionPath || '/searcio/v1/connection/test';
const HOME_URL = pluginData?.site?.homeUrl || '/';
/** This browser's note about the offer on this site: '1' once it connected it, '0' once answered. */
const OFFER = `searcio-show-search:${HOME_URL}`;

/** How often, and how many times, to ask whether the content has arrived. */
const WAIT_MS = 10000;
const WAITS = 30;

/** Whether the search is already switched on for visitors in one of the site-wide ways. */
export const isPlaced = (placement) => Boolean(
	placement?.takeover
	|| placement?.shortcut
	|| placement?.floating?.enabled
	|| (placement?.openers && placement?.selectors?.length)
);

/** Whether a visitor who searched now would be shown something. */
export const isSearchable = (health) => {
	if (!health?.ok || false === health?.account?.served) {
		return false;
	}

	// `null` is a count Searcio could not tell, which is not an empty index.
	const indexed = health?.documents?.indexed ?? null;

	return null === indexed || indexed > 0;
};

const isOpen = () => {
	try {
		return '1' === window.localStorage.getItem(OFFER);
	} catch (error) {
		return false;
	}
};

const remember = (value) => {
	try {
		window.localStorage.setItem(OFFER, value);
	} catch (error) {
		// Without storage there is no offer; the Placement tab is there.
	}
};

/**
 * Opens the offer: called when this screen has just connected the site. A site
 * that was connected before is not asked, as it may show the search by a
 * block, a widget or a shortcode, which the placement settings do not tell.
 */
export const offerSearch = () => remember('1');

/**
 * Connecting and syncing changes nothing a visitor sees: every way of placing
 * the search is off until somebody turns it on. Once there is content to find,
 * this offers it in one press to whoever just connected the site, and goes
 * away once it is on or declined.
 *
 * @param {Object}   props
 * @param {*}        props.signal    Changes when a sync has finished: the content is asked about again.
 * @param {Function} [props.onShown] Told whether the card is on the screen.
 */
const ShowSearchCard = ({signal, onShown}) => {
	const [placement, setPlacement] = useState(null);
	const [searchable, setSearchable] = useState(false);
	const [busy, setBusy] = useState(false);
	const [turnedOn, setTurnedOn] = useState(false);
	const [open, setOpen] = useState(isOpen);

	const offered = open && null !== placement && !isPlaced(placement);

	useEffect(() => {
		if (!open) {
			return undefined;
		}

		let cancelled = false;

		(async () => {
			try {
				const response = await readOnce({path: PLACEMENT_PATH});

				if (!cancelled) {
					setPlacement(response?.placement || null);
				}
			} catch (error) {
				// Nothing is offered that cannot be checked; the Placement tab is there.
			}
		})();

		return () => {
			cancelled = true;
		};
	}, [open]);

	useEffect(() => {
		if (!offered || searchable) {
			return undefined;
		}

		let timer;
		let cancelled = false;
		// Counted for each run of its own: Searcio indexes what it is sent
		// after the sync that sent it, so a sync that took longer than these
		// waits must be waited for again when it ends.
		let waited = 0;

		const ask = async () => {
			let health = null;

			try {
				health = await apiFetch({path: TEST_CONNECTION_PATH, method: 'POST', data: {fresh: true}});
			} catch (error) {
				// Asked again below.
			}

			if (cancelled) {
				return;
			}

			if (isSearchable(health)) {
				setSearchable(true);

				return;
			}

			waited += 1;

			if (waited < WAITS) {
				timer = setTimeout(ask, WAIT_MS);
			}
		};

		void ask();

		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [offered, searchable, signal]);

	useAnnounce(turnedOn ? __('The search is on your site now.', 'searcio') : '');

	const shown = turnedOn || (offered && searchable);

	useEffect(() => {
		onShown?.(shown);
	}, [shown, onShown]);

	const turnOn = async () => {
		setBusy(true);

		try {
			// Read anew: the whole of the placement is saved, so that nothing
			// chosen since this card was drawn is put back.
			const current = (await apiFetch({path: PLACEMENT_PATH}))?.placement || {};

			await apiFetch({
				path: PLACEMENT_PATH,
				method: 'POST',
				data: {
					placement: {
						...current,
						takeover: true,
						// The button is on phones only unless it is told otherwise,
						// and a theme without a search box would leave a desktop
						// with nothing to see.
						floating: {...current.floating, enabled: true, devices: 'all'},
					},
				},
			});
			forget(PLACEMENT_PATH);
			remember('0');
			setTurnedOn(true);
		} catch (error) {
			showToast(error?.message || __('That action could not be completed.', 'searcio'), 'error');
		} finally {
			setBusy(false);
		}
	};

	const dismiss = () => {
		remember('0');
		setOpen(false);
	};

	if (!shown) {
		return null;
	}

	return (
		<Card.Root className="whsc-card whsc-card--dotted searcio-show-search">
			<Card.Header className="whsc-card__header">
				<Card.Title render={<h3/>}>
					{turnedOn
						? __('The search is on your site now', 'searcio')
						: __('Next: show the search to your visitors', 'searcio')}
				</Card.Title>
			</Card.Header>
			<Card.Content className="whsc-card__content">
				<Stack direction="column" gap="md">
					<Text render={<p/>} variant="body-md">
						{turnedOn
							? __("Searcio now stands in for your theme's search boxes, and a search button sits in the corner of every page. Open your site and try it.", 'searcio')
							: __("Your content is in Searcio, but your visitors still see the search WordPress comes with. Turn it on to replace your theme's search boxes and to add a search button in the corner of every page. You can change either at any time.", 'searcio')}
					</Text>
					<Stack direction="row" gap="md" align="center" wrap="wrap">
						{turnedOn ? (
							<Button
								variant="primary"
								__next40pxDefaultSize
								href={HOME_URL}
								target="_blank"
								rel="noopener noreferrer"
							>
								{__('View your site', 'searcio')}
							</Button>
						) : (
							<Button variant="primary" __next40pxDefaultSize isBusy={busy} disabled={busy} accessibleWhenDisabled onClick={turnOn}>
								{__('Turn on the search', 'searcio')}
							</Button>
						)}
						<Link href={placementUrl()}>{__('Choose where it appears', 'searcio')}</Link>
						{!turnedOn && (
							<Button variant="tertiary" __next40pxDefaultSize onClick={dismiss}>
								{__('Not now', 'searcio')}
							</Button>
						)}
					</Stack>
				</Stack>
			</Card.Content>
		</Card.Root>
	);
};

const placementUrl = () => {
	const url = new URL(window.location.href);
	url.searchParams.set('tab', 'placement');

	return url.toString();
};

export default ShowSearchCard;
