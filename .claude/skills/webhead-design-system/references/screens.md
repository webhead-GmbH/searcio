# Building a screen

Loaded from `webhead-design-system` when something new goes onto a screen: a page, a card, a
second element inside a card, a table. Each section is something that was built the other way
first, and looked acceptable until it was measured or clicked.

## Adding a page

Four things, and a page is missing if any one of them is:

1. A class in `includes/Admin/` that extends `Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Admin\Page`,
   the prefixed copy `Settings_Page.php` imports. The unprefixed
   `Webhead\WP\Framework\…` is only in `vendor/`, which a release does not ship.
   The class gives `get_menu_slug()` returning `'searcio-reports'`,
   `get_menu_parent()` returning the settings page's slug, its title, its
   capability, the two asset paths copied from `Settings_Page`, and
   `get_asset_key()` returning the name of its bundle, `bundle.reports`.
2. `$page_registry->add( new Reports_Page() );` in `register_admin_pages()`, or
   through the container, as the settings page is added.
3. An entry in `webpack.config.js`: `'bundle.reports'` pointing at
   `src/admin/reports/index.js`. The file carries the managed-file marker, but its
   `entry` map is yours: `composer framework:update` keeps the entries you add.
4. That file, mounting the screen on the page's root element. The root id is the
   menu slug followed by `-root` unless the class says otherwise:

```jsx
import { createRoot } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { chartBar as ChartIcon } from '@wordpress/icons';
import { ThemeProvider } from '@wordpress/theme';

import AdminPage from '../../components/AdminPage';

const container = document.getElementById( 'searcio-reports-root' );

if ( container ) {
    createRoot( container ).render(
        <ThemeProvider isRoot color={ { primary: '#101010' } }>
            <AdminPage title={ __( 'Reports', 'searcio' ) } icon={ ChartIcon }>
                …cards…
            </AdminPage>
        </ThemeProvider>
    );
}
```

The shell draws the snackbars `showToast()` raises; a screen draws none of its
own. Then copy these tests of `tests/e2e/specs/settings-page.spec.js` for the new page:

- the `follows the layout rules on every tab` tests open every tab and section,
  one test at each of three widths and one on a phone, and name each place the
  screen breaks a rule of `references/composition.md`;
- `is drawn by the page shell and fills the frame it is given` measures the screen
  in a browser 2400px wide; two screens that both pass it start at the same place
  and are the same width;
- `leaves a gap between everything it stacks` measures that nothing the screen
  stacks touches what is above it.

In each copy change three things: `PAGE_QUERY` to `page=searcio-reports`, the
`test.skip()` guard to `script[src*="/public/bundle.reports.js"]`, and, in the gap
test, the wait for the `Enable Feature` checkbox to something the new screen shows
once its data has loaded. Left as they are, the guard skips the tests on the new
page and the suite still passes.

## Nothing spaces what you put inside a card

**`Card.Content` pads itself and does not space its children.** It is a block with padding and no
`gap` — the design system's own Card story shows two paragraphs in one `Card.Content` sitting
flush against each other — and a fragment has no gap either. Two elements written one after the
other inside a card touch, and nothing in the source shows it:

```jsx
<Card.Content className="searcio-card__content">
    <Stack direction="column" gap="md">
        <Text>{ __( 'What this does.', 'searcio' ) }</Text>
        <Stack direction="row" gap="sm">
            <Button variant="primary" onClick={ run }>{ __( 'Run now', 'searcio' ) }</Button>
        </Stack>
        { done && (
            <Notice.Root intent="success">
                <Notice.Description>{ __( 'Done.', 'searcio' ) }</Notice.Description>
            </Notice.Root>
        ) }
    </Stack>
</Card.Content>
```

- **More than one child in a `Card.Content`, a tab panel or a fragment means a `Stack` with a
  `gap`** — `direction="column"` and a token: `sm` inside one field group, `md` between a control
  and what belongs to it, `lg` between groups. Never a margin on the child.
- **A column `Stack` stretches its children, and that is what a field, a notice and a table
  want.** A button is the exception, and it goes in a row of its own:
  `<Stack direction="row" gap="sm">`. In a row it stays as wide as its label, and a second button
  has a place beside it.
- **Never put `align="start"` on the column to stop a button stretching.** It stops every child
  stretching. A `Notice` in such a stack collapsed to 26px, its text one word to a line, and it
  only showed after the button was clicked.
- **The shell's content area and the settings grid already carry a gap.** Do not add a second one
  around what they hold.

`tests/e2e/specs/settings-page.spec.js` measures it (`leaves a gap between everything it stacks`).
Copy that test for every page you add: a paragraph and a button in one `Card.Content` looks
acceptable in a screenshot and measures 0px.

## Small cards beside each other

**Lay small cards beside each other.** A column of half-empty full-width cards makes a page far
taller than its content, and every card past the fold costs a scroll. Put them in a grid when
their content is short — but not so eagerly that a card is squeezed below roughly 280px, which
reads as broken. Size the track to the content, not to the number of cards, with the plugin's own
`Grid`:

```jsx
import { Grid } from '../../components/Layout';

<Grid auto={ { base: 280, md: 320 } } gap="var(--wpds-dimension-gap-xl)" align="start">
    <Card.Root …>…</Card.Root>
    <Card.Root …>…</Card.Root>
</Grid>
```

`auto` fits as many columns as the width holds and lets the cards share what is left. Do not write
the grid by hand with `repeat(auto-fill, …)`: `auto-fill` keeps the tracks it has no card for, and
on a wide screen four cards stopped two thirds of the way across with a hole beside them.
`align="start"` belongs on a **grid**, where it keeps a short card from being stretched to the
height of its neighbour; it is the column `Stack` that must not have it.

## A card header with something at its end

**`Card.Header` does not lay out what is put in it.** It is a block: a title and a control
written into it stack, and touch. A header that carries something at its end — a copy button, a
menu, a switch — holds both in one row:

```jsx
<Card.Header className="searcio-card__header">
    <Stack direction="row" gap="md" justify="space-between" align="center" wrap="wrap">
        <Card.Title render={ <h2 /> }>{ __( 'Shortcode', 'searcio' ) }</Card.Title>
        <Stack direction="row" gap="sm" align="center">…</Stack>
    </Stack>
</Card.Header>
```

## An empty state

`EmptyState.Root` centres what is in it and not itself. It is at most 320px wide and sits where its
parent puts it, which in a page is the left edge:

```jsx
import { inbox as InboxIcon } from '@wordpress/icons';

<Stack direction="column" align="center">
    <EmptyState.Root>
        <EmptyState.Icon icon={ InboxIcon } />
        <EmptyState.Title>{ __( 'No exports yet', 'searcio' ) }</EmptyState.Title>
        <EmptyState.Description>{ __( 'The first one appears here when it is ready.', 'searcio' ) }</EmptyState.Description>
        <EmptyState.Actions>
            <Button variant="primary" onClick={ create }>{ __( 'Create an export', 'searcio' ) }</Button>
        </EmptyState.Actions>
    </EmptyState.Root>
</Stack>
```

This is the one place a column `Stack` takes an `align`: its only child is meant to shrink. Given
to DataViews through its `empty` prop, an empty state is centred by the table and needs no stack.

## A table

Import `DataViews` from `src/components/DataViews`, never from `@wordpress/dataviews`. The module
brings the package's stylesheet and the house rules, and a table rendered without them still
renders: as wide as its content, with centred headers, and with nothing to report a missing
stylesheet. Column widths, the clamp for a long cell and the class for a dataset without media are
in `webhead-react-admin`.

### A table reads one page at a time from the server

The table never holds the whole dataset. Each change of its `view` (a page, a search, a sort, a
filter) is a request, and the server answers one page and how many rows there are in all. The
route is a method of a `Rest_API` class; `webhead-plugin-architecture` has the rules for routes,
their permission callbacks and their `args`. It reads through the query builder of the plugin's
table, here passed to the endpoint's constructor as `$this->table`; `Builder` is
`Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Database\Query\Builder`:

```php
#[Route( '/bookings', methods: 'GET', permission_callback: 'can_view_bookings', args: [
	'page'     => [ 'type' => 'integer', 'minimum' => 1, 'default' => 1 ],
	'per_page' => [ 'type' => 'integer', 'minimum' => 1, 'maximum' => 100, 'default' => 20 ],
	'search'   => [ 'type' => 'string', 'default' => '' ],
	'orderby'  => [ 'type' => 'string', 'enum' => [ 'title', 'date' ], 'default' => 'date' ],
	'order'    => [ 'type' => 'string', 'enum' => [ 'asc', 'desc' ], 'default' => 'desc' ],
] )]
public function list_bookings( WP_REST_Request $request ): WP_REST_Response {
	$query = $this->table->query()
		->when( $request['search'], fn ( Builder $builder, string $term ) => $builder->where_like( 'title', '%' . Builder::escape_like( $term ) . '%' ) )
		->order_by( $request['orderby'], $request['order'] )
		->for_page( $request['page'], $request['per_page'] );

	$total    = $query->get_count_for_pagination();
	$response = new WP_REST_Response( $query->get() );

	$response->header( 'X-WP-Total', (string) $total );
	$response->header( 'X-WP-TotalPages', (string) ceil( $total / $request['per_page'] ) );

	return $response;
}
```

The screen maps the `view` to those arguments, asks with `parse: false` to read the two headers,
and hands DataViews the page and the totals:

```jsx
import apiFetch from '@wordpress/api-fetch';
import { useEffect, useState } from '@wordpress/element';
import { addQueryArgs } from '@wordpress/url';

import { DataViews } from '../../components/DataViews';

const DEFAULT_VIEW = {
    type: 'table',
    page: 1,
    perPage: 20,
    search: '',
    filters: [],
    sort: { field: 'date', direction: 'desc' },
    titleField: 'title',
    fields: [ 'date' ],
    layout: { styles: { date: { width: '20%', minWidth: 160 } } },
};

function BookingsTable( { fields } ) {
    const [ view, setView ] = useState( DEFAULT_VIEW );
    const [ result, setResult ] = useState( { items: [], totalItems: 0, totalPages: 0 } );
    const [ isLoading, setIsLoading ] = useState( true );

    useEffect( () => {
        setIsLoading( true );
        apiFetch( {
            path: addQueryArgs( '/searcio/v1/bookings', {
                page: view.page,
                per_page: view.perPage,
                search: view.search || undefined,
                orderby: view.sort?.field,
                order: view.sort?.direction,
            } ),
            parse: false,
        } )
            .then( async ( response ) => setResult( {
                items: await response.json(),
                totalItems: Number( response.headers.get( 'X-WP-Total' ) ),
                totalPages: Number( response.headers.get( 'X-WP-TotalPages' ) ),
            } ) )
            .finally( () => setIsLoading( false ) );
    }, [ view ] );

    return (
        <DataViews
            view={ view }
            onChangeView={ setView }
            fields={ fields }
            data={ result.items }
            isLoading={ isLoading }
            paginationInfo={ { totalItems: result.totalItems, totalPages: result.totalPages } }
            defaultLayouts={ { table: {} } }
            getItemId={ ( item ) => String( item.id ) }
        />
    );
}
```

- **`paginationInfo` is required.** Without it the table cannot draw its pager.
- **A filter is a query argument too.** Each entry of `view.filters` is
  `{ field, operator, value }`; send the ones the route declares in its `args`, and nothing else.
- **A request that fails is one `Notice` at the top of the screen**, with the reason the REST API
  gave and "Try again" (Error messages in `patterns.md`). Catch the rejection; `apiFetch` rejects
  with the response when `parse` is `false`.
- **Search, sort, filter and page on the server**, never on the rows the browser already has.

## Measuring a screen

Each of these reads what the browser drew. Run them in the console of the screen.

```js
// A token that resolves to nothing looks like a rule you forgot to write.
getComputedStyle( document.documentElement ).getPropertyValue( '--wpds-typography-font-weight-emphasis' );

// Does any card supply its own separating margin?
[ ...document.querySelectorAll( '[class*="card"]' ) ].map( ( c ) => getComputedStyle( c ).marginBottom );

// Heading levels across a row — a different size means a different rank.
[ ...document.querySelectorAll( '[class*="card"] h2, [class*="card"] h3' ) ].map( ( h ) => h.tagName );

// At a narrow viewport: the strip scrolls, the page does not.
const list = document.querySelector( '[role="tablist"]' );
list.scrollWidth > list.clientWidth && document.documentElement.scrollWidth <= document.documentElement.clientWidth;

// Where a screen starts and how wide it is. Run it on two screens of the plugin
// and compare the two results; they must be the same.
( ( s ) => [ s.getBoundingClientRect().x, s.getBoundingClientRect().width ] )(
    document.querySelector( '.searcio-admin-page__surface' ) );

// What a card's content stacks: the top and the bottom of each child. A bottom
// equal to the next top means the two touch. Name your own card's content class;
// the settings screen's is `.searcio-settings-card-content`.
[ ...document.querySelector( '.searcio-card__content' ).children ]
    .map( ( c ) => c.getBoundingClientRect() ).map( ( r ) => [ Math.round( r.top ), Math.round( r.bottom ) ] );

// The tab strip under the header: as wide as the surface, with a line under it.
( ( l ) => [ l.getBoundingClientRect().width, getComputedStyle( l ).borderBottomWidth ] )(
    document.querySelector( '[role="tablist"]' ) );
```
