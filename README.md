<p align="center">
    <picture>
        <source media="(prefers-color-scheme: dark)" srcset=".github/assets/searcio-dark.svg">
        <img alt="Searcio" src=".github/assets/searcio-light.svg" width="300">
    </picture>
</p>

<h1 align="center">Searcio - Fast AI Product Search for WooCommerce</h1>

<p align="center">
	Connect WordPress and WooCommerce to <strong>Searcio</strong> - a fast, hosted search service - and give visitors an instant, full-screen search experience for your posts, pages, and products.
</p>

<p align="center">
	The plugin indexes your content into Searcio, keeps it in sync as content changes, and renders a client-side search modal (via a Gutenberg block, an Elementor widget, a shortcode, a classic widget, a menu item or the Placement tab's site-wide ways) that searches, filters, and displays results without a page reload.
</p>

<p align="center">
    <a href="https://wordpress.org/plugins/searcio/"><img src="https://img.shields.io/wordpress/plugin/v/searcio?style=for-the-badge" alt="WordPress Plugin Version"></a>
    <a href="https://wordpress.org/plugins/searcio/"><img src="https://img.shields.io/wordpress/plugin/required-php/searcio?style=for-the-badge" alt="WordPress Plugin Required PHP Version"></a>
    <a href="https://wordpress.org/plugins/searcio/"><img src="https://img.shields.io/wordpress/plugin/tested/searcio?style=for-the-badge" alt="WordPress Plugin: Tested WP Version"></a>
    <a href="https://wordpress.org/plugins/searcio/"><img src="https://img.shields.io/badge/woocommerce-v11.3.0_tested-brightgreen?style=for-the-badge" alt="WordPress Plugin: Tested WC Version"></a>
    <a href="https://wordpress.org/plugins/searcio/"><img src="https://img.shields.io/wordpress/plugin/stars/searcio?style=for-the-badge" alt="WordPress Plugin Rating"></a>
</p>

<p align="center">
	See it live: the <a href="https://wordpress.demo.searcio.com/en/">demo shop</a>, in English and German, and the <a href="https://wordpress.demo.searcio.com/?searcio-demo-admin=en">admin demo</a> behind it.
</p>

## Features

- **Full-screen search modal** - a fast, keyboard-friendly overlay with autocomplete suggestions as you type, results
  on Enter or as you type, recent and popular searches, and an empty-state highlights carousel. On a phone it fills the
  screen and its results scroll down in a grid.
- **Faceted filtering** - filter results by content type and by any field you've configured as a facet (category, tags,
  and so on), with a minimum/maximum for numeric fields such as price or rating. The filters sit in one bar under the
  search field and apply as they are picked, in a popover, a side drawer or, on a phone, a sheet. Categories can be listed
  in one list, as main categories only, or as the shop's tree; an attribute's swatches from a swatches plugin or theme
  show as color, image or label pills; a field can need every picked value (AND) instead of any (OR); your own number
  fields filter as a range; and a color and a size can be matched on one variation that is in stock.
- **WooCommerce support** - indexes products with price, stock status, categories, tags, ratings, and variations; result
  cards show formatted prices, sale badges, and stock status.
- **Gutenberg block and Elementor widget** - the same search experience, themeable with no code: colors, sizes, radius
  and spacing in the block's Styles sidebar, plus typography and a font family in the Elementor widget's Style tab.
- **Any theme, any builder** - the Placement tab takes over the theme's own search forms, opens Searcio from the
  theme's search icon, adds a floating button and a Ctrl+K shortcut; `[searcio]` and `[searcio_products]`, two classic
  widgets and a menu item place it anywhere else. Its look editor styles all of these as fully as the Elementor widget,
  part by part and per device, with any font of the site or of Google Fonts, beside a live preview.
- **Server-designed result cards** - optionally use card templates designed in the Searcio dashboard instead of the
  plugin's built-in card layout.
- **Configurable indexing** - choose which post types and WooCommerce products to index, and map custom fields,
  taxonomies, and built-in properties to searchable data.
- **Guided setup** - a link on the Plugins screen, a first sync that starts by itself when the site connects, one button that turns the search on for visitors, a tour of the Sync tab, a Help panel with the first steps, what to check when the search finds nothing and the free setup on a paid plan, a link to the documentation on every tab, and posts, and products with WooCommerce, switched on for you when the site connects.
- **Search relevance control** - tune searchable fields and weights, per-type ranking boosts, facet and suggestion
  fields, and synonyms - all from Searcio's own configuration, editable from the plugin's admin screen in sections you
  open one at a time.
- **Profitable products first** - send what each product costs (never shown to shoppers) and the ones with a good margin
  come first, with a target margin per category or brand and search terms it leaves alone.
- **AI Assistant** - a chat tab that answers in prose and shows the products it is talking about, with a table to
  compare them.
- **Search by photo** - shoppers upload a photo instead of typing; a vision model describes it and searches for that.
- **Guided quiz** - a few questions that narrow the catalogue down for shoppers who know what they want but not what it
  is called.
- **Search redirects** - send well-known terms straight to a page instead of showing results.
- **Similar products** - a "you may also like" row on product pages, matched by meaning rather than by shared tags.
- **Category merchandising** - curate a category listing: pin products to the top, keep products out, show a banner.
- **Multilingual (WPML / Polylang)** - optionally restrict indexing and search to specific languages; visitors only see
  results in their current language.
- **Shareable searches** - the address of a search holds its words, its type and its filters behind a `#`, so a link to it opens the search window on the same results, and a Back from a result brings the search back.
- **In your language** - translated into German (Germany, Austria and Switzerland), French, Spanish, Italian and
  Polish.
- **Background sync** - a resumable, batched sync engine keeps your index up to date automatically, plus an incremental
  sync that pushes edits shortly after they happen. A sync that cannot reach Searcio tries again by itself. Full
  sync history, pause/resume/cancel controls, and retention settings are all available from the dashboard.
- **WP-CLI support** - run and monitor syncs from the command line for real system-cron setups.

The AI Assistant, search by photo and the quiz appear when your Searcio plan and setup include them.

## Requirements

- WordPress 6.8 or later
- PHP 8.2 or later
- A [Searcio](https://searcio.com) account - one is created for you when you connect, if your email does
  not have one yet
- WooCommerce 8.0+ (optional - only needed to index and search products), tested up to 11.3
- WPML or Polylang (optional - only needed for multilingual search scoping)

## Works with

- **Swatches plugins** - Variation Swatches for WooCommerce by GetWooPlugins (and its Pro), by RadiusTheme, by CartFlows
  and by Woosuite; WCBoost - Variation Swatches; WPC Variation Swatches; Variation Swatches and Photos; Kadence Shop Kit;
  Choosly; Product Variation Swatches by ThemeHigh; the free YITH WooCommerce Color, Image & Label Variation Swatches.
- **Themes** - Flatsome, Porto and WoodMart, whose own swatches show in the filters, and Miniture.

## Installation

1. Install and activate the plugin like any other WordPress plugin. The package is the
   `searcio-<version>.zip` attached to each
   [release](https://github.com/webhead-GmbH/searcio/releases).
2. Go to **Searcio** in the WordPress admin menu. A site that is not connected yet opens on the **Connection**
   tab.
3. Click **Connect for free**, which accepts the terms linked under the button. If your email already has a Searcio account, Searcio emails a
   confirmation link, and the tab finishes connecting once you press it. Keys you already have for this site go under
   **Advanced: manual key entry**.
4. The **Sync** tab opens and your content is sent to Searcio by itself. Change which content is searchable on the **Indexing** tab.
5. Click **Turn on the search** on the Sync tab to take over your theme's search and add a search button to every page.
6. To place the search yourself, add the **Searcio Search** block to a page (or the **Searcio Search** widget in Elementor) to place the search trigger
   anywhere on your site. With another theme or builder, use the **Placement** tab.

See [`docs/installation.md`](docs/installation.md) for a more detailed walkthrough.

## Documentation

The user documentation is on searcio.com: https://searcio.com/en/docs/wordpress/introduction

- [Installation & setup](docs/installation.md)
- [Configuration reference](docs/configuration.md) - every setting, tab by tab
- [Multilingual support](docs/multilingual.md) - WPML / Polylang behavior
- [Frequently asked questions](docs/faq.md)
- [Developer guide](docs/developers.md) - architecture, REST API, WP-CLI, database tables, testing, translations,
  releasing, and contributing
- [Changelog](CHANGELOG.md)

## Contributing and security

- Open pull requests against the `1.x` branch, where the next 1.* release is made; `master` only takes releases. The [developer guide](docs/developers.md#branches) has the details.
- Report a bug or suggest a feature with the [issue forms](https://github.com/webhead-GmbH/searcio/issues/new/choose).
- Report a security vulnerability privately, as the [security policy](.github/SECURITY.md) explains: email support@searcio.com, never a public issue.
- Everyone taking part follows the [code of conduct](.github/CODE_OF_CONDUCT.md).

## License

GPL-3.0-or-later
