<?php
/**
 * Per-post dirty tracking.
 *
 * Owns the sync meta written on every successful push so the full sync and the
 * incremental drain agree on one contract: a post is only re-pushed when its
 * rendered document hash changes, or a re-sync is forced. A change to the
 * mapping is not a reason of its own: a document it leaves as it was is the
 * same document, and re-pushing every one of them for a change to a few (or
 * to none) cost a large site its quota and an hour. The same meta is the
 * record of which posts this site has in the index, which the full sync's
 * prune phase reads.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Sync;

use WP_Post;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Database\Query\Builder;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.0.0
 */
final class Dirty_Tracker {
	public function is_fresh( WP_Post $post, string $hash ): bool {
		$stored_hash = (string) get_post_meta( $post->ID, Sync_Keys::META_DOC_HASH, true );

		return '' !== $stored_hash && $stored_hash === $hash;
	}

	public function was_indexed( int $post_id ): bool {
		return '' !== (string) get_post_meta( $post_id, Sync_Keys::META_DOC_HASH, true );
	}

	/**
	 * The document id of every post {@see self::was_indexed()} holds true for,
	 * on the current site. Both the full sync and the incremental drain record
	 * a push through {@see self::mark_synced()}, and a successful delete clears
	 * it, so this is what the site has in the index whichever path put it
	 * there. Ids follow {@see \Webhead\WP\SearchCloud\Indexing\Document_Builder::document_id()}.
	 *
	 * @return array<int,string>
	 */
	public function indexed_document_ids(): array {
		// Read once per full sync: the meta API cannot list posts by a key
		// without loading each one. Two columns, and the id is put together
		// here: the builder prefixes a table's alias as it prefixes the table,
		// so an expression written in SQL would name an alias that is not there.
		$rows = ( new Builder() )
			->from( 'postmeta as m' )
			->join( 'posts as p', 'p.ID', '=', 'm.post_id' )
			->where( 'm.meta_key', Sync_Keys::META_DOC_HASH )
			->where( 'm.meta_value', '<>', '' )
			->order_by( 'p.ID' )
			->select( [ 'p.post_type', 'p.ID' ] )
			->get();

		$ids = array_map( static fn ( array $row ): string => $row['post_type'] . '-' . $row['ID'], $rows );

		// A post can carry the key twice if something added it with add_post_meta().
		return array_values( array_unique( $ids ) );
	}

	public function mark_synced( int $post_id, string $hash, int $config_version ): void {
		update_post_meta( $post_id, Sync_Keys::META_SYNCED_AT, time() );
		update_post_meta( $post_id, Sync_Keys::META_DOC_HASH, $hash );
		update_post_meta( $post_id, Sync_Keys::META_CONFIG_VER, $config_version );
	}

	public function clear( int $post_id ): void {
		delete_post_meta( $post_id, Sync_Keys::META_SYNCED_AT );
		delete_post_meta( $post_id, Sync_Keys::META_DOC_HASH );
		delete_post_meta( $post_id, Sync_Keys::META_CONFIG_VER );
	}

	/**
	 * `$document_id` is a deterministic `{type}-{ID}` string; extract the ID.
	 */
	public function clear_for_document( string $document_id ): void {
		$position = strrpos( $document_id, '-' );

		if ( false === $position ) {
			return;
		}

		$post_id = (int) substr( $document_id, $position + 1 );

		if ( $post_id > 0 ) {
			$this->clear( $post_id );
		}
	}
}
