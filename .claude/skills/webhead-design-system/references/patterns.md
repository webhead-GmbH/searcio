# Screen patterns

Loaded from `webhead-design-system` when building one of these surfaces.

## Tabs

`Tabs.Root` / `Tabs.List` / `Tabs.Tab` / `Tabs.Panel`, controlled through `value`.

- **Never key `Tabs.Root` on the active tab.** It is controlled through `value`, so a key that
  changes on every switch remounts the whole tree and replays every entrance animation — which
  reads as a flicker.
- **The shell animates a panel as it opens**, the same on every screen. Do not wrap a panel's
  content in a motion of your own.
- **Tabs are views of one thing.** Jobs that have nothing to do with each other are pages of their
  own, not tabs of one page (`references/composition.md`, section 1).
- **Do not use tabs for links.** Upstream is explicit: the semantics do not match, and users
  expect every link to be tabbable while `Tabs.List` is a single tab stop.
- **Tabs that top a page are full-bleed with a light bottom border**: the line spans the whole
  panel and each label stays as wide as its text. `Tabs.List` draws neither, so the shell does —
  inside `<AdminPage tabbed>` the strip that opens the content (the first child of the content
  area, or the first thing `Tabs.Root` holds) reaches the edges of the surface and carries the
  line. A tab list further in, in a card or a table, keeps the component's own shape, and so does
  a vertical one. Do not style a strip per screen. A loading placeholder for the strip takes the
  shell's `searcio-admin-page__tab-strip` class and gets the same line, so nothing appears
  when the tabs do. A page whose only tabs sit inside a card does not pass `tabbed`.
- **A tab strip must never make the page scroll sideways.** `overflow-x: auto` on the list, tabs
  sized to their labels. Verify at a narrow viewport rather than assuming.
- **Do not render a placeholder tab while data loads** and then swap it for the real set — that
  reads as the tabs arriving after the page has settled. Render skeleton shapes until the real
  sections are known.
- **The chosen tab is in the address** (`tab=`), as on the settings screen, so a reload or a
  copied link lands on it.

### A tab with many sections lists them down the side

Past about five sections, a tab shows **one section at a time beside a list of all of them**:
`SectionList` from `src/components/SectionList.js`, which draws vertical `Tabs` from
`@wordpress/ui`. A plugin generated before it existed gets it from `composer framework:update`, or
from `wh-plugin components:add sections`.

```jsx
import SectionList from '../../../components/SectionList';

<SectionList
    label={ __( 'Firewall', 'searcio' ) }
    aliases={ { addresses: 'blocks' } }
    sections={ [
        {
            id: 'blocks',
            label: __( 'Blocked addresses', 'searcio' ),
            summary: [ __( '0 of 200 blocked', 'searcio' ), lockoutLine ],
            content: <Grid auto={ … }>{ /* two cards */ }</Grid>,
        },
        …
    ] }
/>
```

- **Each entry carries its name and its state**, one short line per fact ("5 attempts, then 60
  minutes"), so the list reads as a summary of the whole tab. Work the lines out from the state
  the section edits, so they change with it. A line must make sense without its section's name
  beside it. A fact that does not hold is `''`, which the list leaves out.
- **Each section fills its panel**: the whole width beside the list, never one narrow column at
  its left (`references/composition.md`, "Settings, many groups"). Merge a section of one short
  card with a related one. Inside a section the card rules hold: **one region goes straight on the
  panel, in no card**, and several are cards. Count them when the section can change. Being beside
  a `SectionList`, or on a settings screen, changes nothing: a card around the only region of a
  panel is always wrong (see Cards in `SKILL.md`).
- **A section with nothing to show is not listed.**
- **The section is in the address** (`section=`) and leaves it with the list. When sections
  merge, map each old name to the one it went into with `aliases`, so an old link still lands.
- **Let the design system mark the selected entry**: `@wordpress/ui` draws a line beside it. Give
  it no background of your own.
- **The list sticks below the admin bar** while a long section scrolls, which needs every
  ancestor to be something other than a scroll container — see `css-traps.md`.
- **Below 960px** the list is a strip across the top that scrolls on its own, and its tabs turn
  horizontal with it.
- **Name the list** with `label`, usually the tab's own name.
- **Never build a vertical tab list of your own**, and never stack many sections down a page or
  fold them into collapsible cards instead.

## Save & submit: one model per surface

Decide per surface whether it **collects changes behind a Save button** or **autosaves**, and
never mix them: a screen where some fields save instantly and others wait is one where nobody can
tell what is stored, and a leave-prompt that covers only some fields reassures falsely.

**Manual save is the usual choice in WordPress**: changes that depend on each other, side effects
worth batching, a form posted whole. The generated settings screen is this model. Then:

- one "Save changes" button for the page, **in the shell's Save bar** (`AdminPage save`), which
  rests under the content and stays at the bottom of the window while the page is longer; busy
  while saving; a snackbar confirms. Never a button of the screen's own, in a card or under one;
- disabled only when there is nothing to save, and **no tooltip** to say so: tooltips reach neither
  screen readers nor touch screens (inline text if it ever needs explaining);
- **invalid fields do not disable Save**: clicking it shows each error below its field, moves focus
  to the first, and sends nothing until they are fixed (a `<form>` with a `type="submit"` Save does
  this natively);
- a partial or failed save is **one** `Notice` at the top of the form: what saved and what still
  needs attention, or the reason the REST API gave, with "Try again"; the edits are kept, and focus
  moves to Save before a retry removes the notice; never a success and an error together;
- leaving with unsaved edits asks first: "Discard unsaved changes?" inside the app, the browser's
  own `beforeunload` warning when leaving it.

**Autosave** suits fields validated and stored one at a time: switches, selects and radios save on
change, text fields on blur or debounced, errors per field and inline, no global Save button and no
leave-guard while everything has saved.

**A switch implies immediate effect.** Use it on an autosave surface or in an editor. On a
manual-save surface use `CheckboxControl` instead, which is why the generated settings screen
draws a boolean as a checkbox. Keep the label short: name the setting or lead with a verb, and
put the explanation in the description or the card title.

## Settings screens

Several groups of related settings: a card each, titled after its group, side by side in
`Grid auto` (`references/composition.md`, "Settings, a few groups"). Each card's title is an `h2`
under the page's `h1`, or an `h3` under a section heading, which is `Text variant="heading-lg"` as an
`h2` on the canvas. Never pick a heading level for its size.

**One group: no card.** Its fields go on the panel as rows, what a setting is beside its control,
from the edge the page's other tabs start at; the generated settings screen draws a tab of one
setting that way. Never centre it among tabs that start at the edge. This
departs from the design system's Settings Page pattern, which keeps a card around a single group,
and the house has no exception for it: a card around the only region of a panel is always wrong.

**Never cap a card with a `max-width`.** The pattern caps its whole column at
`--wpds-dimension-surface-width-xl` *and centres it*; a card capped at its left edge left half the
screen empty. The shell's `width="form"` is the cap with the centring, for a page that is nothing
but a column of text, and a grid of cards needs no cap: its columns are as wide as the width allows.

## Copy to clipboard

A standalone copy button confirms on itself: a check icon for two seconds (an error icon if the
write failed), restarted after every attempt, the label staying "Copy", and `speak()` saying
"Copied to clipboard" politely. No snackbar while the button is still on screen, and never a
tooltip. A copy item in a menu, which closes, confirms through the screen's snackbars
(`showToast()`). Copy with `useCopyToClipboard` from `@wordpress/compose`.

## Choosing files from the device

`FormFileUpload` from `@wordpress/components` opens the picker through its `render` prop. Dropping
is an extra way to choose, never the only one; chosen and dropped files go through one handler that
checks every file; the whole filename is shown, never cut short. Read the design system's
"Selecting Local Files" page before building one.

## Error messages

Answer **what happened, why, and what now**, in a sentence or two.

- Explain the cause; if it is genuinely unknown, say so rather than inventing one.
- No error codes, no internal names, no jargon.
- **Never blame.** "Enter a date in the future", not "You entered an invalid date".
- Name the specific thing that failed, not "the server".
- Always leave one thing to try.

**An error is never a snackbar**, whose timer runs out and which appears far from what failed. A
snackbar confirms. Where an error goes depends on how much it stops: a field → **below that field**;
one part of the screen → **`<Notice.Root intent="error">` next to that part**, in its card or above
its table; the whole screen → the **`Notice` at the top of the content**, where its other messages
are; the whole task → a **modal**, only when nothing can go on without an answer, as when the session
has expired. It stays until the problem is solved or the person closes it.

`Notice` is the compound one from `@wordpress/ui`; its shape is in `component-status.md`.

**One announcement per update.** A notice that is on the page when it renders announces nothing.
One that appears is announced — assertively for an error that needs attention now, politely
otherwise — with its title and description and nothing else. The notice does not do it: since
`@wordpress/ui` 0.24 the code that shows it calls `speak( message, 'assertive' )` from
`@wordpress/a11y`, in an effect that runs when the message appears, with the same string the
notice prints. The settings screen does it for a failed load and a failed save. Do not add
`role="alert"` or an `aria-live` region as well: that makes two. A `Notice.List` is such a region:
it announces the notices put into it, so a notice shown in one gets no `speak()`
(`component-status.md`).

## Forms

- Each control keeps its own label. Hide one only when other visible text already identifies it.
- Several controls under one visible group label take a `Fieldset.Root` with a `Fieldset.Legend`.
- `Card.Content` does not space what is in it: fields, their help and their notices go in a
  `Stack direction="column"` with a `gap`.

## The house modal

Reach for `src/components/Modal.js`, not `Modal` from `@wordpress/components`. It carries the
blurred backdrop, the open/close motion, the size presets and a focus trap that returns focus to
whatever opened it, and its shadow is `--wpds-shadow-outer-lg` — the level the design system
assigns to "components that confirm an action or require a decision".

It is **mounted always and told whether it is open**:

```jsx
<TheModal isOpen={ showing } onClose={ () => setShowing( false ) } … />   // correct
{ showing && <TheModal … /> }                                            // no animation, either way
```

`AnimatePresence` has to outlive its child to run an exit animation, and it declares
`initial={ false }` so a modal mounted already-open simply appears. Conditional mounting breaks
both halves and neither one errors.

`actions` renders the footer buttons in order; each takes `label`, `onClick`, `variant`,
`isDestructive`, `disabled`, and `closeOnClick: false` when the click should not dismiss. Pass
`footer` instead when the buttons need their own layout.

If the plugin predates it, install it with `wh-plugin components:add modal`.

## Destructive actions

1. **No visible frontend result** → no confirmation and no destructive styling; ensure undo exists.
2. **Visible but easily undone** → `ConfirmDialog` (exported as `__experimentalConfirmDialog`),
   dismissable, confirm button **primary** not destructive, followed by a snackbar with an undo
   action. The dialog draws no title, so its body asks the question and says what happens to what
   is removed.
3. **Irreversible** → the house modal with `showCloseButton={ false }`,
   `closeOnEscape={ false }` and `closeOnBackdropClick={ false }`, an `isDestructive` primary
   action and a `variant="tertiary"` cancel. Label it for what it does — "Delete permanently",
   not "Delete". For the worst cases add an initially unchecked acknowledgement checkbox that
   gates the button.

## Guided tours

A guided tour is a few notes, each pointing at one part of a screen. It is for a screen of several
parts a newcomer has to find their way around, not for a screen of one card, and never a stand-in
for labels that explain themselves.

- **Two sides say a screen has one.** The page's PHP class returns `true` from `has_tour()` and its
  translated link text from `get_tour_link_text()`; the screen passes
  `tour={ { name, steps } }` to `AdminPage`. The class is what makes the server offer the tour
  under Help, remember who has seen it, and start it by itself once per person on a site that
  started using the plugin with tours. Without it the tour starts only from `?tour=1` and is
  remembered nowhere.
- **A screen reached in the middle of a task starts no tour by itself.** Right after connecting,
  during an import, a sync or a scan, a note would cover what the person came to watch. Pass
  `autoStart: false` (`tour={ { name: 'sync', steps, autoStart: false } }`): the tour is under
  Help and behind `?tour=1`, and never starts by itself.
- **A tour per tab**, named `screen.tab` (`settings.general`), so the link under Help starts the
  tour of what is showing. A name is lowercase letters, digits, `.`, `_` and `-`, at most 40.
  `has_tour()` is the page's: on a screen of it that passes no `tour`, another view or a tab
  without one, the shell hides the link, and the Help button when the link is all Help holds.
- **The steps come from a function** (`const tourSteps = () => [ … ]`) called as the screen
  renders, so `__()` runs once the translations are there. A step is `{ target, title, text }`,
  and `target` is `[data-tour="…"]`: an attribute the part carries for this alone, never a class
  name or a component's markup. A step may add `placement` (`right-start`, `left`, `top-end`, …)
  for a part beside a narrow column, where the note would sit badly under it, and `docs`, the
  address of the documentation page the step is about, drawn as a link under the text that opens
  in a new tab. Leave `placement` out otherwise: the note is under its part and moves along it to
  stay in the window.
- **Three to five steps**, each about one part, in a sentence or two about what it is for. A step
  whose part is not drawn is passed over, so a part some sites never show may still have one.
- **`Popover`, not `Guide`.** `Guide` is recommended, and it is a modal of pages that takes the
  screen away; a tour points at the screen. `Tour.js` draws a `Popover` from
  `@wordpress/components` beside the shell's surface, which clips what leaves it, writes in `Text`
  and `Stack` from `@wordpress/ui`, and rings the part in the focus colour.
- **The note is not a dialog.** Focus moves to Next and each step is announced; Escape and Skip end
  the tour, and both count as seen. A step may point at a button that opens a dialog: while a
  dialog is open the note stands aside, and it comes back when the dialog closes. `Tour.js` is
  framework-owned: do not restyle the note per screen.

## States

- **Loading uses a skeleton, not a spinner**, wherever the layout is known before the data. A
  spinner says only "wait"; a skeleton says what is coming, so the screen does not jump. A spinner
  is still right for a busy button, where the shape *is* the button.
- **The skeleton is `Skeleton` from `@wordpress/ui`**, sized by a class of yours, inside one
  region marked `role="status"`, `aria-busy="true"` and an `aria-label`.
  `src/admin/settings/components/SettingsSkeleton.js` is the one to follow. Do not add
  `react-content-loader` for it.
- **Badges** hold text and never an icon. Use the least attention-grabbing `intent` that is true.
- **Tooltips are a visual label and nothing else.** The popup is not exposed to assistive
  technology and does not appear on touch devices, so the trigger carries an `aria-label` saying
  the same thing. Never hide a description or status in one: a description is inline text, an
  infotip is a `Popover`, and feedback after an action is a notice or a snackbar.
- **A busy tab is a design problem**, not a density preference. More than about five controls in
  one region wants grouping into cards or progressive disclosure. More than about five sections
  in one tab want a `SectionList` (see Tabs, above).
