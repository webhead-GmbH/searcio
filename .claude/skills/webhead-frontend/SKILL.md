---
name: webhead-frontend
description: "Use this skill when changing frontend React surfaces, frontend asset loading, frontend component reset styles, shortcodes/blocks that mount React UI, responsive behavior, or frontend accessibility in Searcio - Fast AI Product Search for WooCommerce."
license: MIT
metadata:
  author: webhead
---

# webhead Frontend

Frontend UI can run inside aggressive theme, page-builder, and Elementor CSS. Treat frontend rendering, scoped reset CSS, asset loading, responsiveness, and accessibility as one contract.

## Source Paths

- PHP prints a surface where WordPress asks for it: a shortcode class in `includes/Shortcodes/` registered in `register_shortcodes()`, a block provider in `includes/Blocks/` registered in `register_blocks()`, or an Elementor widget in `includes/Elementor/Widgets/` registered in `register_elementor()`, each in `includes/Plugin.php`.
- A surface's React entry is `src/frontend/<name>/index.js`, with its stylesheet beside it as `src/frontend/<name>/<name>.scss`. Not `style.scss`: the build moves a file of that name to `public/style-<entry>.css`. The entry is a line `'frontend.<name>'` among the entries of `webpack.config.js`, and the build writes `public/frontend.<name>.js`.
- `src/components/Default/frontend-reset.scss` is the scoped reset and `src/components/Default/frontend-overlays.js` marks the overlays it scopes. Both are framework-owned: load them, never edit them.
- References the scaffold wrote, while the plugin still has them: `includes/Shortcodes/Example_Shortcode.php`, `blocks/example-notice/` with `includes/Blocks/Example_Block.php` and `includes/Elementor/Widgets/Example_Widget.php`.

## A surface in a shortcode, start to finish

Four files, a line in `webpack.config.js` and two registrations in `includes/Plugin.php`; `cards`
stands for the surface's name. The rules below say why each line is there.

1. **The entry**, `src/frontend/cards/index.js`, with a line for it in the `entry` map of
   `webpack.config.js`: `'frontend.cards': path.resolve( process.cwd(), 'src', 'frontend', 'cards', 'index.js' ),`.
   It mounts every root of the surface on the page in a `ThemeProvider` without `isRoot`. The
   registry prints the script in the footer, after every root, so it mounts as soon as it runs. An
   entry printed in the head waits with `domReady()` from `@wordpress/dom-ready`, which the plugin
   then adds to its `package.json`; never with a `DOMContentLoaded` listener of its own.

```jsx
import { createRoot } from '@wordpress/element';
import { ThemeProvider } from '@wordpress/theme';

import '@wordpress/theme/design-tokens.css';
// The surface draws a Button and a Popover of @wordpress/components.
import '@wordpress/components/build-style/style.css';
import '../../components/Default/frontend-overlays';
import './cards.scss';

import Cards from './Cards';

document.querySelectorAll( '[data-webhead-frontend-root][data-searcio-surface="cards"]' ).forEach( ( root ) => {
    createRoot( root ).render(
        <ThemeProvider color={ { primary: '#101010' } }>
            <Cards title={ root.dataset.title } />
        </ThemeProvider>
    );
} );
```

2. **The surface**, `src/frontend/cards/Cards.js`: a component drawn by the rules of
   `webhead-design-system`, with a class beginning `searcio-` on every element of its own.
3. **Its stylesheet**, `src/frontend/cards/cards.scss`, which loads the reset for what the surface
   draws. Not `style.scss`: the build moves every `style.*` into `public/style-frontend.cards.css`.

```scss
@use '../../components/Default/frontend-reset' as reset with (
	$components: ( button, popover ),
	$marked-overlays: true,
);

#{reset.$root} .searcio-cards__title {
	margin: 0;
}
```

4. **The shortcode**, `includes/Shortcodes/Cards_Shortcode.php`. It enqueues the entry and returns
   the root, with the attributes as `data-*` and a fallback for the moment before the script runs:

```php
<?php

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Shortcodes;

use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Assets\Asset_Registry;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Shortcodes\Abstract_Shortcode;

defined( 'ABSPATH' ) || exit;

final class Cards_Shortcode extends Abstract_Shortcode {
	public function __construct( private Asset_Registry $assets ) {}

	public function tag(): string {
		return 'searcio-cards';
	}

	/**
	 * @return array<string, mixed>
	 */
	public function defaults(): array {
		return [ 'title' => '' ];
	}

	/**
	 * @return array<string, array<string, mixed>>
	 */
	public function schema(): array {
		return [ 'title' => [ 'type' => 'string' ] ];
	}

	/**
	 * @param  array<string, mixed>  $attributes
	 */
	public function render( array $attributes = [], ?string $content = null, string $tag = '' ): string {
		$this->assets->enqueue( 'frontend.cards' );

		return sprintf(
			'<div data-webhead-frontend-root="" data-searcio-surface="cards" data-title="%1$s"><p>%2$s</p></div>',
			esc_attr( (string) $attributes['title'] ),
			esc_html( (string) $attributes['title'] )
		);
	}
}
```

5. **The registrations**, in `includes/Plugin.php`, with `use` lines for the shortcode class and
   for `Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Assets\Asset_Registry`. A plugin generated without shortcodes has
   no `register_shortcodes()` yet: add it as written here.

```php
// In register_service_providers():
$container->add( 'cards_shortcode', Cards_Shortcode::class )->addArgument( Asset_Registry::class );

protected function register_shortcodes( Shortcode_Manager $shortcode_manager, Container $container ): void {
	$shortcode_manager->register( $container->get( 'cards_shortcode' ) );
}
```

Then test it in `tests/Integration/Shortcodes/` through `do_shortcode()`: the root is printed, each
attribute is escaped, and an attribute the shortcode does not declare does not reach the page. Run
`npm run build`, put `[searcio-cards title="Our rooms"]` on a page, and go through
Verification below.

## Rules

- Build frontend UI with WordPress React and WordPress component packages. PHP should render only the mounting container, data attributes, and fallback content when needed; do not hand-build the interactive UI as raw static HTML.
- Wrap frontend React roots in `ThemeProvider` from `@wordpress/theme` with the brand's black (`color={ { primary: '#101010' } }`) and without `isRoot`, which would write the plugin's colours onto the whole page of the theme; import `@wordpress/theme/design-tokens.css`, import WordPress package styles such as `@wordpress/components/build-style/style.css` and `@wordpress/dataviews/build-style/style.css` before the scoped reset, and load `src/components/Default/frontend-reset.scss` from the surface's own stylesheet with `@use … with (…)` (below), never as a plain `import` in JavaScript, which loads it for the whole package. `@wordpress/ui` has no stylesheet to import: its styles come with its components.
- Keep webpack configured so package CSS imports are bundled, not emitted as script dependencies such as `wp-components/build-style/style.css` in `bundle.*.asset.php`.
- Mount frontend apps inside a scoped root such as `<div data-webhead-frontend-root>` so reset rules cannot leak into the theme or other plugins. Mount every root the page holds (`document.querySelectorAll`): a shortcode or a block can be on a page more than once.
- Load `frontend-reset.scss` from the surface's own stylesheet and tell it what the surface draws: `@use '../../components/Default/frontend-reset' as reset with ( $components: ( modal, button, popover, tooltip, input-control ), $marked-overlays: true );`, and `import '../../components/Default/frontend-overlays';` from the entry. `$components` names the families of `@wordpress/components`, as the package's folders name them, including what a component draws inside it (a Modal a Button, a Tooltip or a Dropdown a Popover, a SearchControl an InputControl); a name that is not a family stops the build. `$marked-overlays` scopes the popovers, menus and modals at the end of `body` by an attribute `frontend-overlays.js` sets, instead of `body:has()`. Loaded without them the reset writes the whole package under a scope of eight selectors, 388 KB; five families with marked overlays are 64.
- The reset holds a surface against a theme's selectors, however heavy, and not against `!important`. Flatsome writes its Customizer's button radius as `button:not(.icon) { border-radius: 99px !important; }`, and the buttons of a surface are round there: give a control that has to keep its corners a class of the plugin's and write that one property with `!important`. WoodMart draws its focus outline the same way, dotted and in its own colour, on every link, button and field. A theme's rule with a class on a `div` or `span` of `@wordpress/ui` (`.entry-content div {}`) still reaches it; one that names elements only, as WoodMart's reset of every element does, does not. On a dark section the surface is a light block with its content at its edges: give it room with a class of the plugin's, or set its colours with the `color` of `ThemeProvider`. Check a surface under the themes your customers use, with their builder, and not only on a clean site.
- Keep `frontend-reset.scss` unlayered. Do not wrap it in `@layer`; Elementor, themes, and page builders usually emit unlayered CSS that would outrank layered reset rules.
- **Every rule of the reset weighs more than what a site writes.** A site's stylesheet is written for the whole page and outside any layer: a theme's `button {}`, Elementor's Site Settings as `.elementor-kit-7 input:not([type='button']):not([type='submit']):focus {}`, a designer's `#content a {}`. The reset is weighed against it by specificity alone, so the first part of each of its selectors ends with `$lift`, which is `:is(*, #webhead#webhead)`: it matches every element and weighs two ids, of an id no element has. Write a rule with the file's own variables, `#{reset.$root}` for the root, `#{reset.$scope}` for the root and the overlays and `#{reset.$page}` for `body` (for the root and the marked overlays when `$marked-overlays` is on), and never with the bare attribute. They are the members of the module the surface's stylesheet loaded `as reset`: a bare `#{$root}` there stops the build with `Undefined variable`. Do not use global selectors or `!important`: that would outrank the plugin's own stylesheet as well. A site's own `!important` still wins, and nothing short of another one stops it.
- WordPress popovers, dropdowns, menus, modals and DataViews Appearance panels are drawn through portals at the end of `body`, outside the frontend root. `$scope` holds them with the root (`$overlays`: the popover and its container, the modal's overlay, the tooltip, the snackbar list and the slot `@wordpress/ui` draws its overlays in), always under `body:has([data-webhead-frontend-root])`; do not add unscoped body-wide resets.
- **What a site writes on an element is taken off, not painted over.** `all: revert-layer` in a rule outside a layer sets every property back to what the cascade layers say. For an element of `@wordpress/ui` that is its whole design, because that package's styles are in a layer; for an element with no class it is the browser's own style. The rule reaches an element with no class, an element whose class is a CSS module's (`<hash>__<name>`, as every class of `@wordpress/ui` is) and the buttons and fields of `@wordpress/components` that the package's stylesheet styles whole, which it names: `Button`, the box of `CheckboxControl`, `RadioControl` and `ToggleControl`, the field of `TextControl` and `FormTokenField`, and the button of `ColorPalette` that opens a colour of its own. Two things follow for a surface. An element with no class is the browser's inside a root, so a rule the plugin writes for `p` or `h3` under a class of its own does nothing: give the element a class that begins with `searcio-`, and the reset leaves it to the plugin. And do not pass a `className` of the plugin's to a control of `@wordpress/ui`: the reset then takes the control for the plugin's and leaves it to the theme. Wrap it in an element of the plugin's instead.
- **The reset loads the stylesheet of `@wordpress/components` a second time, under its scope.** What the package says about a button, a field or a menu item then outranks what a site says about `button`, `input` and `a`. The entry still imports the stylesheet plain, for the popover, the modal and the tooltip themselves, which are outside the scope. It costs a page that prints a surface 18 KB more, compressed (335 KB as written). The stylesheet of DataViews is not loaded a second time: a table on a frontend keeps the rules the reset states for it by name.
- **A control `@wordpress/components` styles when it runs is held by name, and only for what is named.** That is most of the package, and no class tells it apart. The copy WordPress 7.1 ships writes those styles with Emotion, on a class that begins with `css-`; the copy WordPress 7.2 ships, `@wordpress/components` 43 as the Gutenberg plugin did before it, has no Emotion and writes them with CSS modules into `<style data-wp-hash>`, on classes shaped as those of `@wordpress/ui` are. Either way the rule is outside a layer and has one class, or the same class three times: a theme's `button {}` or Elementor's rule for a field outranks it, nothing gives it more weight, and `all: revert-layer` takes it off. So no rule of the reset chooses a control of the package by a pattern of its classes. The buttons and fields it takes off (`$whole`) and the labels it sets back to the surface's text (`$static`) are the ones the package's stylesheet styles, by name. A reset that told the rest apart by `css-` took the layout off an option of `ToggleGroupControl`, showed the native slider of a `RangeControl` over its track and left its number field 19px tall, once Emotion was gone. The reset says again, by name, what a site reaches of the label of a field (`BaseControl`), the field of `InputControl` and what is built on it (`SearchControl`, the number of a `RangeControl`), an option of `ToggleGroupControl` and the slider of `RangeControl`, as WordPress 7.1 draws them at the default size. `CustomSelectControl`, `UnitControl`, `ColorPicker`, the label of an `InputControl` and the rest of what the package styles this way are not held: measure one under a customized Elementor kit, with the Gutenberg plugin active and without it, before a surface uses it, and prefer the control of `@wordpress/ui`, which the rule above holds whole.
- **The root states its own text and is drawn on its own background.** Everything a page hands down is stated on the root: colour, family, size, weight, slant, spacing of letters and words, alignment, indent, shadow, capitals. A surface in an Elementor Text Editor widget that is centred, italic and in capitals reads as it does on a plain page. The background is the design system's white, because the text is dark and a section of a page can be any colour. That rule has no weight (`:where()`), so a class of the plugin's on the root takes it away; a surface that does so gives the provider the colour it stands on, `color={ { primary: '#101010', background: '…' } }`. The key is `background`: `bg` is not read, and the provider keeps its default without a word. The reset adds no padding: a surface that wants air round it sets its own, or is a `Card`.
- Do not add generic frontend rules such as `svg { display: block; }` inside the reset. WordPress UI components may render decorative SVGs that are intentionally hidden by package CSS, such as `Tabs.Tab` chevrons.
- The reset may neutralize hostile theme/page-builder borders, radii, shadows, text transforms, and button appearance, but it must not resize DataViews search fields or replace WordPress component styling with bespoke product CSS.
- **A reset rule states the enabled state, so it must state the disabled one too.** Every scoped selector here carries at least two attribute selectors, which outranks the package's own `:disabled` and `[aria-disabled='true']` rules — so writing only a base colour silently deletes the disabled appearance rather than leaving it alone. A disabled Button kept its full brand-coloured label and ring, and the only remaining cue was the mouse cursor. Whenever you set `color`, `background` or the ring on a control, add the matching `:disabled, [aria-disabled='true']` rule beside it, and remember the package's disabled `border-color` can never reach these controls because the reset zeroes `border` — state the disabled ring the same way you stated the enabled one.
- **Keep the package's `:not(:disabled)` guards when you copy a rule.** The checked fill for checkboxes and radios is guarded on purpose. Dropping the guard filled a *disabled* checked box solid brand colour, identical to a live one.
- **Focus is an `outline`, not a shadow.** `outline: 2px solid transparent` paints nothing, and pairing it with a `box-shadow: 0 0 0 0.5px` spread leaves a sub-pixel hairline hugging the field — invisible against an accent-coloured border, and below what a focus indicator needs to carry. Draw the real thing: `outline: var(--wpds-border-width-focus) solid var(--wpds-color-stroke-focus)`, never the accent, which is the brand's black and no ring at all round a black button, with a matching `outline-offset`. This is a keyboard-only regression, so nothing about it appears in a screenshot of the page at rest — tab to the control and read `getComputedStyle(el).outline` with the element actually matching `:focus`.
- **`@wordpress/ui` styles are in a cascade layer, and the reset is not.** A rule outside a layer outranks every rule inside one, whatever its specificity. The reset's rule that sets a theme's `button` and `input` colour back used to reach those controls too: a filled `Button` from `@wordpress/ui` had its label in the text colour, dark on a dark fill. It names what it is for now: a control with no class, and the controls of `@wordpress/components` and DataViews. Before you add an element-level rule, read what it does to a `@wordpress/ui` control with `getComputedStyle`. What a theme writes outside a layer outranks that package in the same way, which is what `all: revert-layer` is in the reset for.
- **A custom property set on the frontend root does not reach what a theme provider wraps.** The provider writes its own values inline on its own element, below the root. The reset sets the brand in three places for that reason: on the root, on `[data-wpds-corner-radius] > *` (what a provider wraps) and on `body:has([data-webhead-frontend-root])` for menus and popovers.
- **A surface is the same on every site, and that is measured, not assumed.** Most sites this plugin is installed on are built with Elementor, on a kit a designer has customized, and a site writes `button {}`, `label {}`, `a:focus {}` and `input[type='radio']::after {}` outside any layer. A checked box or radio of `@wordpress/components` has an `::after` of its own since 42, an empty 24px pointer target around the 16px control, so read whether an `::after` paints, not whether it is there. Before the rules above, measured on a surface with the controls of both packages under the Hello Elementor theme with a kit customized as far as Site Settings go: a `Button` of `@wordpress/ui` was red with a dashed border and 100px tall, a label orange, 26px and in capitals, a field yellow with a double border, a link pink and overlined, and in a Text Editor widget on a dark section the text was centred, in capitals, with a red shadow, and dark on dark. With them, on 2026-10-03, every property of every element of that surface, of its menu and of its dialog reads the same with such a site's stylesheet on and off. What is still the site's: a declaration it marks `!important`; an underline or a strike set on a container the surface is in, which is drawn through every line inside it and cannot be taken off from within; how the browser smooths letters (`-webkit-font-smoothing`); and the controls `@wordpress/components` styles at run time that the reset does not name. Do not work round one of these in the surface's own stylesheet: say what you measured.
- **Elementor keeps the output of most widgets, and a surface in one is still run.** Its element cache (Settings → Performance, on by default) keeps a widget's output for a day and prints it on later visits without running the widget: a shortcode in a Toggle, a tab or an accordion printed its root on every visit and its script and stylesheet on the first one only. The framework tells Elementor that an element which holds a shortcode registered in `register_shortcodes()` is run on every visit; one added with `add_shortcode()` directly is not covered. The Shortcode and Text Editor widgets are run on every visit by Elementor's own rule. A widget whose own cache setting is switched to Active in the editor stays cached, markup and all, and prints no script: that setting is the site owner's and is not overruled.
- **A caching plugin runs a surface late and a consent plugin runs it later, and that has to be all that happens.** Measured on 2026-10-04 under WP Rocket 3.23 (delay, defer and minify on), Borlabs Cookie 3.4 and WPML 5.1 with German and English. WP Rocket's "Delay JavaScript execution" holds every script of a page until the visitor moves the mouse, scrolls or touches, so a root is empty until then: print fallback content or a height from PHP where an empty space on load matters. Its "Load JavaScript deferred" gives every script file `defer` and leaves the line WordPress prints after a file where it is, so `wp.date.setSettings()` ran before `wp-date` had loaded and a surface showed the dates of an English site in UTC: the asset registry answers `rocket_exclude_defer_js` with the entry and everything it depends on, on a page that registered one. Borlabs Cookie's Script Blocker turns the entry's `<script>` into a template until the visitor agrees, and runs it then, after what it depends on, which is not blocked. So an entry mounts when it is run, at once or through `@wordpress/dom-ready`, and never on a `DOMContentLoaded` listener of its own, which by then has long fired. On a page WPML translates, `wp.date` and the translations WordPress prints for its own scripts follow the language of that page. Not measured: WP Rocket's "Remove Unused CSS", which needs its service to reach the site and removes rules that match nothing when it reads the page, before a surface is drawn; expect a site that uses it to need the plugin's stylesheets in WP Rocket's safelist.
- Echo a surface's markup, from a block template, a widget, a template part or a renderer, as `echo wp_kses( $markup, Allowed_Html::defaults() );` with `Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Support\Allowed_Html`. Never behind `phpcs:ignore WordPress.Security.EscapeOutput`: Plugin Check honours the annotation, so the report stays clean, and wordpress.org's reviewers read the code and report it. Put no `<style>` or `<script>` in the markup; enqueue them. On WordPress 7.2 `wp_kses()` drops a `noscript` and everything after it, whatever the list allows: print a `noscript` fallback outside the call, escaped where it is built.
- Enqueue frontend JavaScript and CSS only on pages where the design exists: a block's render callback, a shortcode's `render()`, an Elementor widget's `asset_entries()` or `style_entries()` (never its `render()`, as `webhead-elementor-widgets` says), or a similarly precise detector. Do not enqueue frontend bundles globally.
- Enqueue through the plugin's asset registry, from the code that prints the markup: `$plugin->get_assets()->enqueue( 'frontend.cards' )` for a webpack entry's script with its stylesheet, `enqueue_style( 'frontend.cards' )` for the stylesheet alone. Inject it into a service as `Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Assets\Asset_Registry`. It reads the entry's `.asset.php` manifest once, registers the handle with the dependencies, version and script translations the build recorded, and answers `false` for an entry that was never built. Set extra dependencies, a loading strategy or page data with `configure()` and `localize()` before the first enqueue; give `localize()` a closure so the data is only built on a request that prints the script. A package's stylesheet is named `style.css`, and the build writes anything of that name to a file of its own, `public/style-<entry>.css`; the registry registers both and prints that one first, so the reset follows the package whatever order the two were imported in.
- A shortcode that prints a surface is a class in `includes/Shortcodes/` that extends `Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Shortcodes\Abstract_Shortcode`, takes the registry as its constructor argument (`$container->add( 'cards_shortcode', Cards_Shortcode::class )->addArgument( Asset_Registry::class )`), enqueues in `render()` and returns the root. What WordPress prints for it passes through `wp_kses()` with the shortcode's `allowed_html()`: a post's markup, form controls, inline SVG, responsive images, a `noscript` fallback, `data-*` and the ARIA states of a widget. The framework sanitizes a shortcode's `noscript` apart from the rest, which WordPress 7.2's kses would drop with everything after it; one with a `</noscript>` in an attribute, a comment or a `textarea` is removed with what it holds. Anything else is removed from the page, a `<style>` or `<script>` with its contents, so a shortcode that prints more overrides `allowed_html()`, with attribute names in lower case. Register it in `register_shortcodes( Shortcode_Manager $shortcode_manager, Container $container )` in `includes/Plugin.php`. When the plugin was generated without the shortcode scaffold that method is not there yet: add it, and it overrides the framework's, which is empty.
- An entry is a line in `webpack.config.js`; `composer framework:update` keeps the entries this plugin added. Built files land in `public/`.
- A block's `render.php` is a bare file WordPress includes. When it has to reach the plugin it asks for the running instance: `\Webhead\WP\SearchCloud\Plugin::instance()?->get_assets()->enqueue( 'frontend.cards' )`. Prefer a block provider with a `render()` method, which the container builds with the services it needs.
- Recheck frontend screens in a real browser after every UI change because themes, Elementor, WooCommerce, and caching plugins can override component CSS. Verify normal, hover, active/pressed, selected, disabled, and focus-visible states for buttons, tabs, DataViews controls, search/filter controls, checkboxes, radios, text inputs, textareas, selects, range/number controls, notices, and layout components.
- Verify responsive behavior at desktop, tablet, and mobile widths. The page must not introduce horizontal overflow, clipped controls, overlapping text, broken focus outlines, or unscrollable panels.
- Accessibility must be treated as a release gate: keyboard navigation, visible focus, semantic labels, control descriptions, color contrast, reduced-motion behavior, and screen-reader names should reach a 100% automated audit where the project has an a11y runner.
- Keep data-backed frontend lists server-driven. JavaScript may map view state to REST query parameters, but search, filtering, sorting, and pagination should not be performed only in the browser for server datasets.
- Use plugin-specific REST namespaces, nonces, capability checks, escaping, sanitization, and translation functions exactly as in admin surfaces.

## Delivery

1. For a surface in a shortcode, follow "A surface in a shortcode, start to finish" above line by line. A block or an Elementor widget prints the same root from its own render path, and the steps are the same.
2. Add the entry `src/frontend/<name>/index.js` and the line `'frontend.<name>': path.resolve( process.cwd(), 'src', 'frontend', '<name>', 'index.js' ),` to the `entry` map of `webpack.config.js`. Its stylesheet `src/frontend/<name>/<name>.scss` loads the reset with `@use '../../components/Default/frontend-reset' as reset with ( $components: ( … ), $marked-overlays: true );`, naming the families of `@wordpress/components` the surface draws, and the entry imports the package stylesheets, `../../components/Default/frontend-overlays` and that stylesheet, and mounts every root of the surface on the page.
3. Write the PHP that prints `<div data-webhead-frontend-root …>` with fallback content, and enqueue the entry there through the `Asset_Registry` (`enqueue( 'frontend.<name>' )`), so its script and stylesheet load only where the surface is.
4. Bind a shortcode or a block provider in `register_service_providers()`, with `->addArgument( Asset_Registry::class )`, and register it in `register_shortcodes()` or `register_blocks()`; an Elementor widget is registered by its class in `register_elementor()`. All three are in `includes/Plugin.php`.
5. Run `npm run build` and read its exit code.
6. Test it: an integration test for what the PHP prints (for a shortcode, through `do_shortcode()`), and an end-to-end spec that opens the page as a visitor. Then open the page as the Verification list below says.

## Verification

- Run the affected PHP and JavaScript tests.
- Run `npm run build` after frontend asset changes.
- Open the exact frontend page that contains the design in a browser, not just wp-admin.
- Open it on a site that styles its own page: under Elementor with the Hello Elementor theme, with Site Settings → Typography, Buttons and Form Fields set to values nobody could miss, in a Shortcode widget and in a Text Editor widget on a dark section, and under a classic theme (`wp theme activate twentytwentyone`). Read `getComputedStyle` of a filled button, a label, a field and a link in keyboard focus, for a control of each package, and compare with the same page under a block theme: they are the same, or the surface uses something the reset does not hold.
- Open it on WordPress 6.8 or 7.1 as well as on 7.2. Up to 7.1 the copy of `@wordpress/components` WordPress ships writes a control's run-time styles with Emotion, on `css-` classes; 7.2's copy and the Gutenberg plugin's write them as CSS modules. The reset has to hold both: read the same controls under each. Open it again with the Gutenberg plugin active, whose copy is newer than 7.2's.
- Ask for that page three times as a visitor who is not signed in, and read the HTML each time for the root, the script and the stylesheets. Elementor's element cache answers the second and the third.
- Capture or inspect desktop and mobile screenshots when changing layout, reset CSS, or component composition.
- Run an accessibility audit when available and fix failures instead of documenting them as known issues.
