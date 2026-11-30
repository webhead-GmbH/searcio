import {
	aiCreditIsShort,
	dismissAiCredit,
	dismissedAiCredit,
	forgetAiCredit,
	limitAction,
} from './billing';

const BILLING = {
	add_ons_available: true,
	add_ons_url: 'https://searcio.test/acme/billing?tab=add-ons',
	wallet_url: 'https://searcio.test/acme/billing?tab=wallet',
	ai_credit: 'ok',
};

const UPGRADE = 'https://searcio.test/acme/billing';

describe( 'aiCreditIsShort', () => {
	it( 'is a credit that is low or used up', () => {
		expect( aiCreditIsShort( { ai_credit: 'low' } ) ).toBe( true );
		expect( aiCreditIsShort( { ai_credit: 'empty' } ) ).toBe( true );
	} );

	it( 'is nothing for a credit that is fine, off, unknown or not said', () => {
		expect( aiCreditIsShort( { ai_credit: 'ok' } ) ).toBe( false );
		expect( aiCreditIsShort( { ai_credit: 'off' } ) ).toBe( false );
		expect( aiCreditIsShort( { ai_credit: 'critical' } ) ).toBe( false );
		expect( aiCreditIsShort( {} ) ).toBe( false );
		expect( aiCreditIsShort( null ) ).toBe( false );
	} );
} );

describe( 'limitAction', () => {
	it( 'adds capacity to the allowances an add-on raises, where the plan sells it', () => {
		expect( limitAction( 'documents', BILLING, UPGRADE ) ).toEqual( { kind: 'add-ons', url: BILLING.add_ons_url } );
		expect( limitAction( 'searches', BILLING, UPGRADE ) ).toEqual( { kind: 'add-ons', url: BILLING.add_ons_url } );
	} );

	it( 'keeps the plan\'s own page for every other allowance', () => {
		expect( limitAction( 'ai_messages', BILLING, UPGRADE ) ).toEqual( { kind: 'upgrade', url: UPGRADE } );
		expect( limitAction( 'visual_searches', BILLING, UPGRADE ) ).toEqual( { kind: 'upgrade', url: UPGRADE } );
	} );

	it( 'keeps the plan\'s own page when the plan sells no add-on right now', () => {
		expect( limitAction( 'documents', { ...BILLING, add_ons_available: false }, UPGRADE ) ).toEqual( { kind: 'upgrade', url: UPGRADE } );
		expect( limitAction( 'documents', { ...BILLING, add_ons_url: '' }, UPGRADE ) ).toEqual( { kind: 'upgrade', url: UPGRADE } );
	} );

	it( 'keeps the plan\'s own page for a service that sends no billing', () => {
		expect( limitAction( 'documents', undefined, UPGRADE ) ).toEqual( { kind: 'upgrade', url: UPGRADE } );
		expect( limitAction( 'documents', null, UPGRADE ) ).toEqual( { kind: 'upgrade', url: UPGRADE } );
	} );

	it( 'is nothing where there is nowhere to go', () => {
		expect( limitAction( 'documents', { ...BILLING, add_ons_available: false }, '' ) ).toBeNull();
		expect( limitAction( 'documents', null, undefined ) ).toBeNull();
	} );
} );

describe( 'the dismissed AI credit notice', () => {
	afterEach( () => {
		window.localStorage.clear();
	} );

	it( 'remembers the state it was dismissed for, and forgets it', () => {
		expect( dismissedAiCredit() ).toBe( '' );

		dismissAiCredit( 'low' );
		expect( dismissedAiCredit() ).toBe( 'low' );

		forgetAiCredit();
		expect( dismissedAiCredit() ).toBe( '' );
	} );

	// A private window or blocked site data: the notice comes back, nothing breaks.
	it( 'does not break where the browser keeps nothing', () => {
		const blocked = jest.spyOn( Storage.prototype, 'getItem' ).mockImplementation( () => {
			throw new Error( 'blocked' );
		} );
		const refused = jest.spyOn( Storage.prototype, 'setItem' ).mockImplementation( () => {
			throw new Error( 'blocked' );
		} );
		const removal = jest.spyOn( Storage.prototype, 'removeItem' ).mockImplementation( () => {
			throw new Error( 'blocked' );
		} );

		expect( dismissedAiCredit() ).toBe( '' );
		expect( () => dismissAiCredit( 'low' ) ).not.toThrow();
		expect( () => forgetAiCredit() ).not.toThrow();

		blocked.mockRestore();
		refused.mockRestore();
		removal.mockRestore();
	} );
} );
