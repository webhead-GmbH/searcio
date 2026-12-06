import { Card, Stack, Text } from '@wordpress/ui';

/**
 * A group of related settings, in a card titled after it. A settings screen
 * puts every group in a card, even a group that is alone on its tab, so that
 * every settings page reads the same way (the design system's Settings Page
 * pattern). The title is an `h3`: it sits under the tab's own heading. A card
 * inside it is a `whsc-card--secondary`.
 *
 * @param {Object}                    props
 * @param {import('react').ReactNode} props.title
 * @param {import('react').ReactNode} [props.description]
 * @param {string}                    [props.className] Added to the card's own class.
 * @param {import('react').ReactNode} props.children
 */
export default function GroupCard( { title, description, className = '', children } ) {
	return (
		<Card.Root className={ `whsc-settings-card whsc-card whsc-card--dotted whsc-group-card ${ className }`.trim() }>
			<Card.Header className="whsc-group-card__header">
				<Card.Title render={ <h3 /> } className="whsc-group-card__title">
					{ title }
				</Card.Title>
			</Card.Header>
			<Card.Content>
				<Stack direction="column" gap="lg">
					{ description ? (
						<Text render={ <p /> } variant="body-sm" className="whsc-group-card__description">
							{ description }
						</Text>
					) : null }
					{ children }
				</Stack>
			</Card.Content>
		</Card.Root>
	);
}
