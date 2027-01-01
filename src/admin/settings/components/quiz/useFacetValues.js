import { useEffect, useState } from '@wordpress/element';
import { addQueryArgs } from '@wordpress/url';

import { readOnce } from '../../remote';
import { QUIZZES_PATH } from './quizApi';

/**
 * The values answers can filter on, with how many products have each, counted
 * in the quiz's language. Another language counts anew, and the counts on
 * screen stay until the new ones are there.
 *
 * @param {?string|undefined} lang The quiz's language, null for every language,
 *                                 undefined while the quiz is loading.
 * @return {?Object} `{ field: [{ value, count }] }`, or null until the first answer.
 */
const useFacetValues = ( lang ) => {
	const [ values, setValues ] = useState( null );

	useEffect( () => {
		if ( undefined === lang ) {
			return undefined;
		}

		let cancelled = false;

		readOnce( { path: addQueryArgs( `${ QUIZZES_PATH }/facet-values`, lang ? { lang } : {} ) } )
			// The values are a help for typing a filter; the editor works without them.
			.catch( () => ( {} ) )
			.then( ( answer ) => {
				if ( ! cancelled ) {
					setValues( answer?.values && 'object' === typeof answer.values && ! Array.isArray( answer.values ) ? answer.values : {} );
				}
			} );

		return () => {
			cancelled = true;
		};
	}, [ lang ] );

	return values;
};

export default useFacetValues;
