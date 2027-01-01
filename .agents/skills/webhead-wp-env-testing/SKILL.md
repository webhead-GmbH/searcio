---
name: webhead-wp-env-testing
description: "Use this skill when writing or debugging Searcio - Fast AI Product Search for WooCommerce's wp-env integration tests: the tests/Integration suite, the wp-phpunit bootstrap, database transactions, activation state, a new REST route, multisite runs, .wp-env.json, or a suite that will not boot."
license: MIT
metadata:
  author: webhead
---

# webhead wp-env Integration Testing

The integration suite boots real WordPress against a real database inside Docker, so it can prove the things unit tests structurally cannot: activation, options, capabilities, REST routing, cron, custom tables, hook timing, and multisite.

## Running It

From the plugin's root folder, once the steps of "First Run" in `webhead-plugin-testing` are done:

```
npm run env:start                       # Docker must already be running
npm run test:integration
npm run test:integration:multisite
npm run env:stop
```

Both suites run inside the wp-env `tests-cli` container against the tests database, never the development site on port 8888.

To run one test class or method, on both runs:

```
npm run test:integration -- --filter Activation_Test
npm run test:integration:multisite -- --filter Activation_Test
```

## How The Bootstrap Works

`tests/Integration/bootstrap.php` runs in this order:

1. Loads Composer's autoloader, which exports `WP_PHPUNIT__DIR`.
2. Points `WP_TESTS_CONFIG_FILE_PATH` at `tests/Integration/wp-tests-config.php`, which reads the `WORDPRESS_DB_*` variables wp-env exports into the container.
3. Requires `tests/Integration/bootstrap-extra.php` when it exists — your hook, see below.
4. Registers the plugin's main file on `muplugins_loaded`, so it is active for every test.
5. Captures the booted instance from the `searcio/after_load` action into `$GLOBALS['searcio_test_plugin']`.
6. Boots WordPress, which drops WordPress's own tables and installs them again.
7. Calls `activate()` once, so the suite starts against the plugin's real schema, options, and capabilities.

`bootstrap.php` is framework-owned. Never edit it.

## Extending The Bootstrap

`tests/Integration/bootstrap-extra.php` is where anything plugin-specific goes. It is loaded before the plugin registers its own `muplugins_loaded` callback, so callbacks it adds on that action run first — which is how you make a companion plugin's classes exist before this plugin boots against them.

The scaffold writes the file when the plugin has a `Requires Plugins` header or an Elementor widget, already loading those plugins. It is yours from then on; create it yourself when the plugin gains its first companion later.

WordPress's tables are installed from scratch on every run, so WordPress starts with **no active plugin**. A companion that `.wp-env.json` installs is on disk and nothing more: unless this file requires its main file, every test that needs it skips.

```php
tests_add_filter(
	'muplugins_loaded',
	static function (): void {
		foreach ( [ 'woocommerce' ] as $slug ) {
			$main_file = WP_PLUGIN_DIR . '/' . $slug . '/' . $slug . '.php';

			if ( is_readable( $main_file ) ) {
				require_once $main_file;
			}
		}
	}
);

// WooCommerce creates its tables and roles when it is installed, which a test
// database never was.
tests_add_filter(
	'setup_theme',
	static function (): void {
		if ( class_exists( 'WC_Install' ) ) {
			WC_Install::install();
		}
	}
);
```

## Transactions: What Resets And What Does Not

Every test runs inside a database transaction that is rolled back afterwards.

- Rows created in a test disappear. Never write a test that depends on another test's rows.
- While a test runs, WordPress's test case rewrites `CREATE TABLE` into `CREATE TEMPORARY TABLE` and `DROP TABLE` into `DROP TEMPORARY TABLE`. A table a test creates is a temporary one that lasts until the run ends, and a test cannot drop a real table: `$table->drop()` and the uninstall cleanup answer success and leave the plugin's table where it was. Assert on the statement they send, recorded by a `query` filter at priority 1, which runs before the rewrite, not on the table being gone. That is also why the plugin's tables are created in the bootstrap, by its `activate()` call.
- `ALTER TABLE` and `TRUNCATE` are not rewritten. MySQL commits the open transaction before either, so the rows the test wrote before one of them stay.
- The plugin's own tables are not dropped between runs; only WordPress's are. A row committed outside a test, in `bootstrap-extra.php` or before an `ALTER TABLE` or `TRUNCATE`, is still there on the next run.
- Options written during bootstrap persist for the whole suite; options written inside a test roll back.
- Anything cached in a PHP static or singleton does not roll back. Reset it in `set_up()`.
- `Framework_Test_Case` declares that transaction to the framework, so a `$database_manager->transaction()` the code under test opens is a savepoint inside it and its rows still roll back. A `set_up()` of your own calls `parent::set_up()` first.

## Test Base Class

Extend `Integration_Test_Case`, which extends the framework-owned `Framework_Test_Case`. File names, namespaces, the framework's prefixed classes and the PHPUnit version are in "Writing A Test" in `webhead-plugin-testing`. Available helpers:

| Helper | Purpose |
| --- | --- |
| `plugin()`, `container()`, `service( $id )`, `settings()` | Reach the booted plugin and its services. `service()` takes an id `includes/Plugin.php` binds, a framework id such as `settings_manager`, `database_manager` or `capability_manager`, or the prefixed class name |
| `acting_as( $role )` | Run as a new user with that role; pass `''` for logged out |
| `rest_request( $method, $route, $body )` | Dispatch through the real REST server, so permissions and validation run. Pass a GET request's arguments as `$body`, which WordPress reads for every method: a query string in `$route` matches no route |
| `skip_if_multisite()`, `skip_unless_multisite()` | Express divergent expectations across the two runs |
| `skip_unless_registered( $check, $message )` | Guard a test whose subject is still a commented-out example |

WordPress's own factories make fixtures that roll back with the test: `self::factory()->post->create()`, `self::factory()->user->create()`, `self::factory()->term->create()`.

Put your own shared fixtures in `Integration_Test_Case`. Do not edit `Framework_Test_Case`.

## A New REST Route

1. Register the endpoint the way `includes/Plugin.php` registers the plugin's others, so the route exists on `rest_api_init`.
2. Copy `tests/Integration/Routing/Settings_Endpoint_Test.php` when the plugin has one, or start from the shape below. Cover the four cases "Required Coverage" in `webhead-plugin-testing` names.
3. Run it on both runs: `npm run test:integration -- --filter Items_Endpoint_Test`, then the same with `test:integration:multisite`.

```php
<?php
declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Integration\Routing;

use Webhead\WP\SearchCloud\Tests\Integration\Integration_Test_Case;

final class Items_Endpoint_Test extends Integration_Test_Case {
	private const ROUTE = '/searcio/v1/items';

	public function set_up(): void {
		parent::set_up();

		// An unregistered route fails here once, not as a 404 in every test.
		self::assertArrayHasKey( self::ROUTE, rest_get_server()->get_routes() );
	}

	public function test_a_logged_out_visitor_is_refused(): void {
		$this->acting_as( '' );

		self::assertContains( $this->rest_request( 'GET', self::ROUTE )->get_status(), [ 401, 403 ] );
	}

	public function test_an_administrator_reads_the_second_page(): void {
		$this->acting_as( 'administrator' );

		$response = $this->rest_request( 'GET', self::ROUTE, [ 'page' => 2 ] );

		self::assertSame( 200, $response->get_status() );
	}
}
```

The route, its permission callback and its validation are integration. Only the pure pieces it hands its work to, such as a DTO, a schema array or a calculation, get a unit test of their own.

## Multisite

The same suite runs twice. The multisite run sets `WP_MULTISITE=1` through `phpunit-integration-multisite.xml.dist`, because PHPUnit applies `<env>` before it loads the bootstrap — which is exactly when wp-phpunit reads it — and because an inline environment variable is not portable to PowerShell.

Bootstrap calls `activate( is_multisite() )`, so the multisite run exercises network activation.

When expectations genuinely differ, use the skip helpers rather than branching on `is_multisite()` inside an assertion. A branched assertion hides which run actually covered the behavior.

To prove what happens on another site of the network:

```php
$this->skip_unless_multisite();

$site_id = self::factory()->blog->create();

switch_to_blog( $site_id );

try {
	// Assert against the second site here.
} finally {
	restore_current_blog();
}
```

`self::factory()->blog` exists only on the multisite run. Restore the site in `finally`, so what runs after the block, and a `tear_down()` of your own, which runs before WordPress restores a switch left open, is on the main site again. For network admin, `grant_super_admin( $user_id )` makes the acting user a super admin, and `set_current_screen( 'dashboard-network' )` puts the test in network admin, as `Activation_Test` does.

## Adding Companion Plugins

Add them to `plugins` in `.wp-env.json`, which is yours to edit, **before** this plugin:

```json
"plugins": [ "https://downloads.wordpress.org/plugin/woocommerce.zip", "." ]
```

Two things about that line are load-bearing:

- **Order.** wp-env activates the plugins in the order listed, and WordPress refuses to activate a plugin whose `Requires Plugins` are not active yet. A requirement listed after `.` stops `npm run env:start`.
- **The unversioned URL.** wp-env names a plugin's folder after its zip file, so `woocommerce.latest-stable.zip` lands in `woocommerce.latest-stable/`. WordPress matches `Requires Plugins: woocommerce` against the folder name and does not find it. `woocommerce.zip` is the same release and lands in `woocommerce/`. To pin a version use `woocommerce.9.8.1.zip`: wp-env strips a trailing version from the name.

Then run `npm run env:start`: wp-env sees the changed configuration, downloads the plugin and activates it. Add the slug to the list in `tests/Integration/bootstrap-extra.php` so the integration suite loads it. Tests that need a companion plugin must skip themselves when it is absent, so the suite still passes on an install that does not have it.

## Pinning The WordPress Version

`.wp-env.json` omits `core` on purpose, so the suites run against the current stable release.

To reproduce a bug on a specific release, copy the generated example, set the release in it, and start again while online:

```
cp .wp-env.override.json.example .wp-env.override.json
npm run env:start
npx wp-env reset tests
```

`env:start` brings in the pinned release, because the configuration changed. `reset tests` installs the tests site's database again on that release, and asks nothing; the database of the newer release would stay otherwise. Delete the override and run the same two commands to go back. `.wp-env.override.json` is gitignored, so this stays a local decision and CI keeps testing against current WordPress.

The integration suites load WordPress's test library from `wp-phpunit/wp-phpunit` in `vendor`, which follows the newest WordPress. On an older release they fail on the library, not on the plugin, which is why CI does not run them on the oldest release either. On a pinned release, reproduce through `npm run test:e2e` or `npx wp-env run tests-cli wp eval-file …`.

## When It Will Not Boot

- `wp-phpunit was not found` — run `composer install`.
- `Could not find the current WordPress version in the cache and the network is not available` — a machine-level problem, not a plugin one, and **pinning `core` does not fix it**. wp-env decides whether it is online by looking up `WordPress.org` rather than with an HTTPS request. Up to `@wordpress/env` 12.3 that was `dns.resolve()`, a raw DNS query, so a network that proxies or refuses raw DNS looked offline to it even when HTTPS worked: update `@wordpress/env` to 12.4 or newer, which asks the system's own resolver. It resolves "latest" while building its own default configuration, before your `.wp-env.json` or override is read, so an explicit `core` never gets a chance to apply. The version cache that would satisfy it is `wp-env-cache.json` in the environment's work directory under `~/.wp-env/`, named `wp-env-searcio-` and eight characters of a hash for a new project. It is created per project, so each new plugin hits this once. With 12.4 or newer the name really does not resolve on this machine: fix that, or start the environment once from a network where it does.
- `destination path '…/WordPress' already exists and is not an empty directory` — wp-env is online now and clones its sources, and that directory was copied in by hand while wp-env took itself to be offline. Rename `WordPress`, `tests-WordPress`, `WordPress-PHPUnit` and `tests-WordPress-PHPUnit` in the environment's work directory under `~/.wp-env/`, those of them that hold no `.git`, and start again. The databases are in Docker volumes and stay.
- `wp-env is offline` at a start that worked before — that start changes nothing. It keeps the WordPress release it already has, however old (check it with `npx wp-env run tests-cli wp core version`), and ignores every change to `.wp-env.json` until a start is online again. An environment started offline from a version cache written by hand is not set up at all: the tests site is not installed, no plugin is active, and the `config` constants of `.wp-env.json` are not written, so the end-to-end suite fails before its first spec and WordPress may update itself under it. Set it up by hand, with the tests port if you moved it, and activate any companion plugin before this one:

  ```
  npx wp-env run tests-cli wp core install --url=http://localhost:8889 --title=searcio --admin_user=admin --admin_password=password --admin_email=wordpress@example.com --skip-email
  npx wp-env run tests-cli wp plugin activate searcio
  npx wp-env run tests-cli wp config set AUTOMATIC_UPDATER_DISABLED true --type=constant --raw
  ```
- Docker reports that a port is not available when it publishes 8888 or 8889 — the port is taken or, on Windows, inside a range the system reserved at boot. The ranges move at every boot; `netsh interface ipv4 show excludedportrange protocol=tcp` lists them. Add two ports outside them to `.wp-env.override.json`, for example `"port": 8701, "testsPort": 8702`, and run `npm run env:start` again; `npm run test:e2e` reads the tests port from there. Do not use `--auto-port`: the end-to-end suite reads the configured port, not the one wp-env picked.
- A missing `wp-settings.php` or `wp-includes` file right after a first start — `wp-env start` returns before WordPress is copied into the container. Wait until `npx wp-env run tests-cli test -r wp-includes/version.php` succeeds. Keep the path relative: Git Bash rewrites one that starts with `/`.
- Connection refused or unknown database — the containers are not up or MySQL is still starting. Run `npm run env:start`, then `npx wp-env run tests-cli wp db check`.
- Changes to `.wp-env.json` not taking effect — wp-env applies a changed configuration on the next `npm run env:start`, but only while it takes itself to be online: when it prints `wp-env is offline`, it starts the configuration it had. Online, `npm run env:start -- --update` forces a reconfigure.
- Do not reach for `npm run env:destroy` to fix any of these. It stops at a confirmation prompt, and with `--force` it deletes the Docker images the environment uses and its work directory under `~/.wp-env`, version cache included: the next start builds everything again, and on a machine whose DNS check fails it cannot start at all. `npx wp-env reset tests` gives the tests site a fresh database without either.
- Class not found for framework classes — Mozart has not run. Run `composer install`, which triggers it.
- `chdir to cwd … no such file or directory` — the plugin directory must be named `searcio`: wp-env mounts the plugin under its folder's name, and the scripts look for it under the slug.
