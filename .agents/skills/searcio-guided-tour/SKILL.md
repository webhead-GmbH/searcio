---
name: searcio-guided-tour
description: "Use this skill before changing the guided tours of the Searcio settings screen, the page shell's tour, src/components/Tour.js, or languages/script-translation-map.json, and after every composer framework:update."
license: MIT
metadata:
  author: webhead
---

# The Guided Tours of the Settings Screen

Searcio has two tour components, and only one of them draws anything.

## The plugin's tour

- `src/admin/settings/components/GuidedTour.js` draws the tours of the settings screen: the Connection tab on a site that is not connected yet, and the Sync tab right after the site was connected. The steps are in `src/admin/settings/tours.js`, its styles in `src/components/Default/_guided-tour.scss` (classes `searcio-guided-tour*`), and `includes/Admin/Tours.php` keeps which tours a person has seen (user option `searcio_tours_seen`).
- `SettingsPanel.js` decides when a tour starts from what the screen knows: whether the site is connected, and whether it was connected a moment ago. "Guided tour" in the header's menu starts it again, as `tour=1` in the address does.
- It is the plugin's own file and carries no `Webhead scaffold managed file` marker. Keep it out of `src/components/`: a file there named like a framework component is preserved by `scaffold:update` and the framework's own component is never written.

## The framework's tour

- `src/components/Tour.js` and `src/components/tour.scss` are framework-owned (framework 1.14.0 and later). `src/components/AdminPage.js` imports them and calls `useTourLink()`, which does nothing on a page that has no tour link.
- The settings screen passes no `tour` to `AdminPage`, and `Settings_Page` does not override `has_tour()`, so the framework's tour draws nothing, adds no Help link, registers no route and stores nothing.
- Moving the settings screen to the framework's tour would change when a tour starts (the framework's starts by itself only on a site that began using the plugin with tours, and knows nothing of the connection) and where it is offered (WordPress's Help panel). That is a decision for the plugin's owner, not part of a framework update.

## After every `composer framework:update`

- `scaffold:update` names `src/components/AdminPage.js`, `src/components/Tour.js` and `src/components/Modal.js` in `languages/script-translation-map.json` for every `public/bundle.*.js` the map has, the storefront (`bundle.search.js`) and the block editors included. Take those bundles out again: the shell and the tour are in `public/bundle.settings.js` only, the modal in `public/bundle.settings.js` and `public/bundle.deactivation.js`. `src/utils/scriptTranslationMap.test.js` fails until they are.
- Check with `npm run build` that the build still writes the settings bundle, then open the settings screen: an `AdminPage.js` that imports something the components beside it do not export builds with a warning and draws a white screen.
