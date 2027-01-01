---
name: webhead-e2e-testing
description: "Use this skill when writing or debugging Searcio - Fast AI Product Search for WooCommerce's Playwright end-to-end specs: tests/e2e, playwright.config.js, admin authentication, seeding data for the browser, a new admin screen, flaky specs, or a spec that cannot find its element."
license: MIT
metadata:
  author: webhead
---

# webhead End-to-End Testing

Playwright drives a real browser against the wp-env tests site. It is the slowest and most fragile tier, so it earns its place only where the browser is the sole place the pieces meet: an admin screen actually rendering, a block actually appearing on a page, a save round-tripping through REST and surviving a reload.

## Running It

From the plugin's root folder, once the steps of "First Run" in `webhead-plugin-testing` are done:

```
npm run env:start
npm run build          # only if package.json has a build script; E2E drives the built bundle
npm run test:e2e
npm run test:e2e:headed
```

Start the tests site first. When nothing answers on its port, Playwright runs the base config's web server command, which calls a `wp-env` npm script this plugin does not have, and npm stops with `Missing script: "wp-env"`.

Every run starts with `playwright install`, which downloads Playwright's browsers the first time. Once they are there, `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` skips that step. A test may take 100 seconds; the `TIMEOUT` environment variable sets another limit, in milliseconds.

Target one spec or one test:

```
npm run test:e2e -- tests/e2e/specs/smoke.spec.js
npm run test:e2e -- --grep "saves a setting"
```

Specs run against the wp-env **tests** site, `http://localhost:8889` unless you move it, not the development site on 8888. `npm run test:e2e` reads the tests port from `.wp-env.json`, `.wp-env.override.json` and `WP_ENV_TESTS_PORT`, so moved ports need nothing more. Set `WP_BASE_URL` only to drive another site.

## Fixtures

`tests/e2e/utils.js` re-exports `test` and `expect` from `@wordpress/e2e-test-utils-playwright`. Import from there, never from `@playwright/test` directly, or you lose the fixtures.

| Fixture | Use |
| --- | --- |
| `admin` | `visitAdminPage( 'admin.php', 'page=searcio' )` |
| `page` | The Playwright page |
| `requestUtils` | REST calls as an administrator: `createPost()`, `rest()`, and `deleteAllPosts()`, `deleteAllUsers()` and the other `deleteAll*()` methods to clean up |
| `editor` | Block editor interactions |

Authentication is already handled: the base config's global setup signs in as an administrator and stores the session. To test as a logged-out visitor, opt out explicitly:

```js
test.use( { storageState: { cookies: [], origins: [] } } );
```

## Seeding Data

Prefer `requestUtils`: it is fast and runs over REST. It does not delete what it creates, and the tests site keeps its posts, users and settings from one run to the next, unlike the integration suite's tables. Delete what a spec made in `afterAll`, and never assume a fresh site. `npx wp-env reset tests` starts the site over.

```js
test.afterAll( async ( { requestUtils } ) => {
	await requestUtils.deleteAllPosts();
} );

test( 'shows the notice on a published post', async ( { page, requestUtils } ) => {
	const post = await requestUtils.createPost( { title: 'T', content: '…', status: 'publish' } );

	await page.goto( post.link );
} );
```

Use `wpEvalFile()` from `tests/e2e/utils.js` only for what REST cannot reach: custom table rows, serialized builder payloads such as Elementor's `_elementor_data`, and post meta no endpoint exposes. Put the PHP script in `tests/e2e/` and print what the spec needs on stdout.

## Writing Specs That Do Not Flake

- Assert with web-first assertions (`await expect( locator ).toBeVisible()`). They retry. `waitForTimeout` does not, and a fixed sleep is always either too short on CI or wasted locally.
- Give a wait for what a request brings (the fields of a screen, a save, a reload, a new window: `waitForEvent( 'page', LOADED )`) `{ timeout: 60000 }`, as `LOADED` in the generated specs does. The default is 5 seconds, and one request to a wp-env site on a slow disk takes 5 to 17.
- Never assert on a server-rendered placeholder that React later replaces. Wait for the hydrated control instead.
- Prefer role and label locators (`getByRole`, `getByLabel`) over CSS. They survive markup changes and they fail loudly when accessible naming regresses — which is itself worth catching.
- Each spec must set up its own state. Specs share one site and the run order is not guaranteed. If a spec changes a global setting, restore it in `afterAll`.
- Keep one behavior per test. A test that walks through five screens tells you nothing useful when it fails on step four.

## A New Admin Screen

When the plugin has a React admin screen, `tests/e2e/specs/settings-page.spec.js` is the spec to copy for every admin screen you add. Change three values to those of the new page class, the one `register_admin_pages()` in `includes/Plugin.php` adds:

- `PAGE_QUERY`: `page=` and its `get_menu_slug()`;
- `ROOT_SELECTOR`: `#` and its `get_root_element_id()`;
- the bundle in every skip guard: `bundle.settings.js` becomes its `get_asset_key()` and `.js`.

A guard left on `bundle.settings.js` never finds that script on another page, so every test of the copy skips and the run stays green. Keep `is drawn by the page shell and fills the frame it is given` and `leaves a gap between everything it stacks` in the copy: they measure what the `AdminPage` shell promises every screen. Replace the settings-specific tests with the screen's own. Read a skip as a failure until its message says why.

## Skipping Honestly

A spec whose subject is not enabled must skip with a message that says what to do, rather than fail:

```js
test.skip( ! ( await isBlockRegistered( requestUtils ) ), 'Example_Block is not registered. Uncomment its Blocks_Manager registration in includes/Plugin.php and run `npm run build`.' );
```

`isBlockRegistered()` is defined in `tests/e2e/specs/block.spec.js`, not in `utils.js`; copy it with the line.

Use `isPluginActive( requestUtils, 'elementor' )` for specs that need a companion plugin, so the suite still passes on an install without it.

## Viewports

`playwright.config.js` runs every spec in five projects: `desktop-chrome`, `mobile-chrome` (Pixel 5), `desktop-firefox`, `desktop-webkit` (Safari) and `mobile-safari` (iPhone 13). Write a spec once, for all of them: no viewport of its own, no test that only one engine passes. `npm run test:e2e -- --project=desktop-chrome` runs one project while you work; `npx playwright install` puts the three engines on the machine once. The CI runs one job per engine from these projects, so a project added here is run there with no change to the workflow.

## Debugging

- `npm run test:e2e:headed` to watch it run.
- Traces, screenshots, and videos for failures land in `artifacts/`. CI uploads that directory when the job fails.
- `await page.pause()` opens the Playwright inspector.
- Check the browser console for a React mount failure before suspecting the selector: an unbuilt or unenqueued bundle looks exactly like a missing element.
- Global setup times out signing in, or every admin page shows "Database Update Required" — the tests site's database is from the WordPress release before. With no `core` in `.wp-env.json`, the first start after a release brings that release's files onto the site wp-env keeps, and does not upgrade its database. Run `npx wp-env run tests-cli wp core update-db`.
- A `503` on every request, with "Briefly unavailable for scheduled maintenance" in the failure's page snapshot, is WordPress updating itself, not this plugin. `.wp-env.json` sets `AUTOMATIC_UPDATER_DISABLED` so a new environment does not start one; keep that constant when editing the file. wp-env writes it when it sets the site up, which a start does only while online.
- Global setup fails before the first spec, and the tests site shows WordPress's installer — the site was never set up, which happens when wp-env was offline. See `wp-env is offline` under "When It Will Not Boot" in `webhead-wp-env-testing`.
