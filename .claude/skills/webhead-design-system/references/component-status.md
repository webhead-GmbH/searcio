# Choosing a component

Loaded from `webhead-design-system` when the question is *which* component, or why a call that
looks right does nothing. `componentStatus` moves between releases — re-extract it from the
Storybook rather than trusting this list once it is more than a release old.

Snapshot: 2026-12-30, from the stories of Gutenberg's trunk (`@wordpress/components` 45.2,
`@wordpress/ui` 0.29), while this plugin pins components 43 and ui 0.29; nothing moved between the
lists since 2026-12-02, when `CustomSelectControl` left the "keep" list. `ToggleControl`, `RadioControl` and `ProgressBar` were on it two snapshots earlier, and `Notice`,
`InputControl`, `SelectControl`, `CheckboxControl`, `Text` and `Flex` the snapshot before that, so
code written before then may still import them from `@wordpress/components`.

The design system recommends its "WordPress Design System MCP Server" to AI agents (still
experimental). When it is connected, ask it for a component's status before opening a browser.
Setting it up is the developer's call: `claude mcp add wordpress-design-system -- npx -y
--ignore-scripts --min-release-age=2 @wordpress/design-system-mcp@latest`.

## Move these — not-recommended, and the replacement is green

| do not use | use instead |
|---|---|
| `TextControl`, `InputControl`, `NumberControl` | `InputControl` from `@wordpress/ui` (`type="number"` for numbers) |
| `TextareaControl` | `TextareaControl` from `@wordpress/ui` |
| `SelectControl` | `SelectControl` from `@wordpress/ui` |
| `CheckboxControl` | `CheckboxControl` from `@wordpress/ui` |
| `ToggleControl`, `FormToggle` | `SwitchControl` from `@wordpress/ui`; the `Switch` primitive |
| `RadioControl` | `RadioGroupControl` from `@wordpress/ui` |
| `BaseControl` | `Field.Root` from `@wordpress/ui`; `Fieldset.Root` + `Fieldset.Legend` for a group |
| `Notice` | `Notice` from `@wordpress/ui` — `Notice.Root` with `intent`, see below |
| `Tip` | `Notice` from `@wordpress/ui` |
| `Card` and its subcomponents | `Card` or `CollapsibleCard` from `@wordpress/ui` |
| `TabPanel`, `Tabs` | `Tabs` from `@wordpress/ui` |
| `Heading`, `Text` | `Text` from `@wordpress/ui`, `render` for the element, `variant` for the size |
| `Spinner` | `Spinner` from `@wordpress/ui` |
| `ProgressBar` | `Progress` from `@wordpress/ui` |
| `Tooltip` | `Tooltip` from `@wordpress/ui` |
| `Badge` | `Badge` from `@wordpress/ui` |
| `VisuallyHidden` | `VisuallyHidden` from `@wordpress/ui` |
| `HStack`, `VStack`, `Flex` | `Stack` from `@wordpress/ui`, or `src/components/Layout` |
| `ExternalLink` | `Link` from `@wordpress/ui` with `openInNewTab` |
| `Icon` (for SVGs) | `Icon` from `@wordpress/ui` |
| `Elevation` | the `--wpds-shadow-outer-*` tokens of `@wordpress/theme` — see `tokens.md` |
| `Animate` | your own CSS animation on the motion tokens |
| `ResponsiveWrapper` | the CSS `aspect-ratio` property |
| `Menu` | `DropdownMenu` |
| `Divider`, `Grid`, `Spacer`, `ZStack`, `View`, `Scrollable`, `Surface` | deprecated or planned for it — write your own CSS |
| `CustomSelectControl` | `SelectControl` from `@wordpress/ui` |

## Keep these on `@wordpress/components`

They are recommended there, and their `@wordpress/ui` counterpart is missing or use-with-caution:

`Button`, `ConfirmDialog`, `Popover`, `Dropdown`, `Snackbar`,

> `Modal` is deliberately absent: use the house modal. `ConfirmDialog` stays, because the
> undoable case wants its standard two-button shape.

`RangeControl`, `SearchControl`, `ToggleGroupControl`, `ComboboxControl`,
`FormTokenField`, `UnitControl`, `DropZone`, `FormFileUpload`, `MenuGroup`, `MenuItem`, and the
colour pickers. `PanelBody` stays, but **only** in the block inspector — for collapsible sections
elsewhere use `CollapsibleCard`. `ConfirmDialog`, `ToggleGroupControl` and `UnitControl` are
imported under an `__experimental` name: see Props that look right, below.

**Not yet, from `@wordpress/ui`:** `Button`, `ButtonLink`, `IconButton`, `AlertDialog`, `Dialog`,
`Drawer`, `Popover`, `Menu`, `Breadcrumb`, `Avatar`, `Meter`, `Combobox`, `SearchableSelect`,
`SearchInput` (a search field is still `SearchControl`), `Item` and `Knob` (new in 0.29), and the
`Validated*` controls.
They are use-with-caution, nearly all because they are "not yet
recommended for use alongside components from `@wordpress/components`". That is why a button is
still `Button` from `@wordpress/components`. A switch is not: `SwitchControl`, `RadioGroupControl`
and `Progress` are recommended since 2026-10-29.

`Item` is a list of settings or connections, one row each with a label, a description, a state and
actions. "API and design may change", so do not build on it yet; its guidelines hold for such a list
however it is built. It is one list, not a card per row. The name of a control includes its row
("Reset background color", not "Reset"). A description has about 150 characters at most.

Many of the kept components carry "will be superseded by X in `@wordpress/ui`, but continue using
for now". That is upstream saying the migration is not ready. Do not front-run it.

The Storybook's "Widgets" section (`@wordpress/widget-primitives`, `@wordpress/widget-dashboard`,
`@wordpress/grid`) is use-with-caution and "not production-ready": do not build on it yet.

**The two packages take their colour from different places, and the stylesheet makes them
agree.** Black is the brand: every control, fill and button. Green is for focus and for links.
A `@wordpress/ui` control reads the tokens the theme provider works out from the `primary` it is
given, `#101010`. A `@wordpress/components` control reads `--wp-components-color-accent`, which
`default.scss` sets to the same black. For a black brand the provider's darkest fill is `#2d2d2d`
and its focus ring is the brand, so `default.scss` also sets the fill tokens, and the ring and
label of an outlined control, to that black, and the focus ring and the links to the green. A checked `CheckboxControl`, a `SwitchControl` and a primary
button are one colour. If you see a control that is not, do not set another `--wpds-*` or
`--wp-components-*` property: say that you saw it, and let the person decide.

## `Notice` from `@wordpress/ui`

```jsx
<Notice.Root intent="error">
    <Notice.Title>{ __( 'Settings were not saved', 'searcio' ) }</Notice.Title>
    <Notice.Description>{ reason }</Notice.Description>
    <Notice.Actions>
        <Notice.ActionButton onClick={ retry }>{ __( 'Try again', 'searcio' ) }</Notice.ActionButton>
    </Notice.Actions>
    <Notice.CloseIconButton onClick={ dismiss } />
</Notice.Root>
```

- **`intent`, not `status`** — `neutral | info | warning | success | error`.
- **No `isDismissible`, no `onRemove`, no `actions` prop.** It can be closed when it holds a
  `Notice.CloseIconButton`; actions are `Notice.ActionButton`, `Notice.ActionLink` and
  `Notice.ActionButtonLink` inside `Notice.Actions`; text goes in `Notice.Title` and
  `Notice.Description`.
- **A `Notice.Root` drawn alone does not announce itself.** The code that shows it calls
  `speak()` from `@wordpress/a11y`, assertively for an error that needs attention now.
  `patterns.md` has the shape.
- **A `Notice.List` does announce what is put into it.** It is a live region: kept mounted, it
  reads out each notice that appears in it, politely unless the `Notice.Root` says
  `politeness="assertive"`, and with `spokenMessage` when the title or description holds more
  than plain text. Announce a notice one way or the other, never both: a notice in a
  `Notice.List` and a `speak()` for it is read out twice.

## The Storybook can be ahead of the package

The Storybook documents Gutenberg's trunk; this plugin runs the version in its `package.json`. At
`@wordpress/ui` 0.23 the Storybook already said `ButtonLink`, `Notice.CloseIconButton` and
`Progress`, and the package had `LinkButton`, `Notice.CloseIcon` and no `Progress`. A name the
package does not export is `undefined`, which React reports only as the minified error #130. Take
the rule from the Storybook and the name from `node_modules/@wordpress/ui/build-types/index.d.ts`.

When a `@wordpress/*` version moves, read the breaking changes for every release in between in
`https://github.com/WordPress/gutenberg/blob/trunk/packages/<package>/CHANGELOG.md`: the npm
packages do not ship it. A changelog can name a release that does not have the change yet. In
December 2026 it listed new shadow tokens under `@wordpress/theme` 5.2.0, and the published 5.2.1
had the old ones. Look at the file in `node_modules` before you write for a change.

## `node_modules` is not what runs, for `@wordpress/components`

`@wordpress/ui` and `@wordpress/theme` are bundled, so `node_modules` is what runs.
`@wordpress/components` is not: the build leaves it to the `wp-components` script of the site's
WordPress, which on the oldest WordPress this plugin supports is older than the release in
`node_modules`. A prop or an export added since is ignored or `undefined` there. Before relying on
one that is new, open the screen on the oldest WordPress the plugin supports.

## Props that look right and silently do nothing

Every one of these was written the obvious way first and failed without an error:

- **`Stack`'s `gap` takes a token, not a number** — `'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl'`.
  `gap={ 3 }` produces no gap.
- **`Stack`'s `wrap` is a `flex-wrap` string, not a boolean.** `wrap="wrap"`. Writing bare `wrap`
  passes `true`, which is not a valid CSS value, so nothing wraps and content overflows its card.
- **`Card.Content` does not space its children.** Two elements in it touch. Put them in a
  `Stack direction="column"` with a `gap`.
- **`ToggleControl` ignores `hideLabelFromVision`** — it renders its own label rather than
  `BaseControl`'s. `SwitchControl` takes the prop.
- **`Badge`'s `intent` values** are `none | stable | draft | informational | low | medium | high`,
  not status words. `intent="success"` is not one of them. A badge holds text, never an icon.
- **`ToggleGroupControl`, `UnitControl` and `ConfirmDialog` are exported as
  `__experimentalToggleGroupControl`, `__experimentalUnitControl` and
  `__experimentalConfirmDialog`.** The plain names are `undefined`, which React reports only as
  the minified error #130.
- **`Field` and `Fieldset` are namespaces, not components.** Write `<Fieldset.Root>` with a
  `<Fieldset.Legend>` inside, and `<Field.Root>` with its `Field.Label`. A bare `<Fieldset>` is an
  object, which React rejects with the same error #130.
- **No `@wordpress/ui` control takes `onChange`, and they do not all take the same thing.**
  `InputControl`, `TextareaControl`, `SelectControl` and `RadioGroupControl` take `value` and
  `onValueChange`. `CheckboxControl` and `SwitchControl` take `checked` and `onCheckedChange`. A
  control wired with the wrong one renders perfectly and never updates.
- **`SelectControl` and `RadioGroupControl` take `items`**, an array of `{ value, label }`, not
  `options`; and `description`, not `help`.
- **`Progress.Root` draws no bar by itself.** The bar is `Progress.Track` holding
  `Progress.Indicator`, beside `Progress.Label` and `Progress.Value`.
- **`EmptyState.Root` centres what is in it, not itself.** It is at most 320px wide and sits where
  its parent puts it, which in a page is the left edge. Put it in
  `<Stack direction="column" align="center">`. Given to DataViews through `empty`, the table
  centres it.
- **`ConfirmDialog` shows no title.** Its `title` names the dialog for assistive technology and is
  not drawn, so the question goes in the body.
- **`Select.Item` children start with `ItemLabel`** since `@wordpress/ui` 0.23.
