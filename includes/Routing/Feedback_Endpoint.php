<?php
/**
 * Where the Plugins screen sends the answer to "why are you deactivating".
 *
 * The write key never reaches a browser, so the answer comes here and is
 * sent on from the server. Whatever Searcio answers, this answers `200`: the
 * screen goes on to deactivate the plugin either way and shows nobody an
 * error for a question they chose to answer.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Routing;

use WP_REST_Request;
use WP_REST_Response;
use Webhead\WP\SearchCloud\Enums\Feedback_Event;
use Webhead\WP\SearchCloud\Feedback\Feedback_Sender;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Attributes\Route;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Routing\Rest_API;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.5.0
 */
final class Feedback_Endpoint extends Rest_API {
	public function __construct( private Feedback_Sender $sender ) {}

	protected function get_rest_namespace(): string {
		return 'searcio/v1';
	}

	/**
	 * The answer of a person who is deactivating the plugin: a reason from the
	 * list and, if they wrote one, a comment.
	 */
	#[Route(
		'/feedback',
		methods: 'POST',
		permission_callback: 'can_deactivate',
		args: [
			'reason'  => [ 'type' => 'string', 'required' => true ],
			'comment' => [ 'type' => 'string', 'default' => '' ],
		]
	)]
	public function store( WP_REST_Request $request ): WP_REST_Response {
		$answer = $this->sender->answer( Feedback_Event::Deactivated, $request->get_param( 'reason' ), $request->get_param( 'comment' ) );

		if ( null === $answer ) {
			return new WP_REST_Response( [ 'message' => __( 'That is not one of the reasons.', 'searcio' ) ], 400 );
		}

		return new WP_REST_Response( [ 'sent' => $this->sender->send( $answer ) ] );
	}

	/**
	 * Whoever may deactivate this plugin is the one asked why.
	 */
	public function can_deactivate(): bool {
		return current_user_can( 'deactivate_plugin', \Webhead\WP\SearchCloud\PLUGIN_BASE );
	}
}
