# Composing a screen

Read this before the first component of a new screen. The rest of this skill says how to build a
card, a tab or a field; this file says what a screen is made of: which pages the plugin has, what
shape each page takes, how its regions use the width, and when something goes in a card.

Every rule here comes from admin screens an agent built that their owner rejected:

- settings in one long column of full-width cards;
- a form capped at its left edge with half of a 1920px screen empty beside it;
- a card around the only thing in a tab;
- ten unrelated jobs in one menu page with ten tabs;
- two columns side by side where one ends half a screen above the other;
- a page for a single select box;
- a field for three digits as wide as the page.

Each looked acceptable in the code. **`tests/e2e/layout.js` measures four of them in a browser;
copy the `follows the layout rules on every tab` tests of `tests/e2e/specs/settings-page.spec.js`
for every page you add**, and fix what they name before you show the screen to anyone.

## 1. Pages first: what goes in the admin menu

Decide the pages before the layout of any one of them. **One page per job a person comes to do.**

| Use | When | Example |
| --- | --- | --- |
| A page of its own (a submenu entry) | A different job, a different list of things, or its own main action | Overview, Services, Banner, Scanner, Consent log, Settings |
| Tabs on one page | Views of one thing that share the page's header and its Save | Services / Library / Groups; General / Mail / Advanced |
| A section list down the side (`SectionList`) | One settings area with more than about five sections, edited one at a time | Behaviour: Choices, Embeds, Legal pages, … |
| A subpage or the house modal | One record, opened from its list | One service, one API key |

- **Ask whether a person would bookmark it**, or describe it in one line as something other than its
  neighbours. If so, it is a page. Ten unrelated jobs as ten tabs of one page hide nine of them,
  share one header that fits none, and cannot be linked to.
- **Tabs are for views of one thing.** At most about six. A seventh is the sign that two of them are
  pages, or that the tabs are sections of one area and want a `SectionList`.
- **No page for one control.** A page whose content is one select and a Save button is a section of
  Settings. The menu is a list of jobs, not of options.
- **WordPress's menu conventions.** A top-level menu with its own icon is for a plugin people work
  in, with several pages; a plugin with one or two pages adds them under Settings, Tools or the
  menu of the plugin it extends. Under a top-level menu, the first entry is the overview (its label
  comes from `get_root_submenu_title()`) and Settings is last. Keep it to about eight entries.
- Each page is its own class, registration, webpack entry and screen file: "Adding a page" in
  `references/screens.md`. A page of its own costs four small files, not a reason to use tabs.

## 2. Then the shape of each page

Six shapes cover admin screens. Name the shape in a comment at the top of the screen file before
writing it; a screen that fits none is usually two screens.

| Shape | What it holds | How it is laid out |
| --- | --- | --- |
| **Overview** | The state of things and what to do next | A row of small facts in `Grid auto`; below, a main column and a narrower one beside it |
| **Records** | A list people search, filter and act on | `DataViews` across the whole width, on the panel; the header action adds one |
| **Settings, a few groups** | Up to about six short groups | One card per group, side by side in `Grid auto`; one group alone has no card |
| **Settings, many groups** | More than about six | `SectionList`; each section uses the whole width beside the list |
| **Editor with a preview** | Something visitors see: a banner, an email, a widget | The form and a preview beside it that follows every change |
| **One task** | One form or one action: connect a provider, import a file | No card: what it is for and its state, then the form as rows from the start edge |

### Overview

```jsx
<AdminPage title={ … } icon={ … }>
    <Grid auto={ { base: 200, md: 220 } } gap="var(--wpds-dimension-gap-lg)">
        { facts.map( ( fact ) => <Card.Root key={ fact.id } className="searcio-card searcio-card--dotted">…</Card.Root> ) }
    </Grid>
    <Grid templateColumns={ { base: 'minmax(0, 1fr)', lg: 'minmax(0, 2fr) minmax(0, 1fr)' } } gap="var(--wpds-dimension-gap-xl)" align="start">
        <Stack direction="column" gap="xl">…the long things: a checklist, recent activity…</Stack>
        <Stack direction="column" gap="xl">…the short things: a chart, a report, help…</Stack>
    </Grid>
</AdminPage>
```

The main column is the wider one and holds what is longest. **The two columns end close together**:
when one ends far above the other, move a card across or stack them. The check fails at 240px and
40% of the taller column, unless the short one is kept in view (`position: sticky`), as a preview
is.

### Records

A table is the page: no card around it, no width of its own. It uses the whole surface, which a table
of several columns needs. The action that adds a record is in the header. A record opens in a subpage
of its own when its editor is long or people link to it, and in the house modal (`components:add
modal`) when it is short. "A table" in `references/screens.md` has the table itself.

### Settings, a few groups

One card per group, in `Grid auto`. Cards find their number of columns from the width, so four short
groups sit two by two on a laptop and four in a row on a wide screen, never as a column of
full-width cards each three-quarters empty:

```jsx
<Grid auto={ { base: 320, md: 360 } } gap="var(--wpds-dimension-gap-xl)" align="start">
    <Card.Root className="searcio-card searcio-card--dotted">…</Card.Root>
    <Card.Root className="searcio-card searcio-card--dotted">…</Card.Root>
</Grid>
```

**A tab or a page with one group has no card**: its fields sit on the panel as rows, what each
setting is beside its control, from the edge the page's other tabs start at:

```jsx
<Grid templateColumns={ { base: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 2fr)' } } gap="var(--wpds-dimension-gap-xl)" align="start">
    <div>…its title (`h2`) and what it does…</div>
    <div>…its control…</div>
</Grid>
```

The generated settings screen draws a tab of one setting this way (`SettingsGroupTab.js`), as
WordPress's own settings screens lay out a form. **Never centre it**: a tab whose content sits in the
middle while the page's other tabs start at the edge makes the content jump every time it opens.

### Settings, many groups

`SectionList` beside the sections, one section at a time, its name and state in the list. **A section
uses the whole width beside the list**: its fields in a field grid (section 6), its groups as cards
side by side, or one column with something useful beside it, such as help, a summary, or a preview.
Never one narrow column at the left of the section with the rest of the screen empty.

### Editor with a preview

The form and the preview side by side, the preview kept in view while the form scrolls:

```jsx
<Grid templateColumns={ { base: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) minmax(0, 1fr)' } } gap="var(--wpds-dimension-gap-xl)" align="start">
    <Stack direction="column" gap="xl">…the form…</Stack>
    <div className="searcio-preview">…the preview…</div>
</Grid>
```

```scss
.searcio-preview {
    position: sticky;
    inset-block-start: calc(var(--wp-admin--admin-bar--height, 32px) + var(--wpds-dimension-padding-lg));
}
```

A screen that says it has a preview draws one. If the preview cannot be drawn for a setting, say why
where the preview would be.

### One task

```jsx
<AdminPage title={ … } icon={ … } save={ … }>
    <Grid templateColumns={ { base: 'minmax(0, 1fr)', lg: 'minmax(0, 2fr) minmax(0, 1fr)' } } gap="var(--wpds-dimension-gap-xl)" align="start">
        <Stack direction="column" gap="lg">…the form, as rows…</Stack>
        <Stack direction="column" gap="md">…the state: connected or not, since when; what it needs…</Stack>
    </Grid>
</AdminPage>
```

A short page still says what it is for, what state things are in, and what happens next. A select
and a Save button alone are not a screen.

`width="form"` (720px) and `"wide"` (960px) centre the content, and are for a page that is nothing
but a column: a text to read, a wizard of one step. Never for a form among tabs or pages that start
at the edge.

## 3. Use the width; never leave it on one side

**On a screen from 1280 to 2560 pixels, a region uses the whole width of its panel**, and starts at
the edge every other panel of the page starts at. A column capped at its left edge with the rest of a wide screen empty is the most common way an
admin screen looks unfinished. `layout.js` fails a panel with more than a quarter of its width empty
on one side.

- Cards side by side: `Grid auto`. Never a hand-written `repeat(auto-fill, …)`, which keeps empty
  tracks.
- Two columns of different weight: `Grid templateColumns`, main and aside.
- A form: rows, what a setting is beside its control (section 2), or the field grid of section 6.
- A page that is nothing but a column of text: `AdminPage width="form"` or `"wide"`, which centres it.
- **Never put a `max-width` on a card or a section to make it narrower.** The design system's
  Settings Page pattern caps its column at `--wpds-dimension-surface-width-xl` and centres it
  (`margin-inline: auto`). A cap without the centring is what left half the screen empty, and the
  shell's `width` is the cap with the centring.
- Tables and grids of cards take no width of their own.

## 4. Cards: what they are for, and the one thing never to do

**A card separates one region from another.** A region is something a person works with: a form, a
table, a list, a chart, a group of facts. A heading, a line of explanation and a notice are not
regions.

**A card around the only region of a panel is always wrong.** The panel is the page's content, a tab,
or a section beside a `SectionList`. It applies to a form, a table, a list and a group of settings
alike, and the house has no exception for it. Here it departs from the design system's Settings Page
pattern, which keeps the card around a single group: agents read that exception as "settings go in
cards" and wrapped the only thing of every tab in one. `layout.js` fails it.

- **Count the regions of the panel, not of the page.** A tab with one form has one region, whatever
  the other tabs hold. A History tab whose second card appears only once there is history is a
  one-region tab until then.
- **One region: put it on the panel.** A heading if the page title does not name it
  (`Text render={ <h2 /> } variant="heading-md"`), a line of explanation, then the region. A form
  as rows, from the edge the other panels start at.
- **Two or more regions: a card each, side by side when they are short.** Cards of one panel share a
  heading level and a variant (the variants go by nesting depth, in `SKILL.md`).
- **Never a card inside a card for spacing.** Inside a card, a `Stack` with a `gap` separates groups.

## 5. Balance the columns

- **The longer content goes in the wider column.** An aside holds what is short: a state, a chart,
  help, a summary, one or two actions. A list that grows goes in the main column.
- **Columns end close together.** When they do not, move a card from the long column to the short one,
  put the two side by side differently, or stack them. A hole under one column reads as something
  that failed to load.
- **Columns collapse to one below 960px** (`lg` in the `Grid` breakpoints: `sm` 480, `md` 782, `lg`
  960, `xl` 1280). Order them so the stacked order reads well: the main column first.

## 6. Fields

- **A form wider than one column of fields is a field grid**: short fields side by side, long ones
  across the whole row. The grid uses the width, and every field gets a width that fits its value.
  `autoFill` keeps the columns the row has room for when fewer fields fill them, so two fields stay
  two cells wide and not half the page each; a grid of cards leaves it off, to fill the row:

```jsx
<Grid auto={ { base: 200, md: 220 } } autoFill gap="var(--wpds-dimension-gap-lg)">
    <InputControl label={ __( 'Keep a choice for (days)', 'searcio' ) } type="number" … />
    <InputControl label={ __( 'Ask again after (days)', 'searcio' ) } type="number" … />
    <Grid.Item column="1 / -1">
        <TextareaControl label={ __( 'Notice text', 'searcio' ) } … />
    </Grid.Item>
</Grid>
```

- **A field is as wide as its value.** A number of days, a port or a code is not as wide as a line of
  text. In a field grid it gets one cell, and a short field alone goes in a field grid too.
  `layout.js` fails a field for a short value wider than 480px, which no cell of this grid is.
- **Related fields stay together**; a group of fields under its own heading inside a card is a
  `Stack` with a `gap`, not a card in a card.
- **A checkbox answers the question its title asks**, on the title's row (the generated settings
  screen does it). A checkbox and not a switch on a page that saves by its button.

## 7. Save and the other actions

- **One Save per page, in the shell's Save bar** (`AdminPage save={ { label, onClick, disabled,
  isBusy, ref } }`). It rests under the content and stays at the bottom of the window while the
  page is longer than the window, so it is in reach after the last field without scrolling back.
  Never a button of your own floating under the last card, and never a Save per card on a page
  that saves together. `references/patterns.md` has the save flow.
- This departs from the design system's Settings Page pattern, which puts Save in the `Page`
  header: that header stays in view while the content scrolls under it. In wp-admin the whole page
  scrolls, so a Save in the header scrolled away with the first field below the fold.
- **The page's main action is in the header**: Add, Scan now, Publish. An action on one record is
  in the table; an action on one card is in its header (`references/screens.md`).

## 8. A screen worth opening

- **The header's description says what is on the screen**, in a sentence. A description that
  promises something the screen does not draw ("the preview beside each section follows your
  changes", with no preview) is worse than none.
- **Every screen says its state and what to do next**: connected or not, how many need attention,
  when it last ran. A screen with little in it shows that and does not pad itself out.
- **Empty is a state with its own design**: `EmptyState` (`references/screens.md`), with the action
  that fills it.

## 9. Check it before anyone sees it

1. **Copy the `follows the layout rules on every tab` tests** from
   `tests/e2e/specs/settings-page.spec.js` for the page, with its `PAGE_QUERY` and its bundle in the
   guard. They measure every tab and every section at 1280, 1920 and 2560 pixels and on a phone, a
   test per width, and name each rule a panel breaks.
2. **Look at it at 1440 and 2560 pixels**, and ask of every panel:
   - Is any empty area larger than a card?
   - Does every tab start at the same edge, or does one jump to the middle?
   - Is a card around the only thing in its panel?
   - Do columns side by side end together?
   - Is each field as wide as its value?
   - Does the header say what this screen does?
   - Would someone find this page in the menu by the job they came to do?
3. **Then at 375 pixels and right to left** (`SKILL.md`, "Verify by measuring").

A screen that passes the test and fails one of these questions is not done.
