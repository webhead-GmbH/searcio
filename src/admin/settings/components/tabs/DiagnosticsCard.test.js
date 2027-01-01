/**
 * The switch of technical diagnostics: off until the site turns it on, saved
 * through Searcio and kept only as Searcio confirmed it, and not available to a
 * site that is not connected.
 */
// `@wordpress/components` loads packages that ship as ES modules only, which this
// suite does not run through Babel. The card takes only its switch from there; what
// is asked of it is what is checked.
jest.mock( '@wordpress/components', () => {
	const { createElement } = require( '@wordpress/element' );

	return {
		ToggleControl: ( { label, checked, disabled, onChange } ) =>
			createElement( 'input', { type: 'checkbox', 'aria-label': label, checked, disabled, onChange: ( event ) => onChange( event.target.checked ) } ),
	};
} );
jest.mock( '@wordpress/api-fetch', () => jest.fn() );
jest.mock( '../../../../toast', () => ( { showToast: jest.fn() } ) );
jest.mock( '../../../../utils/announce', () => ( { useAnnounce: jest.fn() } ) );

let container;
let root;
let act;
let apiFetch;
let showToast;
let DiagnosticsCard;

// The card reads the page's data when it is loaded, so each test loads it afresh,
// with the React that goes with it.
const load = ( data = {} ) => {
	jest.resetModules();
	window.searcioData = {
		api: { diagnosticsPath: '/searcio/v1/diagnostics/consent' },
		legal: { privacyUrl: 'https://searcio.test/privacy' },
		diagnostics: { enabled: false },
		...data,
	};

	( { act } = require( 'react' ) );
	const { createRoot } = require( '@wordpress/element' );

	apiFetch = require( '@wordpress/api-fetch' );
	( { showToast } = require( '../../../../toast' ) );
	DiagnosticsCard = require( './DiagnosticsCard' ).default;

	container = document.createElement( 'div' );
	document.body.appendChild( container );
	root = createRoot( container );
};

const draw = ( isConnected = true ) => act( () => root.render( <DiagnosticsCard isConnected={ isConnected } /> ) );
const toggle = () => container.querySelector( 'input[type="checkbox"]' );
const press = () => act( async () => toggle().click() );

// Each test loads React and the card afresh, which on a busy machine can take
// longer than Jest's five seconds.
jest.setTimeout( 30000 );

beforeEach( () => {
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
} );

afterEach( () => {
	act( () => root.unmount() );
	document.body.innerHTML = '';
	delete window.searcioData;
} );

describe( 'DiagnosticsCard', () => {
	it( 'is off until the site turns it on', async () => {
		load();
		await draw();

		expect( toggle().checked ).toBe( false );
		expect( toggle().disabled ).toBe( false );
	} );

	it( 'says what it sends, that it is linked to the site, and links the privacy information', async () => {
		load();
		await draw();

		expect( container.textContent ).toContain( 'linked to this site' );
		expect( container.textContent ).toContain( 'The versions of this plugin, WordPress, PHP, your database and WooCommerce' );
		expect( container.textContent ).toContain( 'Error messages raised by this plugin' );
		expect( container.textContent ).toContain( 'No content, customer, order or search data is sent.' );
		expect( container.textContent.toLowerCase() ).not.toContain( 'anonym' );
		expect( container.querySelector( 'a' ).getAttribute( 'href' ) ).toBe( 'https://searcio.test/privacy' );
	} );

	it( 'shows the state Searcio confirmed', async () => {
		load( { diagnostics: { enabled: true } } );
		await draw();

		expect( toggle().checked ).toBe( true );
	} );

	it( 'asks Searcio when the switch is pressed, and shows what Searcio confirmed', async () => {
		load();
		apiFetch.mockResolvedValue( { enabled: true } );
		await draw();
		await press();

		expect( apiFetch ).toHaveBeenCalledWith( { path: '/searcio/v1/diagnostics/consent', method: 'PUT', data: { enabled: true } } );
		expect( toggle().checked ).toBe( true );
		expect( showToast ).toHaveBeenCalledWith( 'Technical diagnostics are on.', 'success' );
	} );

	it( 'turns off when Searcio confirms that it is off', async () => {
		load( { diagnostics: { enabled: true } } );
		apiFetch.mockResolvedValue( { enabled: false } );
		await draw();
		await press();

		expect( apiFetch ).toHaveBeenCalledWith( expect.objectContaining( { data: { enabled: false } } ) );
		expect( toggle().checked ).toBe( false );
		expect( showToast ).toHaveBeenCalledWith( 'Technical diagnostics are off.', 'success' );
	} );

	it( 'leaves the switch where it was and says why when Searcio could not take the choice', async () => {
		load();
		apiFetch.mockRejectedValue( new Error( 'Could not reach Searcio. Try again.' ) );
		await draw();
		await press();

		expect( toggle().checked ).toBe( false );
		expect( container.textContent ).toContain( 'Could not reach Searcio. Try again.' );
		expect( showToast ).not.toHaveBeenCalled();
	} );

	it( 'does not take the answer of a request for what Searcio kept, and says so with its own words when it gives none', async () => {
		load();
		apiFetch.mockRejectedValue( {} );
		await draw();
		await press();

		expect( toggle().checked ).toBe( false );
		expect( container.textContent ).toContain( 'The setting could not be saved. Try again.' );
	} );

	it( 'cannot be turned on by a site that is not connected, and says what to do', async () => {
		load( { diagnostics: { enabled: true } } );
		await draw( false );

		expect( toggle().disabled ).toBe( true );
		expect( toggle().checked ).toBe( false );
		expect( container.textContent ).toContain( 'Connect this site to Searcio to turn this on.' );
	} );

	it( 'is off again when the site is disconnected', async () => {
		load( { diagnostics: { enabled: true } } );
		await draw();

		expect( toggle().checked ).toBe( true );

		await draw( false );
		await draw( true );

		expect( toggle().checked ).toBe( false );
	} );
} );
