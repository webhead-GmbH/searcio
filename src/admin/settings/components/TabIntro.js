import { Link, Stack, Text } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';

/**
 * What a tab is for, at the top of its panel: the section's heading under the
 * page title, and a sentence or two. A tab is one region of the page, so it is
 * put straight into the shell and not into a card of its own; the cards below
 * this are the sections of the tab.
 *
 * A tab the documentation has a page about links to it, under the sentence:
 * the help is where the question is, and a person who does not want to read
 * the documentation is not made to look for it.
 *
 * @param {Object} props
 * @param {string} props.title
 * @param {string} [props.description]
 * @param {string} [props.docs] The address of the documentation page about this tab.
 * @param {string} [props.tour] The `data-tour` a step of the tab's guided tour names it by.
 */
const TabIntro = ( { title, description, docs, tour } ) => (
	<Stack direction="column" gap="xs" className="whsc-tab-intro" data-tour={ tour }>
		<Text render={ <h2 /> } variant="heading-lg" className="whsc-tab-intro__title">
			{ title }
		</Text>
		{ description ? (
			<Text render={ <p /> } variant="body-md" className="whsc-tab-intro__description">
				{ description }
			</Text>
		) : null }
		{ docs ? (
			<Text render={ <p /> } variant="body-sm" className="whsc-tab-intro__docs">
				<Link href={ docs } openInNewTab>
					{ __( 'Read about this tab in the documentation', 'searcio' ) }
				</Link>
			</Text>
		) : null }
	</Stack>
);

export default TabIntro;
