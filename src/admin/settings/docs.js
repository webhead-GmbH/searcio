/**
 * Where the plugin's documentation is. The pages are written in German and in
 * English, and the screen is told which a person gets (`docs.base`, from their
 * WordPress language); a page of one language has the page of the other under
 * the same name. A link goes to the page and never to a heading in it, because
 * the headings are named after their words and differ between the languages.
 */
const pluginData = window.searcioData || {};

const BASE = pluginData?.docs?.base || 'https://searcio.com/en/docs/wordpress/';

/**
 * The page of the documentation for each tab. The Connection tab of a site that
 * is not connected is "Install and connect"; of a site that is, "Account and
 * connection".
 */
const PAGES = {
	'connection': 'connection',
	'indexing': 'indexing',
	'sync': 'sync',
	'search-config': 'search-config',
	'quizzes': 'product-finder',
	'placement': 'placement',
	'general': 'general',
};

/**
 * @param {string} page A page of the documentation, such as `sync`.
 * @return {string} Its address.
 */
export const docsUrl = ( page ) => `${ BASE }${ page }`;

/**
 * @param {string}  tab       The tab: `sync`, `indexing`, ...
 * @param {boolean} connected Whether the site is connected.
 * @return {string} The address of the page about that tab, or '' for a tab the documentation has no page for.
 */
export const tabDocsUrl = ( tab, connected = true ) => {
	if ( 'connection' === tab && ! connected ) {
		return docsUrl( 'installation' );
	}

	return PAGES[ tab ] ? docsUrl( PAGES[ tab ] ) : '';
};

/** The front page of the documentation. */
export const docsHome = () => docsUrl( 'introduction' );
