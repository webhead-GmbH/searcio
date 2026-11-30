<?php
/**
 * What the person was doing when the plugin asked why.
 *
 * `deactivated` is the plugin switched off in WordPress. `disconnected` is the
 * Disconnect button on the Connection tab, which deletes the site and its
 * index at Searcio.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Enums;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.5.0
 */
enum Feedback_Event: string {
	case Deactivated  = 'deactivated';
	case Disconnected = 'disconnected';
}
