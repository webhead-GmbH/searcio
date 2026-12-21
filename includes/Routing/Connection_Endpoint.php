<?php
/**
 * Connection endpoint.
 *
 * Backs the Connection tab's three actions: the "test connection" health
 * check, the zero-friction `/connect` flow (docs/api/building-a-plugin.md
 * "Zero-friction connect"), and disconnect. It is an action endpoint, not a
 * settings store: write credentials are read/written through the framework
 * Settings_Manager (via {@see Search_Cloud_Client} and {@see Connection_State})
 * so the write secret never round-trips through the browser in clear text.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Routing;

use WP_REST_Request;
use WP_REST_Response;
use Webhead\WP\SearchCloud\Capabilities\Plugin_Capabilities;
use Webhead\WP\SearchCloud\Connection\Api_Response;
use Webhead\WP\SearchCloud\Connection\Connect_Request;
use Webhead\WP\SearchCloud\Connection\Connection_State;
use Webhead\WP\SearchCloud\Connection\Search_Cloud_Client;
use Webhead\WP\SearchCloud\Enums\Account_Refusal;
use Webhead\WP\SearchCloud\Enums\Ai_Credit;
use Webhead\WP\SearchCloud\Enums\Feedback_Event;
use Webhead\WP\SearchCloud\Feedback\Feedback_Sender;
use Webhead\WP\SearchCloud\Indexing\Term_Names;
use Webhead\WP\SearchCloud\Indexing\Woo;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Attributes\Route;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Routing\Rest_API;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.0.0
 */
final class Connection_Endpoint extends Rest_API {
	public function __construct(
		private Search_Cloud_Client $client,
		private Connection_State $connection_state,
		private Woo $woo,
		private Feedback_Sender $feedback
	) {}

	protected function get_rest_namespace(): string {
		return 'searcio/v1';
	}

	/**
	 * The site's status as Searcio reports it, kept a few minutes for the
	 * settings screen; `fresh` asks Searcio now, as "Test connection" does.
	 */
	#[Route( '/connection/test', methods: 'POST', permission_callback: 'can_view', args: [ 'fresh' => [ 'type' => 'boolean', 'default' => false ] ] )]
	public function test_connection( WP_REST_Request $request ): WP_REST_Response {
		$fresh    = (bool) $request->get_param( 'fresh' );
		$response = $this->client->health( $fresh );

		// The storefront decides on the Searcio logo from the tier, and asks
		// nobody: it is kept whenever an admin screen checks the connection.
		$this->connection_state->remember_plan( $response );

		$presented = $this->present( $response );

		// Whether Searcio takes the storefront's search key is asked by the
		// screen, from the browser (`searchKeyCheck.js`), as a visitor's page
		// asks: a key works only on the site it was connected from, and
		// Searcio refuses a search-key request from the site's server.
		if ( ! empty( $presented['ok'] ) ) {
			$presented['search_key'] = [
				'key'      => $this->client->search_key(),
				'endpoint' => $this->client->endpoint(),
			];
		}

		return new WP_REST_Response( $presented );
	}

	/**
	 * Fetched by the Connection tab itself (not localized eagerly on page
	 * load - see Settings_Page::get_localize_script_data()) so an unreachable
	 * Searcio never delays opening any other settings tab.
	 */
	#[Route( '/connection/legal', methods: 'GET', permission_callback: 'can_view' )]
	public function legal(): WP_REST_Response {
		return new WP_REST_Response( $this->client->legal_links() );
	}

	/**
	 * `email`, `admin_name`, and `site_name` are optional overrides of the site
	 * admin email / current user / blog name defaults; `terms_privacy` and
	 * `dpa` are what pressing Connect accepts, as the screen says under the
	 * button.
	 */
	#[Route(
		'/connection/connect',
		methods: 'POST',
		permission_callback: 'can_manage_settings',
		args: [
			'terms_privacy' => [ 'type' => 'boolean' ],
			'dpa'           => [ 'type' => 'boolean' ],
			'email'         => [ 'type' => 'string' ],
			'admin_name'    => [ 'type' => 'string' ],
			'site_name'     => [ 'type' => 'string' ],
		]
	)]
	public function connect( WP_REST_Request $request ): WP_REST_Response {
		$terms_privacy = (bool) $request->get_param( 'terms_privacy' );
		$dpa           = (bool) $request->get_param( 'dpa' );

		// The screen always sends it; checked here so a request without it
		// never burns a call against /connect's much tighter rate limit
		// (20/hour per IP).
		if ( ! $terms_privacy ) {
			return new WP_REST_Response(
				[
					'ok'      => false,
					'flow'    => 'error',
					'status'  => 422,
					'message' => __( 'You must accept the Terms of Service and Privacy Policy to connect.', 'searcio' ),
				],
				422
			);
		}

		$email      = trim( (string) $request->get_param( 'email' ) );
		$admin_name = trim( (string) $request->get_param( 'admin_name' ) );
		$site_name  = trim( (string) $request->get_param( 'site_name' ) );

		// The ownership ping follows within minutes; nothing else ever calls
		// `/verify`, so the route stays shut outside this window, and answers
		// only a request that carries the code this site gives Searcio here.
		$verification_code = $this->connection_state->open_verification_window();

		$connect_request = Connect_Request::create(
			platform: $this->woo->is_active() ? 'woocommerce' : 'wordpress',
			// WordPress stores the site's title and a display name escaped; Searcio
			// is sent them as text, as it is what the admin types in their place.
			site_name: '' !== $site_name ? $site_name : trim( Term_Names::decode( (string) get_bloginfo( 'name' ) ) ),
			site_url: home_url(),
			// Points Searcio's async domain-ownership ping straight at our
			// own Verify_Endpoint instead of it having to guess a WordPress path.
			// The code is in the path: Searcio sets the query string itself.
			verify_url: rest_url( 'search-cloud/v1/verify/' . $verification_code ),
			admin_email: '' !== $email ? $email : (string) get_option( 'admin_email' ),
			admin_name: '' !== $admin_name ? $admin_name : trim( Term_Names::decode( (string) wp_get_current_user()->display_name ) ),
			idempotency_key: $this->connection_state->idempotency_key(),
			terms_privacy: $terms_privacy,
			dpa: $dpa
		);

		$response = $this->client->connect( $connect_request->to_payload() );

		return new WP_REST_Response(
			$this->present_connect( $response, $connect_request->admin_email, $connect_request->site_url ),
			$this->connect_status_code( $response )
		);
	}

	/**
	 * Asked by the Connection tab while an email that already has an account
	 * waits to be confirmed. `flow` answers where the claim stands:
	 * `connected`, `waiting` (with `retry_after` when Searcio asks for one),
	 * `expired`, `unproven` when Searcio could not get this site's proof, or
	 * `manual` when there is nothing to ask about; after the last three the
	 * keys are pasted by hand. Searcio hands the keys out once, so the request
	 * that receives them saves them.
	 */
	#[Route( '/connection/claim', methods: 'POST', permission_callback: 'can_manage_settings' )]
	public function claim(): WP_REST_Response {
		if ( $this->client->is_configured() ) {
			$this->connection_state->forget_claim();

			return $this->claimed();
		}

		$claim = $this->connection_state->claim();

		if ( null === $claim || $claim['expired'] ) {
			$this->connection_state->forget_claim();

			return new WP_REST_Response(
				[
					'ok'   => true,
					'flow' => null === $claim ? 'manual' : 'expired',
				]
			);
		}

		$response = $this->client->claim_status( $claim['token'], $claim['site_url'] );
		$body     = $response->body();

		if ( $response->ok() && '' !== (string) ( $body['write_key'] ?? '' ) ) {
			$this->save_issued_keys( $body );

			return $this->claimed();
		}

		// Gone for good: the claim ran out, Searcio could not get this site's
		// proof, or it knows nothing to hand out.
		if ( in_array( $response->status, [ 404, 410, 422 ], true ) ) {
			// A new email sent while Searcio was asked ended this claim there,
			// and started one that is still waiting.
			if ( ! $this->connection_state->forget_claim_of( $claim['token'] ) ) {
				return new WP_REST_Response( [ 'ok' => true, 'flow' => 'waiting' ] );
			}

			$flow = 'manual';

			if ( 410 === $response->status ) {
				$flow = 'not_proven' === ( $body['status'] ?? '' ) ? 'unproven' : 'expired';
			}

			return new WP_REST_Response(
				[
					'ok'   => true,
					'flow' => $flow,
				]
			);
		}

		return new WP_REST_Response(
			[
				'ok'          => true,
				'flow'        => 'waiting',
				'retry_after' => $response->retry_after,
			]
		);
	}

	/**
	 * Mirrors `/connect` (docs/api/building-a-plugin.md "Disconnecting"):
	 * `DELETE /disconnect` permanently deletes the site and its index on
	 * Searcio's side, so it's called first. Local credentials are only
	 * cleared once that has actually happened - either it succeeded, or the
	 * `401`/`404` response means there was never anything valid server-side to
	 * begin with. Any other failure (network, `429`, `5xx`) keeps the local
	 * credentials so the admin can retry instead of ending up with an orphaned
	 * server-side site and no way to reach it.
	 */
	#[Route(
		'/connection/disconnect',
		methods: 'POST',
		permission_callback: 'can_manage_settings',
		args: [
			'reason'  => [ 'type' => 'string' ],
			'comment' => [ 'type' => 'string' ],
		]
	)]
	public function disconnect( WP_REST_Request $request ): WP_REST_Response {
		if ( $this->client->is_configured() ) {
			// The answer to "why are you disconnecting" goes first: the site and
			// its keys are gone once the next call has been made, and the answer is
			// kept after them. Whatever becomes of it, the disconnect goes on. A
			// request without a reason from the list, as the one a person who
			// skipped the question makes, sends nothing.
			$answer = $this->feedback->answer( Feedback_Event::Disconnected, $request->get_param( 'reason' ), $request->get_param( 'comment' ) );

			if ( null !== $answer ) {
				$this->feedback->send( $answer );
			}

			$response = $this->client->disconnect();

			if ( $response->transport_error ) {
				return new WP_REST_Response(
					[ 'ok' => false, 'message' => __( 'Could not reach Searcio. Try again.', 'searcio' ) ],
					502
				);
			}

			if ( ! $response->ok() && ! in_array( $response->status, [ 401, 404 ], true ) ) {
				return new WP_REST_Response(
					[ 'ok' => false, 'message' => __( 'Could not disconnect from Searcio. Try again.', 'searcio' ) ],
					502
				);
			}
		}

		$this->connection_state->disconnect();

		return new WP_REST_Response( [ 'ok' => true ] );
	}

	public function can_view(): bool {
		return current_user_can( Plugin_Capabilities::VIEW );
	}

	public function can_manage_settings(): bool {
		return current_user_can( Plugin_Capabilities::MANAGE_SETTINGS );
	}

	/**
	 * @return array<string,mixed>
	 */
	private function present( Api_Response $response ): array {
		if ( $response->transport_error ) {
			return [
				'ok'      => false,
				'status'  => 0,
				'message' => __( 'Could not reach Searcio.', 'searcio' ),
			];
		}

		if ( ! $response->ok() ) {
			return [
				'ok'      => false,
				'status'  => $response->status,
				'message' => $this->error_message( $response->status ),
			];
		}

		$body      = $response->body();
		$usage     = is_array( $body['usage'] ?? null ) ? $body['usage'] : [];
		$documents = is_array( $usage['documents'] ?? null ) ? $usage['documents'] : [];

		$plan      = is_array( $body['plan'] ?? null ) ? $body['plan'] : [];
		$languages = is_array( $plan['languages'] ?? null ) ? $plan['languages'] : [];
		$refusal   = Account_Refusal::from_health( $body );

		return [
			'ok'               => true,
			'status'           => $response->status,
			// Site id is resolved server-side from the write key/secret; there's no Site ID field in the connection UI.
			'site_id'          => isset( $body['site']['id'] ) ? (int) $body['site']['id'] : null,
			'site_status'      => isset( $body['site']['status'] ) ? (string) $body['site']['status'] : '',
			'last_synced_at'   => $body['site']['last_synced_at'] ?? null,
			'engine_reachable' => (bool) ( $body['engine']['reachable'] ?? false ),
			// The keys work, but searching and indexing are refused for an
			// account without an active plan or a suspended one. A body that
			// says nothing about the account is from a service that serves it.
			'account'          => [
				'served'      => null === $refusal,
				'reason'      => $refusal?->value,
				'title'       => $refusal?->label(),
				'message'     => $refusal?->message(),
				'support_url' => self::support_url( $body['account']['support_url'] ?? null ),
			],
			'documents'        => [
				'used'       => isset( $documents['used'] ) ? (int) $documents['used'] : null,
				'limit'      => isset( $documents['limit'] ) ? ( null === $documents['limit'] ? null : (int) $documents['limit'] ) : null,
				'percent'    => isset( $documents['percent'] ) ? (int) $documents['percent'] : null,
				'near_limit' => (bool) ( $documents['near_limit'] ?? false ),
				// What the site's index holds right now, which `used` (the
				// account's counter, as of the last sync) cannot say: 0 is an
				// empty or missing index, null that Searcio could not tell.
				'indexed'    => isset( $documents['indexed'] ) && is_numeric( $documents['indexed'] ) ? (int) $documents['indexed'] : null,
			],
			// Every metered allowance, not just documents: a site that has spent
			// its monthly searches or AI messages has a storefront that is
			// failing right now, and nothing else in wp-admin would say so.
			'usage'            => self::usage_metrics( $usage ),
			// Language entitlement, needed before the admin UI can offer a language picker at all.
			'languages'        => [
				'limit'   => isset( $languages['limit'] ) ? ( null === $languages['limit'] ? null : (int) $languages['limit'] ) : null,
				'allowed' => is_array( $languages['allowed'] ?? null ) ? array_values( $languages['allowed'] ) : [],
			],
			// Plan tier, so the admin header can surface an "Upgrade plan" CTA on
			// Free accounts (docs/api/health.md `plan.is_free` / `plan.upgrade_url`).
			'plan'             => [
				'is_free'     => (bool) ( $plan['is_free'] ?? false ),
				'name'        => isset( $plan['name'] ) ? (string) $plan['name'] : '',
				'upgrade_url' => isset( $plan['upgrade_url'] ) && is_string( $plan['upgrade_url'] ) ? esc_url_raw( $plan['upgrade_url'] ) : '',
			],
			// Where the header's "Search statistics" and the usage card's link go.
			'statistics_url'   => self::statistics_url( $body['site']['statistics_url'] ?? null ),
			// Where the owner adds capacity or tops up the AI credit when the plan's
			// allowance or the credit runs short: links and states, never an amount.
			'billing'          => self::billing( $body ),
		];
	}

	/**
	 * Where this site's search statistics are on Searcio's dashboard: the
	 * link the health check gives (`site.statistics_url`), or, from a service
	 * that gives none, the dashboard's sign-in, which takes an owner who is
	 * signed in on to their dashboard. The statistics page sits under the
	 * owner's team in the dashboard's addresses, which the plugin does not
	 * know, so it cannot write that link itself.
	 */
	public static function statistics_url( mixed $from_service ): string {
		return self::dashboard_link( $from_service );
	}

	/**
	 * Where the owner of a suspended account asks Searcio for help: the link
	 * the health check gives (`account.support_url`), or the dashboard's
	 * sign-in, which leads a signed-in owner to their dashboard, where support
	 * is. Support sits under the owner's team, as the statistics do, and is
	 * open to a suspended account.
	 */
	public static function support_url( mixed $from_service ): string {
		return self::dashboard_link( $from_service );
	}

	/**
	 * A page of the dashboard the health check links to, or the dashboard's
	 * sign-in when it gives no link.
	 */
	private static function dashboard_link( mixed $from_service ): string {
		$url = self::link( $from_service );

		return '' !== $url ? $url : untrailingslashit( \Webhead\WP\SearchCloud\SERVICE_URL ) . '/login';
	}

	/**
	 * A link the health check gives, or '' when it gives none or one that is
	 * not an http(s) address.
	 */
	private static function link( mixed $from_service ): string {
		return is_string( $from_service ) ? esc_url_raw( $from_service, [ 'https', 'http' ] ) : '';
	}

	/**
	 * `billing` of `GET /health`: where an owner adds capacity (`add_ons_url`,
	 * offered only while the plan has add-ons that can be bought right now)
	 * and tops up the AI credit (`wallet_url`), and how that credit stands.
	 * It carries no price and no balance, on purpose: buying is the owner's,
	 * on the dashboard, and the key this plugin holds may be a team member's.
	 * A body without `billing`, an older service, gives no link and an `off`
	 * credit, so the screen shows nothing extra. What a plan may add changes
	 * without anyone acting, so none of it is stored.
	 *
	 * @param  array<string,mixed>  $body  The `/health` body.
	 * @return array{add_ons_available:bool,add_ons_url:string,wallet_url:string,ai_credit:string}
	 */
	private static function billing( array $body ): array {
		$billing     = is_array( $body['billing'] ?? null ) ? $body['billing'] : [];
		$add_ons_url = self::link( $billing['add_ons_url'] ?? null );

		return [
			'add_ons_available' => true === ( $billing['add_ons_available'] ?? null ) && '' !== $add_ons_url,
			'add_ons_url'       => $add_ons_url,
			'wallet_url'        => self::link( $billing['wallet_url'] ?? null ),
			'ai_credit'         => Ai_Credit::from_health( $body )->value,
		];
	}

	/**
	 * The keys Searcio issued, from `/connect` or from a confirmed claim.
	 *
	 * @param  array<string,mixed>  $body
	 */
	private function save_issued_keys( array $body ): void {
		$this->connection_state->save_credentials(
			(string) ( $body['write_key'] ?? '' ),
			(string) ( $body['write_secret'] ?? '' ),
			(string) ( $body['search_key'] ?? '' )
		);
	}

	private function claimed(): WP_REST_Response {
		return new WP_REST_Response(
			array_merge(
				[ 'flow' => 'connected' ],
				$this->present( $this->client->health() )
			)
		);
	}

	/**
	 * @return array<string,mixed>
	 */
	private function present_connect( Api_Response $response, string $email, string $site_url ): array {
		if ( $response->transport_error ) {
			return [
				'ok'      => false,
				'flow'    => 'error',
				'status'  => 0,
				'message' => __( 'Could not reach Searcio.', 'searcio' ),
			];
		}

		if ( ! $response->ok() ) {
			return [
				'ok'                  => false,
				'flow'                => 'error',
				'status'              => $response->status,
				'message'             => $this->connect_error_message( $response ),
				'reveal_manual_entry' => 409 === $response->status,
			];
		}

		$body = $response->body();

		if ( 'pending_claim' === ( $body['status'] ?? '' ) ) {
			$this->connection_state->set_pending_claim( $email );

			$token = (string) ( $body['claim_token'] ?? '' );

			// A service without the token is finished by pasting the keys.
			if ( '' !== $token ) {
				$this->connection_state->keep_claim( $token, $site_url );
			}

			return [
				'ok'    => true,
				'flow'  => 'pending_claim',
				'email' => $email,
			];
		}

		$this->save_issued_keys( $body );

		return array_merge(
			[ 'flow' => 'connected' ],
			$this->present( $this->client->health() )
		);
	}

	private function connect_status_code( Api_Response $response ): int {
		if ( $response->transport_error ) {
			return 502;
		}

		// A `pending_claim` 201 and a new-account 201 both keep their original
		// 2xx status; only surface the API's own error status otherwise.
		return $response->status;
	}

	private function connect_error_message( Api_Response $response ): string {
		if ( 409 === $response->status ) {
			return __( 'This domain is already connected. Log into the Searcio dashboard to retrieve your keys and paste them below.', 'searcio' );
		}

		if ( 429 === $response->status ) {
			return __( 'Too many connect attempts. Wait a while and try again.', 'searcio' );
		}

		if ( 503 === $response->status ) {
			return __( 'Searcio cannot provision new accounts right now. Try again later.', 'searcio' );
		}

		$body    = $response->body();
		$message = $body['message'] ?? null;

		return is_string( $message ) && '' !== $message
			? $message
			: __( 'Connection failed.', 'searcio' );
	}

	/**
	 * Normalise `usage` from `GET /health` into one shape per metric.
	 *
	 * The service returns one entry per {@see \App\Enums\UsageMetric} case, and
	 * adds to that list over time, so the keys are taken from the response
	 * rather than from a list here that would silently drop a new one. A `limit`
	 * of null means unmetered on this plan.
	 *
	 * @param  array<string,mixed>  $usage
	 * @return array<string,array{used:?int,limit:?int,percent:?int,exceeded:bool,near_limit:bool}>
	 */
	private static function usage_metrics( array $usage ): array {
		$metrics = [];

		foreach ( $usage as $name => $metric ) {
			if ( ! is_string( $name ) || ! is_array( $metric ) ) {
				continue;
			}

			$metrics[ $name ] = [
				'used'       => isset( $metric['used'] ) ? (int) $metric['used'] : null,
				'limit'      => isset( $metric['limit'] ) && null !== $metric['limit'] ? (int) $metric['limit'] : null,
				'percent'    => isset( $metric['percent'] ) && null !== $metric['percent'] ? (int) $metric['percent'] : null,
				'exceeded'   => (bool) ( $metric['exceeded'] ?? false ),
				'near_limit' => (bool) ( $metric['near_limit'] ?? false ),
			];
		}

		return $metrics;
	}

	private function error_message( int $status ): string {
		return match ( $status ) {
			401     => __( 'Invalid write credentials. Check the write key and secret.', 'searcio' ),
			403     => __( 'Site is disabled in Searcio.', 'searcio' ),
			404     => __( 'No site found for these credentials.', 'searcio' ),
			default => __( 'Connection failed.', 'searcio' ),
		};
	}
}
