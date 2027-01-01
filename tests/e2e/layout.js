/**
 * Webhead scaffold managed file. scaffold:update may refresh this file.
 *
 * The layout rules of Searcio - Fast AI Product Search for WooCommerce's admin screens, measured in the browser.
 *
 * Each rule is something an admin screen was built with and looked wrong in:
 * a form capped at its left edge with half a wide screen empty beside it, a
 * card around the only thing in a tab, a field for three digits as wide as the
 * page, two columns side by side where one ends half a screen above the other.
 * The `webhead-design-system` skill says how to build each one right; this
 * says, in words, where a screen breaks one.
 *
 *     import { expectSoundLayout } from '../layout';
 *
 *     await page.setViewportSize( { width: 1920, height: 1000 } );
 *     await admin.visitAdminPage( 'admin.php', 'page=searcio-reports' );
 *     await expectSoundLayout( page, { eachTab: true } );
 *
 * `eachTab` opens every tab of the screen and every section of a section list,
 * and measures each. Measure at 1280, 1920 and 2560 pixels: a column capped at
 * its left edge looks right on a laptop.
 */

import { expect } from '@playwright/test';

const SLUG = 'searcio';

/**
 * What the browser measures, run in the page.
 *
 * @param {string} slug The plugin's slug, which its classes start with.
 * @return {string[]} Each rule a region breaks, in words.
 */
function measure( slug ) {
	const problems = [];
	const shown = ( element ) => {
		const box = element.getBoundingClientRect();
		const style = window.getComputedStyle( element );

		return box.width > 0 && box.height > 0 && 'hidden' !== style.visibility && 'none' !== style.display;
	};
	const isCard = ( element ) => element.classList.contains( `${ slug }-card` ) || element.classList.contains( 'components-card' );
	// What is not a region of its own: the strip and the list of a section
	// list, a notice, a placeholder.
	const aside = ( element ) =>
		element.matches( '[role="tablist"], [role="status"], [role="alert"], [aria-hidden="true"], script, style, template, .components-notice' ) ||
		/(^|\s)[^\s]*notice[^\s]*(\s|$)/i.test( element.className || '' ) ||
		element.classList.contains( `${ slug }-admin-page__tab-strip` );
	const holdsWork = ( element ) => isCard( element ) || null !== element.querySelector( `input, select, textarea, table, [role="grid"], [role="table"], .${ slug }-card, .components-card` );
	// The regions of a container: what it holds, through any wrapper that holds
	// one thing, down to a tab panel, which is a container of its own.
	const regionsOf = ( container ) => {
		let regions = [ ...container.children ].filter( ( child ) => shown( child ) && ! aside( child ) );

		while ( 1 === regions.length && ! isCard( regions[ 0 ] ) && ! regions[ 0 ].matches( '[role="tabpanel"], table, form, [role="grid"], [role="table"]' ) && regions[ 0 ].children.length > 0 ) {
			regions = [ ...regions[ 0 ].children ].filter( ( child ) => shown( child ) && ! aside( child ) );
		}

		return regions;
	};
	// A box as wide as the column it is laid out in, which an inline one is
	// not: a checkbox or a label is as wide as what it says.
	const blockLevel = ( element ) => ! window.getComputedStyle( element ).display.startsWith( 'inline' );
	// The column a region draws, through the wrappers that hold one thing: a
	// wrapper is as wide as its panel whatever it holds.
	const drawnBy = ( region ) => {
		let element = region;

		while ( ! isCard( element ) && ! element.matches( 'table, form, [role="grid"], [role="table"]' ) ) {
			const inner = [ ...element.children ].filter( ( child ) => shown( child ) && ! aside( child ) );

			if ( 1 !== inner.length || ! blockLevel( inner[ 0 ] ) || inner[ 0 ].matches( 'input, select, textarea, button, img, canvas, video, iframe' ) ) {
				break;
			}

			element = inner[ 0 ];
		}

		return element;
	};
	// One field and nothing else: as wide as its value on purpose, so the
	// column it stands in is what is measured.
	const oneField = ( region ) =>
		! isCard( region ) &&
		1 === region.querySelectorAll( 'input:not([type="hidden"]), select, textarea' ).length &&
		null === region.querySelector( `table, [role="grid"], [role="table"], .${ slug }-card, .components-card` );
	const sticks = ( element ) => 'sticky' === window.getComputedStyle( element ).position;
	// What the side is measured on: a region that holds work, or anything a
	// person acts on or reads as a whole beside a heading and its text.
	const draws = ( element ) => holdsWork( element ) || element.matches( 'dl' ) || null !== element.querySelector( 'button, [role="button"], img, canvas, video, iframe, progress, meter, dl' );
	const nameOf = ( container ) => {
		if ( 'tabpanel' === container.getAttribute( 'role' ) ) {
			const tab = document.getElementById( container.getAttribute( 'aria-labelledby' ) || '' );

			return `the tab "${ ( tab?.textContent || '' ).trim().split( '\n' )[ 0 ] }"`;
		}

		return 'the page content';
	};

	const content = document.querySelector( `.${ slug }-admin-page__content` );

	if ( ! content ) {
		return [ `No .${ slug }-admin-page__content on the screen: draw it with AdminPage.` ];
	}

	// A panel on its way out is not on the screen any more, however long a
	// browser keeps it drawn: WebKit keeps Base UI's, marked `data-ending-style`
	// and `inert`, until its exit has run.
	const leaving = ( element ) => null !== element.closest( '[inert], [data-ending-style]' );
	const containers = [ content, ...content.querySelectorAll( '[role="tabpanel"]' ) ].filter( ( element ) => shown( element ) && ! leaving( element ) );
	const rtl = 'rtl' === window.getComputedStyle( content ).direction;
	// A grid belongs to the tab panel it is in, or to the page content.
	const ownerOf = ( element ) => element.parentElement?.closest( '[role="tabpanel"]' ) || content;
	const grids = [ ...content.querySelectorAll( '*' ) ].filter( ( element ) => 'grid' === window.getComputedStyle( element ).display && shown( element ) );

	for ( const container of containers ) {
		const regions = regionsOf( container );
		const name = nameOf( container );
		const cards = regions.filter( isCard );

		if ( 0 === regions.length || ( 1 === regions.length && regions[ 0 ].matches( '[role="tabpanel"]' ) ) ) {
			continue;
		}

		// A card separates one region from another. Around the only one, it says
		// a second is coming that never does.
		if ( 1 === cards.length && regions.every( ( region ) => region === cards[ 0 ] || ! holdsWork( region ) ) ) {
			problems.push( `${ name } holds one region, and it is in a card. Put it straight on the panel: a card only separates one region from another.` );
		}

		// Space left on one side. A form is rows across the panel, or the
		// space beside a column holds something: a second column, a preview,
		// cards in a grid. A page of text is centred (AdminPage width).
		// A panel of text alone is not measured: a line that says there is
		// nothing to show is as wide as what it says, and leaves no column.
		const working = regions.filter( draws );

		if ( window.innerWidth >= 1200 && working.length > 0 ) {
			const panel = container.getBoundingClientRect();
			const style = window.getComputedStyle( container );
			const left = panel.left + parseFloat( style.paddingLeft );
			const right = panel.right - parseFloat( style.paddingRight );
			const width = right - left;
			// A heading or a line of text is a block as wide as the panel, however
			// short; the side is measured on what holds work, a form beside it
			// capped at its left edge included.
			const boxes = working.map( ( region ) => ( oneField( region ) ? region.parentElement : drawnBy( region ) ).getBoundingClientRect() );
			const start = Math.min( ...boxes.map( ( box ) => box.left ) ) - left;
			const end = right - Math.max( ...boxes.map( ( box ) => box.right ) );
			const [ far, near ] = rtl ? [ start, end ] : [ end, start ];

			if ( width > 0 && far > width * 0.25 && far - near > width * 0.15 ) {
				problems.push( `${ name } leaves ${ Math.round( far ) }px (${ Math.round( ( far / width ) * 100 ) }% of its width) empty on its ${ rtl ? 'left' : 'right' }. Lay a form out as rows, what a setting is beside its control, or fill the space: cards side by side in Grid auto, or a second column beside it.` );
			}
		}

		// Two columns side by side that end far apart: the short one leaves a
		// hole under it.
		for ( const grid of grids.filter( ( element ) => ownerOf( element ) === container ) ) {
			const columns = [ ...grid.children ].filter( shown );

			if ( 2 !== columns.length ) {
				continue;
			}

			// A preview kept in view beside a long form is short on purpose.
			if ( columns.some( ( column ) => sticks( column ) || [ ...column.children ].some( sticks ) ) ) {
				continue;
			}

			const [ first, second ] = columns.map( ( column ) => column.getBoundingClientRect() );
			const sideBySide = Math.abs( first.top - second.top ) <= 8 && ( first.right <= second.left + 1 || second.right <= first.left + 1 );
			const taller = Math.max( first.height, second.height );
			const gap = Math.abs( first.height - second.height );

			if ( sideBySide && gap > 240 && gap > taller * 0.4 ) {
				problems.push( `In ${ name }, two columns side by side end ${ Math.round( gap ) }px apart. Put the longer content in the wider column, move a card from the long column to the short one, or stack them.` );
			}
		}
	}

	// A field for a short value as wide as a line of text.
	for ( const field of content.querySelectorAll( 'input[type="number"], input[inputmode="numeric"], input[maxlength]' ) ) {
		const length = Number( field.getAttribute( 'maxlength' ) || 0 );

		if ( ! shown( field ) || ( 'number' !== field.type && 'numeric' !== field.getAttribute( 'inputmode' ) && ( length === 0 || length > 12 ) ) ) {
			continue;
		}

		const width = field.getBoundingClientRect().width;

		// A field grid of `auto={ { base: 200, md: 220 } } autoFill` never gives a
		// cell this wide; a field that fills a card or a page does.
		if ( width > 480 ) {
			const label = field.labels?.[ 0 ]?.textContent?.trim() || field.getAttribute( 'aria-label' ) || field.name || 'a field';

			problems.push( `"${ label }" takes a short value and is ${ Math.round( width ) }px wide. Give it the width of its value, or set it beside its neighbours in a field grid.` );
		}
	}

	return [ ...new Set( problems ) ];
}

/**
 * Where a screen breaks the layout rules, in words: an empty list when it
 * breaks none.
 *
 * @param {import('@playwright/test').Page} page
 * @return {Promise<string[]>}
 */
export async function layoutProblems( page ) {
	const content = `.${ SLUG }-admin-page__content`;

	// The shell first: nothing is busy on a page its script has not drawn yet.
	// A page that never draws it goes on, and is told so by name.
	await page.locator( content ).first().waitFor( { state: 'attached', timeout: 15000 } ).catch( () => {} );
	// A screen still loading is measured once it has loaded, which takes a
	// wp-env site on a slow disk many seconds.
	await expect( page.locator( `${ content } [aria-busy="true"]` ) ).toHaveCount( 0, { timeout: 60000 } );
	// A tab panel once it has arrived and the one it replaced has gone: WebKit
	// keeps the panel left in the document, `data-ending-style` and `inert`,
	// for as long as its exit takes, which on a slow runner was longer than
	// any fixed wait.
	await expect( page.locator( `${ content } [role="tabpanel"][data-ending-style]` ) ).toHaveCount( 0, { timeout: 15000 } );
	// Two frames for the panel clicked to be drawn. Its entrance needs no wait:
	// it moves the panel, and everything is measured from the panel's edges.
	await page.evaluate( () => new Promise( ( resolve ) => requestAnimationFrame( () => requestAnimationFrame( resolve ) ) ) );

	return page.evaluate( measure, SLUG );
}

/**
 * Fails, naming each rule, when the screen breaks one.
 *
 * @param {import('@playwright/test').Page} page
 * @param {Object}  options
 * @param {boolean} [options.eachTab] Open every tab and every section, and measure each.
 * @param {string}  [options.said]    What the failure message starts with; the width by default.
 */
export async function expectSoundLayout( page, { eachTab = false, said = '' } = {} ) {
	const problems = await layoutProblems( page );

	if ( eachTab ) {
		const content = page.locator( `.${ SLUG }-admin-page__content` );
		// The strips at a depth: those of the page at 0, those in the panel a
		// tab of theirs opens at 1, a section list in a tab, and so on.
		const strips = ( depth ) =>
			content.locator( `xpath=.//*[@role="tablist" and count(ancestor::*[@role="tabpanel"]) = ${ depth } and not(ancestor-or-self::*[@inert or @data-ending-style])]` );
		const visit = async ( depth ) => {
			for ( const list of await strips( depth ).all() ) {
				for ( const tab of await list.locator( '[role="tab"]' ).all() ) {
					if ( ! ( await tab.isVisible() ) || 'true' === ( await tab.getAttribute( 'aria-disabled' ) ) ) {
						continue;
					}

					await tab.click();
					problems.push( ...( await layoutProblems( page ) ) );

					if ( depth < 2 ) {
						await visit( depth + 1 );
					}
				}
			}
		};

		await visit( 0 );
	}

	const width = page.viewportSize()?.width;

	expect( [ ...new Set( problems ) ], `${ said || `${ width }px` }: the layout rules of webhead-design-system (references/composition.md)` ).toEqual( [] );
}
