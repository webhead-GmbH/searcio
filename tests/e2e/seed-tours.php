<?php
/**
 * Forget which guided tours of the settings screen anybody has been shown, so a
 * spec sees a tour start by itself. Run through WP-CLI:
 *
 *   wp eval-file .../tests/e2e/seed-tours.php
 *
 * `wp eval-file` runs this through eval(), so it must not declare strict_types.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

\Webhead\WP\SearchCloud\Admin\Tours::forget_everyone();

echo 'OK';
