<?php
/**
 * Plugin.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud;

// Ahead of the imports: the list is long enough that a guard after it falls
// outside the first 50 lines, which is all Plugin Check reads for one.
defined( 'ABSPATH' ) || exit;

use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Foundation\Plugin as Base_Plugin;
use Webhead\WP\SearchCloud\Dependencies\League\Container\Container;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Admin\Admin_Notice_Manager;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Admin\Page_Registry;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Blocks\Blocks_Manager;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Capabilities\Capability_Manager;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Database\Database_Manager;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Elementor\Elementor_Manager;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Health\Diagnostics_Manager;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Health\Site_Health_Manager;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Hooks\Hooks_Manager;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Jobs\Jobs_Manager;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Jobs\Job_Definition;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Lifecycle\Uninstall_Manager;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Lifecycle\Upgrade_Runner;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Settings\Settings_Manager;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Cache\Cache_Manager;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Assets\Asset_Registry;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Shortcodes\Shortcode_Manager;
use Webhead\WP\SearchCloud\Capabilities\Plugin_Capabilities;
use Webhead\WP\SearchCloud\Lifecycle\Upgrade_Steps\Delete_Legacy_Site_Id_Option;
use Webhead\WP\SearchCloud\Lifecycle\Upgrade_Steps\Delete_Legacy_Sync_Options;
use Webhead\WP\SearchCloud\Lifecycle\Upgrade_Steps\Resync_Capabilities;
use Webhead\WP\SearchCloud\Lifecycle\Upgrade_Steps\Unindex_Password_Protected_Posts;
use Webhead\WP\SearchCloud\Lifecycle\Upgrade_Steps\Unindex_Shop_Pages;
use Webhead\WP\SearchCloud\Lifecycle\Upgrade_Steps\Delete_Legacy_Tours_Seen;
use Webhead\WP\SearchCloud\Jobs\Scheduled_Sync_Job;
use Webhead\WP\SearchCloud\Jobs\Sync_Tick_Job;
use Webhead\WP\SearchCloud\Jobs\Change_Drain_Job;
use Webhead\WP\SearchCloud\Jobs\Diagnostics_Report_Job;
use Webhead\WP\SearchCloud\Admin\Deactivation_Feedback;
use Webhead\WP\SearchCloud\Admin\Settings_Page;
use Webhead\WP\SearchCloud\Admin\Setup_Prompt;
use Webhead\WP\SearchCloud\Admin\Menu_Item;
use Webhead\WP\SearchCloud\Settings\Plugin_Settings;
use Webhead\WP\SearchCloud\Database\Tables\Sync_Runs_Table;
use Webhead\WP\SearchCloud\Database\Tables\Change_Queue_Table;
use Webhead\WP\SearchCloud\Routing\Connection_Endpoint;
use Webhead\WP\SearchCloud\Routing\Diagnostics_Endpoint;
use Webhead\WP\SearchCloud\Routing\Feedback_Endpoint;
use Webhead\WP\SearchCloud\Routing\Verify_Endpoint;
use Webhead\WP\SearchCloud\Routing\Indexing_Endpoint;
use Webhead\WP\SearchCloud\Routing\Sync_Endpoint;
use Webhead\WP\SearchCloud\Routing\Settings_Endpoint;
use Webhead\WP\SearchCloud\Routing\Cache_Endpoint;
use Webhead\WP\SearchCloud\Routing\Quizzes_Endpoint;
use Webhead\WP\SearchCloud\Routing\Search_Config_Endpoint;
use Webhead\WP\SearchCloud\Routing\Placement_Endpoint;
use Webhead\WP\SearchCloud\Connection\Search_Cloud_Client;
use Webhead\WP\SearchCloud\Connection\Connection_State;
use Webhead\WP\SearchCloud\Diagnostics\Environment;
use Webhead\WP\SearchCloud\Diagnostics\Error_Log;
use Webhead\WP\SearchCloud\Diagnostics\Reporter;
use Webhead\WP\SearchCloud\Diagnostics\Rest_Observer;
use Webhead\WP\SearchCloud\Feedback\Feedback_Sender;
use Webhead\WP\SearchCloud\Indexing\Swatch_Reader;
use Webhead\WP\SearchCloud\Indexing\Woo;
use Webhead\WP\SearchCloud\Indexing\Field_Source_Resolver;
use Webhead\WP\SearchCloud\Indexing\Index_Config;
use Webhead\WP\SearchCloud\Indexing\Document_Builder;
use Webhead\WP\SearchCloud\Indexing\Facet_Config;
use Webhead\WP\SearchCloud\Indexing\Language_Config;
use Webhead\WP\SearchCloud\Compatibility\Woo_Compatibility;
use Webhead\WP\SearchCloud\Compatibility\Multilingual_Support;
use Webhead\WP\SearchCloud\Sync\Sync_Keys;
use Webhead\WP\SearchCloud\Sync\Sync_State;
use Webhead\WP\SearchCloud\Sync\Sync_Service;
use Webhead\WP\SearchCloud\Sync\Dirty_Tracker;
use Webhead\WP\SearchCloud\Sync\Failed_Deletes;
use Webhead\WP\SearchCloud\Sync\Field_Label_Sync;
use Webhead\WP\SearchCloud\Sync\Change_Listener;
use Webhead\WP\SearchCloud\Sync\Shop_Settings_Listener;
use Webhead\WP\SearchCloud\Sync\Incremental_Service;
use Webhead\WP\SearchCloud\WP_CLI\Sync_Command;
use Webhead\WP\SearchCloud\WP_CLI\Command_Registrar;
use Webhead\WP\SearchCloud\Frontend\Resource_Hints;
use Webhead\WP\SearchCloud\Frontend\Frontend_Config;
use Webhead\WP\SearchCloud\Frontend\Placement_Config;
use Webhead\WP\SearchCloud\Frontend\Placement_Preview;
use Webhead\WP\SearchCloud\Frontend\Search_Surface;
use Webhead\WP\SearchCloud\Frontend\Site_Placement;
use Webhead\WP\SearchCloud\Shortcodes\Products_Shortcode;
use Webhead\WP\SearchCloud\Shortcodes\Search_Shortcode;
use Webhead\WP\SearchCloud\Widgets\Classic_Products_Widget;
use Webhead\WP\SearchCloud\Widgets\Classic_Search_Widget;
use Webhead\WP\SearchCloud\Widgets\Widget_Registrar;
use Webhead\WP\SearchCloud\Elementor\Widgets\Products_Widget;
use Webhead\WP\SearchCloud\Elementor\Widgets\Search_Widget;
use Webhead\WP\SearchCloud\Health\Health_Tests;
use Webhead\WP\SearchCloud\Health\Runtime_Diagnostics;

/**
 * @since 1.0.0
 */
final class Plugin extends Base_Plugin {
	protected function register_capabilities( Capability_Manager $capability_manager, Container $container ): void {
		$capability_manager->register_provider( Plugin_Capabilities::class );
	}

	protected function register_settings( Settings_Manager $settings_manager, Container $container ): void {
		$settings_manager->register_provider( Plugin_Settings::class );
	}

	/**
	 * `Capability_Manager::sync()` only adds capabilities, never removes stale
	 * ones, so replaying it here is safe. Resyncs the {@see Plugin_Capabilities::VIEW}
	 * / {@see Plugin_Capabilities::RUN_SYNC} split onto sites that activated
	 * before that split existed.
	 */
	protected function register_upgrade_steps( Upgrade_Runner $upgrade_runner, Container $container ): void {
		$upgrade_runner->register( new Resync_Capabilities( $container->get( 'capability_manager' ) ) );
		$upgrade_runner->register( new Delete_Legacy_Site_Id_Option() );
		$upgrade_runner->register( new Delete_Legacy_Sync_Options() );
		$upgrade_runner->register( new Unindex_Password_Protected_Posts( $container->get( 'change_listener' ) ) );
		$upgrade_runner->register( new Unindex_Shop_Pages( $container->get( 'change_listener' ) ) );
		$upgrade_runner->register( new Delete_Legacy_Tours_Seen( $container->get( Database_Manager::class ) ) );
	}

	protected function register_jobs( Jobs_Manager $jobs_manager, Container $container ): void {
		$jobs_manager->register_provider( $container->get( 'scheduled_sync_job' ) );
		$jobs_manager->register_provider( $container->get( 'diagnostics_report_job' ) );

		// One-off, self-rescheduling job: sync service drives the cadence via
		// Jobs_Manager::schedule_single(), framework owns the lock.
		$jobs_manager->register(
			Job_Definition::one_off(
				hook: Sync_Keys::HOOK_TICK,
				callback: $container->get( 'sync_tick_job' ),
				use_lock: true,
				lock_ttl: 600
			)
		);

		// Same one-off, lock-aware pattern as the full-sync tick.
		$jobs_manager->register(
			Job_Definition::one_off(
				hook: Sync_Keys::HOOK_DRAIN,
				callback: $container->get( 'change_drain_job' ),
				use_lock: true,
				lock_ttl: 300
			)
		);
	}

	protected function register_service_providers( Container $container ): void {
		$container->add(
			'settings_page',
			static function () use ( $container ): Settings_Page {
				return new Settings_Page(
					$container->get( 'search_cloud_client' ),
					$container->get( 'connection_state' ),
					$container->get( 'index_config' ),
					$container->get( 'error_log' )
				);
			}
		);
		$container->add(
			'settings_endpoint',
			static function () use ( $container ): Settings_Endpoint {
				return new Settings_Endpoint( $container->get( Settings_Manager::class ) );
			}
		);
		$container->add(
			'search_cloud_client',
			static function () use ( $container ): Search_Cloud_Client {
				return new Search_Cloud_Client(
					$container->get( Settings_Manager::class ),
					$container->get( Cache_Manager::class ),
					$container->get( 'error_log' )
				);
			}
		);
		$container->add(
			'connection_state',
			static function () use ( $container ): Connection_State {
				return new Connection_State( $container->get( Settings_Manager::class ) );
			}
		);
		$container->add( 'woo', Woo::class );
		$container->add( 'swatch_reader', Swatch_Reader::class );
		$container->add(
			'connection_endpoint',
			static function () use ( $container ): Connection_Endpoint {
				return new Connection_Endpoint(
					$container->get( 'search_cloud_client' ),
					$container->get( 'connection_state' ),
					$container->get( 'woo' ),
					$container->get( 'feedback_sender' )
				);
			}
		);
		$container->add(
			'setup_prompt',
			static function () use ( $container ): Setup_Prompt {
				return new Setup_Prompt( $container->get( 'search_cloud_client' ) );
			}
		);
		$container->add(
			'verify_endpoint',
			static function () use ( $container ): Verify_Endpoint {
				return new Verify_Endpoint(
					$container->get( 'search_cloud_client' ),
					$container->get( 'connection_state' )
				);
			}
		);
		// Shared: the one place the choice of technical diagnostics and the problems
		// kept for the next report are read and written.
		$container->addShared(
			'error_log',
			static function () use ( $container ): Error_Log {
				return new Error_Log( $container->get( Settings_Manager::class ) );
			}
		);
		$container->add(
			'environment',
			static function () use ( $container ): Environment {
				return new Environment( $container->get( Database_Manager::class ) );
			}
		);
		$container->add(
			'reporter',
			static function () use ( $container ): Reporter {
				return new Reporter(
					$container->get( 'search_cloud_client' ),
					$container->get( 'error_log' ),
					$container->get( 'environment' ),
					$container->get( Jobs_Manager::class )
				);
			}
		);
		$container->add(
			'diagnostics_report_job',
			static function () use ( $container ): Diagnostics_Report_Job {
				return new Diagnostics_Report_Job( $container->get( 'reporter' ) );
			}
		);
		$container->add(
			'diagnostics_endpoint',
			static function () use ( $container ): Diagnostics_Endpoint {
				return new Diagnostics_Endpoint(
					$container->get( 'search_cloud_client' ),
					$container->get( 'error_log' ),
					$container->get( 'reporter' )
				);
			}
		);
		$container->add(
			'rest_observer',
			static function () use ( $container ): Rest_Observer {
				return new Rest_Observer( $container->get( 'error_log' ) );
			}
		);
		$container->add(
			'feedback_sender',
			static function () use ( $container ): Feedback_Sender {
				return new Feedback_Sender( $container->get( 'search_cloud_client' ) );
			}
		);
		$container->add(
			'feedback_endpoint',
			static function () use ( $container ): Feedback_Endpoint {
				return new Feedback_Endpoint( $container->get( 'feedback_sender' ) );
			}
		);
		$container->add(
			'deactivation_feedback',
			static function () use ( $container ): Deactivation_Feedback {
				return new Deactivation_Feedback( $container->get( Asset_Registry::class ), $container->get( 'search_cloud_client' ) );
			}
		);
		$container->add( 'field_source_resolver', Field_Source_Resolver::class );
		$container->add(
			'multilingual_support',
			static function () use ( $container ): Multilingual_Support {
				return new Multilingual_Support( $container->get( 'compatibility_manager' ) );
			}
		);
		$container->add(
			'language_config',
			static function () use ( $container ): Language_Config {
				return new Language_Config( $container->get( Settings_Manager::class ) );
			}
		);
		$container->add(
			'index_config',
			static function () use ( $container ): Index_Config {
				return new Index_Config(
					$container->get( Settings_Manager::class ),
					$container->get( 'woo' ),
					$container->get( 'multilingual_support' )
				);
			}
		);
		$container->add(
			'facet_config',
			static function () use ( $container ): Facet_Config {
				return new Facet_Config(
					$container->get( Settings_Manager::class ),
					$container->get( 'index_config' ),
					$container->get( 'swatch_reader' )
				);
			}
		);
		$container->add(
			'document_builder',
			static function () use ( $container ): Document_Builder {
				return new Document_Builder(
					$container->get( 'index_config' ),
					$container->get( 'field_source_resolver' ),
					$container->get( 'woo' ),
					$container->get( 'multilingual_support' ),
					$container->get( 'language_config' )
				);
			}
		);
		$container->add(
			'indexing_endpoint',
			static function () use ( $container ): Indexing_Endpoint {
				return new Indexing_Endpoint( $container->get( 'index_config' ), $container->get( 'sync_service' ), $container->get( 'field_label_sync' ) );
			}
		);
		$container->add(
			'woo_compatibility',
			static function () use ( $container ): Woo_Compatibility {
				return new Woo_Compatibility( $container->get( 'woo' ) );
			}
		);
		// Shared: a table is registered with the Database_Manager once, and
		// every service that is handed one has to be handed that same object.
		$container->addShared( 'sync_runs_table', Sync_Runs_Table::class );
		$container->addShared( 'change_queue_table', Change_Queue_Table::class );
		$container->add(
			'field_label_sync',
			static function () use ( $container ): Field_Label_Sync {
				return new Field_Label_Sync( $container->get( 'search_cloud_client' ), $container->get( 'index_config' ) );
			}
		);
		$container->add( 'dirty_tracker', Dirty_Tracker::class );
		$container->add( 'failed_deletes', Failed_Deletes::class );
		$container->add(
			'sync_state',
			static function () use ( $container ): Sync_State {
				return new Sync_State( $container->get( 'sync_runs_table' ), $container->get( 'error_log' ) );
			}
		);
		$container->add(
			'sync_service',
			static function () use ( $container ): Sync_Service {
				return new Sync_Service(
					$container->get( 'index_config' ),
					$container->get( 'document_builder' ),
					$container->get( 'search_cloud_client' ),
					$container->get( 'sync_state' ),
					$container->get( 'dirty_tracker' ),
					$container->get( 'failed_deletes' ),
					$container->get( Jobs_Manager::class ),
					$container->get( Settings_Manager::class )
				);
			}
		);
		$container->add(
			'incremental_service',
			static function () use ( $container ): Incremental_Service {
				return new Incremental_Service(
					$container->get( 'index_config' ),
					$container->get( 'document_builder' ),
					$container->get( 'search_cloud_client' ),
					$container->get( 'dirty_tracker' ),
					$container->get( 'failed_deletes' ),
					$container->get( 'change_queue_table' ),
					$container->get( 'sync_state' ),
					$container->get( Jobs_Manager::class )
				);
			}
		);
		$container->add(
			'change_listener',
			static function () use ( $container ): Change_Listener {
				return new Change_Listener(
					$container->get( 'index_config' ),
					$container->get( 'document_builder' ),
					$container->get( 'dirty_tracker' ),
					$container->get( 'change_queue_table' ),
					$container->get( Jobs_Manager::class )
				);
			}
		);
		$container->add(
			'shop_settings_listener',
			static function () use ( $container ): Shop_Settings_Listener {
				return new Shop_Settings_Listener( $container->get( 'index_config' ), $container->get( 'sync_service' ) );
			}
		);
		$container->add(
			'change_drain_job',
			static function () use ( $container ): Change_Drain_Job {
				return new Change_Drain_Job( $container->get( 'incremental_service' ), $container->get( 'error_log' ) );
			}
		);
		$container->add(
			'scheduled_sync_job',
			static function () use ( $container ): Scheduled_Sync_Job {
				return new Scheduled_Sync_Job(
					$container->get( 'sync_service' ),
					$container->get( 'search_cloud_client' ),
					$container->get( 'connection_state' ),
					$container->get( 'woo' ),
					$container->get( 'field_label_sync' ),
					$container->get( 'error_log' )
				);
			}
		);
		$container->add(
			'sync_tick_job',
			static function () use ( $container ): Sync_Tick_Job {
				return new Sync_Tick_Job( $container->get( 'sync_service' ), $container->get( 'error_log' ) );
			}
		);
		$container->add(
			'sync_endpoint',
			static function () use ( $container ): Sync_Endpoint {
				return new Sync_Endpoint( $container->get( 'sync_service' ), $container->get( 'sync_state' ) );
			}
		);
		$container->add(
			'cache_endpoint',
			static function () use ( $container ): Cache_Endpoint {
				return new Cache_Endpoint( $container->get( Cache_Manager::class ) );
			}
		);
		$container->add(
			'search_config_endpoint',
			static function () use ( $container ): Search_Config_Endpoint {
				return new Search_Config_Endpoint(
					$container->get( 'search_cloud_client' ),
					$container->get( 'language_config' ),
					$container->get( 'facet_config' ),
					$container->get( 'woo' ),
					$container->get( 'sync_service' ),
					$container->get( 'field_label_sync' )
				);
			}
		);
		$container->add(
			'quizzes_endpoint',
			static function () use ( $container ): Quizzes_Endpoint {
				return new Quizzes_Endpoint( $container->get( 'search_cloud_client' ), $container->get( 'index_config' ) );
			}
		);
		$container->add(
			'sync_command',
			static function () use ( $container ): Sync_Command {
				return new Sync_Command( $container->get( 'sync_service' ), $container->get( 'sync_state' ) );
			}
		);
		$container->add(
			'command_registrar',
			static function () use ( $container ): Command_Registrar {
				return new Command_Registrar( $container->get( 'sync_command' ) );
			}
		);
		// Shared: the settings are read once a request, and two placements
		// that look the same share one style.
		$container->addShared(
			'placement_config',
			static function () use ( $container ): Placement_Config {
				return new Placement_Config(
					$container->get( Settings_Manager::class ),
					$container->get( 'compatibility_manager' ),
					$container->get( 'index_config' ),
					$container->get( 'facet_config' )
				);
			}
		);
		$container->addShared(
			'search_surface',
			static function () use ( $container ): Search_Surface {
				return new Search_Surface( $container->get( Asset_Registry::class ) );
			}
		);
		$container->add(
			'frontend_config',
			static function () use ( $container ): Frontend_Config {
				return new Frontend_Config(
					$container->get( Settings_Manager::class ),
					$container->get( 'index_config' ),
					$container->get( 'language' ),
					$container->get( 'language_config' ),
					$container->get( 'facet_config' ),
					$container->get( 'multilingual_support' ),
					$container->get( 'placement_config' )
				);
			}
		);
		$container->add(
			'placement_endpoint',
			static function () use ( $container ): Placement_Endpoint {
				return new Placement_Endpoint( $container->get( 'placement_config' ) );
			}
		);
		$container->add(
			'site_placement',
			static function () use ( $container ): Site_Placement {
				return new Site_Placement(
					$container->get( 'placement_config' ),
					$container->get( 'search_surface' ),
					$container->get( Asset_Registry::class )
				);
			}
		);
		$container->add(
			'placement_preview',
			static function () use ( $container ): Placement_Preview {
				return new Placement_Preview( $container->get( 'placement_config' ), $container->get( 'search_surface' ) );
			}
		);
		$container->add(
			'search_shortcode',
			static function () use ( $container ): Search_Shortcode {
				return new Search_Shortcode( $container->get( 'placement_config' ), $container->get( 'search_surface' ) );
			}
		);
		$container->add(
			'products_shortcode',
			static function () use ( $container ): Products_Shortcode {
				return new Products_Shortcode( $container->get( 'placement_config' ), $container->get( 'search_surface' ) );
			}
		);
		$container->add( 'widget_registrar', Widget_Registrar::class );
		$container->add( 'menu_item', Menu_Item::class );

		// The head of a page that will search opens the connection to Searcio.
		$storefront_handle = $this->get_assets()->handle( Frontend_Config::ENTRY );
		$container->add(
			'resource_hints',
			static fn (): Resource_Hints => new Resource_Hints( $storefront_handle, defined( 'Webhead\\WP\\SearchCloud\\SERVICE_URL' ) ? (string) \Webhead\WP\SearchCloud\SERVICE_URL : '' )
		);

		// How the storefront entry is registered, said before anything asks for
		// it. The configuration is a callback: it is built when a block or a
		// widget on the page enqueues the entry, and on no other request.
		$this->get_assets()
			->localize(
				Deactivation_Feedback::ENTRY,
				Deactivation_Feedback::OBJECT_NAME,
				static fn (): array => $container->get( 'deactivation_feedback' )->to_array()
			)
			->configure( Frontend_Config::ENTRY, [ 'style_dependencies' => [ 'wp-components' ] ] )
			->localize(
				Frontend_Config::ENTRY,
				Frontend_Config::OBJECT_NAME,
				static fn (): array => $container->get( 'error_log' )->watch( static fn (): array => $container->get( 'frontend_config' )->to_array() )
			);
	}

	protected function register_admin_pages( Page_Registry $page_registry, Container $container ): void {
		$page_registry->add( $container->get( 'settings_page' ) );
	}

	protected function register_hooks( Hooks_Manager $hooks_manager, Container $container ): void {
		$hooks_manager->register( $container->get( 'settings_endpoint' ) );
		$hooks_manager->register( $container->get( 'connection_endpoint' ) );
		$hooks_manager->register( $container->get( 'verify_endpoint' ) );
		$hooks_manager->register( $container->get( 'indexing_endpoint' ) );
		$hooks_manager->register( $container->get( 'feedback_endpoint' ) );
		$hooks_manager->register( $container->get( 'diagnostics_endpoint' ) );
		$hooks_manager->register( $container->get( 'error_log' ) );
		$hooks_manager->register( $container->get( 'rest_observer' ) );
		$hooks_manager->register( $container->get( 'deactivation_feedback' ) );
		$hooks_manager->register( $container->get( 'woo_compatibility' ) );
		$hooks_manager->register( $container->get( 'sync_endpoint' ) );
		$hooks_manager->register( $container->get( 'cache_endpoint' ) );
		$hooks_manager->register( $container->get( 'search_config_endpoint' ) );
		$hooks_manager->register( $container->get( 'quizzes_endpoint' ) );
		$hooks_manager->register( $container->get( 'command_registrar' ) );
		$hooks_manager->register( $container->get( 'change_listener' ) );
		$hooks_manager->register( $container->get( 'shop_settings_listener' ) );
		$hooks_manager->register( $container->get( 'placement_endpoint' ) );
		$hooks_manager->register( $container->get( 'site_placement' ) );
		$hooks_manager->register( $container->get( 'placement_preview' ) );
		$hooks_manager->register( $container->get( 'widget_registrar' ) );
		$hooks_manager->register( $container->get( 'menu_item' ) );
		$hooks_manager->register( $container->get( 'resource_hints' ) );

		$setup_prompt = $container->get( 'setup_prompt' );

		$hooks_manager->register( $setup_prompt );
		// Decided when notices are about to be drawn, not while the plugin boots.
		$container->get( Admin_Notice_Manager::class )->add_deferred( $setup_prompt->notice( ... ) );
	}

	/**
	 * `[searcio]` and `[searcio_products]`, for a theme or a builder without a
	 * block or an Elementor widget. Registered through the framework, which
	 * also tells Elementor's element cache to run an element that holds one.
	 */
	protected function register_shortcodes( Shortcode_Manager $shortcode_manager, Container $container ): void {
		$shortcode_manager
			->register( $container->get( 'search_shortcode' ) )
			->register( $container->get( 'products_shortcode' ) );
	}

	/**
	 * Named by class and never built: a widget extends a class of Elementor's
	 * and cannot be loaded on a site without it. The category title is asked
	 * for when Elementor builds its panel, not while the plugin boots.
	 */
	protected function register_elementor( Elementor_Manager $elementor_manager, Container $container ): void {
		$elementor_manager
			->set_category( static fn (): string => __( 'Searcio', 'searcio' ), 'eicon-search' )
			->register_widget( Search_Widget::class )
			->register_widget( Products_Widget::class );
	}

	protected function register_tables( Database_Manager $database_manager, Container $container ): void {
		$database_manager->register_table( $container->get( 'sync_runs_table' ) );
		$database_manager->register_table( $container->get( 'change_queue_table' ) );
	}

	protected function register_blocks( Blocks_Manager $blocks_manager, Container $container ): void {
		$blocks_manager->register_metadata_directory( \Webhead\WP\SearchCloud\PLUGIN_DIR . 'blocks/search' );
		$blocks_manager->register_metadata_directory( \Webhead\WP\SearchCloud\PLUGIN_DIR . 'blocks/products' );
	}

	/**
	 * Default policy is "keep data", so uninstalling with the opt-in setting
	 * off touches nothing registered here. Turning it on removes this plugin's
	 * tables, options, and per-post metadata locally; it never calls the
	 * Searcio API, so already-synced documents remain in the remote index.
	 *
	 * The policy itself is chosen in {@see self::uninstall_current_site()}: this
	 * method runs on every request of the site, and the setting is only worth
	 * a query when the plugin is actually being removed.
	 */
	protected function configure_uninstall( Uninstall_Manager $uninstall_manager, Container $container ): void {
		$uninstall_manager->set_policy( Uninstall_Manager::POLICY_KEEP_DATA );

		$uninstall_manager->register_cleanup(
			'searcio_scheduled_hooks',
			static function (): void {
				wp_clear_scheduled_hook( Sync_Keys::HOOK_TICK );
				wp_clear_scheduled_hook( Sync_Keys::HOOK_DRAIN );
			wp_clear_scheduled_hook( Reporter::HOOK );
			// The problems kept for a report are ephemeral: gone under either uninstall policy.
			Error_Log::clear();
			},
			Uninstall_Manager::GROUP_CACHE
		);

		$uninstall_manager->register_cleanup(
			'searcio_sync_options',
			static function (): void {
				delete_option( Sync_Keys::OPTION_SNAPSHOT );
				delete_option( Sync_Keys::OPTION_INDEX_OWNER );
				delete_option( Sync_Keys::OPTION_SEEN );
				delete_option( Sync_Keys::OPTION_PRUNE );
				delete_option( Sync_Keys::OPTION_FAILED_DELETES );
			},
			Uninstall_Manager::GROUP_DATA
		);

		/*
		 * Options the plugin no longer reads but that older installs still
		 * carry: the pre-key-relative `SITE_ID`, and the standalone sync and
		 * onboarding progress keys the current engine replaced. Upgrade steps
		 * remove these, but a site uninstalled without ever reactivating never
		 * runs an upgrade step - so the opt-in "delete my data" path clears them
		 * too. Framework settings cleanup doesn't know about them.
		 */
		$uninstall_manager->register_cleanup(
			'searcio_legacy_options',
			static function (): void {
				delete_option( 'searcio_site_id' );
				delete_option( 'searcio_site_id_metadata' );
				// Left by an earlier build that moved stored data to these names.
				delete_option( 'searcio_slug_moved' );

				Delete_Legacy_Sync_Options::delete();
			},
			Uninstall_Manager::GROUP_DATA
		);

		// WordPress keeps the settings of a widget's instances in an option of
		// its own, which the plugin's two classic widgets leave behind.
		$uninstall_manager->register_cleanup(
			'searcio_widget_options',
			static function (): void {
				delete_option( 'widget_' . Classic_Search_Widget::ID_BASE );
				delete_option( 'widget_' . Classic_Products_Widget::ID_BASE );
			},
			Uninstall_Manager::GROUP_DATA
		);

		// Which tours of the settings screen a person had been shown, as the
		// plugin kept it before the framework's tours: on a site the update has
		// not reached yet. The framework removes its own record.
		$uninstall_manager->register_cleanup(
			'searcio_legacy_tours_seen',
			function (): void {
				Delete_Legacy_Tours_Seen::delete( $this->get_database_manager() );
			},
			Uninstall_Manager::GROUP_DATA
		);

		$uninstall_manager->register_metadata_cleanup(
			$this->get_database_manager(),
			'post',
			[ Sync_Keys::META_SYNCED_AT, Sync_Keys::META_DOC_HASH, Sync_Keys::META_CONFIG_VER ],
			'searcio_post_meta'
		);

		$uninstall_manager->register_database_tables_cleanup(
			$this->get_database_manager(),
			'searcio_tables'
		);
	}

	/**
	 * Read the opt-in setting for the site being cleaned, then clean it. On a
	 * network each site is asked about its own setting.
	 */
	protected function uninstall_current_site(): void {
		$this->get_uninstall_manager()->set_policy( $this->uninstall_policy() );

		parent::uninstall_current_site();
	}

	/**
	 * The WooCommerce features the plugin works with. The header's `WC tested
	 * up to` makes WooCommerce check them: a feature left undeclared is one it
	 * is "uncertain" about, and the Cart and Checkout blocks name such a plugin
	 * as a possibly incompatible extension. The plugin indexes products only:
	 * it reads no order, adds nothing to the cart or the checkout, and reads a
	 * product's Cost of goods through WooCommerce's own API.
	 *
	 * @return array<int|string, string|bool>
	 */
	protected function get_woocommerce_feature_compatibility(): array {
		return [ 'custom_order_tables', 'cart_checkout_blocks', 'cost_of_goods_sold' ];
	}

	/**
	 * What the current site asked to have done with its data on uninstall.
	 */
	public function uninstall_policy(): string {
		return (bool) $this->get_settings_manager()->get( Plugin_Settings::DELETE_DATA_ON_UNINSTALL )
			? Uninstall_Manager::POLICY_DELETE_DATA
			: Uninstall_Manager::POLICY_KEEP_DATA;
	}

	/**
	 * The framework calls this while the plugin boots, on every request and
	 * before a text domain may load. {@see Health_Tests::register()} translates
	 * nothing; its one hook puts the tests' names into the reader's language
	 * when WordPress lists them.
	 */
	protected function register_health_tests( Site_Health_Manager $site_health_manager, Container $container ): void {
		$health_tests = new Health_Tests(
			$site_health_manager,
			$container->get( 'search_cloud_client' ),
			$container->get( 'index_config' ),
			$container->get( 'sync_state' )
		);

		$health_tests->register();
		$this->get_hooks_manager()->register( $health_tests );
	}

	/**
	 * As {@see self::register_health_tests()}: the section is registered here
	 * and its fields are read when Site Health Info is built.
	 */
	protected function register_diagnostics( Diagnostics_Manager $diagnostics_manager, Container $container ): void {
		$diagnostics = new Runtime_Diagnostics(
			$diagnostics_manager,
			$container->get( 'search_cloud_client' ),
			$container->get( 'index_config' ),
			$container->get( 'sync_service' ),
			$container->get( Settings_Manager::class ),
			$container->get( 'multilingual_support' ),
			$container->get( 'language_config' )
		);

		$diagnostics->register();
		$this->get_hooks_manager()->register( $diagnostics );
	}

}
