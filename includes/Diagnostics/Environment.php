<?php
/**
 * Where the plugin runs, as far as technical diagnostics name it: versions,
 * the language of the site and its memory limit.
 *
 * Every field is a version or a short code in the shape Searcio accepts, built
 * from what WordPress, PHP and the database report about themselves. Nothing
 * about the site's content, its customers or its address is read. A field that
 * cannot be told, or comes out in a shape Searcio would refuse, is left out:
 * Searcio replaces the whole environment each time, so what is left out is
 * cleared there rather than kept stale.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Diagnostics;

use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Database\Database_Manager;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.5.0
 */
final class Environment {
	/** The most Searcio accepts for a memory limit, in megabytes. */
	private const MEMORY_LIMIT = 1048576;

	public function __construct( private Database_Manager $database ) {}

	/**
	 * @return array<string,string|bool|int>
	 */
	public function collect(): array {
		// The engine (`mysql` or `mariadb`) and the version alone, as the
		// framework reads them from the server: no statement is sent.
		$server = $this->database->server();

		$environment = [
			'plugin_version' => self::version( defined( 'Webhead\WP\SearchCloud\VERSION' ) ? (string) \Webhead\WP\SearchCloud\VERSION : '' ),
			'wp_version'     => self::version( (string) get_bloginfo( 'version' ) ),
			// Not PHP_VERSION: it can carry a `~` and the name of a distribution,
			// which are not part of the shape Searcio takes.
			'php_version'    => PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION . '.' . PHP_RELEASE_VERSION,
			'wc_version'     => defined( 'WC_VERSION' ) ? self::version( (string) WC_VERSION ) : '',
			'db_engine'      => $server->engine(),
			'db_version'     => self::version( $server->version() ),
			'locale'         => self::locale( (string) get_locale() ),
			'is_multisite'   => is_multisite(),
		];

		$memory = self::memory_in_megabytes( (int) wp_convert_hr_to_bytes( WP_MEMORY_LIMIT ) );

		if ( null !== $memory ) {
			$environment['memory_limit_mb'] = $memory;
		}

		return array_filter( $environment, static fn ( mixed $value ): bool => '' !== $value );
	}

	/**
	 * A version as Searcio takes it: letters, digits and `. - + _`, up to 32.
	 * Anything else makes it no version.
	 */
	public static function version( string $version ): string {
		$version = trim( $version );

		return 1 === preg_match( '/^[0-9A-Za-z.\-+_]{1,32}$/', $version ) ? $version : '';
	}

	/**
	 * A locale such as `de_DE`, `en` or `de_CH_informal`, or nothing.
	 */
	public static function locale( string $locale ): string {
		return 1 === preg_match( '/^[A-Za-z]{2,3}([_\-][A-Za-z0-9]{2,8})*$/', $locale ) && strlen( $locale ) <= 20 ? $locale : '';
	}

	/**
	 * A limit in bytes as whole megabytes, or null for one that is unlimited or
	 * not a number Searcio takes.
	 */
	public static function memory_in_megabytes( int $bytes ): ?int {
		if ( $bytes < 0 ) {
			return null;
		}

		$megabytes = (int) round( $bytes / 1048576 );

		return $megabytes <= self::MEMORY_LIMIT ? $megabytes : null;
	}
}
