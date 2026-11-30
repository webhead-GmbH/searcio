<?php
/**
 * The problems the plugin has met since its last report, while technical
 * diagnostics are switched on.
 *
 * Nothing is kept unless the site turned diagnostics on, and what is kept is
 * small: at most fifty distinct problems, each with how many times it came
 * up, so that the same bug met a thousand times is one line with a count. A
 * problem is only recorded when it was raised by this plugin's own files. No
 * global error handler is installed to see more: the errors of other plugins
 * and of the theme are not this plugin's to collect.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Diagnostics;

use Throwable;
use Webhead\WP\SearchCloud\Enums\Diagnostic_Kind;
use Webhead\WP\SearchCloud\Settings\Plugin_Settings;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Attributes\Action;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Settings\Settings_Manager;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.5.0
 */
final class Error_Log {
	/** The option the queue is kept in, never loaded with every page. */
	public const OPTION = 'searcio_diagnostics_queue';

	/** The transient that holds reports back after Searcio asked to wait. */
	public const WAIT = 'searcio_diagnostics_wait';

	/** The most distinct problems kept; the oldest go first. */
	public const MOST = 50;

	/** What Searcio keeps of a message after cleaning it. */
	private const MESSAGE_LIMIT = 500;

	public function __construct( private Settings_Manager $settings ) {}

	/**
	 * Whether this site chose to send diagnostics, as Searcio confirmed it.
	 */
	public function is_enabled(): bool {
		return (bool) $this->settings->get( Plugin_Settings::DIAGNOSTICS_ENABLED );
	}

	/**
	 * Keeps the choice Searcio confirmed. Off is a withdrawal: what was kept
	 * for the next report goes with it.
	 */
	public function set_enabled( bool $enabled ): void {
		$this->settings->set( Plugin_Settings::DIAGNOSTICS_ENABLED, $enabled );

		if ( ! $enabled ) {
			self::clear();
		}
	}

	/**
	 * Back to nothing: not enabled and nothing kept. A site that is connected
	 * anew has no choice recorded at Searcio, and what was kept belongs to the
	 * site it was.
	 */
	public function reset(): void {
		$this->set_enabled( false );
	}

	/**
	 * Keys of a site were saved, taken away or replaced: whichever it was, the
	 * choice was made for the keys before them. It is made again, for these.
	 */
	#[Action( 'add_option_searcio_write_key' )]
	#[Action( 'update_option_searcio_write_key' )]
	public function keys_changed(): void {
		$this->reset();
	}

	/**
	 * Empties the queue and the wait, whatever the choice is.
	 */
	public static function clear(): void {
		delete_option( self::OPTION );
		delete_transient( self::WAIT );
	}

	/**
	 * Notes one problem, or one more of a problem already noted.
	 */
	public function record( Diagnostic_Kind $kind, string $message, string $location = '' ): void {
		if ( ! $this->is_enabled() ) {
			return;
		}

		$message = self::clean_message( $message );

		if ( '' === $message ) {
			return;
		}

		$location = self::clean_message( $location );
		$key      = self::key( $kind, $message, $location );
		$queue    = $this->queue();
		$count    = 1;

		if ( isset( $queue[ $key ] ) ) {
			$count = $queue[ $key ]['count'] + 1;

			// Met again: it moves to the newest end, where the oldest are the
			// ones that make room.
			unset( $queue[ $key ] );
		}

		$queue[ $key ] = [
			'kind'        => $kind->value,
			'message'     => $message,
			'location'    => $location,
			'count'       => $count,
			'occurred_at' => gmdate( 'c' ),
		];

		if ( count( $queue ) > self::MOST ) {
			$queue = array_slice( $queue, -self::MOST, null, true );
		}

		update_option( self::OPTION, $queue, false );
	}

	/**
	 * Notes a throwable, when this plugin's own files raised it.
	 */
	public function record_throwable( Throwable $error ): void {
		if ( ! $this->is_enabled() || ! self::owns( $error->getFile() ) ) {
			return;
		}

		$this->record(
			Diagnostic_Kind::PhpError,
			get_class( $error ) . ': ' . $error->getMessage(),
			self::location( $error->getFile(), $error->getLine() )
		);
	}

	/**
	 * Runs work and notes what it throws, then throws it again: the plugin
	 * behaves as it did, and the problem is on record.
	 *
	 * @template T
	 * @param  callable(): T  $work
	 * @return T
	 */
	public function watch( callable $work ): mixed {
		try {
			return $work();
		} catch ( Throwable $error ) {
			$this->record_throwable( $error );

			throw $error;
		}
	}

	/**
	 * The problems waiting for the next report, the oldest first.
	 *
	 * @return array<int,array{key:string,kind:string,message:string,location:string,count:int,occurred_at:string}>
	 */
	public function pending( int $limit ): array {
		$pending = [];

		foreach ( array_slice( $this->queue(), 0, max( 0, $limit ), true ) as $key => $entry ) {
			$pending[] = [ 'key' => (string) $key ] + $entry;
		}

		return $pending;
	}

	/**
	 * Takes reported problems off the queue.
	 *
	 * @param array<int,string> $keys
	 */
	public function forget( array $keys ): void {
		if ( [] === $keys ) {
			return;
		}

		$queue = array_diff_key( $this->queue(), array_flip( $keys ) );

		if ( [] === $queue ) {
			delete_option( self::OPTION );

			return;
		}

		update_option( self::OPTION, $queue, false );
	}

	/**
	 * What counts as the same problem: the kind, the words once the numbers are
	 * taken out, and the file without its line, as Searcio groups them.
	 */
	public static function key( Diagnostic_Kind $kind, string $message, string $location ): string {
		$words = (string) preg_replace( '/\d+/', '#', $message );
		$file  = (string) preg_replace( '/:\d+$/', '', $location );

		return sha1( $kind->value . '|' . $words . '|' . $file );
	}

	/**
	 * A message as it may leave the site: the folder of the plugins and the
	 * site's own folder taken off every path, any other path hidden, one line,
	 * at most as long as Searcio keeps.
	 */
	public static function clean_message( string $message ): string {
		$message = (string) preg_replace( '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $message );
		$roots   = [];

		// The plugins folder first: it is inside the site's own.
		foreach ( [ WP_PLUGIN_DIR, ABSPATH ] as $root ) {
			$root    = rtrim( $root, '/\\' );
			$roots[] = wp_normalize_path( $root ) . '/';
			$roots[] = str_replace( '/', '\\', wp_normalize_path( $root ) ) . '\\';
		}

		$message = str_replace( $roots, '', $message );
		$message = (string) preg_replace( '~(?<![\w.:/\\\\-])(?:[A-Za-z]:[\\\\/]|/)(?:[\w.@-]+[\\\\/])+[\w.@-]+~', '[path]', $message );
		$message = trim( (string) preg_replace( '/\s+/u', ' ', $message ) );

		return mb_substr( $message, 0, self::MESSAGE_LIMIT );
	}

	/**
	 * A file of the plugin as `folder/file.php:line`, relative to the plugins
	 * folder and never an absolute path: a file that is not the plugin's is
	 * named by its own name alone.
	 */
	public static function location( string $file, int $line ): string {
		$file = self::resolved( $file );
		$root = self::plugin_root();

		$relative = str_starts_with( $file, $root . '/' )
			? basename( rtrim( wp_normalize_path( \Webhead\WP\SearchCloud\PLUGIN_DIR ), '/' ) ) . '/' . substr( $file, strlen( $root ) + 1 )
			: basename( $file );

		return $line > 0 ? $relative . ':' . $line : $relative;
	}

	/**
	 * Whether a file is one of this plugin's own, the bundled runtime included.
	 * Compared as the files really are on disk, so that a plugin folder reached
	 * through a link is still its own.
	 */
	public static function owns( string $file ): bool {
		return str_starts_with( self::resolved( $file ), self::plugin_root() . '/' );
	}

	private static function plugin_root(): string {
		return rtrim( self::resolved( \Webhead\WP\SearchCloud\PLUGIN_DIR ), '/' );
	}

	private static function resolved( string $path ): string {
		$real = realpath( $path );

		return wp_normalize_path( false === $real ? $path : $real );
	}

	/**
	 * @return array<string,array{kind:string,message:string,location:string,count:int,occurred_at:string}>
	 */
	private function queue(): array {
		$stored = get_option( self::OPTION, [] );
		$queue  = [];

		foreach ( is_array( $stored ) ? $stored : [] as $key => $entry ) {
			if ( ! is_string( $key ) || ! is_array( $entry ) || ! isset( $entry['kind'], $entry['message'] ) || ! is_string( $entry['message'] ) ) {
				continue;
			}

			$queue[ $key ] = [
				'kind'        => Diagnostic_Kind::from_storage( $entry['kind'] )->value,
				'message'     => $entry['message'],
				'location'    => is_string( $entry['location'] ?? null ) ? $entry['location'] : '',
				'count'       => max( 1, (int) ( $entry['count'] ?? 1 ) ),
				'occurred_at' => is_string( $entry['occurred_at'] ?? null ) ? $entry['occurred_at'] : gmdate( 'c' ),
			];
		}

		return $queue;
	}
}
