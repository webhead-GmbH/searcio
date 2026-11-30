<?php
/**
 * Sends the technical diagnostics report, from a scheduled task.
 *
 * A report is the environment of the site and the problems kept since the
 * last one, at most twenty of them; the rest go in the next. It is sent once
 * when the site switches diagnostics on and then once a day, from WP-Cron and
 * never during a visit. Searcio decides what happens next, and the plugin
 * believes it: a refusal because the site never consented switches the choice
 * off here, a request to wait is waited out, and a failure is left to the next
 * run rather than tried again in a loop.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Diagnostics;

use Webhead\WP\SearchCloud\Connection\Search_Cloud_Client;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Jobs\Jobs_Manager;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.5.0
 */
final class Reporter {
	/** The cron hook of the daily report, and of the first one after the switch is turned on. */
	public const HOOK = 'searcio_diagnostics_report';

	/** What one report may carry; Searcio refuses more. */
	private const ERRORS_PER_REPORT = 20;

	/** The most Searcio takes for a `count`. */
	private const COUNT_LIMIT = 100000;

	/** How long a report waits when Searcio asks it to and names no time. */
	private const DEFAULT_WAIT = HOUR_IN_SECONDS;

	public function __construct(
		private Search_Cloud_Client $client,
		private Error_Log $log,
		private Environment $environment,
		private Jobs_Manager $jobs
	) {}

	/**
	 * The first report, soon after the site switched diagnostics on. Scheduled
	 * and not sent in the request that switched it on, which belongs to the
	 * person at the settings screen.
	 */
	public function schedule_first_report(): void {
		$this->jobs->schedule_single( self::HOOK, time() + 10 );
	}

	/**
	 * Sends what there is to send, when the site has chosen to and Searcio is
	 * not asking it to wait.
	 */
	public function report(): void {
		if ( ! $this->log->is_enabled() || ! $this->client->is_configured() || false !== get_transient( Error_Log::WAIT ) ) {
			return;
		}

		$entries = $this->log->pending( self::ERRORS_PER_REPORT );
		$payload = [ 'environment' => $this->environment->collect() ];

		if ( [] !== $entries ) {
			$payload['errors'] = array_map( [ self::class, 'wire' ], $entries );
		}

		$response = $this->client->send_diagnostics( $payload );

		// A field Searcio says does not match its shape is left out, and what is
		// left is sent once more. The same body is never sent again.
		if ( 422 === $response->status ) {
			$payload = self::without_invalid( $payload, $response->body()['errors'] ?? [] );

			if ( [] === $payload ) {
				$this->log->forget( array_column( $entries, 'key' ) );

				return;
			}

			$response = $this->client->send_diagnostics( $payload );

			// Still refused: what was in this report would only be refused
			// again, so it is let go.
			if ( 422 === $response->status ) {
				$this->log->forget( array_column( $entries, 'key' ) );

				return;
			}
		}

		if ( $response->ok() ) {
			$this->log->forget( array_column( $entries, 'key' ) );

			return;
		}

		// Searcio does not have this site opted in: the choice here is undone and
		// nothing more is collected.
		if ( 403 === $response->status && 'diagnostics_not_enabled' === ( $response->body()['reason'] ?? null ) ) {
			$this->log->reset();

			return;
		}

		if ( 429 === $response->status ) {
			set_transient( Error_Log::WAIT, 1, max( MINUTE_IN_SECONDS, min( DAY_IN_SECONDS, $response->retry_after() ?? self::DEFAULT_WAIT ) ) );
		}
	}

	/**
	 * The report with the fields Searcio found invalid left out. A problem
	 * whose kind or message is invalid is left out whole; one whose location,
	 * count or time is invalid keeps the rest of its fields.
	 *
	 * @param  array<string,mixed>  $payload
	 * @param  mixed                $messages  The `errors` of a `422`: field names, as `environment.locale` and `errors.0.message`, with their messages.
	 * @return array<string,mixed>  Empty when nothing is left to send.
	 */
	public static function without_invalid( array $payload, mixed $messages ): array {
		foreach ( is_array( $messages ) ? array_keys( $messages ) : [] as $field ) {
			$field = (string) $field;

			if ( 'environment' === $field || 'errors' === $field ) {
				unset( $payload[ $field ] );
			} elseif ( 1 === preg_match( '/^environment\.(\w+)$/', $field, $match ) ) {
				unset( $payload['environment'][ $match[1] ] );
			} elseif ( 1 === preg_match( '/^errors\.(\d+)\.(\w+)$/', $field, $match ) && isset( $payload['errors'][ (int) $match[1] ] ) ) {
				if ( in_array( $match[2], [ 'kind', 'message' ], true ) ) {
					unset( $payload['errors'][ (int) $match[1] ] );
				} else {
					unset( $payload['errors'][ (int) $match[1] ][ $match[2] ] );
				}
			}
		}

		if ( isset( $payload['errors'] ) ) {
			$payload['errors'] = array_values( $payload['errors'] );
		}

		return array_filter( $payload, static fn ( mixed $part ): bool => [] !== $part );
	}

	/**
	 * A problem as Searcio takes it.
	 *
	 * @param  array{key:string,kind:string,message:string,location:string,count:int,occurred_at:string}  $entry
	 * @return array<string,string|int>
	 */
	private static function wire( array $entry ): array {
		$wire = [
			'kind'        => $entry['kind'],
			'message'     => $entry['message'],
			'count'       => min( $entry['count'], self::COUNT_LIMIT ),
			'occurred_at' => $entry['occurred_at'],
		];

		if ( '' !== $entry['location'] ) {
			$wire['location'] = $entry['location'];
		}

		return $wire;
	}
}
