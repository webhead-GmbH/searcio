<?php
/**
 * The switch of technical diagnostics.
 *
 * Searcio is the authority on whether a site has agreed to send them: it
 * refuses a report from one that has not. So the choice is told to Searcio
 * first, and the plugin keeps it only once Searcio has confirmed it. A choice
 * Searcio could not take is not kept, and the switch stays where it was.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Routing;

use WP_REST_Request;
use WP_REST_Response;
use Webhead\WP\SearchCloud\Capabilities\Plugin_Capabilities;
use Webhead\WP\SearchCloud\Connection\Search_Cloud_Client;
use Webhead\WP\SearchCloud\Diagnostics\Error_Log;
use Webhead\WP\SearchCloud\Diagnostics\Reporter;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Attributes\Route;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Routing\Rest_API;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.5.0
 */
final class Diagnostics_Endpoint extends Rest_API {
	public function __construct(
		private Search_Cloud_Client $client,
		private Error_Log $log,
		private Reporter $reporter
	) {}

	protected function get_rest_namespace(): string {
		return 'searcio/v1';
	}

	/**
	 * Turns technical diagnostics on or off. `{ enabled }` answers with the
	 * state Searcio holds, which is the one the plugin keeps.
	 */
	#[Route( '/diagnostics/consent', methods: 'PUT', permission_callback: 'can_manage_settings', args: [ 'enabled' => [ 'type' => 'boolean', 'required' => true ] ] )]
	public function consent( WP_REST_Request $request ): WP_REST_Response {
		if ( ! $this->client->is_configured() ) {
			return new WP_REST_Response( [ 'message' => __( 'Connect this site to Searcio first.', 'searcio' ) ], 409 );
		}

		$response = $this->client->set_diagnostics_consent( (bool) $request->get_param( 'enabled' ) );

		if ( $response->transport_error ) {
			return new WP_REST_Response( [ 'message' => __( 'Could not reach Searcio. Try again.', 'searcio' ) ], 502 );
		}

		$confirmed = $response->body()['diagnostics']['enabled'] ?? null;

		if ( ! $response->ok() || ! is_bool( $confirmed ) ) {
			return new WP_REST_Response( [ 'message' => __( 'Searcio could not save this setting. Try again.', 'searcio' ) ], 502 );
		}

		$was_enabled = $this->log->is_enabled();

		$this->log->set_enabled( $confirmed );

		if ( $confirmed && ! $was_enabled ) {
			$this->reporter->schedule_first_report();
		}

		return new WP_REST_Response( [ 'enabled' => $confirmed ] );
	}

	public function can_manage_settings(): bool {
		return current_user_can( Plugin_Capabilities::MANAGE_SETTINGS );
	}
}
