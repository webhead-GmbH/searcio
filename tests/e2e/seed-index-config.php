<?php
/**
 * Forget what the site has chosen to index, so it is as a site that has chosen
 * nothing: the storefront then offers every type the site has. Run through
 * WP-CLI:
 *
 *   wp eval-file .../tests/e2e/seed-index-config.php
 *
 * A spec that saves a mapping, or lets the starter switch on posts and
 * products, calls this when it is done: the site is shared with every other
 * spec, and a stored mapping is a different site.
 *
 * `wp eval-file` runs this through eval(), so it must not declare strict_types.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

delete_option( 'searcio_index_config' );

echo 'OK';
