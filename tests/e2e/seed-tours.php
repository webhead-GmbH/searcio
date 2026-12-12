<?php
/**
 * The guided tours of the settings screen, as the framework keeps them: whether
 * the site is walked around unasked, and who has been shown which tour. Run
 * through WP-CLI:
 *
 *   wp eval-file .../tests/e2e/seed-tours.php offer
 *   wp eval-file .../tests/e2e/seed-tours.php withdraw
 *
 * `offer` makes the site one that started using the plugin with tours, so a
 * tour starts by itself; `withdraw` makes it one that ran the plugin before,
 * where a tour starts only when it is asked for, under Help or with `tour=1`.
 * Both forget who has been shown which tour.
 *
 * `wp eval-file` runs this through eval(), so it must not declare strict_types.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

$tours = \Webhead\WP\SearchCloud\Plugin::instance()->get_container()->get( 'guided_tours' );

delete_metadata( 'user', 0, $tours->meta_key(), '', true );

if ( 'offer' === ( $args[0] ?? '' ) ) {
	update_option( $tours->option_key(), time(), false );
} else {
	$tours->forget();
}

echo 'OK';
