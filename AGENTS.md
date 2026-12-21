# Project Instructions

Use this file as the top-level operating manual for AI-assisted work in this repository. The plugin was scaffolded with the webhead WordPress Plugin Framework, so the framework conventions are part of the public contract of the project.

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

## Read First

- At the start of every task, read the active top-level guide file and the relevant skill files under `.agents/skills/`.
- Read `.agents/skills/webhead-plugin-architecture/SKILL.md` before changing PHP services, hooks, database code, or plugin bootstrap behavior.
- Read `.agents/skills/webhead-plugin-testing/SKILL.md` before changing behavior or finalizing verification.
- Read `.agents/skills/webhead-wp-env-testing/SKILL.md` before writing or debugging tests under `tests/Integration`, the wp-env bootstrap, or `.wp-env.json`.
- Read `.agents/skills/webhead-e2e-testing/SKILL.md` before writing or debugging Playwright specs under `tests/e2e`.
- Read `.agents/skills/webhead-plugin-quality/SKILL.md` before changing WordPress runtime behavior, translations, releases, or security-sensitive surfaces.
- Read `.agents/skills/webhead-scaffold-maintenance/SKILL.md` before changing generated files, package manifests, or framework update flows.
- Read `.agents/skills/webhead-verify-before-you-write/SKILL.md` before writing code against any package and before saying that anything works. It lists mistakes that were made with this framework, and nearly all of them failed without an error.
- Read `.agents/skills/webhead-design-system/SKILL.md` before choosing a WordPress component or writing any admin UI, token, card, tab, form, or saving behaviour. It carries the current status of every component, which moves faster than memory does.
- Read `.agents/skills/webhead-react-admin/SKILL.md` before changing admin UI, asset loading, DataViews tables, or REST/UI integration.
- Read `.agents/skills/webhead-frontend/SKILL.md` before changing frontend React UI, frontend reset CSS, conditional frontend asset loading, responsive behavior, or accessibility.
- Read `.agents/skills/webhead-elementor-widgets/SKILL.md` before changing Elementor widgets, controls, live preview templates, style controls, or widget asset loading.
- When using Codex, also read `.codex/instructions.md` before editing.
- When using Claude, activate the relevant mirrored skill under `.claude/skills/` before editing plugin code.

## Skills Activation

- This project has domain-specific skills in `.agents/skills/`.
- Use `webhead-plugin-architecture` for PHP architecture, services, hooks, REST, lifecycle, and multisite work.
- Use `webhead-plugin-testing` before changing behavior or finalizing verification.
- Use `webhead-react-admin` for React, DataViews, block-editor, asset loading, or REST/UI contracts.
- Use `webhead-frontend` for frontend React UI, scoped reset CSS, conditional frontend asset loading, responsive behavior, or accessibility.
- Use `webhead-elementor-widgets` for Elementor widget controls, live previews, style tabs, responsive controls, or widget asset loading.
- Use `webhead-plugin-quality` for security, translations, release checks, diagnostics, and plugin-check readiness.
- Use `webhead-scaffold-maintenance` for framework update merges and generated manifest changes.
- Use `webhead-verify-before-you-write` before writing code against any package and before saying that anything works.

## How This Plugin Is Built

- The framework is the Composer package `webhead/wp-plugin-framework`, kept in `require-dev`. `composer install` copies it with Mozart into `includes/Dependencies` under this plugin's namespace, so a framework class `Webhead\WP\Framework\X` is `Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\X` here, and League Container is `Webhead\WP\SearchCloud\Dependencies\League\Container\Container`. Rewrite every `use` line you copy from the framework's documentation that way: the unprefixed name does not exist on a site.
- Read the framework's code in `vendor/webhead/wp-plugin-framework/src` and its guides in `vendor/webhead/wp-plugin-framework/docs/en/` rather than recalling them. Both are there after `composer install`.
- A fresh clone runs nothing until it is built: `includes/Dependencies/` and `public/` are not in git. Run `composer install`, which needs read access to the framework's private GitHub repository (`repositories` in `composer.json`), then `npm install` and `npm run build`.
- `includes/Plugin.php` extends `Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Foundation\Plugin`. While it boots, the base class calls these protected methods, in this order: `register_service_providers()`, `register_admin_pages()`, `register_dashboard_widgets()`, `register_capabilities()`, `register_blocks()`, `register_shortcodes()`, `register_elementor()`, `register_settings()`, `register_requirements()`, `register_updates()`, `configure_diagnostics_commands()`, `configure_activity_log()`, `configure_logger()`, `register_jobs()`, `register_tables()`, `register_upgrade_steps()`, `configure_uninstall()`, `register_health_tests()`, `register_diagnostics()`, `register_hooks()`. Each does nothing until `includes/Plugin.php` overrides it with the same signature, taking its manager and the `Container` as the methods already in the file do. A method the file does not have yet is added to it, not looked for.
- `register_updates()` is called only in a build that keeps the `updates` module, and `configure_diagnostics_commands()` only in one that keeps `command-runner`: `extra.webhead.exclude-modules` in `composer.json` names what a build leaves out.
- `uses_network_options()`, `supports_multisite()`, `upgrades_after_update()` and `get_woocommerce_feature_compatibility()` are switches, overridden the same way.
- Services go into the container in `register_service_providers()`, which runs first, and objects with hooks are registered in `register_hooks()`, which runs last. Each framework manager is in the container twice as one object: under a key such as `'database_manager'` and under its class, `Database_Manager::class`.

## Where To Start

- **A setting:** a `public const` with `#[Setting( … )]` in `includes/Settings/Plugin_Settings.php`, its translated label in `labels()` and its tab in `sections()`. The settings screen draws it and the settings route serves it. `tests/Unit/Settings/Plugin_Settings_Test.php` checks that a text setting says what it holds.
- **A REST route:** a class in `includes/Routing/` that extends `Rest_API`, returns `searcio/v1` from `get_rest_namespace()` and declares each route as `#[Route( '/path', methods: 'GET', permission_callback: 'can_…', args: [ … ] )]`, as `includes/Routing/Settings_Endpoint.php` does. Bind it in `register_service_providers()` and pass it to `$hooks_manager->register()` in `register_hooks()`.
- **A hook:** a class whose public methods carry `#[Action( 'hook' )]` or `#[Filter( 'hook' )]`, registered the same way. Name the plugin's own hooks `searcio_{area}_{name}`.
- **An admin page:** a class like `includes/Admin/Settings_Page.php` that extends `Page`, bound in `register_service_providers()` and added with `$page_registry->add()` in `register_admin_pages()`, with an entry of its own in `webpack.config.js` and a React root drawn by `AdminPage`. "Adding a page" in `.agents/skills/webhead-design-system/references/screens.md` has every step.
- **A table:** a class in `includes/Database/Tables/` that extends `Table`, with `get_table_name()`, `get_table_schema()` and `get_version()`, as `Example_Table.php` there does. Put it in the container with `addShared()` and pass it to `$database_manager->register_table()` in `register_tables()`. Raise `get_version()` with every change to the schema.
- **Writing rows:** `$table->insert( $data )`, `$table->insert_get_id( $data )` for the new id, `$table->query()->where( 'id', $id )->update( $data )`, `$table->query()->where( 'id', $id )->delete()` and `$table->query()->upsert( $rows, 'email' )`. Writes that belong together go in `$database_manager->transaction()`.
- **A job:** a class with `#[Cron_Event( hook: 'searcio_<name>', recurrence: 'hourly' )]` that implements `Job`, as the scaffold's `includes/Jobs/Example_Job.php` does while the plugin still has it. Bind it and pass it to `$jobs_manager->register_provider()` in `register_jobs()`.
- **A data change on update:** a class that implements `Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Contracts\Lifecycle\Upgrade_Step` (`version()` and `run()`), added with `$upgrade_runner->register()` in `register_upgrade_steps()`. It runs once, on the first request after `VERSION` reaches its `version()`.
- **A shortcode:** a class in `includes/Shortcodes/` that extends `Abstract_Shortcode`, as `Example_Shortcode.php` there does, registered with `$shortcode_manager->register()` in `register_shortcodes()`. One that mounts React follows `webhead-frontend`.
- **A block:** `blocks/<name>/block.json` and `render.php`, and a provider in `includes/Blocks/` with `#[Block]`, as `blocks/example-notice/` and `Example_Block.php` are, registered with `$blocks_manager->register_provider()` in `register_blocks()`. Its editor script is `src/blocks/<name>/index.js`, with an entry in `webpack.config.js`.
- **Removing data on uninstall:** in `configure_uninstall()`, `$uninstall_manager->set_policy( Uninstall_Manager::POLICY_DELETE_DATA )` and the cleanups, such as `register_database_tables_cleanup( $container->get( Database_Manager::class ) )` and `register_metadata_cleanup()`. Under the default `keep_data` nothing is removed.
- **Updates:** WordPress.org updates this plugin. It leaves the `updates` module out (`extra.webhead.exclude-modules` in `composer.json`) and takes nothing from Central.
- **Tests:** `webhead-plugin-testing` picks the tier. `composer test:unit` needs no Docker; `npm run env:start`, then `npm run test:integration` and `npm run test:integration:multisite`; `npm run build`, then `npm run test:e2e`.
- **A release:** the steps under Release Checks in `webhead-plugin-quality`, ending with `composer framework:package -- --tag=<version>`.
- **A framework update:** `composer update webhead/wp-plugin-framework`, then `composer framework:update`; `webhead-scaffold-maintenance` has the rest.

## Who Owns Which File

- A file is the framework's when it carries the `Webhead scaffold managed file` line. The AI guidance is the framework's as well, though it has no such line: whichever of `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.codex/instructions.md`, `.cursor/rules/plugin-development.mdc`, `.clinerules/plugin-development.md`, `.windsurf/rules/plugin-development.md` and `.github/copilot-instructions.md` the plugin has, and every `webhead-*` skill under `.agents/skills/` and `.claude/skills/`. `composer framework:update` rewrites all of them whole, and an edit to one is gone after the next update.
- Do not edit the guidance. Write what is true only of this plugin in a skill of its own, `.agents/skills/searcio-<topic>/SKILL.md` with the `name` and `description` front matter the `webhead-*` skills have, and a copy under `.claude/skills/` for Claude. No update touches a skill it did not write, and Read First sends every agent to the skills under `.agents/skills/`.
- Everything else is this plugin's. `composer.json` and `package.json` are merged, not replaced: the update changes the framework's entries and keeps the plugin's.
- To keep a version of your own of `phpcs.xml`, `phpstan.neon`, `.editorconfig`, `webpack.config.js`, `.distignore` or a framework component under `src/components`, delete its marker line: the update then leaves that file alone, and no longer brings it up to date. A `.distignore` of your own must keep `vendor` and `composer.json` listed; the update says so when it does not. Never do that to `includes/autoload.php`, the other test harness files `webhead-plugin-testing` lists as framework-owned, or a workflow under `.github/workflows`: the framework relies on them as it wrote them.
- `includes/Dependencies/` is written by `composer install` and `public/` by `npm run build`. Edit neither: change what they are built from.

## Important Paths

- `searcio.php` is the WordPress entrypoint: it loads `includes/autoload.php` (never `vendor/autoload.php`), defines `VERSION`, `PLUGIN_SLUG` and the other constants, and boots `includes/Plugin.php`.
- `includes/autoload.php` loads this plugin's classes and the framework bundled in `includes/Dependencies`. It is framework-owned and written from `autoload.psr-4` in `composer.json`.
- `includes/Plugin.php` is the runtime source of truth. It extends the framework's `Foundation\Plugin` and overrides the methods that register services, hooks, settings, capabilities, admin pages, jobs, tables, upgrade steps, uninstall cleanup, health checks and update sources (see How This Plugin Is Built).
- `vendor/webhead/wp-plugin-framework/src` is the framework's code and `vendor/webhead/wp-plugin-framework/docs/en/` its guides, after `composer install`.
- `includes/Capabilities/Plugin_Capabilities.php` is the default capability map for admin, REST, and optional network-admin guards.
- `includes/Settings/Plugin_Settings.php` is the single source of truth for settings metadata, defaults, schema, and REST exposure.
- `.agents/skills/webhead-plugin-architecture/SKILL.md` is the high-level architecture and container guide.
- `.agents/skills/webhead-plugin-testing/SKILL.md` routes a change to the right test tier and defines required coverage.
- `.agents/skills/webhead-wp-env-testing/SKILL.md` covers the wp-env integration suite, its bootstrap, transactions, and multisite runs.
- `.agents/skills/webhead-e2e-testing/SKILL.md` covers Playwright specs, fixtures, seeding, and flake control.
- `tests/Unit`, `tests/Integration`, and `tests/e2e/specs` hold the three test tiers.
- `.agents/skills/webhead-design-system/SKILL.md` covers component choice, design tokens, cards, tabs, typography, elevation, radius, layout, saving, errors, and destructive actions.
- `.agents/skills/webhead-react-admin/SKILL.md` covers React, DataViews, block-editor, asset loading, and REST/UI contracts.
- `.agents/skills/webhead-frontend/SKILL.md` covers frontend React surfaces, scoped reset CSS, conditional asset loading, responsiveness, and accessibility.
- `.agents/skills/webhead-elementor-widgets/SKILL.md` covers Elementor widget controls, live previews, style tabs, responsive controls, and widget-specific asset loading.
- `.agents/skills/webhead-plugin-quality/SKILL.md` covers WordPress runtime quality, security, translations, and release checks.
- `.agents/skills/webhead-scaffold-maintenance/SKILL.md` covers framework update and generated-manifest merge behavior.
- `includes/Admin/Settings_Page.php` handles admin-page registration and asset bootstrapping for the React UI.
- `src/components/AdminPage.js` is the page shell every admin screen is drawn by, and is framework-owned. `src/admin/settings/*` is the settings screen, `src/settings/store/*` its data flow, and `src/components/Default/default.scss` this plugin's own card variants and tokens.
- `blocks/example-notice/block.json` is the source of truth for the example block metadata.
- `src/blocks/example-notice/index.js` is the editor entrypoint for the example block.
- `includes/Routing/` contains REST endpoints and permission contracts.
- `includes/Database/Tables/` contains custom table definitions and query entrypoints.

## Working Model

- `searcio.php` is only the WordPress entrypoint and bootstrap file.
- `includes/Plugin.php` is the runtime source of truth for services, hooks, database tables, compatibility integrations, and multisite behavior.
- The framework already provides abstractions for hooks, REST routing, database tables, options, compatibility, and multisite support. Reuse those abstractions before introducing new patterns.
- Compatibility with multisite, WPML, Polylang, and Wordfence is mandatory and must survive every change.
- Write the company/brand name as `webhead` in lowercase in prose, UI copy, documentation, and generated guidance. Preserve existing case only for code identifiers, PHP namespaces/classes, Composer package names, constants, and third-party proper nouns.
- Read and write the database through the framework's query builder, never with SQL for `$wpdb`: `$table->query()` for a table of this plugin, `$database_manager->query( 'posts' )` for a table of WordPress, and WordPress's own API (`WP_Query`, the metadata and options APIs) wherever it can say the query. A filter that takes SQL, such as `posts_where`, gets `->to_prepared_where_sql()`.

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

## Required Workflow

1. Read the active agent guide and the relevant `.agents/skills/*/SKILL.md` files before editing anything.
2. Identify the affected public contracts first: plugin slug, namespace, text domain, hook prefix, cache group, REST paths, table names, option keys, and capability names.
3. Decide which automated test must be added or updated before implementing the final code.
4. Implement the change inside the existing framework pattern instead of introducing a parallel bootstrap, hook, routing, or database system.
5. Use DTO/value objects or PHP enums when a reusable cross-layer contract appears.
6. Keep multisite, WPML, Polylang, and Wordfence compatibility as a hard requirement.
7. Keep non-table upgrades in `register_upgrade_steps()` and uninstall behavior in `configure_uninstall()`.
8. Run verification, then update `README.md` if the developer contract changed. Do not edit this file, the other agent files or a `webhead-*` skill: `composer framework:update` rewrites them whole. Put what is true only of this plugin in a skill of its own (see Who Owns Which File).
9. If a JavaScript surface changes, validate PHP registration and build output in the same change.

## Do

- Treat `includes/Plugin.php` as the runtime source of truth.
- Register shared services in the container before trying to use them elsewhere.
- Register WordPress hooks through hookable classes and the framework hook manager.
- Prefer framework managers for dependencies, settings, capabilities, jobs, cache, filesystem, diagnostics, and lifecycle work.
- Keep identifiers stable across the plugin: slug, namespace, text domain, hook prefix, cache group, REST namespace, table-version key, and capability names.
- Keep compatibility code defensive when optional third-party plugins are inactive.
- Add or update automated tests in the same change for every behavior, REST/UI contract, lifecycle path, or bug fix you touch, in the tier `webhead-plugin-testing` picks: `tests/Unit`, `tests/Integration` or `tests/e2e/specs`.
- Create focused DTO/value object classes for reusable payloads that cross services, REST endpoints, tables, or UI boundaries.
- Create PHP enums for finite states, modes, policies, or option values instead of spreading string literals through the codebase.
- Draw every admin screen with `src/components/AdminPage.js`, as the settings screen is. The shell owns the header, the page padding and the width, so two screens drawn by it start at the same place and are equally wide; pass `tabbed` when the content opens with a tab strip.
- Use `@wordpress/dataviews` for admin tables, imported from `src/components/DataViews.js` so that its stylesheet comes with it, and keep search, filtering, sorting, and pagination server-driven.
- Use recommended `@wordpress/ui` primitives for generated admin UI: `Card.Root`, `Card.Header`, `Card.Title`, `Card.Content`, `Tabs.Root`, `Tabs.List`, `Tabs.Tab`, `Tabs.Panel`, `Text`, `Stack`, `Skeleton`, `InputControl`, `CheckboxControl`, and the compound `Notice` (`Notice.Root` with `intent`). On a screen saved by its button a boolean is a `CheckboxControl`; a `SwitchControl` says a change takes effect at once, and belongs on a surface that saves as you go. Choose per component by its Storybook status, not per package: `Button` stays on `@wordpress/components`.
- Hold more than one element inside a `Card.Content`, a tab panel, or a fragment in a `Stack` with a `gap` token. `Card.Content` pads itself and does not space its children, so two elements written one after the other touch. Put buttons in a row `Stack` of their own, and never `align="start"` on the column.
- Put titles inside `Card.Header` with `Card.Title`; use the `render` prop for semantic heading levels.
- Use `Text` variants such as `heading-xl`, `heading-lg`, `heading-md`, `body-md`, and `body-sm` instead of hard-coded admin font sizes.
- Use webhead card variants by depth. The surface of the `AdminPage` shell is the first level, so a card straight on it, as every settings card is, takes `searcio-card--dotted`; a card inside that takes `searcio-card--secondary`; and `searcio-card--grid` is only for a surface that is meant to look different.
- Follow WordPress Design System radius and elevation guidance: use card/container radius tokens, and take elevation from the `--wpds-shadow-outer-*` tokens of `@wordpress/theme`: `-xs` for cards and grouped content, `-sm` for tooltips and snackbars, `-md` for menus and popovers, `-lg` for modals, dialogs and drawers. Not the `$elevation-*` variables of `@wordpress/base-styles`, which do not follow a darker theme; `--wpds-elevation-*` does not exist and stops the build.
- Use WordPress Design System tokens by purpose: semantic colors for foreground/background/stroke states, `Text` variants or typography tokens for text, radius tokens by container size, and motion tokens for duration/easing. Write a token bare and never set one: the build writes its fallback and stops on a name `@wordpress/theme` does not define.
- Follow the save pattern of the design-system skill (`references/patterns.md`): one primary Save button, busy while saving, disabled only when there is nothing to save and with no tooltip to say so (a tooltip reaches neither a screen reader nor a touch screen); invalid fields do not disable it, and clicking it shows each error below its field and moves focus to the first; a successful save is confirmed by `showToast()` from `src/toast.js`, which raises one of WordPress's own snackbars that the AdminPage shell draws; a failed or partial save is one `Notice` at the top of the form, carrying the reason the REST API gave, with "Try again" and the edits kept; and leaving with unsaved edits asks first.
- Follow destructive-action guidance: no destructive styling for reversible non-visible changes, `ConfirmDialog` for visible but undoable changes, and a non-dismissible modal with an `isDestructive` primary action for irreversible changes.
- Choose `Badge` intent by attention priority: prefer `none` or plain text for normal states, then `stable`, `draft`, `informational`, `low`, `medium`, or `high` only when the view needs that emphasis.
- Use higher-level controls or `DataForm` before low-level form primitives, keep tab panels as `Tabs` instead of link lists, and use tooltips only as visual labels with accessible trigger names.
- Keep large tab sets responsive with a horizontally scrollable `Tabs.List`, token spacing, visible focus, and browser checks at desktop and mobile widths. The shell draws the strip of a `tabbed` page full-bleed with a light bottom border; do not style it per screen.
- List the sections of a tab that has more than about five down the side with `src/components/SectionList.js`, each entry carrying its name and its state, rather than stacking them down the page or folding them into collapsible cards. Do not build a vertical tab list of your own.
- When the WordPress Design System does not cover something, stop and ask before working around it: name the component, token, or page and what is missing, and let the person decide.

## Don't

- Do not rename the plugin by hand: run `wh-plugin rename`, or `vendor/bin/webhead scaffold:rename` where the global CLI is not installed. The slug in `PLUGIN_SLUG` names everything a site stores, and changing it, the namespace, the hook prefix, the cache group or the REST namespace on a released plugin leaves that data behind.
- Do not scatter raw `add_action()` or `add_filter()` calls through unrelated files when a centralized hookable class is more appropriate.
- Do not bypass framework managers for schema registration, settings writes, scheduled jobs, cache invalidation, or lifecycle cleanup.
- Do not assume WPML, Polylang, or Wordfence are active.
- Do not assume the plugin will only run on single-site WordPress.
- Do not hardcode environment-specific absolute paths, URLs, or credentials into the plugin.
- Do not edit generated or built assets without updating the source that owns them.
- Do not skip tests when PHPUnit, the wp-env suites, or Playwright can cover the change.
- Do not edit a file carrying the `Webhead scaffold managed file` marker, nor the AI guidance: `composer framework:update` rewrites both. For the test harness, use `tests/Integration/bootstrap-extra.php` and `Integration_Test_Case` instead. Who Owns Which File names the managed files that may be made the plugin's own by deleting their marker line.
- Do not add WordPress function polyfills to `tests/bootstrap.php` to force a test into the unit tier; move the test to `tests/Integration`.
- Do not ship the test harness: keep `tests`, `phpunit*.xml.dist`, `playwright.config.js`, and `.wp-env.json` listed in `.distignore`.
- Do not use `Heading`, `Text`, `Card`, `TabPanel`, `Notice`, `InputControl`, `SelectControl`, `CheckboxControl`, or `Flex` from `@wordpress/components` in new React admin code: each is not-recommended and has a recommended `@wordpress/ui` replacement.
- Do not override a component through its internal class names, hard-code a colour or a spacing, set a `--wpds-*` property, or file issues or pull requests on Gutenberg to get around a gap in the design system. Ask first.
- Do not fix wp-admin typography drift by adding arbitrary CSS `font-size` values to generated admin styles.
- Do not give an admin screen a frame of its own. A wrapper with its own `max-width`, padding or header makes that screen narrower than, or offset from, the ones `AdminPage` draws.
- Do not add a directory for later, a `.gitkeep`, or an `index.php` that only says "Silence is golden", and do not leave a directory behind once its files are gone.
- Do not keep a generated `Example_*` file, or its test, that the plugin does not use.

## Verification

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
