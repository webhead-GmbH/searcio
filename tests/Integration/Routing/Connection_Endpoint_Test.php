<?php
/**
 * Connection REST endpoint integration tests: `/connection/test`,
 * `/connection/connect` (the zero-friction flow), and `/connection/disconnect`.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Integration\Routing;

use WP_REST_Request;
use WP_REST_Server;
use Webhead\WP\SearchCloud\Enums\Account_Refusal;
use Webhead\WP\SearchCloud\Settings\Plugin_Settings;
use Webhead\WP\SearchCloud\Tests\Integration\Integration_Test_Case;

final class Connection_Endpoint_Test extends Integration_Test_Case {
	private WP_REST_Server $server;

	public function set_up(): void {
		parent::set_up();

		global $wp_rest_server;
		$wp_rest_server = new WP_REST_Server();
		$this->server   = $wp_rest_server;
		do_action( 'rest_api_init' );
	}

	public function tear_down(): void {
		global $wp_rest_server;
		$wp_rest_server = null;

		parent::tear_down();
	}

	public function test_test_connection_requires_the_view_capability(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'subscriber' ] ) );

		$response = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/test' ) );

		$this->assertSame( 403, $response->get_status() );
	}

	public function test_connect_requires_the_manage_settings_capability(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'subscriber' ] ) );

		$response = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/connect' ) );

		$this->assertSame( 403, $response->get_status() );
	}

	public function test_test_connection_surfaces_the_plan_tier_and_upgrade_url(): void {
		$this->login_admin();
		$this->fake_http( fn (): array => $this->http_ok(
			[
				'site'  => [ 'id' => 4821, 'status' => 'connected', 'last_synced_at' => null ],
				'usage' => [ 'documents' => [ 'used' => 10, 'limit' => 1000 ] ],
				'plan'  => [
					'id'          => 1,
					'slug'        => 'free',
					'name'        => 'Free',
					'is_free'     => true,
					'upgrade_url' => 'https://search.example.com/acme/billing',
					'languages'   => [ 'limit' => 1, 'allowed' => [] ],
				],
			]
		) );

		$response = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/test' ) );
		$data     = $response->get_data();

		$this->assertSame( 200, $response->get_status() );
		$this->assertTrue( $data['plan']['is_free'] );
		$this->assertSame( 'Free', $data['plan']['name'] );
		$this->assertSame( 'https://search.example.com/acme/billing', $data['plan']['upgrade_url'] );
	}

	/**
	 * The keys work, so the check is `ok`, and still nothing does: the tab
	 * says why, in the reader's language, and where to go from there.
	 */
	public function test_test_connection_says_when_searcio_does_not_serve_the_account(): void {
		$this->login_admin();
		$this->fake_http( fn (): array => $this->http_ok(
			[
				'site'    => [ 'id' => 7, 'status' => 'connected' ],
				'account' => [ 'served' => false, 'reason' => 'account_suspended', 'support_url' => 'https://searcio.test/acme/support' ],
				'plan'    => [ 'id' => 4, 'is_free' => false, 'upgrade_url' => 'https://searcio.test/acme/billing' ],
			]
		) );

		$data = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/test' ) )->get_data();

		$this->assertTrue( $data['ok'] );
		$this->assertSame(
			[
				'served'      => false,
				'reason'      => 'account_suspended',
				'title'       => Account_Refusal::Suspended->label(),
				'message'     => Account_Refusal::Suspended->message(),
				'support_url' => 'https://searcio.test/acme/support',
			],
			$data['account']
		);
		$this->assertSame( 'https://searcio.test/acme/billing', $data['plan']['upgrade_url'] );
	}

	/** A service from before the refusal says nothing about the account, and serves it. */
	/**
	 * "falscher-key 123" was saved and the test said "Connected": it asks with
	 * the write key, while every visitor's search went to WordPress. The
	 * screen asks for the search key from the browser, since Searcio refuses
	 * a search-key request from the site's server; the test hands it the key
	 * and where to ask, and asks nothing with the key itself.
	 */
	public function test_test_connection_hands_the_screen_the_search_key_to_check_from_the_browser(): void {
		$this->login_admin();
		$this->settings()->set( Plugin_Settings::SEARCH_KEY, 'sk_live' );
		$asked = [];
		$this->fake_http(
			function ( string $url ) use ( &$asked ): array {
				$asked[] = (string) wp_parse_url( $url, PHP_URL_PATH );

				return $this->http_ok( [ 'site' => [ 'id' => 7, 'status' => 'connected' ] ] );
			}
		);

		$data = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/test' ) )->get_data();

		$this->assertTrue( $data['ok'] );
		$this->assertSame( 'sk_live', $data['search_key']['key'] );
		$this->assertSame( untrailingslashit( \Webhead\WP\SearchCloud\SERVICE_URL ) . '/api/v1', $data['search_key']['endpoint'] );
		$this->assertSame( [ '/api/v1/health' ], array_values( array_unique( array_map( static fn ( string $path ): string => (string) preg_replace( '#^.*(/api/v1/.*)$#', '$1', $path ), $asked ) ) ) );
	}

	public function test_test_connection_reads_an_answer_without_account_as_served(): void {
		$this->login_admin();
		$this->fake_http( fn (): array => $this->http_ok( [ 'site' => [ 'id' => 7, 'status' => 'connected' ] ] ) );

		$data = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/test' ) )->get_data();

		$this->assertTrue( $data['account']['served'] );
		$this->assertNull( $data['account']['reason'] );
		$this->assertNull( $data['account']['message'] );
		$this->assertSame( untrailingslashit( \Webhead\WP\SearchCloud\SERVICE_URL ) . '/login', $data['account']['support_url'] );
	}

	/**
	 * The storefront decides on the Searcio logo from the tier and asks
	 * nobody, so it is kept whenever an admin screen checks the connection.
	 */
	public function test_test_connection_keeps_the_plan_tier_for_the_storefront(): void {
		$this->login_admin();
		$this->fake_http( fn (): array => $this->http_ok( [ 'plan' => [ 'is_free' => true, 'name' => 'Free' ] ] ) );

		$this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/test' ) );

		$this->assertSame( 'free', $this->settings()->get( Plugin_Settings::PLAN_TIER ) );
	}

	public function test_test_connection_keeps_the_tier_it_had_when_the_answer_names_none(): void {
		$this->login_admin();
		$this->settings()->set( Plugin_Settings::PLAN_TIER, 'free' );
		$this->fake_http( fn (): array => $this->http_ok( [ 'site' => [ 'id' => 1, 'status' => 'connected' ] ] ) );

		$this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/test' ) );

		$this->assertSame( 'free', $this->settings()->get( Plugin_Settings::PLAN_TIER ) );
	}

	/**
	 * The header's "Search statistics" goes to the site's statistics page when
	 * Searcio names it, and to the dashboard's sign-in when it does not: the
	 * page sits under the owner's team, which the plugin does not know.
	 */
	public function test_test_connection_says_where_the_search_statistics_are(): void {
		$this->login_admin();
		$this->fake_http( fn (): array => $this->http_ok( [ 'site' => [ 'id' => 7, 'status' => 'connected', 'statistics_url' => 'https://searcio.test/acme/sites/7' ] ] ) );

		$data = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/test' ) )->get_data();

		$this->assertSame( 'https://searcio.test/acme/sites/7', $data['statistics_url'] );

		remove_all_filters( 'pre_http_request' );
		$this->fake_http( fn (): array => $this->http_ok( [ 'site' => [ 'id' => 7, 'status' => 'connected', 'statistics_url' => 'javascript:alert(1)' ] ] ) );

		// Asked afresh, as "Test connection" asks: the first answer is kept.
		$request = new WP_REST_Request( 'POST', '/searcio/v1/connection/test' );
		$request->set_param( 'fresh', true );
		$data = $this->server->dispatch( $request )->get_data();

		$this->assertSame( untrailingslashit( \Webhead\WP\SearchCloud\SERVICE_URL ) . '/login', $data['statistics_url'] );
	}

	public function test_test_connection_surfaces_every_metered_allowance_not_just_documents(): void {
		$this->login_admin();
		$this->fake_http( fn (): array => $this->http_ok(
			[
				'site'  => [ 'id' => 4821, 'status' => 'connected' ],
				'usage' => [
					'documents'  => [ 'used' => 10, 'limit' => 1000, 'percent' => 1, 'exceeded' => false, 'near_limit' => false ],
					'searches'   => [ 'used' => 9500, 'limit' => 10000, 'percent' => 95, 'exceeded' => false, 'near_limit' => true ],
					'sites'      => [ 'used' => 1, 'limit' => 1, 'percent' => 100, 'exceeded' => false, 'near_limit' => true ],
					// An allowance the plan does not meter at all.
					'ai_messages' => [ 'used' => 3, 'limit' => null, 'percent' => null, 'exceeded' => false, 'near_limit' => false ],
				],
			]
		) );

		$response = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/test' ) );
		$data     = $response->get_data();

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 9500, $data['usage']['searches']['used'] );
		$this->assertSame( 10000, $data['usage']['searches']['limit'] );
		$this->assertTrue( $data['usage']['searches']['near_limit'] );
		$this->assertFalse( $data['usage']['searches']['exceeded'] );
		// An unmetered allowance keeps a null limit rather than being cast to 0,
		// which the admin would render as a spent allowance.
		$this->assertNull( $data['usage']['ai_messages']['limit'] );
		// Account-scoped metrics still come through; the admin decides what to
		// show rather than the response deciding what exists.
		$this->assertArrayHasKey( 'sites', $data['usage'] );
		// The documents figure the sync screens already relied on is unchanged.
		$this->assertSame( 1000, $data['documents']['limit'] );
	}

	/**
	 * `used` is the account's counter as of the last sync, so a site whose
	 * index had been emptied read "526 indexed". `indexed` is what the index
	 * holds: 0 is empty, null a Searcio that cannot say (or does not yet).
	 */
	public function test_test_connection_reports_what_the_index_holds(): void {
		$this->login_admin();
		$run = function ( array $documents ): array {
			$this->fake_http( fn (): array => $this->http_ok( [ 'site' => [ 'id' => 4821 ], 'usage' => [ 'documents' => $documents ] ] ) );

			$request = new WP_REST_Request( 'POST', '/searcio/v1/connection/test' );
			$request->set_param( 'fresh', true );

			return $this->server->dispatch( $request )->get_data()['documents'];
		};

		$this->assertSame( 0, $run( [ 'used' => 526, 'limit' => 20000, 'indexed' => 0 ] )['indexed'] );
		$this->assertSame( 526, $run( [ 'used' => 526, 'limit' => 20000, 'indexed' => 526 ] )['indexed'] );
		$this->assertNull( $run( [ 'used' => 526, 'limit' => 20000, 'indexed' => null ] )['indexed'] );
		$this->assertNull( $run( [ 'used' => 526, 'limit' => 20000 ] )['indexed'], 'A Searcio without the count.' );
	}

	public function test_test_connection_defaults_plan_to_not_free_when_absent(): void {
		$this->login_admin();
		$this->fake_http( fn (): array => $this->http_ok(
			[
				'site'  => [ 'id' => 1, 'status' => 'connected' ],
				'usage' => [ 'documents' => [ 'used' => 0, 'limit' => 1000 ] ],
			]
		) );

		$response = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/test' ) );
		$data     = $response->get_data();

		$this->assertFalse( $data['plan']['is_free'] );
		$this->assertSame( '', $data['plan']['upgrade_url'] );
	}

	/**
	 * Where an owner adds capacity or tops up the AI credit, and how the credit
	 * stands: links and states the screen turns into a way out of a limit.
	 */
	public function test_test_connection_passes_on_where_to_add_capacity_and_top_up_the_ai_credit(): void {
		$this->login_admin();
		$this->fake_http( fn (): array => $this->http_ok(
			[
				'site'    => [ 'id' => 1, 'status' => 'connected' ],
				'usage'   => [ 'documents' => [ 'used' => 1000, 'limit' => 1000, 'exceeded' => true ] ],
				'billing' => [
					'add_ons_url'       => 'https://searcio.test/acme/billing?tab=add-ons',
					'add_ons_available' => true,
					'wallet_url'        => 'https://searcio.test/acme/billing?tab=wallet',
					'ai_credit'         => 'low',
				],
			]
		) );

		$data = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/test' ) )->get_data();

		$this->assertSame(
			[
				'add_ons_available' => true,
				'add_ons_url'       => 'https://searcio.test/acme/billing?tab=add-ons',
				'wallet_url'        => 'https://searcio.test/acme/billing?tab=wallet',
				'ai_credit'         => 'low',
			],
			$data['billing']
		);
	}

	/** An older service sends no `billing`: no link, no credit state, nothing to show. */
	public function test_test_connection_gives_no_billing_links_when_the_service_sends_none(): void {
		$this->login_admin();
		$this->fake_http( fn (): array => $this->http_ok(
			[
				'site'  => [ 'id' => 1, 'status' => 'connected' ],
				'usage' => [ 'documents' => [ 'used' => 0, 'limit' => 1000 ] ],
			]
		) );

		$data = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/test' ) )->get_data();

		$this->assertSame(
			[ 'add_ons_available' => false, 'add_ons_url' => '', 'wallet_url' => '', 'ai_credit' => 'off' ],
			$data['billing']
		);
	}

	/**
	 * Add-ons are offered only while the service says they can be bought and
	 * says where; an address that is not http(s) is no link; a credit state this
	 * plugin does not know reads as off.
	 */
	public function test_test_connection_reads_the_billing_of_the_service_strictly(): void {
		$this->login_admin();
		$run = function ( array $billing ): array {
			$this->fake_http( fn (): array => $this->http_ok( [ 'site' => [ 'id' => 1, 'status' => 'connected' ], 'billing' => $billing ] ) );

			// Asked afresh: the health answer is kept for a few minutes, and the
			// second of these would otherwise read what the first was answered.
			$request = new WP_REST_Request( 'POST', '/searcio/v1/connection/test' );
			$request->set_param( 'fresh', true );

			return $this->server->dispatch( $request )->get_data()['billing'];
		};

		$this->assertFalse( $run( [ 'add_ons_available' => true ] )['add_ons_available'], 'Available, and nowhere to go.' );
		$this->assertFalse( $run( [ 'add_ons_available' => 'yes', 'add_ons_url' => 'https://searcio.test/acme/billing' ] )['add_ons_available'], 'Only true counts.' );
		$this->assertFalse( $run( [ 'add_ons_available' => false, 'add_ons_url' => 'https://searcio.test/acme/billing' ] )['add_ons_available'], 'A plan with none to buy.' );
		$this->assertSame( '', $run( [ 'add_ons_url' => 'javascript:alert(1)' ] )['add_ons_url'], 'Not an http(s) address.' );
		$this->assertSame( '', $run( [ 'wallet_url' => 42 ] )['wallet_url'], 'Not a string.' );
		$this->assertSame( 'off', $run( [ 'ai_credit' => 'critical' ] )['ai_credit'], 'A state it does not know.' );
		$this->assertSame( 'empty', $run( [ 'ai_credit' => 'empty' ] )['ai_credit'] );
	}

	public function test_connect_rejects_a_missing_terms_privacy_consent_without_calling_the_api(): void {
		$this->login_admin();

		// No fake_http() registered - a real outbound call here would fail
		// the test with a timeout/transport error rather than a clean 422,
		// proving the consent check short-circuits before any request.
		$request = new WP_REST_Request( 'POST', '/searcio/v1/connection/connect' );
		$request->set_param( 'terms_privacy', false );

		$response = $this->server->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 422, $response->get_status() );
		$this->assertFalse( $data['ok'] );
	}

	public function test_connect_saves_credentials_and_runs_a_health_check_on_a_new_account(): void {
		$this->login_admin();
		$this->fake_http( function ( string $url, array $args ): array {
			if ( str_contains( $url, '/connect' ) ) {
				return $this->http_ok(
					[
						'site_id'      => 4821,
						'write_key'    => 'wk_test_123',
						'write_secret' => 'secret_123',
						'search_key'   => 'sk_test_123',
						'plan'         => 'Free',
						'status'       => 'provisioning',
					],
					201
				);
			}

			return $this->http_ok(
				[
					'site'  => [ 'id' => 4821, 'status' => 'connected', 'last_synced_at' => null ],
					'usage' => [ 'documents' => [ 'used' => 0, 'limit' => 1000 ] ],
				]
			);
		} );

		$request = new WP_REST_Request( 'POST', '/searcio/v1/connection/connect' );
		$request->set_param( 'terms_privacy', true );
		$request->set_param( 'dpa', false );

		$response = $this->server->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( 'connected', $data['flow'] );
		$this->assertTrue( $data['ok'] );
		$this->assertSame( 4821, $data['site_id'] );

		$this->assertSame( 'wk_test_123', Plugin_Settings::decrypt_secret( (string) $this->settings()->get( Plugin_Settings::WRITE_KEY ) ) );
		$this->assertSame( 'secret_123', Plugin_Settings::decrypt_secret( (string) $this->settings()->get( Plugin_Settings::WRITE_SECRET ) ) );
		$this->assertSame( 'sk_test_123', $this->settings()->get( Plugin_Settings::SEARCH_KEY ) );
	}

	/**
	 * WordPress stores the site's title and a display name escaped. Left to
	 * them, the site was named "Fisch &amp; Me" at Searcio; typed in, it was
	 * "Fisch & Me".
	 */
	public function test_connect_names_the_site_and_the_admin_as_they_read(): void {
		// Elementor copies the title into its kit, which this suite has none of.
		remove_all_actions( 'update_option_blogname' );
		update_option( 'blogname', 'Fisch & Me' );
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator', 'display_name' => 'Tom & Jerry' ] ) );

		$sent = [];
		$this->fake_http( function ( string $url, array $args ) use ( &$sent ): array {
			if ( str_contains( $url, '/connect' ) ) {
				$sent = json_decode( (string) $args['body'], true );
			}

			return $this->http_ok( [ 'status' => 'pending_claim' ], 201 );
		} );

		$request = new WP_REST_Request( 'POST', '/searcio/v1/connection/connect' );
		$request->set_param( 'terms_privacy', true );
		$this->server->dispatch( $request );

		$this->assertSame( 'Fisch &amp; Me', get_option( 'blogname' ), 'WordPress keeps it escaped.' );
		$this->assertSame( 'Fisch & Me', $sent['site_name'] );
		$this->assertSame( 'Tom & Jerry', $sent['admin_name'] );
	}

	public function test_connect_persists_a_pending_claim_notice_when_the_email_is_already_registered(): void {
		$this->login_admin();
		$this->fake_http( fn ( string $url ): array => $this->http_ok( [ 'status' => 'pending_claim' ], 201 ) );

		$request = new WP_REST_Request( 'POST', '/searcio/v1/connection/connect' );
		$request->set_param( 'terms_privacy', true );
		$request->set_param( 'email', 'owner@example.com' );

		$response = $this->server->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( 'pending_claim', $data['flow'] );
		$this->assertSame( 'owner@example.com', $data['email'] );

		$this->assertTrue( (bool) $this->settings()->get( Plugin_Settings::CONNECT_PENDING_CLAIM ) );
		$this->assertSame( 'owner@example.com', $this->settings()->get( Plugin_Settings::CONNECT_PENDING_EMAIL ) );
	}

	public function test_connect_surfaces_a_409_and_asks_the_client_to_reveal_manual_entry(): void {
		$this->login_admin();
		$this->fake_http( fn ( string $url ): array => $this->http_ok( [ 'message' => 'Already connected.' ], 409 ) );

		$request = new WP_REST_Request( 'POST', '/searcio/v1/connection/connect' );
		$request->set_param( 'terms_privacy', true );

		$response = $this->server->dispatch( $request );
		$data     = $response->get_data();

		$this->assertSame( 409, $response->get_status() );
		$this->assertFalse( $data['ok'] );
		$this->assertTrue( $data['reveal_manual_entry'] );
	}

	public function test_connect_replays_the_same_idempotency_key_across_attempts(): void {
		$this->login_admin();

		$seen = [];
		$this->fake_http( function ( string $url, array $args ) use ( &$seen ): array {
			$body    = json_decode( (string) ( $args['body'] ?? '{}' ), true );
			$seen[] = $body['idempotency_key'] ?? null;

			return $this->http_ok( [ 'message' => 'Already connected.' ], 409 );
		} );

		$make_request = function (): void {
			$request = new WP_REST_Request( 'POST', '/searcio/v1/connection/connect' );
			$request->set_param( 'terms_privacy', true );
			$this->server->dispatch( $request );
		};

		$make_request();
		$make_request();

		$this->assertCount( 2, $seen );
		$this->assertNotEmpty( $seen[0] );
		$this->assertSame( $seen[0], $seen[1] );
	}

	public function test_connect_sends_verify_url_pointing_at_our_own_verify_endpoint(): void {
		$this->login_admin();

		$sent_verify_url = null;
		$this->fake_http( function ( string $url, array $args ) use ( &$sent_verify_url ): array {
			$body            = json_decode( (string) ( $args['body'] ?? '{}' ), true );
			$sent_verify_url = $body['verify_url'] ?? null;

			return $this->http_ok( [ 'message' => 'Already connected.' ], 409 );
		} );

		$request = new WP_REST_Request( 'POST', '/searcio/v1/connection/connect' );
		$request->set_param( 'terms_privacy', true );
		$this->server->dispatch( $request );

		$this->assertNotEmpty( $sent_verify_url );
		$this->assertSame(
			rest_url( 'search-cloud/v1/verify/' . $this->settings()->get( \Webhead\WP\SearchCloud\Settings\Plugin_Settings::VERIFICATION_CODE ) ),
			$sent_verify_url,
			'The ping has to carry back the code only Searcio was told.'
		);
		$this->assertMatchesRegularExpression( '#/verify/[A-Za-z0-9]{32}$#', $sent_verify_url );
	}

	public function test_disconnect_requires_the_manage_settings_capability(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'subscriber' ] ) );

		$response = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/disconnect' ) );

		$this->assertSame( 403, $response->get_status() );
	}

	public function test_disconnect_calls_the_real_api_first_and_clears_local_state_on_success(): void {
		$this->login_admin();
		$this->connect_client();
		$this->settings()->set( Plugin_Settings::SEARCH_KEY, 'sk_test' );
		$this->settings()->set( Plugin_Settings::CONNECT_PENDING_CLAIM, true );
		$this->settings()->set( Plugin_Settings::CONNECT_PENDING_EMAIL, 'owner@example.com' );
		$this->settings()->set( Plugin_Settings::CONNECT_IDEMPOTENCY_KEY, 'existing-key' );

		$calls = [];
		$this->fake_http( function ( string $url, array $args ) use ( &$calls ): array {
			$calls[] = [ $args['method'] ?? '', $url ];

			return $this->http_ok( [ 'status' => 'disconnected' ] );
		} );

		$response = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/disconnect' ) );

		$this->assertSame( 200, $response->get_status() );
		$this->assertTrue( $response->get_data()['ok'] );

		$this->assertCount( 1, $calls );
		$this->assertSame( 'DELETE', $calls[0][0] );
		$this->assertStringContainsString( '/disconnect', $calls[0][1] );

		$this->assertSame( '', $this->settings()->get( Plugin_Settings::WRITE_KEY ) );
		$this->assertSame( '', $this->settings()->get( Plugin_Settings::WRITE_SECRET ) );
		$this->assertSame( '', $this->settings()->get( Plugin_Settings::SEARCH_KEY ) );
		$this->assertFalse( (bool) $this->settings()->get( Plugin_Settings::CONNECT_PENDING_CLAIM ) );
		$this->assertSame( '', $this->settings()->get( Plugin_Settings::CONNECT_PENDING_EMAIL ) );
		$this->assertSame( '', $this->settings()->get( Plugin_Settings::CONNECT_IDEMPOTENCY_KEY ) );
	}

	public function test_disconnect_skips_the_api_call_when_no_credentials_are_stored(): void {
		$this->login_admin();

		$called = false;
		$this->fake_http( function () use ( &$called ) {
			$called = true;

			return $this->http_ok( [] );
		} );

		$response = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/disconnect' ) );

		$this->assertSame( 200, $response->get_status() );
		$this->assertFalse( $called );
	}

	public function test_disconnect_clears_local_state_when_the_api_reports_invalid_or_missing_credentials(): void {
		$this->login_admin();
		$this->connect_client();
		$this->fake_http( fn (): array => $this->http_ok( [ 'message' => 'Invalid credentials.' ], 401 ) );

		$response = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/disconnect' ) );

		$this->assertSame( 200, $response->get_status() );
		$this->assertTrue( $response->get_data()['ok'] );
		$this->assertSame( '', $this->settings()->get( Plugin_Settings::WRITE_KEY ) );
	}

	public function test_disconnect_keeps_local_state_when_the_api_call_fails(): void {
		$this->login_admin();
		$this->connect_client();
		$this->fake_http( fn (): array => $this->http_ok( [ 'message' => 'Server error.' ], 500 ) );

		$response = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/disconnect' ) );

		$this->assertSame( 502, $response->get_status() );
		$this->assertFalse( $response->get_data()['ok'] );
		$this->assertNotSame( '', $this->settings()->get( Plugin_Settings::WRITE_KEY ) );
	}

	/**
	 * The site and its keys are gone once the delete has been made, and the answer
	 * is kept after them, so it is sent first.
	 */
	public function test_disconnect_sends_the_answer_first_and_then_deletes_the_site(): void {
		$this->login_admin();
		$this->connect_client();

		$calls = [];
		$this->fake_http( function ( string $url, array $args ) use ( &$calls ): array {
			$calls[] = [ $args['method'] ?? '', $url, (array) json_decode( (string) ( $args['body'] ?? '[]' ), true ), $args['timeout'] ?? null ];

			return $this->http_ok( [ 'status' => 'received' ], 201 );
		} );

		$request = new WP_REST_Request( 'POST', '/searcio/v1/connection/disconnect' );
		$request->set_body_params( [ 'reason' => 'too_expensive', 'comment' => 'More than I need.' ] );

		$response = $this->server->dispatch( $request );

		$this->assertSame( 200, $response->get_status() );
		$this->assertCount( 2, $calls );

		$this->assertSame( 'POST', $calls[0][0] );
		$this->assertStringEndsWith( '/api/v1/feedback', $calls[0][1] );
		$this->assertSame(
			[
				'event'          => 'disconnected',
				'reason'         => 'too_expensive',
				'comment'        => 'More than I need.',
				'plugin_version' => \Webhead\WP\SearchCloud\VERSION,
			],
			$calls[0][2]
		);
		$this->assertSame( 3, $calls[0][3] );

		$this->assertSame( 'DELETE', $calls[1][0] );
		$this->assertStringEndsWith( '/api/v1/disconnect', $calls[1][1] );
		$this->assertSame( '', $this->settings()->get( Plugin_Settings::WRITE_KEY ) );
	}

	/** Skipping the question sends no request for it, not an empty one. */
	public function test_disconnect_without_an_answer_sends_nothing_but_the_delete(): void {
		$this->login_admin();
		$this->connect_client();

		$methods = [];
		$this->fake_http( function ( string $url, array $args ) use ( &$methods ): array {
			$methods[] = ( $args['method'] ?? '' ) . ' ' . $url;

			return $this->http_ok( [ 'status' => 'disconnected' ] );
		} );

		$request = new WP_REST_Request( 'POST', '/searcio/v1/connection/disconnect' );
		$request->set_body_params( [ 'comment' => 'A comment without a reason sends nothing either.' ] );
		$this->server->dispatch( $request );

		$this->assertCount( 1, $methods );
		$this->assertStringStartsWith( 'DELETE ', $methods[0] );
	}

	public function test_disconnect_goes_on_without_an_answer_when_the_reason_is_not_on_the_list(): void {
		$this->login_admin();
		$this->connect_client();

		$methods = [];
		$this->fake_http( function ( string $url, array $args ) use ( &$methods ): array {
			$methods[] = $args['method'] ?? '';

			return $this->http_ok( [ 'status' => 'disconnected' ] );
		} );

		$request = new WP_REST_Request( 'POST', '/searcio/v1/connection/disconnect' );
		$request->set_body_params( [ 'reason' => 'because' ] );
		$response = $this->server->dispatch( $request );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( [ 'DELETE' ], $methods );
	}

	/** An answer that Searcio does not take never stops somebody from disconnecting. */
	public function test_disconnect_goes_on_when_the_answer_could_not_be_sent(): void {
		$this->login_admin();
		$this->connect_client();

		$methods = [];
		$this->fake_http( function ( string $url, array $args ) use ( &$methods ) {
			$methods[] = $args['method'] ?? '';

			return 'POST' === ( $args['method'] ?? '' )
				? new \WP_Error( 'http_request_failed', 'cURL error 28: Operation timed out' )
				: $this->http_ok( [ 'status' => 'disconnected' ] );
		} );

		$request = new WP_REST_Request( 'POST', '/searcio/v1/connection/disconnect' );
		$request->set_body_params( [ 'reason' => 'other' ] );
		$response = $this->server->dispatch( $request );

		$this->assertSame( 200, $response->get_status() );
		$this->assertTrue( $response->get_data()['ok'] );
		$this->assertSame( [ 'POST', 'DELETE' ], $methods );
		$this->assertSame( '', $this->settings()->get( Plugin_Settings::WRITE_KEY ) );
	}

	public function test_legal_requires_the_view_capability(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'subscriber' ] ) );

		$response = $this->server->dispatch( new WP_REST_Request( 'GET', '/searcio/v1/connection/legal' ) );

		$this->assertSame( 403, $response->get_status() );
	}

	public function test_legal_returns_the_links_from_get_connect(): void {
		$this->login_admin();
		$this->fake_http( fn (): array => $this->http_ok(
			[ 'legal' => [ 'terms' => 'https://sc.test/terms', 'privacy' => 'https://sc.test/privacy', 'dpa' => null ] ]
		) );

		$response = $this->server->dispatch( new WP_REST_Request( 'GET', '/searcio/v1/connection/legal' ) );
		$data     = $response->get_data();

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 'https://sc.test/terms', $data['terms'] );
		$this->assertSame( 'https://sc.test/privacy', $data['privacy'] );
		$this->assertSame( \Webhead\WP\SearchCloud\LEGAL_DPA_URL, $data['dpa'] );
	}

	public function test_legal_falls_back_to_the_placeholder_constants_when_search_cloud_is_unreachable(): void {
		$this->login_admin();
		add_filter( 'pre_http_request', static fn () => new \WP_Error( 'http_request_failed', 'timed out' ), 10, 3 );

		$response = $this->server->dispatch( new WP_REST_Request( 'GET', '/searcio/v1/connection/legal' ) );
		$data     = $response->get_data();

		$this->assertSame( \Webhead\WP\SearchCloud\LEGAL_TERMS_URL, $data['terms'] );
		$this->assertSame( \Webhead\WP\SearchCloud\LEGAL_PRIVACY_URL, $data['privacy'] );
		$this->assertSame( \Webhead\WP\SearchCloud\LEGAL_DPA_URL, $data['dpa'] );
	}

	public function test_claim_requires_the_manage_settings_capability(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'subscriber' ] ) );

		$response = $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/claim' ) );

		$this->assertSame( 403, $response->get_status() );
	}

	public function test_a_pending_claim_keeps_what_asking_for_its_keys_needs(): void {
		$this->login_admin();
		$this->start_a_claim();

		$stored = (string) $this->settings()->get( Plugin_Settings::CONNECT_CLAIM_TOKEN );

		$this->assertStringNotContainsString( 'claim-token-1', $stored, 'The token is stored encrypted.' );
		$this->assertSame( 'claim-token-1', Plugin_Settings::decrypt_secret( $stored ) );
		$this->assertSame( home_url(), $this->settings()->get( Plugin_Settings::CONNECT_CLAIM_SITE_URL ) );
	}

	public function test_claim_waits_while_the_owner_has_not_confirmed(): void {
		$this->login_admin();
		$this->start_a_claim();

		$sent = [];
		$this->fake_http( function ( string $url, array $args ) use ( &$sent ): array {
			$sent[ $url ] = json_decode( (string) $args['body'], true );

			return $this->http_ok( [ 'status' => 'pending' ] );
		} );

		$data = $this->ask_about_the_claim();

		$this->assertSame( 'waiting', $data['flow'] );
		$this->assertSame(
			[ untrailingslashit( \Webhead\WP\SearchCloud\SERVICE_URL ) . '/api/v1/connect/claim-status' => [ 'claim_token' => 'claim-token-1', 'site_url' => home_url() ] ],
			$sent
		);
		$this->assertNotSame( '', $this->settings()->get( Plugin_Settings::CONNECT_CLAIM_TOKEN ) );
	}

	public function test_claim_saves_the_keys_searcio_hands_out_once(): void {
		$this->login_admin();
		$this->start_a_claim();
		$this->fake_http( fn ( string $url ): array => str_ends_with( $url, '/connect/claim-status' )
			? $this->http_ok( [ 'status' => 'provisioning', 'write_key' => 'wk_claimed', 'write_secret' => 'secret_claimed', 'search_key' => 'sk_claimed' ] )
			: $this->http_ok( [ 'site' => [ 'id' => 7, 'status' => 'connected' ] ] ) );

		$data = $this->ask_about_the_claim();

		$this->assertSame( 'connected', $data['flow'] );
		$this->assertTrue( $data['ok'] );
		$this->assertSame( 'wk_claimed', Plugin_Settings::decrypt_secret( $this->settings()->get( Plugin_Settings::WRITE_KEY ) ) );
		$this->assertSame( 'secret_claimed', Plugin_Settings::decrypt_secret( $this->settings()->get( Plugin_Settings::WRITE_SECRET ) ) );
		$this->assertSame( 'sk_claimed', $this->settings()->get( Plugin_Settings::SEARCH_KEY ) );
		$this->assertFalse( (bool) $this->settings()->get( Plugin_Settings::CONNECT_PENDING_CLAIM ) );
		$this->assertSame( '', $this->settings()->get( Plugin_Settings::CONNECT_CLAIM_TOKEN ) );
	}

	public function test_claim_is_over_when_searcio_says_it_expired(): void {
		$this->login_admin();
		$this->start_a_claim();
		$this->fake_http( fn (): array => $this->http_ok( [ 'status' => 'expired' ], 410 ) );

		$this->assertSame( 'expired', $this->ask_about_the_claim()['flow'] );
		$this->assertSame( '', $this->settings()->get( Plugin_Settings::CONNECT_CLAIM_TOKEN ) );
		// The keys can still be pasted, so the notice about the email stays.
		$this->assertTrue( (bool) $this->settings()->get( Plugin_Settings::CONNECT_PENDING_CLAIM ) );
	}

	public function test_claim_says_when_searcio_could_not_reach_this_site(): void {
		$this->login_admin();
		$this->start_a_claim();
		$this->fake_http( fn ( string $url ): array => $this->http_ok( [ 'status' => 'not_proven' ], 410 ) );

		$this->assertSame( 'unproven', $this->ask_about_the_claim()['flow'] );
		$this->assertSame( 'manual', $this->ask_about_the_claim()['flow'], 'There is nothing left to ask about.' );
	}

	/**
	 * "Send the email again" ends the claim before it at Searcio, which says so
	 * to a poll that was already on its way; that must not take the new claim
	 * down with it.
	 */
	public function test_a_poll_about_an_earlier_claim_leaves_the_one_that_replaced_it(): void {
		$this->login_admin();
		$this->start_a_claim();
		$state = $this->service( 'connection_state' );
		$this->fake_http( function () use ( $state ): array {
			$state->set_pending_claim( 'owner@example.com' );
			$state->keep_claim( 'claim-token-2', home_url() );

			return $this->http_ok( [ 'status' => 'expired' ], 410 );
		} );

		$this->assertSame( 'waiting', $this->ask_about_the_claim()['flow'] );
		$this->assertSame( 'claim-token-2', $state->claim()['token'] );
	}

	/** The `verify_url` a connect sends is the address that proves its claim. */
	public function test_a_connect_that_left_a_claim_answers_its_challenge(): void {
		$this->login_admin();
		$this->start_a_claim();
		$code    = (string) $this->settings()->get( Plugin_Settings::VERIFICATION_CODE );
		$request = new WP_REST_Request( 'GET', '/search-cloud/v1/verify/' . $code );
		$request->set_param( 'claim_challenge', 'a-challenge' );
		wp_set_current_user( 0 );

		$this->assertSame(
			[ 'claim_proof' => hash_hmac( 'sha256', 'a-challenge', hash( 'sha256', 'claim-token-1' ) ) ],
			$this->server->dispatch( $request )->get_data()
		);
	}

	public function test_claim_pauses_as_long_as_searcio_asks(): void {
		$this->login_admin();
		$this->start_a_claim();
		$this->fake_http( function (): array {
			$response            = $this->http_ok( [], 429 );
			$response['headers'] = [ 'retry-after' => '40' ];

			return $response;
		} );

		$data = $this->ask_about_the_claim();

		$this->assertSame( 'waiting', $data['flow'] );
		$this->assertSame( 40, $data['retry_after'] );
		$this->assertNotSame( '', $this->settings()->get( Plugin_Settings::CONNECT_CLAIM_TOKEN ) );
	}

	public function test_claim_keeps_waiting_when_searcio_cannot_be_reached(): void {
		$this->login_admin();
		$this->start_a_claim();
		add_filter( 'pre_http_request', static fn () => new \WP_Error( 'http_request_failed', 'timed out' ), 10, 3 );

		$this->assertSame( 'waiting', $this->ask_about_the_claim()['flow'] );
		$this->assertNotSame( '', $this->settings()->get( Plugin_Settings::CONNECT_CLAIM_TOKEN ) );
	}

	/**
	 * A service that hands out no token leaves the keys to be pasted, and is
	 * not asked about the claim.
	 */
	public function test_claim_has_nothing_to_ask_about_without_a_token(): void {
		$this->login_admin();
		$this->start_a_claim( '' );
		$this->fake_http( fn ( string $url ): array => $this->fail( 'Asked ' . $url ) );

		$this->assertSame( 'manual', $this->ask_about_the_claim()['flow'] );
	}

	public function test_claim_is_not_asked_about_once_its_keys_can_no_longer_be_had(): void {
		$this->login_admin();
		$this->start_a_claim();
		$this->settings()->set( Plugin_Settings::CONNECT_CLAIM_DEADLINE, time() - 1 );
		$this->fake_http( fn ( string $url ): array => $this->fail( 'Asked ' . $url ) );

		$this->assertSame( 'expired', $this->ask_about_the_claim()['flow'] );
		$this->assertSame( '', $this->settings()->get( Plugin_Settings::CONNECT_CLAIM_TOKEN ) );
	}

	public function test_claim_of_a_connected_site_answers_connected(): void {
		$this->login_admin();
		$this->start_a_claim();
		$this->settings()->set( Plugin_Settings::WRITE_KEY, 'wk_pasted' );
		$this->settings()->set( Plugin_Settings::WRITE_SECRET, 'secret_pasted' );
		$this->fake_http( function ( string $url ): array {
			$this->assertStringEndsNotWith( '/connect/claim-status', $url );

			return $this->http_ok( [ 'site' => [ 'id' => 7, 'status' => 'connected' ] ] );
		} );

		$this->assertSame( 'connected', $this->ask_about_the_claim()['flow'] );
		$this->assertSame( '', $this->settings()->get( Plugin_Settings::CONNECT_CLAIM_TOKEN ) );
	}

	private function start_a_claim( string $token = 'claim-token-1' ): void {
		$body = [ 'status' => 'pending_claim' ];

		if ( '' !== $token ) {
			$body += [ 'claim_token' => $token, 'expires_at' => gmdate( 'c', time() + 1800 ) ];
		}

		$this->fake_http( fn (): array => $this->http_ok( $body, 201 ) );

		$request = new WP_REST_Request( 'POST', '/searcio/v1/connection/connect' );
		$request->set_param( 'terms_privacy', true );
		$request->set_param( 'email', 'owner@example.com' );
		$this->server->dispatch( $request );

		remove_all_filters( 'pre_http_request' );
	}

	/**
	 * @return array<string,mixed>
	 */
	private function ask_about_the_claim(): array {
		return $this->server->dispatch( new WP_REST_Request( 'POST', '/searcio/v1/connection/claim' ) )->get_data();
	}

	private function login_admin(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );
	}
}
