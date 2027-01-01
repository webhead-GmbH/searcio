<?php
/**
 * HTTP client for the Searcio ingest + health API.
 *
 * Server-side only. Reads connection credentials from the framework
 * Settings_Manager (the single source of truth) and decrypts the write key and
 * secret via Plugin_Settings. Retries transient failures (rate-limit `429` with
 * `Retry-After`, and `5xx`) with a small attempt cap.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Connection;

use Closure;
use WP_Error;
use Webhead\WP\SearchCloud\Diagnostics\Error_Log;
use Webhead\WP\SearchCloud\Enums\Diagnostic_Kind;
use Webhead\WP\SearchCloud\Settings\Plugin_Settings;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Cache\Cache_Key;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Cache\Cache_Manager;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Settings\Settings_Manager;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.0.0
 */
final class Search_Cloud_Client {
	private const MAX_ATTEMPTS    = 3;
	private const TIMEOUT         = 15;
	private const MAX_BACKOFF     = 8;
	private const LEGAL_LINKS_TTL = 6 * HOUR_IN_SECONDS;

	/** What a person's answer to "why are you leaving" may take: a switch-off never waits for it. */
	private const FEEDBACK_TIMEOUT = 3;

	/**
	 * How long a read for the settings screen is kept. What it shows changes
	 * on Searcio's side only when somebody changes it there, and every change
	 * the plugin makes forgets what it changed, so a tab opens without a round
	 * trip to Searcio each time.
	 */
	private const READ_TTL = 10 * MINUTE_IN_SECONDS;

	/** The site's status and this month's usage move with every search: kept shorter. */
	private const HEALTH_TTL = 5 * MINUTE_IN_SECONDS;

	/** The cache group the reads are kept in. */
	private const READS = 'searcio_reads';

	public function __construct(
		private Settings_Manager $settings,
		private Cache_Manager $cache_manager,
		private Error_Log $errors
	) {}

	public function is_configured(): bool {
		[ $write_key, $write_secret ] = $this->credentials();

		return '' !== $write_key && '' !== $write_secret;
	}

	/** The public search key the storefront sends, as saved. */
	public function search_key(): string {
		return trim( (string) $this->settings->get( Plugin_Settings::SEARCH_KEY ) );
	}

	/**
	 * The write key alone, decrypted, for contexts that must never see the
	 * secret half (e.g. the public domain-ownership {@see \Webhead\WP\SearchCloud\Routing\Verify_Endpoint}).
	 */
	public function write_key(): string {
		[ $write_key ] = $this->credentials();

		return $write_key;
	}

	/**
	 * `GET /health`: the site, its plan and what it has used. Kept for a few
	 * minutes for the settings screen; Site Health, the daily sync and "Test
	 * connection" ask afresh.
	 */
	public function health( bool $fresh = false ): Api_Response {
		return $this->kept( 'health', self::HEALTH_TTL, fn (): Api_Response => $this->request( 'GET', '/health' ), $fresh );
	}

	/**
	 * The health answer that is kept, or null when none is. For a screen that
	 * must not wait for Searcio, as the Plugins screen must not.
	 */
	public function kept_health(): ?Api_Response {
		$kept = $this->cache_manager->transients()->get( $this->read_key( 'health' ) );

		return is_array( $kept ) && isset( $kept['status'] ) && is_array( $kept['body'] ?? null )
			? Api_Response::kept( (int) $kept['status'], $kept['body'] )
			: null;
	}

	/**
	 * `POST /feedback`: the answer somebody gave when they switched the plugin
	 * off. It waits three seconds at most and is asked once, and a failure is
	 * nobody's to see: switching the plugin off never depends on it.
	 *
	 * @param  array<string,string>  $payload  `event`, `reason`, and optionally `comment` and `plugin_version`.
	 */
	public function send_feedback( array $payload ): Api_Response {
		return $this->request( 'POST', '/feedback', $payload, true, false, self::FEEDBACK_TIMEOUT, false );
	}

	/**
	 * `PUT /diagnostics/consent`: tells Searcio that the site turned technical
	 * diagnostics on or off. Searcio answers with the state it holds, which is
	 * the one that counts.
	 */
	public function set_diagnostics_consent( bool $enabled ): Api_Response {
		return $this->request( 'PUT', '/diagnostics/consent', [ 'enabled' => $enabled ], true, false, null, false );
	}

	/**
	 * `POST /diagnostics`: the environment of the site and the problems the
	 * plugin met, once the site has consented. It is asked once: the report
	 * goes again at the next scheduled run.
	 *
	 * @param  array<string,mixed>  $payload  `environment` and/or `errors`.
	 */
	public function send_diagnostics( array $payload ): Api_Response {
		return $this->request( 'POST', '/diagnostics', $payload, true, false, null, false );
	}

	/**
	 * `POST /connect` - the only endpoint with no key at all (see
	 * docs/api/authentication-and-security.md "Connect credentials"). Uses the
	 * same retry/backoff policy as every other call, just without the
	 * write-key/secret headers.
	 *
	 * @param  array<string,mixed>  $payload
	 */
	public function connect( array $payload ): Api_Response {
		$response = $this->request( 'POST', '/connect', $payload, authenticated: false );

		$this->forget_reads();

		return $response;
	}

	/**
	 * `POST /connect/claim-status` - whether the owner of the email has
	 * confirmed the claim this site started, and, once, its keys. Never tried
	 * again by itself: the keys are handed out a single time.
	 */
	public function claim_status( string $claim_token, string $site_url ): Api_Response {
		$response = $this->request(
			'POST',
			'/connect/claim-status',
			[
				'claim_token' => $claim_token,
				'site_url'    => $site_url,
			],
			authenticated: false,
			retry: false
		);

		if ( isset( $response->body['write_key'] ) ) {
			$this->forget_reads();
		}

		return $response;
	}

	/**
	 * `DELETE /disconnect` - the mirror of {@see self::connect()}. Permanently
	 * deletes the site and its index on Searcio's side; the caller is
	 * responsible for clearing local credentials once this succeeds (see
	 * docs/api/building-a-plugin.md "Disconnecting").
	 */
	public function disconnect(): Api_Response {
		$response = $this->request( 'DELETE', '/disconnect' );

		$this->forget_reads();

		return $response;
	}

	/**
	 * `GET /connect` - consent-screen metadata (legal-document links), no auth
	 * required. Separate from {@see self::legal_links()} so callers that want
	 * the raw response (status, errors) can still get it.
	 */
	public function connect_metadata(): Api_Response {
		return $this->request( 'GET', '/connect', authenticated: false );
	}

	/**
	 * Cached, always-present shape for the consent checkboxes' links. Falls
	 * back to the plugin's own constants when Searcio is unreachable or
	 * hasn't configured a given document - "fail safe" per
	 * docs/api/authentication-and-security.md "Best practices for integrators".
	 *
	 * @return array{terms:string,privacy:string,dpa:string}
	 */
	public function legal_links(): array {
		$cache_key = $this->cache_manager->key( 'connect_legal_links' );

		return $this->cache_manager->transients()->remember(
			$cache_key,
			self::LEGAL_LINKS_TTL,
			function (): array {
				$response = $this->connect_metadata();
				$legal    = $response->ok() ? ( $response->body()['legal'] ?? [] ) : [];
				$legal    = is_array( $legal ) ? $legal : [];

				return [
					'terms'   => $this->legal_url( $legal, 'terms', \Webhead\WP\SearchCloud\LEGAL_TERMS_URL ),
					'privacy' => $this->legal_url( $legal, 'privacy', \Webhead\WP\SearchCloud\LEGAL_PRIVACY_URL ),
					'dpa'     => $this->legal_url( $legal, 'dpa', \Webhead\WP\SearchCloud\LEGAL_DPA_URL ),
				];
			}
		);
	}

	/**
	 * @param  array<string,mixed>  $legal
	 */
	private function legal_url( array $legal, string $key, string $fallback ): string {
		$value = $legal[ $key ] ?? null;

		return is_string( $value ) && '' !== $value ? $value : $fallback;
	}

	/**
	 * `sync_type` names the run in Searcio's sync history: `incremental` for
	 * the drain's few changed documents, which it called a "Full sync".
	 *
	 * `run_reference` joins the requests of one run into one row of that
	 * history, instead of a row for each batch (a post type at a time, 200 at
	 * most): the same reference, within a day, is the same run. Without one the
	 * request is a run of its own.
	 *
	 * @param  array<int,array<string,mixed>>  $documents      1-1000 documents.
	 * @param  bool                            $incremental    Sent by the incremental drain.
	 * @param  string                          $run_reference  Up to 64 letters, digits and `.`, `_`, `:`, `-`; none for a request that is a run of its own.
	 */
	public function bulk_upsert( array $documents, bool $incremental = false, string $run_reference = '' ): Api_Response {
		$body = [
			'documents' => array_values( $documents ),
			'sync_type' => $incremental ? 'incremental' : 'full',
		];

		if ( 1 === preg_match( '/^[A-Za-z0-9._:-]{1,64}$/', $run_reference ) ) {
			$body['run_reference'] = $run_reference;
		}

		return $this->request( 'POST', '/documents', $body );
	}

	/**
	 * @param  array<string,mixed>  $fields
	 */
	public function upsert( string $id, array $fields ): Api_Response {
		return $this->request( 'PUT', '/documents/' . rawurlencode( $id ), $fields );
	}

	public function delete( string $id ): Api_Response {
		return $this->request( 'DELETE', '/documents/' . rawurlencode( $id ) );
	}

	public function get_search_config( bool $fresh = false ): Api_Response {
		return $this->kept( 'search_config', self::READ_TTL, fn (): Api_Response => $this->request( 'GET', '/search-config' ), $fresh );
	}

	/**
	 * @param  array<string,mixed>  $payload  Only the sections being changed; omitted
	 *                                        keys keep their current server-side value.
	 */
	public function update_search_config( array $payload ): Api_Response {
		$response = $this->request( 'PUT', '/search-config', $payload );

		$this->forget( 'search_config' );
		$this->storefront_changed( $response );

		return $response;
	}

	/**
	 * The site's quizzes, drafts included (`docs/api/quiz.md`, "Managing
	 * quizzes from a plugin"): `{ quizzes: [{ id, name, status, lang,
	 * question_count, updated_at }], limit }`.
	 */
	public function list_quizzes( bool $fresh = false ): Api_Response {
		return $this->kept( 'quizzes', self::READ_TTL, fn (): Api_Response => $this->request( 'GET', '/quiz-templates' ), $fresh );
	}

	/**
	 * @param  array<string,mixed>  $quiz  `name`, and optionally `lang`, `status` and `questions`.
	 */
	public function create_quiz( array $quiz ): Api_Response {
		// Asked once: a create that timed out may still have made the quiz,
		// and asking again would make a second one.
		$response = $this->request( 'POST', '/quiz-templates', $quiz, true, false );

		$this->forget( 'quizzes' );
		$this->storefront_changed( $response );

		return $response;
	}

	public function get_quiz( int $id ): Api_Response {
		return $this->request( 'GET', '/quiz-templates/' . $id );
	}

	/**
	 * @param  array<string,mixed>  $changes  Only the keys that change.
	 */
	public function update_quiz( int $id, array $changes ): Api_Response {
		$response = $this->request( 'PUT', '/quiz-templates/' . $id, $changes );

		$this->forget( 'quizzes' );
		$this->storefront_changed( $response );

		return $response;
	}

	public function delete_quiz( int $id ): Api_Response {
		$response = $this->request( 'DELETE', '/quiz-templates/' . $id );

		$this->forget( 'quizzes' );
		$this->storefront_changed( $response );

		return $response;
	}

	/**
	 * The values of every facet field with how many documents carry each, for
	 * answers to tag values that exist. Counted as the quiz searches
	 * ({@see self::quiz_scope()}), and kept for each scope of its own.
	 */
	public function quiz_facet_values( ?string $lang = null, string $type = '', bool $fresh = false ): Api_Response {
		$scope = self::quiz_scope( $lang, $type );
		$path  = add_query_arg( array_map( 'rawurlencode', $scope ), '/quiz-templates/facet-values' );
		$name  = 'quiz_facet_values_' . substr( md5( (string) wp_json_encode( $scope ) ), 0, 8 );

		return $this->kept( $name, self::READ_TTL, fn (): Api_Response => $this->request( 'GET', $path ), $fresh );
	}

	/**
	 * Forgets every kept read, as a new connection does.
	 */
	public function forget_reads(): void {
		$this->cache_manager->invalidate_group( self::READS );
	}

	/**
	 * A read, from where it was kept unless `$fresh` asks for Searcio's answer
	 * now. Only a successful answer is kept, so a failure is asked again next
	 * time.
	 *
	 * @param  Closure(): Api_Response  $read
	 */
	private function kept( string $name, int $ttl, Closure $read, bool $fresh ): Api_Response {
		$key   = $this->read_key( $name );
		$store = $this->cache_manager->transients();

		if ( ! $fresh ) {
			$kept = $store->get( $key );

			if ( is_array( $kept ) && isset( $kept['status'] ) && is_array( $kept['body'] ?? null ) ) {
				return Api_Response::kept( (int) $kept['status'], $kept['body'] );
			}
		}

		$response = $read();

		if ( $response->ok() ) {
			$store->set( $key, [ 'status' => $response->status, 'body' => $response->body ], $ttl );
		}

		return $response;
	}

	/**
	 * A change the storefront keeps a copy of for a visit: the search
	 * settings decide its tabs and the quizzes fill one. The copies are keyed
	 * by {@see Plugin_Settings::STOREFRONT_VERSION}, so a new one makes them
	 * stale on the next page.
	 */
	private function storefront_changed( Api_Response $response ): void {
		if ( $response->ok() ) {
			$this->settings->set( Plugin_Settings::STOREFRONT_VERSION, time() );
		}
	}

	private function forget( string $name ): void {
		$this->cache_manager->transients()->delete( $this->read_key( $name ) );
	}

	/**
	 * Named after the write key and the secret as well: keys entered anew read
	 * afresh. After the write key alone, a secret corrected under the same key
	 * read what the right pair had answered earlier, and a wrong one too.
	 */
	private function read_key( string $name ): Cache_Key {
		[ $write_key, $write_secret ] = $this->credentials();

		return $this->cache_manager->key( $name . '_' . substr( wp_hash( $write_key . '|' . $write_secret ), 0, 12 ), self::READS );
	}

	/**
	 * Every way a question graph can end, saved or not, with its product count,
	 * counted as the quiz searches ({@see self::quiz_scope()}).
	 *
	 * @param  array<int,array<string,mixed>>  $questions
	 */
	public function quiz_endings( array $questions, ?string $lang = null, string $type = '' ): Api_Response {
		return $this->request( 'POST', '/quiz-templates/endings', [ 'questions' => $questions ] + self::quiz_scope( $lang, $type ) );
	}

	/**
	 * What a quiz's counts are taken over. A quiz in one language is offered on
	 * that language's pages alone (`lang`), and on a shop it finds products
	 * alone (`type`). What is left out narrows nothing, and a service that does
	 * not take one of them ignores it.
	 *
	 * @return array<string,string>
	 */
	private static function quiz_scope( ?string $lang, string $type ): array {
		return array_filter(
			[
				'lang' => (string) $lang,
				'type' => $type,
			],
			static fn ( string $value ): bool => '' !== $value
		);
	}

	/**
	 * @return array{0:string,1:string}
	 */
	private function credentials(): array {
		return [
			Plugin_Settings::decrypt_secret( (string) $this->settings->get( Plugin_Settings::WRITE_KEY ) ),
			Plugin_Settings::decrypt_secret( (string) $this->settings->get( Plugin_Settings::WRITE_SECRET ) ),
		];
	}

	/**
	 * The Searcio host comes from a single hard-coded constant, overridable
	 * per environment in wp-config.php. Key-relative - no site id in the path;
	 * the API resolves the site from the write key + secret sent in the request
	 * headers below (see docs/api/README.md "Key-relative endpoints"), and the
	 * storefront's requests from the search key.
	 */
	public function endpoint(): string {
		$host = defined( 'Webhead\WP\SearchCloud\SERVICE_URL' ) ? \Webhead\WP\SearchCloud\SERVICE_URL : '';

		return rtrim( (string) $host, '/' ) . '/api/v1';
	}

	/**
	 * Only the endpoints of the write key, and `POST /connect`, which takes no
	 * key: Searcio refuses a search-key request that does not come from a
	 * visitor's browser on the site, so the storefront's are the browser's.
	 *
	 * @param  array<string,mixed>|null  $body
	 * @param  bool                      $retry    Whether a failure that may pass is asked again. Not in a request somebody waits for, see {@see self::is_waited_for()}.
	 * @param  int|null                  $timeout  Seconds to wait for each try, the usual {@see self::TIMEOUT} when null.
	 * @param  bool                      $observe  Whether a failure is noted for technical diagnostics. Not for the calls that carry the diagnostics themselves.
	 */
	private function request( string $method, string $path, ?array $body = null, bool $authenticated = true, bool $retry = true, ?int $timeout = null, bool $observe = true ): Api_Response {
		$result = $this->perform( $method, $path, $body, $authenticated, $retry, $timeout ?? self::TIMEOUT );

		if ( $observe ) {
			$this->observe( $method, $path, $result );
		}

		return $result;
	}

	/**
	 * Notes a call that failed for a reason on this side or on Searcio's, for
	 * technical diagnostics: a call that did not get through, a server error,
	 * and a request Searcio found invalid. What the answer says about the
	 * account (refused, over a limit, not found) is not a defect and is not
	 * noted. The message holds the method, the first part of the path, the
	 * status and Searcio's reason code or message: never a body, never an id.
	 */
	private function observe( string $method, string $path, Api_Response $response ): void {
		if ( $response->ok() || ! $this->errors->is_enabled() ) {
			return;
		}

		$where = $method . ' /' . strtok( ltrim( $path, '/' ), '/' );

		if ( $response->transport_error ) {
			$message = $where . ' did not get through: ' . $response->error_message;
		} elseif ( $response->status >= 500 || in_array( $response->status, [ 400, 422 ], true ) ) {
			$message = $where . ' answered ' . $response->status . self::reason( $response->body );
		} else {
			return;
		}

		$this->errors->record( Diagnostic_Kind::ApiError, $message, Error_Log::location( __FILE__, __LINE__ ) );
	}

	/**
	 * The reason a failed answer gives, as `: code` or `: a short sentence`,
	 * or nothing.
	 *
	 * @param  array<string,mixed>  $body
	 */
	private static function reason( array $body ): string {
		foreach ( [ 'reason', 'message' ] as $field ) {
			$value = $body[ $field ] ?? null;

			if ( is_string( $value ) && '' !== trim( $value ) ) {
				return ': ' . mb_substr( trim( $value ), 0, 200 );
			}
		}

		return '';
	}

	/**
	 * @param  array<string,mixed>|null  $body
	 */
	private function perform( string $method, string $path, ?array $body, bool $authenticated, bool $retry, int $timeout ): Api_Response {
		$url   = $this->endpoint() . $path;
		$retry = $retry && ! $this->is_waited_for();

		// The language of the screen, or of the site, so that what Searcio says
		// back - a field it refuses, for one - can be in it: it answered an
		// English screen in German.
		$headers = [
			'Accept'          => 'application/json',
			'Accept-Language' => str_replace( '_', '-', determine_locale() ),
		];

		if ( $authenticated ) {
			[ $write_key, $write_secret ] = $this->credentials();

			$headers['X-Write-Key']    = $write_key;
			$headers['X-Write-Secret'] = $write_secret;
		}

		// The certificate is always verified, WordPress's default. A development
		// site whose service has a certificate of a local authority says so for
		// its own host with the `http_request_args` filter.
		$args = [
			'method'  => $method,
			'timeout' => $timeout,
			'headers' => $headers,
		];

		if ( null !== $body ) {
			$args['headers']['Content-Type'] = 'application/json';
			$args['body']                    = (string) wp_json_encode( $body );
		}

		$attempt = 0;
		$result  = null;

		do {
			$attempt++;
			$response = wp_remote_request( $url, $args );

			if ( $response instanceof WP_Error ) {
				$result = Api_Response::from_transport_error( $response );
			} else {
				$result = Api_Response::from_http( (int) wp_remote_retrieve_response_code( $response ), $response );
			}

			if ( $retry && $result->should_retry() && $attempt < self::MAX_ATTEMPTS ) {
				$this->sleep( $attempt, $result->retry_after() );
				continue;
			}

			return $result;
		} while ( $attempt < self::MAX_ATTEMPTS );

		return $result;
	}

	/**
	 * Whether somebody is waiting for the answer, in wp-admin: a screen of the
	 * plugin asks through the REST API, and Searcio that does not answer would
	 * hold the request for three tries of fifteen seconds and the waits between
	 * them, longer than the time limit many hosts give a request. The screen
	 * then shows a server error where it could say that Searcio did not answer.
	 * Such a request asks once. What runs in the background asks again, and the
	 * sync and the drain have their own way of sending a batch later.
	 */
	private function is_waited_for(): bool {
		return wp_doing_ajax() || ( defined( 'REST_REQUEST' ) && REST_REQUEST );
	}

	private function sleep( int $attempt, ?int $retry_after = null ): void {
		$seconds = null !== $retry_after ? $retry_after : 2 ** $attempt;

		usleep( (int) min( $seconds, self::MAX_BACKOFF ) * 1_000_000 );
	}
}
