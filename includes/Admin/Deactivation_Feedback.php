<?php
/**
 * The question on the Plugins screen: why are you deactivating Searcio.
 *
 * A dialog that opens when somebody presses the plugin's own Deactivate link,
 * with a list of reasons and room for a comment. It sends the answer only if
 * they press Send, and "Skip and deactivate" sends nothing at all. It is not
 * shown for a deactivation WordPress or somebody else does without a click on
 * that link: a bulk action, WP-CLI, a fatal error, a theme switch. It is not
 * shown on a site that is not connected, which has nobody at Searcio to tell,
 * nor in the network admin, where a network-wide switch-off belongs to no
 * single site.
 *
 * The script and its stylesheet are loaded on that one screen and nowhere else.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Admin;

use Webhead\WP\SearchCloud\Connection\Search_Cloud_Client;
use Webhead\WP\SearchCloud\Enums\Feedback_Reason;
use Webhead\WP\SearchCloud\Routing\Connection_Endpoint;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Assets\Asset_Registry;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Attributes\Action;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.5.0
 */
final class Deactivation_Feedback {
	/** The asset entry of the dialog. */
	public const ENTRY = 'bundle.deactivation';

	/** The name of the object the script reads its data from. */
	public const OBJECT_NAME = 'searcioDeactivation';

	public function __construct(
		private Asset_Registry $assets,
		private Search_Cloud_Client $client
	) {}

	/**
	 * Loads the dialog where it is wanted: the Plugins screen of a site, for
	 * somebody who may deactivate this plugin, when the site is connected. The
	 * network admin's Plugins screen has the same file name and is left out:
	 * a switch-off for every site of a network belongs to none of them.
	 */
	#[Action( 'admin_enqueue_scripts' )]
	public function enqueue( string $hook ): void {
		if (
			'plugins.php' !== $hook
			|| is_network_admin()
			|| ! $this->client->is_configured()
			|| ! current_user_can( 'deactivate_plugin', \Webhead\WP\SearchCloud\PLUGIN_BASE )
		) {
			return;
		}

		$this->assets->enqueue( self::ENTRY );
	}

	/**
	 * What the dialog needs: the row it belongs to, where to send the answer,
	 * the reasons and where help is.
	 *
	 * @return array{plugin:string,path:string,reasons:array<int,array{value:string,label:string,support:bool}>,supportUrl:string}
	 */
	public function to_array(): array {
		// The health answer the site already kept: this screen never waits for
		// Searcio. Without one, the dashboard's sign-in leads an owner to support.
		$kept = $this->client->kept_health();

		return [
			'plugin'     => \Webhead\WP\SearchCloud\PLUGIN_BASE,
			'path'       => '/searcio/v1/feedback',
			'reasons'    => Feedback_Reason::options(),
			'supportUrl' => Connection_Endpoint::support_url( $kept?->body()['account']['support_url'] ?? null ),
		];
	}
}
