<?php
/**
 * Notes what this plugin's REST handlers throw, while diagnostics are on.
 *
 * WordPress asks `rest_dispatch_request` for an answer before it calls a
 * route's handler, and calls the handler itself when it gets none. For the
 * plugin's own routes, and only while the site has diagnostics switched on,
 * the handler is called here instead, inside a `try` that notes a throwable
 * raised by the plugin's files and throws it again. The answer, the
 * permission check that came before it and the behaviour on an error are
 * WordPress's, as they were. With diagnostics off this returns at once and
 * WordPress calls the handler.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Diagnostics;

use WP_REST_Request;
use WP_REST_Response;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Attributes\Filter;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.5.0
 */
final class Rest_Observer {
	/** The routes of this plugin, and no others. */
	private const NAMESPACE_PREFIX = '/searcio/v1/';

	public function __construct( private Error_Log $log ) {}

	/**
	 * @param mixed $result  An answer an earlier filter gave, or null.
	 * @param mixed $request The request.
	 * @param mixed $route   The matched route, unused.
	 * @param mixed $handler The matched handler: its `callback` is what runs.
	 */
	#[Filter( 'rest_dispatch_request', accepted_args: 4 )]
	public function watch( mixed $result, mixed $request, mixed $route = '', mixed $handler = [] ): mixed {
		if (
			null !== $result
			|| ! $request instanceof WP_REST_Request
			|| ! str_starts_with( $request->get_route(), self::NAMESPACE_PREFIX )
			|| ! is_array( $handler )
			|| ! is_callable( $handler['callback'] ?? null )
			|| ! $this->log->is_enabled()
		) {
			return $result;
		}

		$callback = $handler['callback'];
		$response = $this->log->watch( static fn (): mixed => $callback( $request ) );

		// WordPress turns a handler's null into an empty response; so does this,
		// since an answer of null would have it call the handler a second time.
		return $response ?? new WP_REST_Response( null );
	}
}
