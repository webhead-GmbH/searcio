<?php
/**
 * Where a person's settings screen notes that a tour has been shown to them.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Routing;

use WP_REST_Request;
use WP_REST_Response;
use Webhead\WP\SearchCloud\Admin\Tours;
use Webhead\WP\SearchCloud\Capabilities\Plugin_Capabilities;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Attributes\Route;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Routing\Rest_API;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.5.0
 */
final class Tours_Endpoint extends Rest_API {
	public function __construct( private Tours $tours ) {}

	protected function get_rest_namespace(): string {
		return 'searcio/v1';
	}

	/**
	 * A person notes what they themselves were shown, and nothing about anybody
	 * else, so whoever may open the screen may call it.
	 */
	#[Route( '/tours/seen', methods: 'POST', permission_callback: 'can_view', args: [ 'tour' => [ 'type' => 'string', 'required' => true ] ] )]
	public function seen( WP_REST_Request $request ): WP_REST_Response {
		$reader = get_current_user_id();

		if ( ! $this->tours->see( $reader, trim( (string) $request->get_param( 'tour' ) ) ) ) {
			return new WP_REST_Response( [ 'message' => __( 'That is not the name of a tour.', 'searcio' ) ], 422 );
		}

		return new WP_REST_Response( [ 'seen' => $this->tours->seen_by( $reader ) ] );
	}

	public function can_view(): bool {
		return current_user_can( Plugin_Capabilities::VIEW );
	}
}
