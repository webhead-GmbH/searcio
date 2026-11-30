<?php
/**
 * What sort of problem a technical diagnostics report names.
 *
 * Searcio groups the same problem across sites by its kind, its words and its
 * file, so a kind is chosen by where the plugin met the problem, not by how
 * bad it is.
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
enum Diagnostic_Kind: string {
	/** An exception or an error raised in the plugin's own code. */
	case PhpError = 'php_error';

	/** A call to Searcio that failed. */
	case ApiError = 'api_error';

	/** A sync run that ended in failure. */
	case SyncError = 'sync_error';

	/** Anything else the plugin met in its own code. */
	case Other = 'other';

	public static function from_storage( mixed $value ): self {
		return is_string( $value ) ? ( self::tryFrom( $value ) ?? self::Other ) : self::Other;
	}
}
