<?php
/**
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Unit\Diagnostics;

use PHPUnit\Framework\TestCase;
use Webhead\WP\SearchCloud\Diagnostics\Environment;

final class Environment_Test extends TestCase {
	/**
	 * @dataProvider versions_searcio_takes
	 */
	public function test_a_version_in_the_shape_searcio_takes_is_kept( string $version ): void {
		$this->assertSame( $version, Environment::version( $version ) );
	}

	/**
	 * @return array<string,array{0:string}>
	 */
	public static function versions_searcio_takes(): array {
		return [
			'plain'       => [ '6.8.2' ],
			'a dev build' => [ '1.5.0-dev' ],
			'a plus'      => [ '8.2.20+1' ],
			'an alpha'    => [ '7.1.4-alpha-60123' ],
			'two words'   => [ '10.6.18-MariaDB' ],
		];
	}

	/**
	 * A distribution's own version string carries a tilde and spaces, which
	 * Searcio refuses: the field is left out and never sent in a shape that
	 * would fail the whole report.
	 *
	 * @dataProvider versions_searcio_refuses
	 */
	public function test_a_version_in_another_shape_is_left_out( string $version ): void {
		$this->assertSame( '', Environment::version( $version ) );
	}

	/**
	 * @return array<string,array{0:string}>
	 */
	public static function versions_searcio_refuses(): array {
		return [
			'a tilde and a distribution' => [ '8.2.20-1~deb12u1 (Debian)' ],
			'with a space'               => [ '10.6 beta' ],
			'empty'                      => [ '' ],
			'too long'                   => [ str_repeat( '1', 33 ) ],
			'a path'                     => [ '/usr/bin/php' ],
		];
	}

	public function test_the_engine_is_mariadb_when_the_server_says_so_and_mysql_otherwise(): void {
		$this->assertSame( 'mariadb', Environment::engine( '10.6.18-MariaDB-0ubuntu0.22.04.1' ) );
		$this->assertSame( 'mariadb', Environment::engine( '5.5.5-10.11.6-mariadb-log' ) );
		$this->assertSame( 'mysql', Environment::engine( '8.0.35' ) );
		$this->assertSame( 'mysql', Environment::engine( '' ) );
	}

	public function test_a_locale_is_kept_in_the_shape_searcio_takes_and_left_out_otherwise(): void {
		foreach ( [ 'de_DE', 'en', 'de_CH_informal', 'pt_PT_ao90', 'fr_FR' ] as $locale ) {
			$this->assertSame( $locale, Environment::locale( $locale ), $locale );
		}

		foreach ( [ '', 'de DE', 'germany', '1234', 'de_DE_with_a_very_long_variant_name' ] as $locale ) {
			$this->assertSame( '', Environment::locale( $locale ), $locale );
		}
	}

	public function test_the_memory_limit_is_whole_megabytes(): void {
		$this->assertSame( 256, Environment::memory_in_megabytes( 256 * 1048576 ) );
		$this->assertSame( 40, Environment::memory_in_megabytes( 40 * 1048576 + 1000 ) );
		$this->assertSame( 0, Environment::memory_in_megabytes( 0 ) );
	}

	public function test_a_memory_limit_that_is_unlimited_or_beyond_what_searcio_takes_is_left_out(): void {
		$this->assertNull( Environment::memory_in_megabytes( -1 ) );
		$this->assertNull( Environment::memory_in_megabytes( 1048577 * 1048576 ) );
	}
}
