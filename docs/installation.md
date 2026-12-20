# Installation & Setup

## Requirements

- WordPress 6.8 or later
- PHP 8.3 or later
- A [Searcio](https://searcio.com) account - one is created for you when you connect, if your email does not have one yet
- WooCommerce 8.0 or later (optional, only needed to index and search products), tested up to WooCommerce 11.3
- WPML or Polylang (optional, only needed for multilingual search scoping - see [`multilingual.md`](multilingual.md))

## 1. Install the plugin

Install the package of a release, `searcio-<version>.zip`, with **Upload Plugin** on the screen where WordPress adds a plugin, or extract it into `wp-content/plugins`, which gives the folder `wp-content/plugins/searcio`, then activate it.

## 2. Connect to Searcio

1. In WordPress, click **Set up Searcio** on the Plugins screen, or go to **Searcio**. A site that is not connected yet opens on the **Connection** tab.
2. Click **Connect for free**. By connecting you accept the Terms of Service, the Privacy Policy and the Data Processing Agreement, which are linked under the button.

The site connects with the email address of the site's admin, which the tab names before you click. **Not this email?** lets you enter another address, with your name and a company name; the company name becomes the name of the Searcio account. Connecting sends that email address and name, the site's name and address, and your acceptance of those three documents to Searcio.

What happens next depends on the email address:

- **It has no Searcio account yet.** One is created, the site is connected at once and its keys are stored for you. The tab shows *Connected* with your document count and this month's usage.
- **It already has a Searcio account.** Nothing is created or changed. Searcio emails a confirmation link to that address; its owner clicks it and chooses which account the site belongs to. The tab, which says that it is waiting, then connects by itself. It waits while it is open, for up to 30 minutes after the email and as long again after the link is pressed; **Send the email again** starts over. Searcio has to reach the site for this: it asks it to show that it is the one that asked before handing over the keys, which a site on your own computer or behind a password cannot do. Should it not connect, paste the keys the dashboard shows under **Advanced: manual key entry**.

Would you rather not set it up yourself? On every paid plan, the Searcio team installs and sets up the plugin on your site free of charge: **Help with the setup** in the Help panel links to the contact page.

When the site is connected, and has not saved an Indexing configuration yet, Searcio switches on your posts, and your products if WooCommerce is active. It then opens the **Sync** tab and starts the first sync by itself. A configuration saved before is kept, and only what it has switched on is sent.

### Entering keys by hand

If the site already exists in your Searcio account, skip the button: open **Advanced: manual key entry** on the same tab, paste the **search key** (`sk_...`), **write key** (`wk_...`) and **write secret** from the site's page in the dashboard, and click **Save connection**. **Test connection** then checks the saved credentials and shows your site ID and document usage. A domain that is already connected is not connected a second time by the button; the tab says so and opens this section.

The write key and secret are encrypted at rest and are never sent back to the browser once saved - the field shows a masked placeholder. Leave a masked field blank to keep its current value, or type a new one to rotate it.

## 3. Choose what to index

You do not have to start here: connecting a site that has chosen nothing switches on posts, and products when WooCommerce is active and new enough, with the defaults of this tab, and sends them. Come here to change what is sent.

Go to **Searcio → Indexing** and turn on each post type (and WooCommerce products, if active) you want to be searchable. For each enabled type you can:

- pick which built-in property, custom field, or taxonomy powers the title, body text, link, and thumbnail image
- add extra fields (a custom field, taxonomy, or built-in property) under a name of your choice
- include a short excerpt, and include private/password-protected content if needed

Sending a field here makes its data available to Searcio. To let visitors actually search *by* a field, also enable it (with a weight) on the **Search Config** tab - see [`configuration.md`](configuration.md).

## 4. The first sync

The first sync starts by itself right after connecting. The **Sync** tab says which content is sent and how many items there are of each type (*Content sent to Searcio: Posts (120), Products (340)*), with a link to the Indexing tab, and shows the progress. The sync runs in the background in resumable batches; you can pause, resume, or cancel it. **Start sync** and **Re-sync everything** send the content again by hand. A short tour points at these parts; it starts by itself once on a new site, and **Show me around this tab** under **Help** shows it again.

Once your content is in Searcio, the tab offers **Turn on the search**: Searcio takes over your theme's search boxes and adds a floating search button on every screen size. Section 5 has the other ways.

After the first sync, a scheduled sync runs daily and an incremental sync pushes edits shortly after you save, trash, or delete content - you don't need to manually re-sync for day-to-day edits. "Shortly" is the next run of WordPress's own scheduler (WP-Cron), which a visit to the site starts: on a quiet site, or one that has WP-Cron turned off, run a real system cron every minute (`wp cron event run --due-now`) and the edit is sent within moments. See [`developers.md`](developers.md#wp-cli) if you're running WordPress on a real system cron and want to trigger syncs directly.

## 5. Add the search experience to your site

Add the **Searcio Search** block to any page or template in the block editor, or the **Searcio Search** widget if you use Elementor (both widgets are listed under *Searcio* in Elementor's panel). Both offer the same options, except that typography and a font family are the Elementor widget's alone:

- **Trigger style** - an icon button or a full search box
- **Restrict to type** - scope this instance to one content type, or leave it open to all indexed types
- **Card source** - the plugin's own built-in result card, or a template you've designed in the Searcio dashboard
- Color, size, radius and spacing controls for every part of the modal (trigger, window, search field, buttons, suggestions, recent and popular searches, filters, mode tabs, assistant, banner, quiz, result cards, carousel)

Multiple instances can exist on the same site with different settings - for example, an icon in the header scoped to everything, and a search box on a landing page scoped to one content type.

### Without a block or an Elementor widget

A theme with a header of its own (Enfold, Divi, Avada, Flatsome and most classic themes) or a page builder other than Elementor can still use Searcio. Go to **Searcio → Placement**. Every way on that tab is off until you turn it on, and saving shows the result on the site straight away.

- **Use Searcio for the site's search forms** - the theme's search form (`get_search_form()`), WooCommerce's product search and the Search and Product Search blocks become a Searcio search field. Without JavaScript they still search WordPress with `?s=`.
- **Open Searcio from the theme's own search** - a click on an element a CSS selector names opens Searcio, and the theme's own dropdown or overlay stays closed; a search field opens it with what was typed. The tab names your theme and suggests its selectors for Enfold, Flatsome, Astra, Kadence, Blocksy, GeneratePress, OceanWP, Storefront, Divi, Woodmart, Avada, The7 and Salient, and for Elementor Pro's search form. For another theme, right-click its search icon, choose *Inspect*, and copy a class or an id it has (Enfold's is `#menu-item-search > a`).
- **Keyboard shortcut** - Ctrl+K (Cmd+K on a Mac) and `/` outside a field open the search.
- **Floating search button** - a button in a bottom corner of every page, on phones only or on every screen, for a theme that hides its search on a phone. Lift it above a cookie notice or a cart bar with *Distance from the bottom*.

- **Look** - how `[searcio]`, the *Searcio Search* classic widget, a form Searcio takes over and the floating button look and behave, unless one of them says otherwise. **Open the look editor** opens a full-screen editor with the Elementor widget's style settings, part by part and in each state, for desktops, tablets and phones, beside a page of your site drawn at that device's width that shows each change as you make it. A Google font you pick there is loaded from Google's servers by your visitors' browsers.
- **Product rows** - what `[searcio_products]` and the *Searcio Products* classic widget show unless they say otherwise.

The other ways, which the tab also lists:

- **Shortcodes** - `[searcio]` draws the search and `[searcio_products]` a row of products, in Avia's code block, WPBakery's shortcode element, Divi's code module, a classic Text widget or any other place that runs shortcodes. An attribute left out takes the look set on the Placement tab, so `[searcio]` alone is enough; the tab's shortcode builder writes one with only what differs, for example `[searcio mode="box" placeholder="Search the shop" width="320" align="center"]`.

  | `[searcio]` attribute | Values |
  | --- | --- |
  | `mode` | `icon` (a magnifier) or `box` (a search field) |
  | `placeholder` | the field's hint |
  | `type` | a content type to search alone, for example `product` |
  | `width`, `align` | the field's width in px (0 fills), and `start`, `center` or `end` |
  | `voice`, `count` | `yes` or `no`: voice input, and the number of results on each filter |
  | `trigger` | `submit` (search on Enter) or `type` (search as the visitor types) |
  | `highlights` | `newest` (by date) or `featured`: what the window shows before a search |
  | `filters` | 0 to 8 filter buttons in the bar |
  | `animation` | `none`, `fade`, `slide-down`, `slide-up` or `zoom` |
  | `cards` | `plugin` or `server` (a template designed in Searcio) |
  | `accent`, `background`, `text`, `icon_color`, `radius` | the window's colours and corner radius |
  | `class` | more classes for the trigger |

  | `[searcio_products]` attribute | Values |
  | --- | --- |
  | `source` | `similar` (to the product on the page) or `category` (the category on the page) |
  | `id`, `field`, `value` | a product's ID (`119`) or document id (`product-119`), or a category's field and value, for a row placed elsewhere |
  | `layout`, `limit` | `carousel` or `grid`, and 1 to 24 products |
  | `heading`, `banner` | the row's title, and `yes` or `no` for a merchandising banner |
  | `cards`, `class` | as above |

- **Classic widgets** - *Searcio Search* and *Searcio Products* under **Appearance → Widgets**, for a theme with classic widget areas. In a block widget area, use the blocks.
- **Menu item** - under **Appearance → Menus**, the *Searcio* box adds a search item to a classic menu. In a Navigation block, add a custom link to `#searcio`.
- **A link or an element** - a link to `#searcio`, or any element with the class `searcio-open`, opens the search: a page builder's button, a theme option's link, an icon. A page whose content, menu or widgets hold one loads the search by itself.
- **PHP in a child theme** - `<?php echo do_shortcode( '[searcio]' ); ?>` in a template such as `header.php`.

The placeholder and the product row's heading set on the Placement tab are translatable: with Polylang under **Languages → Translations** in the *Searcio* group, with WPML under **WPML → String Translation** in the *Searcio* domain.

## 6. Fine-tune search relevance (optional)

Go to **Searcio → Search Config** to control which fields are searched and how heavily, per-type ranking boosts, which fields become filters (facets) or autocomplete suggestions, and synonyms. This data lives on Searcio's side, so changes take effect on the very next search - see [`configuration.md`](configuration.md#search-config) for the full reference.

## 7. Add a product finder (optional)

A product finder asks shoppers a few questions and shows the products that fit their answers, in the search window's *Product finder* tab. Go to **Searcio → Product finder**, click **Add a quiz**, write its questions and answers, check where it ends with **Check the endings**, and publish it - see [`configuration.md`](configuration.md#product-finder).
