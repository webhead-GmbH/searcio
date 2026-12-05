# Screen patterns

Loaded from `webhead-design-system` when building one of these surfaces.

## Tabs

`Tabs.Root` / `Tabs.List` / `Tabs.Tab` / `Tabs.Panel`, controlled through `value`.

- **Never key `Tabs.Root` on the active tab.** It is controlled through `value`, so a key that
  changes on every switch remounts the whole tree and replays every entrance animation — which
  reads as a flicker.
- **Do not use tabs for links.** Upstream is explicit: the semantics do not match, and users
  expect every link to be tabbable while `Tabs.List` is a single tab stop.
- **Tabs that top a page are full-bleed with a light bottom border**: the line spans the whole
  panel and each label stays as wide as its text. `Tabs.List` draws neither, so the shell does —
  inside `<AdminPage tabbed>` every `[role="tablist"]` reaches the edges of the surface and
  carries the line. Do not style a strip per screen. A loading placeholder for the strip takes the
  shell's `searcio-admin-page__tab-strip` class and gets the same line, so nothing appears
  when the tabs do. Tabs inside a card leave `tabbed` off.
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
- **Each section fills its panel.** Merge a section of one short card with a related one. Inside
  a section the card rules hold: **one region goes straight on the panel, in no card**, and
  several are cards. Count them when the section can change.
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

- one primary "Save changes" button, busy while saving; a snackbar confirms;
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

Every group of related settings is in a card, even when a page has one, "so every settings page
reads the same way" (the design system's Settings Page pattern). Each card is titled after its
group: an `h2` under the page's `h1`, or an `h3` under a section heading, which is
`Text variant="heading-lg"` as an `h2` on the canvas. Never pick a heading level for its size. A
form card is no wider than `--wpds-dimension-surface-width-xl`, so its fields stay a readable
length; a card holding a table of records takes `--wpds-dimension-surface-width-2xl`.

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

Where it goes: no decision needed → **snackbar**; a decision with a place on screen →
**`<Notice.Root intent="error">` in that card or row**; whole screen → **`Notice` at the top**;
must be resolved first → **modal**. Anything requiring a decision must not auto-dismiss.

`Notice` is the compound one from `@wordpress/ui`; its shape is in `component-status.md`.

**One announcement per update.** A notice that is on the page when it renders announces nothing.
One that appears is announced — assertively for an error that needs attention now, politely
otherwise — with its title and description and nothing else. The notice does not do it: since
`@wordpress/ui` 0.24 the code that shows it calls `speak( message, 'assertive' )` from
`@wordpress/a11y`, in an effect that runs when the message appears, with the same string the
notice prints. The settings screen does it for a failed load and a failed save. Do not add
`role="alert"` or an `aria-live` region as well: that makes two.

## Forms

- Each control keeps its own label. Hide one only when other visible text already identifies it.
- Several controls under one visible group label take a `Fieldset` with a `Fieldset.Legend`.
- `Card.Content` does not space what is in it: fields, their help and their notices go in a
  `Stack direction="column"` with a `gap`.

## The house modal

Reach for `src/components/Modal.js`, not `Modal` from `@wordpress/components`. It carries the
blurred backdrop, the open/close motion, the size presets and a focus trap that returns focus to
whatever opened it, and its shadow comes from `$elevation-large` — the level the design system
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
