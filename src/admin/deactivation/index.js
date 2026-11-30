import { createRoot } from '@wordpress/element';
import { ThemeProvider } from '@wordpress/theme';

import DeactivationFeedback from './DeactivationFeedback';
// The design tokens and the plugin's brand colours, which the dialog's buttons
// and controls are drawn with.
import '../../components/Default';

const data = window.searcioDeactivation;

// Only where the page said it is wanted: the Plugins screen of a connected site.
if ( data?.plugin ) {
	const container = document.createElement( 'div' );

	container.id = 'searcio-deactivation-root';
	document.body.appendChild( container );

	createRoot( container ).render(
		<ThemeProvider isRoot color={ { primary: '#101010' } }>
			<DeactivationFeedback data={ data } />
		</ThemeProvider>
	);
}
