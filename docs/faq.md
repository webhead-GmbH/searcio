# Frequently Asked Questions

### The search modal shows results, but typing a real query does nothing / redirects to WordPress's normal search results page

This is the plugin's deliberate fallback behavior: if Searcio can't be reached, the connection isn't configured, or the visitor's current language isn't one of the site's enabled search languages, the modal falls back to WordPress's native `?s=` search instead of showing a broken or empty state.

Things to check:

- **Connection** tab → does it say *Connected*? If the keys were entered by hand, does **Test connection** (under *Advanced: manual key entry*) succeed?
- **Search Config** tab → **Languages** - if you previously restricted languages and later deactivated WPML/Polylang without checking this tab again, the stored language list can go stale. Re-open and re-save the Languages section to refresh it (this is also handled automatically now - the plugin only applies a language restriction while a multilingual plugin is actually active).
- Browser console/network tab → look for a failed request to your Searcio endpoint.

### "Test connection" fails

The test is under **Advanced: manual key entry** on the Connection tab and checks the credentials that are saved, so save first. Double-check the write key and write secret were copied correctly from your Searcio site page (not the search key). A masked field that's already saved doesn't need to be retyped unless you're rotating it - leave it blank to keep the existing value.

### "Connect for free" did not connect the site

- *An account already exists for …* - the email address already has a Searcio account, so nothing was created. Open the confirmation link Searcio sent to that address, choose the account there, then paste the keys the dashboard shows under **Advanced: manual key entry**. This message is shown where the plugin cannot pick the keys up by itself.
- *Check your email* - the same, and nothing to paste: open the link, and the tab connects by itself.
- *Searcio could not reach this site to confirm it* - before it hands the keys out, Searcio asks your site to show that it is the one that asked. A site on your own computer, one behind a password, or one where a security plugin closes the WordPress REST API cannot answer. Copy the keys from the dashboard and paste them under **Advanced: manual key entry**.
- *The time to connect by itself has run out* - the link was not pressed in time, or the tab was not open afterwards. Press **Connect for free** for a new email, or paste the keys from the dashboard.
- *This domain is already connected* - the site exists in a Searcio account already. Log into the dashboard, copy its keys and paste them under **Advanced: manual key entry**.
- *Too many connect attempts* - connecting is rate-limited. Wait a while and try again.

### What does Disconnect do?

It asks why first (you can skip that), and then it removes the site from Searcio, not only from WordPress: the service deletes the site and its index, the keys stop working and the saved credentials are cleared. Nothing on the WordPress side is deleted. To use search again, connect again and run a sync, which fills a new index.

### Product indexing options are missing / grayed out

WooCommerce isn't active, or is below the minimum supported version (8.0). Product indexing is disabled until WooCommerce is updated; indexing for regular posts and pages still works normally.

### I changed the Indexing configuration but search results didn't change

Indexing configuration only takes effect on the next sync. Either wait for the next scheduled sync or start one manually from the **Sync** tab. Search Config changes (weights, facets, synonyms), by contrast, apply immediately on the next search - no sync required. Languages are the exception for content: posts in a language that was not enabled were never sent, so after enabling a language, run a sync to index them.

### I don't see the language options on the Search Config tab

The **Languages** section is always on the Search Config tab. With WPML or Polylang active it lists the site's languages to tick; with neither, it is a field for comma-separated language codes, and the plugin restricts neither indexing nor search by language while no multilingual plugin is active (see [`multilingual.md`](multilingual.md)).

### The search window says "du" and my shop says "Sie"

The plugin follows the site's language: *Deutsch*, *Deutsch (Österreich)* and *Deutsch (Schweiz, Du)* say "du", *Deutsch (Sie)* and *Deutsch (Schweiz)* say "Sie". WordPress has no formal Austrian German, so a shop in Austria or Germany that wants "Sie" chooses *Deutsch (Sie)* under **Settings > General > Site Language**, or, with Polylang or WPML, gives its German language the locale `de_DE_formal` (see [`multilingual.md`](multilingual.md)). The texts a shop writes itself, such as a product finder's questions, stay as they were written.

### The address does not show my search, or a link to a search opens nothing

The window writes its search into the address as `#searcio?q=...` (see **Sharing a search** in [`configuration.md`](configuration.md)): copy the address from the browser, or send it with its share button. A link opens the search only on a page that loads Searcio's search (a search button, the site-wide search or the floating button), where Searcio searches the page (connected, and in a language the site indexes), and when what is behind the `#` can be read: a typing mistake, a filter the site has not set up or a very long search is left out. A theme or a plugin that rewrites the address of a page with a script can remove it again.

### A sync run shows "Failed" or content is being skipped

Open the sync history row for the failed run - the last error message is shown there. Common causes: the Searcio plan's document limit was reached (upgrade your plan or reduce what you index), your Searcio account has no active plan, has an overdue payment or is suspended (the Connection tab says which, with a link to choose a plan, to pay on the billing page or to contact support; such a sync stops at once), or Searcio could not be reached for over an hour. A sync that cannot write stays *Running* and tries again by itself, waiting longer each time; only when the last of those tries fails does it end as *Failed*. Nothing has to be done then: changes made in the shop are sent as soon as Searcio answers again, and the next scheduled sync runs a full one.

### What are Technical diagnostics, and what happens when I deactivate the plugin?

Two optional things, both off unless you choose them, and both described under **External services** in the plugin's readme.

- **The question on deactivation.** Pressing **Deactivate** on the plugin's row of the Plugins screen opens a dialog that asks why. **Send and deactivate** sends the reason you picked, your comment if you wrote one, and the plugin's version, with the site's keys that say which site it is from. **Skip and deactivate** sends nothing, and closing the dialog leaves the plugin active. It is asked only on a connected site, and only for that click: not for a bulk action, WP-CLI, a deactivation by WordPress itself or by your host, or in the network admin. If Searcio does not answer within a few seconds the plugin is deactivated all the same.
- **Technical diagnostics** (Searcio > General). Sends the versions of the plugin, WordPress, PHP, your database and WooCommerce, the site's language and memory limit, and the errors this plugin raised, once a day, linked to your site by its keys. It is not anonymous, and it sends no content, customer, order or search data. Turn it off and what was sent is deleted. Searcio keeps the reports for 90 days.

### How do I stop the plugin from deleting my data if I uninstall it?

By default it won't - **Delete plugin data on uninstall** is off, so removing the plugin keeps its settings, sync tables, and per-post sync metadata untouched. Turning that setting on and then uninstalling removes that data from your WordPress site; it never deletes documents already sent to Searcio.
