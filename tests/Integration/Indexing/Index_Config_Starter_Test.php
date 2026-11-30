<?php
/**
 * What a site that has just been connected starts with: posts, and products
 * where WooCommerce can be indexed, switched on for a site that has chosen
 * nothing yet.
 *
 * "Nothing stored" is the test and not "nothing enabled": somebody who switched
 * every type off has made a choice, and connecting again must not undo it.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Integration\Indexing;

use Webhead\WP\SearchCloud\Indexing\Index_Config;
use Webhead\WP\SearchCloud\Tests\Integration\Integration_Test_Case;

final class Index_Config_Starter_Test extends Integration_Test_Case {
	private function config(): Index_Config {
		return $this->service( 'index_config' );
	}

	/** Whether this environment can index products: WooCommerce is loaded and new enough. */
	private function has_products(): bool {
		$woo = $this->service( 'woo' );

		return $woo->is_active() && $woo->meets_minimum() && post_type_exists( 'product' );
	}

	/** @return array<int,string> */
	private function expected_types(): array {
		return $this->has_products() ? [ 'post', 'product' ] : [ 'post' ];
	}

	public function test_the_starter_is_posts_and_products_where_woocommerce_can_be_indexed(): void {
		$this->assertSame( $this->expected_types(), $this->config()->starter_types() );
	}

	public function test_the_starter_is_named_as_the_indexing_tab_names_its_types(): void {
		$this->assertSame( $this->has_products() ? [ 'Posts', 'Products' ] : [ 'Posts' ], $this->config()->starter_labels() );
	}

	public function test_a_site_that_has_chosen_nothing_is_given_the_starter(): void {
		$this->assertSame( [], $this->config()->indexable_post_types() );

		$this->assertTrue( $this->config()->apply_starter() );

		$this->assertSame( $this->expected_types(), $this->config()->indexable_post_types() );
	}

	/** Each type is the Indexing tab's own default, switched on. */
	public function test_each_type_carries_the_defaults_of_the_indexing_tab(): void {
		$this->config()->apply_starter();

		$post = $this->config()->block_for( 'post' );

		$this->assertTrue( $post['enabled'] );
		$this->assertSame( 'property:title', $post['title_source'] );
		$this->assertSame( 'property:content', $post['content_source'] );
		$this->assertSame( 'property:permalink', $post['url_source'] );
		$this->assertTrue( $post['include_excerpt'] );
		$this->assertFalse( $post['include_private'], 'Private and password-protected posts stay out until somebody asks.' );

		if ( $this->has_products() ) {
			$product = $this->config()->block_for( 'product' );

			$this->assertTrue( $product['enabled'] );
			// What saving `enabled` alone would have stored: every toggle off.
			$this->assertTrue( $product['woo']['price'] );
			$this->assertTrue( $product['woo']['sku'] );
			$this->assertTrue( $product['woo']['stock_status'] );
			$this->assertTrue( $product['woo']['categories'] );
			$this->assertTrue( $product['woo']['only_visible'] );
		}
	}

	public function test_the_mapping_is_a_change_the_sync_engine_sees(): void {
		$before = $this->config()->config_version();

		$this->config()->apply_starter();

		$this->assertGreaterThan( $before, $this->config()->config_version() );
	}

	/** Starting it is the next step, and the admin's. */
	public function test_no_sync_is_started(): void {
		$this->connect_client();

		$this->config()->apply_starter();

		$this->assertNull( $this->sync_state()->active() );
	}

	public function test_it_does_nothing_the_second_time(): void {
		$this->assertTrue( $this->config()->apply_starter() );

		$version = $this->config()->config_version();

		$this->assertFalse( $this->config()->apply_starter() );
		$this->assertSame( $version, $this->config()->config_version() );
	}

	public function test_a_site_that_has_chosen_something_is_left_alone(): void {
		$this->config()->save( [ 'page' => array_merge( $this->config()->defaults_for( 'page' ), [ 'enabled' => true ] ) ] );

		$this->assertFalse( $this->config()->apply_starter() );

		$this->assertSame( [ 'page' ], $this->config()->indexable_post_types() );
	}

	/** Nothing enabled is a choice, not an empty site: connecting again must not undo it. */
	public function test_a_site_that_switched_every_type_off_is_left_alone(): void {
		$this->config()->save( [ 'post' => $this->config()->defaults_for( 'post' ) ] );

		$this->assertFalse( $this->config()->apply_starter() );

		$this->assertSame( [], $this->config()->indexable_post_types() );
	}

	/** The button that switches the starter on would change nothing for a site that has chosen, so it has nothing to name. */
	public function test_a_site_that_has_chosen_is_offered_no_starter(): void {
		$this->assertFalse( $this->config()->has_chosen() );
		$this->assertNotSame( [], $this->config()->starter_labels() );

		$this->config()->save( [ 'post' => $this->config()->defaults_for( 'post' ) ] );

		$this->assertTrue( $this->config()->has_chosen() );
		$this->assertSame( [], $this->config()->starter_labels() );
	}

	public function test_the_summary_counts_the_published_items_of_each_type_switched_on(): void {
		self::factory()->post->create_many( 3, [ 'post_status' => 'publish' ] );
		self::factory()->post->create( [ 'post_status' => 'draft' ] );

		$this->config()->apply_starter();

		$by_slug = array_column( $this->config()->summary(), null, 'slug' );

		$this->assertSame( 'Posts', $by_slug['post']['label'] );
		$this->assertSame( (int) wp_count_posts( 'post' )->publish, $by_slug['post']['count'] );
		$this->assertGreaterThanOrEqual( 3, $by_slug['post']['count'] );
		$this->assertSame( $this->expected_types(), array_keys( $by_slug ) );
	}

	public function test_the_summary_of_a_site_with_nothing_switched_on_is_empty(): void {
		$this->assertSame( [], $this->config()->summary() );
	}
}
