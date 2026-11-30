import { Link, RadioGroupControl, Stack, Text, TextareaControl } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';

import './feedback-form.scss';

// What Searcio accepts for a comment; the field stops there.
const COMMENT_LIMIT = 1000;

/**
 * The question the plugin asks when somebody switches it off: why, from a short
 * list, and anything they want to add. Used by the dialog on the Plugins screen
 * and by the one before Disconnect, so both ask it the same way.
 *
 * It only holds the answer being given. What happens to it is the caller's:
 * nothing is sent from here.
 *
 * @param {Object}   props
 * @param {string}   props.prompt           The question, which is also the name of the list.
 * @param {Array}    props.reasons          `{ value, label, support }` for each reason, in the order asked.
 * @param {string}   props.reason           The reason chosen, or an empty string.
 * @param {Function} props.onReasonChange   Called with the value of the reason chosen.
 * @param {string}   props.comment          What has been written so far.
 * @param {Function} props.onCommentChange  Called with the new text.
 * @param {string}   [props.supportUrl]     Where help is, offered to somebody for whom it does not work.
 * @param {boolean}  [props.disabled]       Whether the answer is being sent and can no longer be changed.
 */
const FeedbackForm = ( {
	prompt,
	reasons,
	reason,
	onReasonChange,
	comment,
	onCommentChange,
	supportUrl = '',
	disabled = false,
} ) => {
	const offersSupport = Boolean( supportUrl ) && reasons.some( ( item ) => item.value === reason && item.support );

	return (
		<Stack direction="column" gap="lg" className="searcio-feedback-form">
			<RadioGroupControl
				label={ prompt }
				value={ reason }
				onValueChange={ onReasonChange }
				items={ reasons.map( ( { value, label } ) => ( { value, label, disabled } ) ) }
			/>

			{ offersSupport && (
				<Text render={ <p /> } variant="body-sm" className="searcio-feedback-form__support">
					{ __( 'Sorry to hear that. Searcio support can help before you go.', 'searcio' ) }{ ' ' }
					<Link href={ supportUrl } openInNewTab>
						{ __( 'Contact support', 'searcio' ) }
					</Link>
				</Text>
			) }

			<TextareaControl
				label={ __( 'Anything you want to add? (optional)', 'searcio' ) }
				value={ comment }
				onValueChange={ onCommentChange }
				maxLength={ COMMENT_LIMIT }
				rows={ 3 }
				disabled={ disabled }
			/>

			<Text render={ <p /> } variant="body-sm" className="searcio-feedback-form__note">
				{ __( 'Sends your answer and the plugin version, linked to this site by its Searcio connection. Nothing else is sent.', 'searcio' ) }
			</Text>
		</Stack>
	);
};

export default FeedbackForm;
