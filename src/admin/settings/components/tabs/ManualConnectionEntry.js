import {useContext, useRef, useState} from '@wordpress/element';
import { Button } from '@wordpress/components';
import { InputControl, Notice, Stack, Text } from '@wordpress/ui';
import {__, sprintf} from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';

import SettingsContext from '../../../../settings/store/context';
import {showToast} from '../../../../toast';
import ConnectionResultNotice from './ConnectionResultNotice';
import {useAnnounce} from '../../../../utils/announce';
import {forgetAll} from '../../remote';
import {checkSearchKey} from '../../searchKeyCheck';

const pluginData = window.searcioData || {};
const SECRET_PLACEHOLDER = '••••••••••••';

/**
 * Manual credential entry: paste the site's write key/secret/search key
 * directly instead of using the zero-friction Connect button. Needed for the
 * `pending_claim` flow (the owner finishes on the Searcio dashboard and
 * copies the resulting keys back here) and for key rotation. Collapsed by
 * default; the parent expands it automatically on `pending_claim` or a `409`.
 */
const ManualConnectionEntry = ({pendingClaim, onSaved}) => {
	const {settings, updateSetting, saveSettings, saveError, clearSaveError, isSaving, isLoading, hasUnsavedChanges} =
		useContext(SettingsContext);

	const [writeKey, setWriteKey] = useState('');
	const [writeSecret, setWriteSecret] = useState('');
	const [isTesting, setIsTesting] = useState(false);
	const [result, setResult] = useState(null);

	const hasStored = (key) => Boolean(settings[key]);

	const saveButtonRef = useRef(null);

	const onSave = async () => {
		// A key that cannot be one does not disable Save: the press shows why
		// under the field, takes the focus there and sends nothing.
		if (keyProblem) {
			document.querySelector('.searcio-manual-entry [aria-invalid="true"]')?.focus();

			return;
		}

		const success = await saveSettings();

		// A failure is reported by the notice at the top of the form, with the
		// reason the REST API gave; a toast as well would say it twice.
		if (!success) {
			return;
		}

		setWriteKey('');
		setWriteSecret('');
		// The answer of a test before the save is of the keys it replaced:
		// "The keys are wrong" stayed under the right ones until a reload.
		setResult(null);
		forgetAll();
		onSaved?.();

		showToast(__('Connection settings saved.', 'searcio'), 'success');
	};

	// A key being typed is not the one the last test was of.
	const changeKey = (key, value) => {
		setResult(null);
		updateSetting(key, value);
	};

	const onTest = async () => {
		setIsTesting(true);
		setResult(null);

		try {
			const response = await checkSearchKey(await apiFetch({
				path:
					pluginData?.api?.testConnectionPath ||
					'/searcio/v1/connection/test',
				method: 'POST',
				// "Test connection" asks Searcio now, past what the server keeps,
				// and the rest of the screen reads anew what new keys may change.
				data: {fresh: true},
			}));

			forgetAll();
			setResult(response);

			// A pasted-in credential set that just proved itself healthy
			// supersedes the pending-claim notice - clear it so the tab shows
			// the normal Connected state instead of "check your inbox" forever.
			if (response.ok && pendingClaim) {
				updateSetting('connect_pending_claim', false);
				updateSetting('connect_pending_email', '');
				await saveSettings();
			}
		} catch (error) {
			setResult({
				ok: false,
				message:
					error?.message ||
					__('The test request failed.', 'searcio'),
			});
		} finally {
			setIsTesting(false);
		}
	};

	// A search key is `sk_` and letters and digits, which the server checks as
	// well. Said as it is typed: a key with a space in it was saved without a
	// word, and the site's search fell back to WordPress's own.
	const searchKey = String(settings.search_key ?? '').trim();
	const keyProblem = '' !== searchKey && !/^sk_\w+$/.test(searchKey);

	// Disabled only while there is nothing to save, which needs no explanation,
	// and none is given: a tooltip reaches neither a screen reader nor a touch
	// screen.
	const connectionSaveDisabled = isSaving || isLoading || !hasUnsavedChanges;

	// "Try again" goes away with the notice it is in, so the focus moves to the
	// Save button first rather than falling back to the page.
	const retrySave = () => {
		saveButtonRef.current?.focus();
		onSave();
	};
	const connectionSaveLabel = isSaving
		? __('Saving…', 'searcio')
		: __('Save connection', 'searcio');

	// A failed save is read out as its notice appears.
	useAnnounce(saveError ? sprintf(
		/* translators: %s: reason the settings could not be saved, as reported by the REST API. */
		__('The settings could not be saved: %s', 'searcio'),
		saveError
	) : '', 'assertive');

	return (
		<Stack direction="column" gap="lg" className="searcio-manual-entry">
			<Text render={<p/>} variant="body-sm">
				{__(
					'Enter the credentials from your site page in the Searcio app. The write key and secret are stored encrypted and never sent to the browser in clear text.',
					'searcio'
				)}
			</Text>
			{/* A save that failed keeps every edit and says why at the top of the form. */}
			{saveError && (
				<Notice.Root intent="error">
					<Notice.Description>
						{sprintf(
							/* translators: %s: reason the settings could not be saved, as reported by the REST API. */
							__('The settings could not be saved: %s', 'searcio'),
							saveError
						)}
					</Notice.Description>
					<Notice.Actions>
						<Notice.ActionButton onClick={retrySave}>
							{__('Try again', 'searcio')}
						</Notice.ActionButton>
					</Notice.Actions>
					<Notice.CloseIconButton onClick={clearSaveError}/>
				</Notice.Root>
			)}

			<InputControl
				label={__('Search key', 'searcio')}
				aria-invalid={keyProblem}
				description={keyProblem
					? __('That is not a search key: one starts with sk_ and has no spaces. Copy it again from the Searcio dashboard.', 'searcio')
					: __('Public key (sk_...) used by the browser. It works on the domain the site was connected with and its subdomains.', 'searcio')}
				value={settings.search_key ?? ''}
				onValueChange={(value) => changeKey('search_key', value)}
			/>
			<InputControl
				type="password"
				autoComplete="off"
				label={__('Write key', 'searcio')}
				placeholder={hasStored('write_key') ? SECRET_PLACEHOLDER : ''}
				description={
					hasStored('write_key')
						? __('A write key is saved. Leave blank to keep it, or enter a new one to rotate.', 'searcio')
						: __('Server-side write key (wk_...).', 'searcio')
				}
				value={writeKey}
				onValueChange={(value) => {
					setWriteKey(value);
					changeKey('write_key', value);
				}}
			/>
			<InputControl
				type="password"
				autoComplete="off"
				label={__('Write secret', 'searcio')}
				placeholder={hasStored('write_secret') ? SECRET_PLACEHOLDER : ''}
				description={
					hasStored('write_secret')
						? __('A write secret is saved. Leave blank to keep it, or enter a new one to rotate.', 'searcio')
						: __('Server-side write secret.', 'searcio')
				}
				value={writeSecret}
				onValueChange={(value) => {
					setWriteSecret(value);
					changeKey('write_secret', value);
				}}
			/>

			<ConnectionResultNotice result={result}/>

			<Stack
				className="searcio-connection-actions"
				direction="row"
				align="center"
				gap="md"
				wrap="wrap"
			>
				<Button
					__next40pxDefaultSize
					accessibleWhenDisabled
					variant="primary"
					isBusy={isSaving}
					ref={saveButtonRef}
					disabled={connectionSaveDisabled}
					onClick={onSave}
				>
					{connectionSaveLabel}
				</Button>
				<Button
					__next40pxDefaultSize
					variant="secondary"
					isBusy={isTesting}
					disabled={isTesting || isSaving || isLoading}
					onClick={onTest}
				>
					{isTesting
						? __('Testing…', 'searcio')
						: __('Test connection', 'searcio')}
				</Button>
				<Text render={<span/>} variant="body-sm" className="searcio-connection-hint">
					{__('Test uses your saved credentials - save first.', 'searcio')}
				</Text>
			</Stack>
		</Stack>
	);
};

export default ManualConnectionEntry;
