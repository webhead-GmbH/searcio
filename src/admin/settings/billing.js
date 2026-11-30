/**
 * What the account's billing lets the settings screen offer: a way out of an
 * allowance that is spent, and a word on the AI credit when it runs short.
 *
 * The health check's `billing` (`Connection_Endpoint::billing()`) carries
 * links and states and nothing else. There is no price, no balance and no
 * purchase here, on purpose: buying is the account owner's, on the dashboard,
 * and the key this plugin holds may belong to a team member who is not.
 */

const STORAGE_KEY = 'searcio.settings.ai-credit-notice';

/** The allowances an add-on raises: the capacity a plan is topped up with. */
const ADD_ON_METRICS = [ 'documents', 'searches' ];

/**
 * Whether the AI credit wants the owner's attention: `low` will not last the
 * month at the spend allowed, `empty` is used up. `off` and `ok` need nothing.
 *
 * @param {?Object} billing `billing` of the health check.
 * @return {boolean} Whether the credit is low or used up.
 */
export const aiCreditIsShort = ( billing ) => 'low' === billing?.ai_credit || 'empty' === billing?.ai_credit;

/**
 * The way out of an allowance that is spent or close to it: capacity to add
 * where the plan sells it and the allowance is one it raises, otherwise the
 * plan's own upgrade page, otherwise nothing.
 *
 * @param {string}  metric     The allowance, as the health check names it (`documents`, `searches`, ...).
 * @param {?Object} billing    `billing` of the health check.
 * @param {string}  upgradeUrl `plan.upgrade_url` of the health check.
 * @return {?{kind: string, url: string}} `add-ons` or `upgrade` with where it leads, or null.
 */
export const limitAction = ( metric, billing, upgradeUrl ) => {
	if ( billing?.add_ons_available && billing?.add_ons_url && ADD_ON_METRICS.includes( metric ) ) {
		return { kind: 'add-ons', url: billing.add_ons_url };
	}

	return upgradeUrl ? { kind: 'upgrade', url: upgradeUrl } : null;
};

/**
 * The state of the AI credit this browser has dismissed the notice for, or ''.
 * A convenience of this browser, kept where it is allowed: the notice comes
 * back when the state changes, and a private window has none.
 *
 * @return {string} The state, or '' when nothing was dismissed.
 */
export const dismissedAiCredit = () => {
	try {
		return window.localStorage.getItem( STORAGE_KEY ) || '';
	} catch {
		return '';
	}
};

/**
 * @param {string} state The state the notice was dismissed for.
 */
export const dismissAiCredit = ( state ) => {
	try {
		window.localStorage.setItem( STORAGE_KEY, state );
	} catch {
		// Nowhere to keep it: the notice comes back on the next visit.
	}
};

/** The credit is fine again: the next time it runs short, the notice is said again. */
export const forgetAiCredit = () => {
	try {
		window.localStorage.removeItem( STORAGE_KEY );
	} catch {
		// Nothing was kept.
	}
};
