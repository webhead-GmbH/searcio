<?php
/**
 * The problems kept for the next technical diagnostics report: nothing while
 * the site has not chosen to send them, one line with a count for the same
 * problem, at most fifty, and nothing that gives away where the site lives.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Integration\Diagnostics;

use RuntimeException;
use Webhead\WP\SearchCloud\Diagnostics\Error_Log;
use Webhead\WP\SearchCloud\Enums\Diagnostic_Kind;
use Webhead\WP\SearchCloud\Settings\Plugin_Settings;
use Webhead\WP\SearchCloud\Tests\Integration\Integration_Test_Case;

final class Error_Log_Test extends Integration_Test_Case {
	private function log(): Error_Log {
		return $this->service( 'error_log' );
	}

	private function enable(): void {
		$this->log()->set_enabled( true );
	}

	public function test_it_is_off_until_the_site_turns_it_on(): void {
		$this->assertFalse( $this->log()->is_enabled() );
	}

	public function test_nothing_is_kept_while_it_is_off(): void {
		$this->log()->record( Diagnostic_Kind::PhpError, 'Something broke', 'searcio/includes/A.php:1' );
		$this->log()->record_throwable( new RuntimeException( 'Something broke' ) );

		$this->assertSame( [], $this->log()->pending( 10 ) );
		$this->assertFalse( get_option( Error_Log::OPTION ) );
	}

	public function test_a_problem_is_kept_with_its_kind_its_place_and_its_time(): void {
		$this->enable();
		$this->log()->record( Diagnostic_Kind::ApiError, 'POST /documents answered 422', 'searcio/includes/Connection/Search_Cloud_Client.php:120' );

		$pending = $this->log()->pending( 10 );

		$this->assertCount( 1, $pending );
		$this->assertSame( 'api_error', $pending[0]['kind'] );
		$this->assertSame( 'POST /documents answered 422', $pending[0]['message'] );
		$this->assertSame( 'searcio/includes/Connection/Search_Cloud_Client.php:120', $pending[0]['location'] );
		$this->assertSame( 1, $pending[0]['count'] );
		$this->assertMatchesRegularExpression( '/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+00:00$/', $pending[0]['occurred_at'] );
	}

	/**
	 * The same bug met a thousand times is one line and a count, not a thousand
	 * lines: Searcio groups it the same way.
	 */
	public function test_the_same_problem_is_one_line_with_a_count(): void {
		$this->enable();

		$this->log()->record( Diagnostic_Kind::PhpError, 'Undefined array key 3', 'searcio/includes/A.php:10' );
		$this->log()->record( Diagnostic_Kind::PhpError, 'Undefined array key 7', 'searcio/includes/A.php:42' );
		$this->log()->record( Diagnostic_Kind::PhpError, 'Undefined array key 9', 'searcio/includes/A.php:10' );

		$pending = $this->log()->pending( 10 );

		$this->assertCount( 1, $pending );
		$this->assertSame( 3, $pending[0]['count'] );
		$this->assertSame( 'Undefined array key 9', $pending[0]['message'] );
	}

	public function test_a_problem_met_again_moves_to_the_newest_end(): void {
		$this->enable();

		$this->log()->record( Diagnostic_Kind::Other, 'first' );
		$this->log()->record( Diagnostic_Kind::Other, 'second' );
		$this->log()->record( Diagnostic_Kind::Other, 'first' );

		$this->assertSame( [ 'second', 'first' ], array_column( $this->log()->pending( 10 ), 'message' ) );
	}

	public function test_at_most_fifty_distinct_problems_are_kept_and_the_oldest_go_first(): void {
		$this->enable();

		for ( $i = 1; $i <= 55; $i++ ) {
			// Distinct words: the numbers of a message do not tell two problems apart.
			$this->log()->record( Diagnostic_Kind::Other, str_repeat( 'x', $i ) );
		}

		$messages = array_column( $this->log()->pending( 100 ), 'message' );

		$this->assertCount( Error_Log::MOST, $messages );
		$this->assertSame( 50, Error_Log::MOST );
		$this->assertSame( str_repeat( 'x', 6 ), $messages[0] );
		$this->assertSame( str_repeat( 'x', 55 ), $messages[49] );
	}

	public function test_the_oldest_are_reported_first_and_at_most_as_many_as_asked(): void {
		$this->enable();

		foreach ( [ 'a', 'bb', 'ccc', 'dddd' ] as $message ) {
			$this->log()->record( Diagnostic_Kind::Other, $message );
		}

		$this->assertSame( [ 'a', 'bb' ], array_column( $this->log()->pending( 2 ), 'message' ) );
		$this->assertSame( [], $this->log()->pending( 0 ) );
	}

	public function test_what_was_reported_is_taken_off_and_the_rest_stays(): void {
		$this->enable();

		foreach ( [ 'a', 'bb', 'ccc' ] as $message ) {
			$this->log()->record( Diagnostic_Kind::Other, $message );
		}

		$this->log()->forget( array_column( $this->log()->pending( 2 ), 'key' ) );

		$this->assertSame( [ 'ccc' ], array_column( $this->log()->pending( 10 ), 'message' ) );

		$this->log()->forget( array_column( $this->log()->pending( 10 ), 'key' ) );

		$this->assertFalse( get_option( Error_Log::OPTION ) );
	}

	/** Off is a withdrawal: what was kept goes with it. */
	public function test_turning_it_off_empties_what_was_kept(): void {
		$this->enable();
		$this->log()->record( Diagnostic_Kind::Other, 'kept' );
		set_transient( Error_Log::WAIT, 1, 60 );

		$this->log()->set_enabled( false );

		$this->assertFalse( $this->log()->is_enabled() );
		$this->assertSame( [], $this->log()->pending( 10 ) );
		$this->assertFalse( get_transient( Error_Log::WAIT ) );
	}

	/**
	 * A site connected anew has no choice recorded at Searcio, and what was kept
	 * belongs to the site it was.
	 */
	public function test_new_keys_start_over(): void {
		$this->connect_client();
		$this->enable();
		$this->log()->record( Diagnostic_Kind::Other, 'kept' );

		$this->settings()->set( Plugin_Settings::WRITE_KEY, Plugin_Settings::encrypt_secret( 'another-write-key' ) );

		$this->assertFalse( $this->log()->is_enabled() );
		$this->assertSame( [], $this->log()->pending( 10 ) );
	}

	public function test_disconnecting_starts_over(): void {
		$this->connect_client();
		$this->enable();
		$this->log()->record( Diagnostic_Kind::Other, 'kept' );

		$this->service( 'connection_state' )->disconnect();

		$this->assertFalse( $this->log()->is_enabled() );
		$this->assertSame( [], $this->log()->pending( 10 ) );
	}

	/* --------------------------------------------------------------------- */
	/* What a message may say                                                */
	/* --------------------------------------------------------------------- */

	public function test_the_folder_of_the_plugins_and_of_the_site_are_taken_off_a_path(): void {
		$in_plugin = 'Failed opening ' . wp_normalize_path( WP_PLUGIN_DIR ) . '/searcio/includes/A.php';
		$in_site   = 'See ' . wp_normalize_path( ABSPATH ) . 'wp-includes/formatting.php';

		$this->assertSame( 'Failed opening searcio/includes/A.php', Error_Log::clean_message( $in_plugin ) );
		$this->assertSame( 'See wp-includes/formatting.php', Error_Log::clean_message( $in_site ) );
	}

	public function test_any_other_path_is_hidden(): void {
		$this->assertSame( 'Could not read [path] today', Error_Log::clean_message( 'Could not read /home/shop/private/orders/export.csv today' ) );
		$this->assertSame( 'Could not read [path]', Error_Log::clean_message( 'Could not read C:\\Users\\Anna\\Documents\\export.csv' ) );
	}

	public function test_an_address_and_a_word_with_a_slash_are_not_taken_for_a_path(): void {
		$this->assertSame( 'POST /documents answered 422', Error_Log::clean_message( 'POST /documents answered 422' ) );
		$this->assertSame( 'GET https://searcio.com/api/v1/health failed', Error_Log::clean_message( 'GET https://searcio.com/api/v1/health failed' ) );
		$this->assertSame( 'a/b', Error_Log::clean_message( 'a/b' ) );
	}

	public function test_a_message_is_one_line_without_control_characters_and_as_long_as_searcio_keeps(): void {
		$this->assertSame( 'one two three', Error_Log::clean_message( "one\n  two\t three\x00" ) );
		$this->assertSame( 500, mb_strlen( Error_Log::clean_message( str_repeat( 'ä', 900 ) ) ) );
		$this->assertSame( '', Error_Log::clean_message( " \n " ) );
	}

	public function test_a_message_that_says_nothing_is_not_kept(): void {
		$this->enable();
		$this->log()->record( Diagnostic_Kind::Other, " \n " );

		$this->assertSame( [], $this->log()->pending( 10 ) );
	}

	/* --------------------------------------------------------------------- */
	/* Where a problem was                                                   */
	/* --------------------------------------------------------------------- */

	public function test_a_file_of_the_plugin_is_named_relative_to_the_plugins_folder(): void {
		$folder = basename( rtrim( wp_normalize_path( \Webhead\WP\SearchCloud\PLUGIN_DIR ), '/' ) );

		$this->assertSame( $folder . '/includes/Plugin.php:12', Error_Log::location( \Webhead\WP\SearchCloud\PLUGIN_DIR . 'includes/Plugin.php', 12 ) );
		$this->assertSame( $folder . '/includes/Plugin.php', Error_Log::location( \Webhead\WP\SearchCloud\PLUGIN_DIR . 'includes/Plugin.php', 0 ) );
	}

	public function test_a_file_that_is_not_the_plugins_is_never_named_with_its_path(): void {
		$location = Error_Log::location( ABSPATH . 'wp-includes/version.php', 3 );

		$this->assertSame( 'version.php:3', $location );
		$this->assertStringNotContainsString( wp_normalize_path( ABSPATH ), $location );
	}

	public function test_it_knows_which_files_are_the_plugins(): void {
		$this->assertTrue( Error_Log::owns( \Webhead\WP\SearchCloud\PLUGIN_DIR . 'includes/Plugin.php' ) );
		// The runtime bundled with the plugin is its own. A file that is not on disk is read as written.
		$this->assertTrue( Error_Log::owns( \Webhead\WP\SearchCloud\PLUGIN_DIR . 'includes/Dependencies/Webhead/WP/Framework/Not_On_Disk.php' ) );
		$this->assertFalse( Error_Log::owns( ABSPATH . 'wp-includes/version.php' ) );
		$this->assertFalse( Error_Log::owns( rtrim( \Webhead\WP\SearchCloud\PLUGIN_DIR, '/' ) . '-other/includes/Plugin.php' ) );
	}

	/* --------------------------------------------------------------------- */
	/* What the plugin throws                                                */
	/* --------------------------------------------------------------------- */

	public function test_a_throwable_of_the_plugins_own_files_is_kept_as_a_php_error(): void {
		$this->enable();
		$this->log()->record_throwable( new RuntimeException( 'The index was not ready' ) );

		$pending = $this->log()->pending( 10 );

		$this->assertCount( 1, $pending );
		$this->assertSame( 'php_error', $pending[0]['kind'] );
		$this->assertSame( 'RuntimeException: The index was not ready', $pending[0]['message'] );
		$this->assertStringContainsString( 'Error_Log_Test.php:', $pending[0]['location'] );
		$this->assertStringNotContainsString( wp_normalize_path( ABSPATH ), $pending[0]['location'] );
	}

	/** The errors of other plugins and of the theme are not this plugin's to collect. */
	public function test_a_throwable_of_a_file_that_is_not_the_plugins_is_not_kept(): void {
		$this->enable();

		$error = new RuntimeException( 'Raised by somebody else' );
		( new \ReflectionProperty( \Exception::class, 'file' ) )->setValue( $error, ABSPATH . 'wp-includes/formatting.php' );

		$this->log()->record_throwable( $error );

		$this->assertSame( [], $this->log()->pending( 10 ) );
	}

	public function test_watching_returns_what_the_work_returns(): void {
		$this->enable();

		$this->assertSame( 42, $this->log()->watch( static fn (): int => 42 ) );
		$this->assertSame( [], $this->log()->pending( 10 ) );
	}

	/** The plugin behaves as it did: the throwable is noted and thrown again. */
	public function test_watching_notes_a_throwable_and_throws_it_again(): void {
		$this->enable();
		$error = new RuntimeException( 'The batch was refused' );

		try {
			$this->log()->watch( static function () use ( $error ): never {
				throw $error;
			} );

			$this->fail( 'The throwable was swallowed.' );
		} catch ( RuntimeException $caught ) {
			$this->assertSame( $error, $caught );
		}

		$this->assertSame( [ 'RuntimeException: The batch was refused' ], array_column( $this->log()->pending( 10 ), 'message' ) );
	}

	public function test_watching_throws_again_without_noting_anything_while_it_is_off(): void {
		$this->expectException( RuntimeException::class );

		try {
			$this->log()->watch( static function (): never {
				throw new RuntimeException( 'Off' );
			} );
		} finally {
			$this->assertSame( [], $this->log()->pending( 10 ) );
		}
	}
}
