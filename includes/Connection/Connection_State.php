<?php
/**
 * Local (WordPress-side) state for the zero-friction connect flow.
 *
 * Owns everything the `/connect` flow persists that isn't itself an ingest
 * credential: the per-site idempotency key required by
 * docs/api/building-a-plugin.md, and the `pending_claim` flag shown on the
 * Connection tab while the owner finishes claiming an existing account by
 * email. Credential storage is delegated to {@see Search_Cloud_Client}, which
 * already owns the encrypt/decrypt round trip for the write key/secret.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Connection;

use Webhead\WP\SearchCloud\Enums\Plan_Tier;
use Webhead\WP\SearchCloud\Settings\Plugin_Settings;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Settings\Settings_Manager;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.0.0
 */
final class Connection_State {
	public function __construct( private Settings_Manager $settings ) {}

	/**
	 * Generated once and replayed on every retry so a lost response doesn't
	 * cause a duplicate site to be claimed (see the API's idempotency +
	 * duplicate-protection contract).
	 */
	public function idempotency_key(): string {
		$key = (string) $this->settings->get( Plugin_Settings::CONNECT_IDEMPOTENCY_KEY );

		if ( '' !== $key ) {
			return $key;
		}

		$key = wp_generate_uuid4();
		$this->settings->set( Plugin_Settings::CONNECT_IDEMPOTENCY_KEY, $key );

		return $key;
	}

	/**
	 * Open the window in which the public `/verify` route will answer, and
	 * return the one-time code its URL carries. Called when this site asks
	 * Searcio to connect it, because the ownership ping that follows is the
	 * only caller that route exists for, and Searcio is the only one told the
	 * code. A retry while the window is open keeps the code, since Searcio may
	 * answer it with the claim, and the `verify_url`, of the first attempt.
	 */
	public function open_verification_window(): string {
		$code = (string) $this->settings->get( Plugin_Settings::VERIFICATION_CODE );

		if ( '' === $code || ! $this->verification_window_is_open() ) {
			$code = wp_generate_password( 32, false );
		}

		$this->settings->set( Plugin_Settings::VERIFICATION_CODE, $code );
		$this->settings->set( Plugin_Settings::VERIFICATION_OPENED_AT, time() );

		return $code;
	}

	/**
	 * Whether a code is the one this site sent with its last connection
	 * attempt, while that attempt can still be answered.
	 */
	public function verification_code_matches( string $code ): bool {
		$expected = (string) $this->settings->get( Plugin_Settings::VERIFICATION_CODE );

		return '' !== $expected && $this->verification_window_is_open() && hash_equals( $expected, $code );
	}

	/** The ping was answered: the code is spent and the route is shut. */
	public function close_verification_window(): void {
		$this->settings->set( Plugin_Settings::VERIFICATION_CODE, '' );
		$this->settings->set( Plugin_Settings::VERIFICATION_OPENED_AT, 0 );
	}

	/**
	 * Whether a connection attempt started recently enough that the ownership
	 * ping could still be arriving.
	 *
	 * The service dispatches that ping two minutes after provisioning and
	 * retries with backoff, so an hour is generous; outside it the route has no
	 * legitimate caller left.
	 */
	public function verification_window_is_open( int $ttl = HOUR_IN_SECONDS ): bool {
		$opened = (int) $this->settings->get( Plugin_Settings::VERIFICATION_OPENED_AT );

		return 0 !== $opened && ( time() - $opened ) < $ttl;
	}

	/**
	 * @return array{pending:bool,email:string}
	 */
	public function pending_claim(): array {
		return [
			'pending' => (bool) $this->settings->get( Plugin_Settings::CONNECT_PENDING_CLAIM ),
			'email'   => (string) $this->settings->get( Plugin_Settings::CONNECT_PENDING_EMAIL ),
		];
	}

	/**
	 * A claim of its own replaces the one before it: its email is the one
	 * whose link finishes the connection.
	 */
	public function set_pending_claim( string $email ): void {
		$this->forget_claim();
		$this->settings->set( Plugin_Settings::CONNECT_PENDING_CLAIM, true );
		$this->settings->set( Plugin_Settings::CONNECT_PENDING_EMAIL, $email );
	}

	public function clear_pending_claim(): void {
		$this->forget_claim();
		$this->settings->set( Plugin_Settings::CONNECT_PENDING_CLAIM, false );
		$this->settings->set( Plugin_Settings::CONNECT_PENDING_EMAIL, '' );
	}

	/**
	 * Keeps what asking for the keys of a claim needs, for as long as they can
	 * be had: the link in the email works for half an hour, and the keys wait
	 * half an hour after it was pressed. Counted on this server's clock, so a
	 * clock that differs from Searcio's changes nothing.
	 */
	public function keep_claim( string $token, string $site_url ): void {
		$this->settings->set( Plugin_Settings::CONNECT_CLAIM_TOKEN, $token );
		$this->settings->set( Plugin_Settings::CONNECT_CLAIM_SITE_URL, $site_url );
		$this->settings->set( Plugin_Settings::CONNECT_CLAIM_DEADLINE, time() + HOUR_IN_SECONDS );
	}

	/**
	 * The claim this site can still ask about, or null when it keeps none.
	 *
	 * @return array{token:string,site_url:string,expired:bool}|null
	 */
	public function claim(): ?array {
		$token = Plugin_Settings::decrypt_secret( (string) $this->settings->get( Plugin_Settings::CONNECT_CLAIM_TOKEN ) );

		if ( '' === $token ) {
			return null;
		}

		return [
			'token'    => $token,
			'site_url' => (string) $this->settings->get( Plugin_Settings::CONNECT_CLAIM_SITE_URL ),
			'expired'  => time() >= (int) $this->settings->get( Plugin_Settings::CONNECT_CLAIM_DEADLINE ),
		];
	}

	/**
	 * The answer to the challenge Searcio puts to this site before it hands out
	 * the keys of a claim: an HMAC of the challenge keyed with the SHA-256 of
	 * the claim's token, which Searcio keeps in place of the token. Null when
	 * no claim is waiting.
	 */
	public function claim_proof( string $challenge ): ?string {
		$claim = $this->claim();

		if ( null === $claim || $claim['expired'] ) {
			return null;
		}

		return hash_hmac( 'sha256', $challenge, hash( 'sha256', $claim['token'] ) );
	}

	/**
	 * Forgets the claim with this token, unless another has taken its place
	 * since: asking Searcio takes a while, and a new email sent in the meantime
	 * starts a claim that ends the earlier one at Searcio.
	 *
	 * @return bool Whether it was that claim that was forgotten.
	 */
	public function forget_claim_of( string $token ): bool {
		$claim = $this->claim();

		if ( null === $claim || ! hash_equals( $claim['token'], $token ) ) {
			return false;
		}

		$this->forget_claim();

		return true;
	}

	public function forget_claim(): void {
		$this->settings->set( Plugin_Settings::CONNECT_CLAIM_TOKEN, '' );
		$this->settings->set( Plugin_Settings::CONNECT_CLAIM_SITE_URL, '' );
		$this->settings->set( Plugin_Settings::CONNECT_CLAIM_DEADLINE, 0 );
	}

	/**
	 * Saves the credentials `/connect` (or a manual paste) issued and clears
	 * any pending-claim notice - a saved, working credential set supersedes it.
	 */
	public function save_credentials( string $write_key, string $write_secret, string $search_key ): void {
		$this->settings->set( Plugin_Settings::WRITE_KEY, $write_key );
		$this->settings->set( Plugin_Settings::WRITE_SECRET, $write_secret );
		$this->settings->set( Plugin_Settings::SEARCH_KEY, $search_key );
		$this->clear_pending_claim();
	}

	/**
	 * Clears local credentials and pending-claim state and regenerates the
	 * idempotency key so a subsequent `/connect` isn't rejected as a replay of
	 * the disconnected attempt. Never touches the Searcio account itself.
	 */
	public function disconnect(): void {
		$this->settings->set( Plugin_Settings::WRITE_KEY, '' );
		$this->settings->set( Plugin_Settings::WRITE_SECRET, '' );
		$this->settings->set( Plugin_Settings::SEARCH_KEY, '' );
		$this->clear_pending_claim();
		$this->settings->set( Plugin_Settings::CONNECT_IDEMPOTENCY_KEY, '' );
		$this->settings->set( Plugin_Settings::PLAN_TIER, '' );
	}

	/**
	 * The plan tier last seen, or null when none has been seen since the site
	 * connected.
	 */
	public function plan_tier(): ?Plan_Tier {
		return Plan_Tier::tryFrom( (string) $this->settings->get( Plugin_Settings::PLAN_TIER ) );
	}

	/**
	 * Keeps the tier a `/health` answer names. An answer that failed, or names
	 * no tier, leaves the one already kept.
	 */
	public function remember_plan( Api_Response $health ): void {
		if ( $health->transport_error || ! $health->ok() ) {
			return;
		}

		$tier = Plan_Tier::from_health( $health->body() );

		if ( null !== $tier ) {
			$this->settings->set( Plugin_Settings::PLAN_TIER, $tier->value );
		}
	}
}
