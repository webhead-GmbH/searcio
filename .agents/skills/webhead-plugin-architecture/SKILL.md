---
name: webhead-plugin-architecture
description: "Use this skill when editing PHP architecture in Searcio - Fast AI Product Search for WooCommerce: bootstrap, services, hooks, settings, capabilities, database tables, jobs, lifecycle, REST endpoints, Site Health, diagnostics, updates, multisite, or compatibility integrations."
license: MIT
metadata:
  author: webhead
---

# webhead Plugin Architecture

This plugin was scaffolded by the webhead WordPress Plugin Framework. Keep the generated architecture intact and follow existing sibling files before introducing a new pattern.

## Project Snapshot

- Plugin name: `Searcio - Fast AI Product Search for WooCommerce`
- Main plugin file: `searcio.php`
- Scaffold preset: `Existing Plugin`
- Plugin slug: `searcio`
- Namespace root: `Webhead\WP\SearchCloud`
- Description: `Fast search for your site and your WooCommerce shop, with suggestions while visitors type.`
- Minimum WordPress version: `6.8`
- Minimum PHP version: `8.2`
- Required plugin slugs: `none`
- Text domain: `searcio`
- Hook prefix: `searcio`
- Cache group: `searcio`
- REST namespace: `searcio/v1`
- Settings group: `searcio_settings`
- Table versions key: `searcio_table_versions`
- Default block metadata path: `blocks/example-notice/block.json`

## Enabled Features

- Scaffold preset: `Existing Plugin`
- React admin UI: enabled
- Block editor scaffold: enabled
- Elementor widgets: enabled
- REST API scaffold: enabled
- Shortcodes scaffold: enabled
- Database example table: enabled
- Jobs and scheduler layer: enabled by default
- Cache facade, diagnostics, lifecycle, multisite, WPML, Polylang, and Wordfence support: enabled by default

## How This Plugin Is Built

- The framework is the Composer package `webhead/wp-plugin-framework`, kept in `require-dev`. `composer install` copies it with Mozart into `includes/Dependencies` under this plugin's namespace, so a framework class `Webhead\WP\Framework\X` is `Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\X` here, and League Container is `Webhead\WP\SearchCloud\Dependencies\League\Container\Container`. Rewrite every `use` line you copy from the framework's documentation that way: the unprefixed name does not exist on a site.
- Read the framework's code in `vendor/webhead/wp-plugin-framework/src` and its guides in `vendor/webhead/wp-plugin-framework/docs/en/` rather than recalling them. Both are there after `composer install`.
- A fresh clone runs nothing until it is built: `includes/Dependencies/` and `public/` are not in git. Run `composer install`, which needs read access to the framework's private GitHub repository (`repositories` in `composer.json`), then `npm install` and `npm run build`.
- `includes/Plugin.php` extends `Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Foundation\Plugin`. While it boots, the base class calls these protected methods, in this order: `register_service_providers()`, `register_admin_pages()`, `register_dashboard_widgets()`, `register_capabilities()`, `register_blocks()`, `register_shortcodes()`, `register_elementor()`, `register_settings()`, `register_requirements()`, `register_updates()`, `configure_diagnostics_commands()`, `configure_activity_log()`, `configure_logger()`, `register_jobs()`, `register_tables()`, `register_upgrade_steps()`, `configure_uninstall()`, `register_health_tests()`, `register_diagnostics()`, `register_hooks()`. Each does nothing until `includes/Plugin.php` overrides it with the same signature, taking its manager and the `Container` as the methods already in the file do. A method the file does not have yet is added to it, not looked for.
- `register_updates()` is called only in a build that keeps the `updates` module, and `configure_diagnostics_commands()` only in one that keeps `command-runner`: `extra.webhead.exclude-modules` in `composer.json` names what a build leaves out.
- `uses_network_options()`, `supports_multisite()`, `upgrades_after_update()` and `get_woocommerce_feature_compatibility()` are switches, overridden the same way.
- Services go into the container in `register_service_providers()`, which runs first, and objects with hooks are registered in `register_hooks()`, which runs last. Each framework manager is in the container twice as one object: under a key such as `'database_manager'` and under its class, `Database_Manager::class`.

## Core Model

- `searcio.php` is the WordPress bootstrap file and should stay thin. It loads `includes/autoload.php`, never `vendor/autoload.php`.
- `includes/Plugin.php` is the runtime source of truth for services, hooks, admin pages, settings, capabilities, database tables, jobs, lifecycle, health checks, diagnostics, compatibility, and updates: each is a method it overrides, as listed above.
- Generated `Example_*` classes and `blocks/example-notice` are reference scaffolds only. Keep their registration lines in `includes/Plugin.php` commented until you replace them with real plugin behavior and tests. An example the plugin is not going to build on is deleted, not kept for reference: remove the file, its test under `tests/`, its container binding and its commented registration in the same change.
- The tree holds what the plugin uses and nothing else. A directory exists because a file with something in it is there: create it when you write its first file and remove it when its last file goes. Do not add a directory for later, a `.gitkeep`, or an `index.php` that only says "Silence is golden". The two placeholders that stay are the `index.php` in the plugin root and `languages/`, which the plugin header names as its `Domain Path`.
- Plugin-owned custom tables must use `Table` and `Database_Manager` APIs for create, lookup, truncate, drop, and version-state cleanup. Use `Uninstall_Manager::register_database_tables_cleanup()` for uninstall table removal and `register_metadata_cleanup()`/`Database_Manager::delete_*_meta_keys()` for plugin-owned WordPress metadata instead of raw `$wpdb` cleanup SQL in `includes/Plugin.php`.
- **Uninstall keeps everything until the policy says otherwise.** The policy is `keep_data` unless `configure_uninstall()` sets another, and under it no cleanup runs, not even one the plugin registered. To remove data: `$uninstall_manager->set_policy( Uninstall_Manager::POLICY_DELETE_DATA );` and then the cleanups, such as `$uninstall_manager->register_database_tables_cleanup( $container->get( Database_Manager::class ) );`. `POLICY_DELETE_CACHE` removes the recurring jobs and the cache, and keeps the data.
- Under the `delete_data` uninstall policy the framework removes what it created itself: recurring jobs, settings, capability grants, the activity log table, table version state, lifecycle state, who has seen which guided tour, and the cache group version options. The tables this plugin registers and the metadata it writes are removed only when `configure_uninstall()` registers their cleanup.
- Reuse framework managers before adding raw WordPress glue:
  - `Hooks_Manager` for hookable classes and attributes
  - `Settings_Manager` for settings schema, validation, REST exposure, and partial writes
  - `Capability_Manager` for capability registration, grants, and migrations
  - `Database_Manager` for table registration, lookup, schema upgrades, truncate/drop helpers, metadata cleanup helpers, and table version-state cleanup
  - `Jobs_Manager` for recurring jobs and one-off scheduling
  - `Lifecycle_Manager`, `Upgrade_Runner`, and `Uninstall_Manager` for upgrades and cleanup
  - `Page_Registry` for React admin pages; a page's `get_help_tabs()`, returning `Help_Tab` objects, and `get_help_sidebar()` write the Help panel WordPress draws at the top of its screen. Translate inside them: they are asked for on that screen only
  - `Blocks_Manager` and `Shortcode_Manager` for blocks and shortcodes; a block provider with a `render()` method renders the block
  - `Elementor_Manager` for Elementor widgets, through `register_elementor()`
  - `Asset_Registry`, from `get_assets()`, for front-end scripts and stylesheets on the pages that render them
  - `Update_Manager` for updates from Central, through `Has_Central_Updates` (see Updates From Central below)
  - `Cache_Manager`, `Filesystem`, and diagnostics services for operational work
- Keep stable identifiers aligned: slug, namespace, text domain, hook prefix, cache group, REST namespace, option keys, table names, and capability names.
- Name the plugin's own hooks `searcio_{area}_{name}`, with underscores, never `searcio/{area}/{name}`. Plugin Check guesses a plugin's prefix from the names it declares, splitting each on `_` (and `-`, `\`) but never on `/`; with slashed hook names it guesses wrong and reports every hook and every global of a block template as unprefixed, with `InvalidPrefixPassed`, at the severity wordpress.org reads. The framework's own hooks (`searcio/after_load`, `searcio/activation/before`) keep their names and pass once the guess is right.
- The framework's helper functions (`arr_get`, `arr_has`, `arr_set`, `value`, `sanitizer`, `sanitize_key`, `sanitize_slug`, `sanitize_snake_key`, `str_slug`, `str_snake`) are functions of this plugin's bundle, not global ones: import each with `use function Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Support\Helpers\arr_get;`. `includes/autoload.php` loads them; do not `require` the file yourself. The global names `webhead_wp_framework_*` no longer exist.

## Updates From Central

- A new plugin takes no updates from Central: `register_updates()` does nothing until the plugin names a source. To take them, add the trait to `includes/Plugin.php`:

  ```php
  use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Traits\Updates\Has_Central_Updates;

  final class Plugin extends Base_Plugin {
      use Has_Central_Updates;
  }
  ```

- Central's package is named after `PLUGIN_SLUG` (`searcio`). Override `central_update_slug()` only when Central names the package otherwise.
- Nothing else is installed on the site, and the framework asks no other plugin for a key. The site makes a key of its own the first time it asks Central for anything, and signs each request with it (`Site_Identity_Signer`). Central checks that key by calling the site once, at its home address with `?webhead-update-key=<challenge>`, so the site has to answer there over HTTPS, without a redirect and without a login in front of it.
- In Central the plugin needs a package with that slug, an active release with its zip, and the site's host on the package's allowed hosts. The host is that of the site's stored home address (the `home` option); on a network, a plugin active for the whole network speaks as the main site.
- Central refuses a host it does not allow. For a package that goes only to sites holding a licence, it refuses a site it manages that has none, of its own or of its network, with `403 licence_required`. A refusal is cached for `cache_ttl` (an hour unless `central_update_options()` sets it), shown under the plugin on the Plugins screen, and returned by `Update_Manager::refusal()` for a screen of the plugin to show. The manager is in the container as `Update_Manager::class`.
- Automatic updates stay off unless `central_auto_update_policy()` returns a policy: `Auto_Update_Policy::patch()`, `Auto_Update_Policy::minor()` or `Auto_Update_Policy::all()`, from `Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Updates`.
- A plugin for WordPress.org does not use the trait. It lists `updates` under `extra.webhead.exclude-modules` in `composer.json`, as `webhead-plugin-quality` says.
- **The plugin's documentation from Central.** Return `true` from `central_documentation()` beside the trait, translate the menu title in `get_documentation_menu_title()`, and run `wh-plugin components:add docs` once: it writes `src/admin/docs` and the `bundle.docs` entry. The framework fetches the space Central shows in the plugin twice a day, keeps it out of reach under the plugin's uploads, and adds a Documentation screen under the plugin's menu while there is something on it, for the readers Central named. Write nothing of your own for it: no route, no job, no option. A screen of the plugin passes `help` to `AdminPage`, its keys in Central, the most precise first (`help={ [ 'reports.export', 'reports' ] }`), and gets a Help action while the site holds a page with one of them. `vendor/webhead/wp-plugin-framework/docs/en/0018-central-updates.md` has the rest.

## DTOs, Value Objects, And Enums

- Create a DTO or value object when a payload crosses services, REST endpoints, table/query layers, settings writes, diagnostics payloads, logs, or JavaScript-facing admin data.
- Create a PHP enum when a value is a finite set of modes, states, policies, scopes, lifecycle phases, update strategies, or option choices.
- Do not create DTOs or enums for one-off local arrays or simple scalar values that are clearer inline.
- Add focused tests for every new DTO, value object, or enum.

## Feature Notes

- React is scaffolded. Keep the PHP asset loader, schema-driven REST payload, and JS settings screen aligned.
- Block support is scaffolded. Keep `block.json`, render templates, and build output aligned.
- REST endpoints are present. Keep permission callbacks explicit and settings reads schema-driven.
- Custom table support is present. Keep schema changes, table lookup, truncation, drops, version-state cleanup, metadata cleanup, and uninstall table removal behind `Database_Manager` and registered `Table` classes.
- Generated `Example_*` classes and example block files are reference scaffolds. Their registrations in `includes/Plugin.php` must stay commented until replaced with real plugin behavior and tests. An example the plugin is not going to build on is deleted, not kept for reference: remove the file, its test, its container binding and its commented registration in the same change.
- The tree holds what the plugin uses and nothing else. A directory exists because a file with something in it is there: create it with its first file, and remove it when its last file goes. The two placeholders that stay are the `index.php` in the plugin root and `languages/`, which the plugin header names.
- Recurring work runs through `Jobs_Manager` as a job with `#[Cron_Event]`. Keep each job idempotent and leave `use_lock` on, so two runs never overlap.
- Use `get_cache_manager()` for new caching work and invalidate by group instead of flushing global caches.
- Put non-table migrations, option renames, data backfills, and capability resync steps in `register_upgrade_steps()`.
- Keep uninstall behavior explicit through `configure_uninstall()`. Use `Uninstall_Manager::register_database_tables_cleanup()` for plugin-owned custom tables and `register_metadata_cleanup()` for plugin-owned metadata instead of raw `$wpdb` cleanup SQL in `includes/Plugin.php`. The policy is `keep_data` until `configure_uninstall()` sets another with `set_policy()`, and under it nothing is removed, not even what was registered.
- Settings belong in `includes/Settings/Plugin_Settings.php`; treat that class as the source of truth.
- The framework assumes multisite, WPML, Polylang, and Wordfence compatibility. New code must preserve that baseline.

## Rules

- Keep multisite behavior explicit and safe.
- Keep WPML, Polylang, and Wordfence compatibility defensive when those plugins are inactive.
- Declare a permission callback on every `#[Route]`. This is enforced, not advisory: `Rest_API::resolve_permission_callback()` throws an `InvalidArgumentException` naming the class and method when one is missing, so a route without it fails as soon as WordPress registers the REST routes (`rest_api_init`) rather than shipping open. Use `__return_true` only for intentionally public routes, and for every one of them: a permission method that only returns `true` is reported through `_doing_it_wrong()` while `WP_DEBUG` is on, because to a reviewer it reads as a check that was left out.
- Keep settings schema-driven from `includes/Settings/Plugin_Settings.php`.
- **A text setting says what it holds.** A setting of `type: 'string'` with nothing else stores whatever it is sent, markup and scripts included. Say what it is in `schema:` with a `format` (`text-field` for one line of plain text, `textarea-field` for several, `uri`, `email`, `hex-color`), an `enum` or a `pattern`, or give it a `sanitize_callback`. A secret is the exception: mark it `masked: true`. `tests/Unit/Settings/Plugin_Settings_Test.php` fails for a text setting that says nothing.
- **Declare what a route takes in `args:` on `#[Route]`, with the `type` of each parameter.** WordPress then answers `400` for a value of the wrong shape before the method runs. A cast is not a check: `(string)` on `search[]=a` is the word `Array` and a PHP warning. Clamp a number to its range and compare a name with a list in the method.
- Keep lifecycle upgrade steps replay-safe and uninstall policy explicit.
- A release reaches existing sites through an update, and WordPress calls no activation hook on update. The framework runs tables, upgrade steps, capability sync and job sync on the first request after the `VERSION` constant in the main plugin file went up. So raise `VERSION` in every release, put schema changes in a table version and data changes in an `Upgrade_Step`, and never rely on somebody reactivating the plugin. An upgrade step implements `Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Contracts\Lifecycle\Upgrade_Step` (`version(): string` and `run(): void`) and is added with `$upgrade_runner->register( new … )` in `register_upgrade_steps()`; it runs once, on the first request after `VERSION` reaches its `version()`.
- Do not store secrets in logs, activity events, diagnostics, or REST payloads.
- `includes/Plugin.php` runs on every request of the site, front end included. Its `register_*()` methods register; they do not read the database or the disk, call `__()`, or compute what only one screen shows. Hand a callback over instead: `add_deferred_fields()` for Site Health values, `add_deferred()` for an admin notice that takes a query to decide on, and translate settings tab titles in the provider's `sections()` and the label and description of each field in its `labels()`, which the framework calls when the settings screen asks. The label and description on `#[Setting]` cannot be translated: an attribute argument is a constant expression.
- Every framework service is in the container under a string key and under its class, as the same object: `$container->get( 'capability_manager' )` and `$container->get( Capability_Manager::class )` are one manager. Give a service of this plugin the class as its constructor argument, `->addArgument( Database_Manager::class )`, with the class imported from this plugin's `Dependencies` namespace.
- Put a table in the container with `addShared()`. It is registered with the `Database_Manager` once, and every other `get()` has to return that same object.
- Each query method called on a table starts a new query. To build one over several statements, keep the builder the first call returns: `$query = $table->where( … ); $query->order_by( … ); $rows = $query->get();`.
- **Read and write the database through the framework's query builder, never with SQL for `$wpdb`.** No `$wpdb->prepare()`, `get_results()`, `get_var()`, `query()`, `insert()`, `update()` or `delete()` in this plugin. A table of this plugin: `$table->query()`, or any builder method called on the table. A table of WordPress: `$database_manager->query( 'posts' )`, the table named without its prefix, or `new Builder()`, which is `Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Database\Query\Builder` and not the interface of the same name. Before either, use WordPress's own API where it can say the query: `WP_Query`, `get_posts()`, `WP_User_Query`, `get_terms()`, the metadata and options APIs. Write rows with `$table->insert( $data )`, `$table->insert_get_id( $data )`, `$table->query()->where( 'id', $id )->update( $data )`, `$table->query()->where( 'id', $id )->delete()` and `$table->query()->upsert( $rows, 'email' )`. The framework's Database Guide, `vendor/webhead/wp-plugin-framework/docs/en/0031-database.md`, has the rest. A `use` line copied from any of the framework's guides takes this plugin's prefix: `Webhead\WP\Framework\…` is `Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\…` here.
- A filter that takes SQL, such as `posts_where` or `posts_clauses`, gets the conditions of a builder from `->to_prepared_where_sql()`: prepared, in parentheses, with each column named by its table (`posts.ID`) and written with the site's prefix. It refuses a query with a join; add the join to `$clauses['join']` yourself.
- Match a term a visitor typed with `where_like( 'title', '%' . Builder::escape_like( $term ) . '%' )`. Read a large table with `chunk_by_id()` or `lazy_by_id()`, never with `get()` on all of it. The id is read from each row whatever the case of its key, so `posts` pages by its `ID`; name another column, as `chunk_by_id( 500, $callback, 'meta_id' )` on `postmeta`.
- Writes that belong together go in `$database_manager->transaction( function ( Database_Manager $database ) { … } )`: committed when the callback returns, rolled back when it throws. Inside it a write the database refuses throws, a table is never created, changed, emptied or dropped, and no lock is taken; a rollback leaves the object cache as it was written. `$database_manager->table_exists( 'wc_orders' )` asks whether a table that is not registered exists.
- Every write to a table invalidates this plugin's whole cache group. Give a table that is written often its own group with `set_cache_group()`.
- Take the id of a row you inserted from `$table->insert_get_id( $data )`, never from `$wpdb->insert_id` after `insert()`: the write invalidates the cache group, which can insert a row of its own, and `insert_id` is then that row's.
- A table's schema is written as `dbDelta()` reads it back, or every version bump alters it again: a column and an index are named with letters, digits and `_`, and a column is never named `key`, `primary`, `unique`, `index`, `fulltext` or `spatial`; a default or an ENUM value holds no quote or backslash; `on_update()` takes `CURRENT_TIMESTAMP` alone. A foreign key is made with the table and not added to one that exists. The schema builder refuses the rest.
- Store an amount of money in a `$table->decimal( 'total' )` column with the `decimal` cast, never in a float. Declare a uniqueness rule with `$table->unique_index( 'name', [ 'column_a', 'column_b' ] )`.
- A label handed over in a `register_*()` method is handed over while the plugin boots, before translations are loaded. Where the API takes a closure, as `Elementor_Manager::set_category()` does, give it one: `static fn (): string => __( 'Label', 'searcio' )`.
- `Plugin::instance()` is the plugin that is running, for code WordPress builds or includes itself, such as a block's `render.php`. Everything this plugin builds gets what it needs through the container instead.
- A plugin that extends WooCommerce names the WooCommerce features it was tested with in `get_woocommerce_feature_compatibility()`, for example `[ 'custom_order_tables' ]`, and reads orders only through WooCommerce's own API so it works under either order storage.
- On multisite, a setting stored as a network option is only shown to, and saved by, a user with `manage_network_options` through REST. A site administrator sees the site's own settings.
- `masked: true` on `#[Setting]` is a **display** hint, not a security control. Verified: it makes
  the generated control render as a password field and makes `wp ... settings` withhold the value
  without `--reveal-secrets`, but `Settings_Manager::export_values()` never consults `is_masked()`,
  so the real value is in the REST response like any other. Protect a secret with the capability on
  the route and by not exposing it at all — `show_in_rest: false` — rather than by marking it masked.
