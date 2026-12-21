import {useEffect, useRef, useState} from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';

const pluginData = window.searcioData || {};
const CLAIM_PATH = pluginData?.api?.claimPath || '/searcio/v1/connection/claim';

/** Searcio answers a server thirty times a minute, and sites share servers. */
export const ASK_MS = 5000;

/** The answers after which there is nothing left to ask. */
export const ENDS = ['expired', 'unproven', 'manual'];

/**
 * Asks whether the owner of an email that already has an account has confirmed
 * the connection, and hands on the answer that connected the site.
 *
 * @param {Object}   options
 * @param {boolean}  options.active      Whether such a confirmation is being waited for.
 * @param {number}   options.attempt     Raised by every email sent, which starts the waiting anew.
 * @param {Function} options.onConnected Given the answer that says the site is connected.
 * @return {string} Empty before the first answer, then `waiting`, or one of the
 *                  ends where the keys are pasted in: `expired`, `unproven`
 *                  (Searcio could not reach the site) and `manual`.
 */
const useClaimPickup = ({active, attempt, onConnected}) => {
	const [flow, setFlow] = useState('');
	const connected = useRef(onConnected);
	connected.current = onConnected;

	useEffect(() => {
		setFlow('');

		if (!active) {
			return undefined;
		}

		let timer;
		let asking = false;
		let over = false;

		const ask = async () => {
			if (asking || over) {
				return;
			}

			asking = true;
			clearTimeout(timer);

			let answer = null;

			try {
				answer = await apiFetch({path: CLAIM_PATH, method: 'POST'});
			} catch {
				// Asked again below.
			}

			asking = false;

			if (over) {
				return;
			}

			if ('connected' === answer?.flow) {
				over = true;
				connected.current(answer);

				return;
			}

			if (ENDS.includes(answer?.flow)) {
				over = true;
				setFlow(answer.flow);

				return;
			}

			setFlow('waiting');
			timer = setTimeout(ask, Math.max(ASK_MS, (answer?.retry_after || 0) * 1000));
		};

		// A timer in a tab in the background runs late, and the owner comes back
		// from the email to exactly such a tab: it asks as soon as it is seen.
		const onVisibility = () => {
			if ('visible' === document.visibilityState) {
				void ask();
			}
		};

		document.addEventListener('visibilitychange', onVisibility);
		void ask();

		return () => {
			over = true;
			clearTimeout(timer);
			document.removeEventListener('visibilitychange', onVisibility);
		};
	}, [active, attempt]);

	return flow;
};

export default useClaimPickup;
