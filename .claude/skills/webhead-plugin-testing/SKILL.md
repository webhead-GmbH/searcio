---
name: webhead-plugin-testing
description: "Use this skill whenever adding, changing, or fixing behavior in Searcio - Fast AI Product Search for WooCommerce. Routes a change to the right test tier, states required coverage, the first run, how a test file is written, and the commands. For wp-env internals use webhead-wp-env-testing; for Playwright use webhead-e2e-testing."
license: MIT
metadata:
  author: webhead
---

# webhead Plugin Testing

Every behavior change needs a test change in the same task. Manual verification can complement tests, but it does not replace them when PHPUnit, wp-env, or Playwright can prove the behavior.

## Pick The Tier First

Three suites. Choose the cheapest one that can actually prove the change.

| Tier | Location | Runs against | Use it when |
| --- | --- | --- | --- |
| Unit | `tests/Unit` | No WordPress, no database, no Docker | The subject is pure PHP: value objects, DTOs, enums, attribute declarations, calculations |
| Integration | `tests/Integration` | Real WordPress + database in wp-env | Activation, options, capabilities, REST, cron, custom tables, hook timing, multisite |
| End-to-end | `tests/e2e/specs` | Real browser against wp-env | Admin screens, block rendering, anything where the browser is the only place the pieces meet |

Rules of thumb:

- If a unit test needs a WordPress function to pass, move it to `tests/Integration`, where the real function runs. `tests/bootstrap.php` ships with no polyfills on purpose: one belongs there only for pure logic that calls one or two WordPress helpers, added deliberately, never to keep a test in the fast suite.
- Do not re-prove in a browser what the integration suite already proved. E2E is the slowest and most fragile tier; spend it only on what a browser alone can see.

Where each recipe lives:

- A new REST route: "A New REST Route" in `webhead-wp-env-testing`.
- Behavior that differs on a network: "Multisite" in `webhead-wp-env-testing`.
- A new admin screen: "A New Admin Screen" in `webhead-e2e-testing`.

## Required Coverage

- Feature additions: test the new public behavior.
- Bug fixes: add or update a test that fails before the fix.
- REST endpoints: test who is refused, who is allowed, what an invalid payload returns, and what a valid write persists.
- Settings: test defaults, schema validation, partial updates, unknown keys, and capability checks.
- Lifecycle: test idempotent activation, ordered upgrades, uninstall policy, and destructive safeguards.
- Jobs: test schedule registration, locking, accepted arguments, and multisite policy when applicable.
- Database tables: test schema registration, table version changes, casts, query helpers, truncate/drop helpers, metadata cleanup helpers, uninstall cleanup, and blog-switch behavior where relevant.
- DTOs, value objects, and enums: test construction, normalization, invalid inputs, and exported array shapes.

Do not delete tests without explicit approval. If a test cannot reasonably be written, document the concrete reason and the remaining risk.

## First Run

Run every command in these skills from the plugin's root folder, the one with `package.json`, `composer.json` and `.wp-env.json`: wp-env finds its environment by the `.wp-env.json` in the current folder.

On a fresh checkout, in this order:

1. Docker running, PHP 8.2 or newer and Composer on the host, and the Node version that `engines` in `package.json` names.
2. `composer install`. It installs the framework from the private `webhead/wp-plugin-framework` repository, so it needs a GitHub token that can read it; when Composer asks for credentials, ask the user, never invent one. It also runs Mozart, which writes the framework into this plugin's namespace.
3. `npm install`. wp-env and Playwright are dev dependencies: before it, `npm run env:start` finds no `wp-env`.
4. `npm run build`, when `package.json` has a `build` script. The end-to-end suite drives the built bundle.
5. `npm run env:start`, then the suites below. If it does not start, or the suites run on an older WordPress than you expect, read "When It Will Not Boot" in `webhead-wp-env-testing`.

## Commands

```
composer test:unit                      # fast, no Docker
npm run env:start                       # start wp-env (Docker must be running)
npm run test:integration                # WordPress + database
npm run test:integration:multisite      # the same suite on a network
npm run test:e2e                        # Playwright (run `npm run build` first if this plugin has a build)
npm run test:php                        # integration + multisite
```

Run the narrowest useful suite first. Run a broader one when shared contracts, manifests, or bootstrap behavior changed.

The wp-env scripts use `--env-cwd=wp-content/plugins/searcio`, so the plugin directory has to be named `searcio`.

## Writing A Test

- **File names.** A test file's name ends in `Test.php`, as `Activation_Test.php` does. The PHPUnit configurations collect `tests/Unit` and `tests/Integration` by that suffix, so a test named otherwise never runs and nothing says so. Give a shared helper another ending.
- **Namespaces.** `Webhead\WP\SearchCloud\Tests\Unit\<Area>` for `tests/Unit/<Area>/`, and `Webhead\WP\SearchCloud\Tests\Integration\<Area>` for `tests/Integration/<Area>/`. `autoload-dev` in `composer.json` maps `Webhead\WP\SearchCloud\Tests\` to `tests/`.
- **The framework's classes come from this plugin's namespace**, `Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\…`, as in `Framework_Test_Case` and the generated tests. `vendor/autoload.php`, which both suites load, also answers the unprefixed `Webhead\WP\Framework\…` from the framework copy in `vendor`, but that is another class: the plugin's container does not know it, `instanceof` is false, and `getAttributes( Setting::class )` finds nothing, so a test that loops over the attributes passes having checked nothing.
- **Look up which PHPUnit is installed**: `composer show phpunit/phpunit`. It is 11.5 or 12.5, by the plugin's minimum PHP, or still 9.6 in a plugin made before framework 1.20.0 whose own tests held it back. Whichever it is, **start the name of a test method with `test`**: PHPUnit 12 does not read `@test` and PHPUnit 9 does not read `#[Test]`, and a method neither sees is left out without a word.
  - On 11.5 and 12.5, what a test says about itself is an attribute of `PHPUnit\Framework\Attributes`: `#[DataProvider( 'rows' )]`, `#[Group( 'slow' )]`, `#[Depends( 'test_first' )]`. A data provider is `public static`. Write no annotation of PHPUnit's.
  - On 9.6 they are docblock annotations, `@dataProvider`, `@group`. To move, change the annotations to attributes and the constraint in `composer.json` to `^11.5 || ^12.5` together; `composer framework:update` names the lines that hold the plugin back.
  - `@expectedDeprecated` and `@expectedIncorrectUsage` stay in the docblock on every version: WordPress's test library reads those two.
  - `getMockForAbstractClass()`, `withConsecutive()`, `$this->returnValue()`, `assertRegExp()` and `expectDeprecation()` are gone. Use `createStub()` or `createMock()`, `willReturn()`, `willReturnCallback()`, `assertMatchesRegularExpression()` and WordPress's `setExpectedDeprecated()`.
- **Set-up.** A unit test extends `PHPUnit\Framework\TestCase` and overrides `setUp(): void`. An integration test extends `Integration_Test_Case` and overrides `public function set_up(): void`, calling `parent::set_up()` first. Do not override `setUp()` there: it is what calls `set_up()`, and one that leaves out the parent call skips WordPress's transaction, so the test's rows stay. A `protected set_up()` is a fatal error.

## Which Files You May Edit

The harness is split by ownership. `composer framework:update` refreshes the framework-owned half and leaves the rest alone.

| Framework-owned — do not edit | Yours — edit freely |
| --- | --- |
| `phpunit.xml.dist`, `phpunit-integration.xml.dist`, `phpunit-integration-multisite.xml.dist` | `.wp-env.json` |
| `tests/bootstrap-framework.php` | `tests/bootstrap.php` |
| `tests/Integration/bootstrap.php` | `tests/Integration/bootstrap-extra.php` |
| `tests/Integration/wp-tests-config.php` | `playwright.config.js`, `tests/e2e/utils.js` |
| `tests/Integration/Framework_Test_Case.php` | `tests/Integration/Integration_Test_Case.php` |
| `.distignore`, `.github/workflows/run-tests.yml`, `.github/workflows/deploy.yml` | every test and spec you write, and the repository files under `.github/` |

Framework-owned files carry a `Webhead scaffold managed file` marker. Editing one and leaving the marker in place means the next update silently discards the change.

A seed-once file deleted on purpose is recreated by the next update, because "never existed" and "removed" look identical on disk. Empty it or replace its contents instead of deleting it.

## Example Tests

The generated `Example_*` tests guard themselves with `skip_unless_registered()`, because the matching registrations in `includes/Plugin.php` are commented out. Their skip messages are the to-do list. When you replace an example with real behavior, delete its test along with the example class — ship neither.

## Release Hygiene

Nothing in the test harness may reach the distributed package. `.distignore` already excludes `tests`, `phpunit*.xml.dist`, `playwright.config.js`, `.wp-env.json`, and the artifact directories, so put a new development-only file inside one of those where it fits. When it cannot go there, make `.distignore` the plugin's own in the same change: delete its marker line and add the path. `composer framework:update` then no longer refreshes it, and says so when `vendor` or `composer.json` drops out of it; a line added with the marker left in place is gone after the next update.

If this plugin was scaffolded before the harness existed, `.gitignore` may still be missing these entries. Add them by hand:

```
/artifacts/
/playwright-report/
/test-results/
.wp-env.override.json
```

## CI

`.github/workflows/run-tests.yml` runs all three suites on pull requests to the default branch and to a version branch (`1.x`), and the deploy workflow runs it before a release ships. The pull request a release goes through, from this repository's version branch to the default branch, runs no tests, because the deploy workflow runs them on the tag: its checks read "skipped", which is no fault to repair. Bring work to the version branch through a pull request of its own, which is tested. It needs a `COMPOSER_AUTH` repository secret that can read the private `webhead/wp-plugin-framework` repository; without it the first `composer install` fails.

The PHP suites run on the newest WordPress and on the oldest the plugin supports (`Requires at least` in the plugin header, read again by every `composer framework:update`). On the oldest, the plugin is loaded and must be active, alongside only the plugins its `Requires Plugins` header names, and the integration suites do not run: their test library follows the newest WordPress. A failure on that leg means the plugin uses something newer than its `Requires at least`: raise the header or stop using it, never remove the leg. The repository is checked out into a folder named `searcio`, because wp-env mounts the plugin under its folder's name.

JavaScript unit tests run in the job `JavaScript unit tests`. Give `package.json` a script named `test:js` (`"test:js": "node --test \"tests/js/*.test.mjs\""` needs no package) and the job runs it after `npm run build`, so a test may read the built bundles in `public/`. Without that script the job says so and passes. Do not write a workflow of your own for them.

## Verification Commands

- Run `composer install` on a fresh checkout before testing runtime behavior.
- A new class needs no rebuild: `Webhead\WP\SearchCloud\Foo\Bar` loads from `includes/Foo/Bar.php`, matched letter for letter, because a server tells the case apart. After changing `autoload.psr-4` in `composer.json`, run `composer framework:update`, which rewrites `includes/autoload.php`.
- Add or update the narrowest useful automated test for each changed behavior.
- Run `composer test:unit` for WordPress-free logic; it needs no Docker.
- Run `npm run env:start` then `npm run test:integration` for activation, options, capabilities, REST, cron, tables, or hook timing.
- Run `npm run test:integration:multisite` when the change touches options, tables, activation, blog switching, or capability sync.
- Run `npm run test:e2e` for admin screens, block rendering, or anything only a browser can observe.
- Lint changed PHP files with `php -l` and include `searcio.php` and `includes/Plugin.php` in that pass.
- Confirm the plugin header still reflects minimum WordPress, minimum PHP, and required-plugin slugs.
- Confirm Site Health and admin notices report unmet requirements when a required plugin is missing or inactive.
- Validate multisite behavior when changes touch options, database tables, activation, blog switching, or capability sync.
- Run `npm install` and `npm run build` after JavaScript, block-editor, or admin UI changes, and before the end-to-end suite.
- Open the settings UI in a browser and verify card title sizing, nested card variants, keyboard focus, and responsive wrapping.
- Check every state of a screen, not the screen at rest: click each action, open each overlay, make a field wrong, empty the list, narrow the window, and switch to a right-to-left language.
- For every admin page you add, copy the two tests of `tests/e2e/specs/settings-page.spec.js` that measure a screen: `is drawn by the page shell and fills the frame it is given` (at 2400px wide the screen fills its frame, so it starts and ends where the settings screen does) and `leaves a gap between everything it stacks` (nothing a screen stacks touches what is above it). In the copy change `PAGE_QUERY`, `ROOT_SELECTOR` and the `bundle.settings.js` of each `test.skip()` guard to the new page's. A copy that keeps the guard skips on the new page, and one that keeps `PAGE_QUERY` measures the settings screen again: either way the run stays green and proves nothing.
- Open every admin screen you added beside the settings screen, at a width above 1920px as well as on a phone, and measure both: same left edge, same width, same header. A frame that stops growing at some maximum looks right on any screen narrower than that maximum.
- Verify REST routes still use `searcio/v1` and permission callbacks remain explicit.
