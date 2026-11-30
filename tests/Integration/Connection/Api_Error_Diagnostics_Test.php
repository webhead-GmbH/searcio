<?php
/**
 * Which failed calls to Searcio are noted for technical diagnostics: the ones
 * that did not get through, a server error and a request Searcio found invalid.
 * What the answer says about the account is not a defect.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Integration\Connection;

use WP_Error;
use Webhead\WP\SearchCloud\Diagnostics\Error_Log;
use Webhead\WP\SearchCloud\Enums\Sync_Status;
use Webhead\WP\SearchCloud\Tests\Integration\Integration_Test_Case;

final class Api_Error_Diagnostics_Test extends Integration_Test_Case {
	private function log(): Error_Log {
		return $this->service( 'error_log' );
	}

	/**
	 * @param array<string,mixed> $body
	 */
	private function searcio_answers( int $status, array $body = [] ): void {
		$this->fake_http( fn (): array => $this->http_ok( $body, $status ) );
	}

	/**
	 * @return array<int,array<string,mixed>>
	 */
	private function problems(): array {
		return $this->log()->pending( 50 );
	}

	public function test_a_server_error_is_noted_with_the_call_the_status_and_the_reason(): void {
		$this->connect_client();
		$this->log()->set_enabled( true );
		$this->searcio_answers( 503, [ 'reason' => 'engine_unavailable', 'message' => 'The engine is down.' ] );

		$this->service( 'search_cloud_client' )->bulk_upsert( [ [ 'id' => 'post-1' ] ] );

		$problems = $this->problems();

		$this->assertCount( 1, $problems );
		$this->assertSame( 'api_error', $problems[0]['kind'] );
		$this->assertSame( 'POST /documents answered 503: engine_unavailable', $problems[0]['message'] );
		$this->assertStringContainsString( 'includes/Connection/Search_Cloud_Client.php:', $problems[0]['location'] );
	}

	/** The call is named by its first part of the path: an id of a document says which product. */
	public function test_the_call_is_named_without_the_id_of_what_it_was_about(): void {
		$this->connect_client();
		$this->log()->set_enabled( true );
		$this->searcio_answers( 500, [ 'message' => 'Server Error' ] );

		$this->service( 'search_cloud_client' )->upsert( 'post-4711', [ 'title' => 'Steppjacke' ] );

		$this->assertSame( 'PUT /documents answered 500: Server Error', $this->problems()[0]['message'] );
	}

	public function test_a_request_searcio_found_invalid_is_noted(): void {
		$this->connect_client();
		$this->log()->set_enabled( true );
		$this->searcio_answers( 422, [ 'message' => 'The documents.0.title field is required.' ] );

		$this->service( 'search_cloud_client' )->bulk_upsert( [ [ 'id' => 'post-1' ] ] );

		$this->assertSame( 'POST /documents answered 422: The documents.0.title field is required.', $this->problems()[0]['message'] );
	}

	public function test_a_call_that_did_not_get_through_is_noted(): void {
		$this->connect_client();
		$this->log()->set_enabled( true );
		$this->fake_http( static fn (): WP_Error => new WP_Error( 'http_request_failed', 'cURL error 28: Operation timed out after 15001 milliseconds' ) );

		$this->service( 'search_cloud_client' )->health( true );

		$this->assertSame( 'GET /health did not get through: cURL error 28: Operation timed out after 15001 milliseconds', $this->problems()[0]['message'] );
	}

	/**
	 * What Searcio says about the account is for the owner to act on, and a document
	 * that is not there to delete is not a bug: none is a problem of the plugin.
	 */
	public function test_an_answer_about_the_account_or_the_request_is_not_a_defect(): void {
		$this->connect_client();
		$this->log()->set_enabled( true );

		foreach ( [ 401, 402, 403, 404, 409, 429 ] as $status ) {
			$this->searcio_answers( $status, [ 'message' => 'No.' ] );

			$this->service( 'search_cloud_client' )->delete( 'post-1' );
		}

		$this->assertSame( [], $this->problems() );
	}

	public function test_nothing_is_noted_while_diagnostics_are_off(): void {
		$this->connect_client();
		$this->searcio_answers( 500, [ 'message' => 'Server Error' ] );

		$this->service( 'search_cloud_client' )->health( true );

		$this->assertSame( [], $this->problems() );
		$this->assertFalse( get_option( Error_Log::OPTION ) );
	}

	public function test_a_call_that_succeeds_is_not_noted(): void {
		$this->connect_client();
		$this->log()->set_enabled( true );
		$this->searcio_answers( 200, [ 'site' => [ 'id' => 1 ] ] );

		$this->service( 'search_cloud_client' )->health( true );

		$this->assertSame( [], $this->problems() );
	}

	public function test_the_same_failure_met_again_is_one_line_with_a_count(): void {
		$this->connect_client();
		$this->log()->set_enabled( true );
		$this->searcio_answers( 500, [ 'message' => 'Server Error' ] );

		$this->service( 'search_cloud_client' )->delete( 'post-1' );
		$this->service( 'search_cloud_client' )->delete( 'post-2' );
		$this->service( 'search_cloud_client' )->delete( 'post-3' );

		$problems = $this->problems();

		$this->assertCount( 1, $problems );
		$this->assertSame( 3, $problems[0]['count'] );
	}

	/** The words of the plugin, not of the site: nothing in it says which run or which shop. */
	public function test_a_run_that_ended_in_failure_is_noted_in_the_plugins_own_words(): void {
		$this->connect_client();
		$this->log()->set_enabled( true );

		$run = $this->make_running_run();
		$this->sync_state()->finish( $run, Sync_Status::Failed, 'Searcio returned an error (HTTP 500) in 3 tries, for the shop "Steppjacken GmbH".' );
		$this->sync_state()->record_incremental( 0, 0, 4, 'The index did not take the batch.' );

		$problems = $this->problems();

		$this->assertSame( [ 'sync_error', 'sync_error' ], array_column( $problems, 'kind' ) );
		$this->assertSame( [ 'A full sync run ended in failure', 'An incremental sync ended in failure' ], array_column( $problems, 'message' ) );
		$this->assertStringNotContainsString( 'Steppjacken', (string) wp_json_encode( $problems ) );
	}

	public function test_a_run_that_completed_is_not_noted(): void {
		$this->connect_client();
		$this->log()->set_enabled( true );

		$this->sync_state()->finish( $this->make_running_run(), Sync_Status::Completed );
		$this->sync_state()->record_incremental( 5, 0, 1 );

		$this->assertSame( [], $this->problems() );
	}
}
