<?php
/**
 * The daily technical diagnostics report.
 *
 * Daily, per-site and lock-aware, like the scheduled sync. It does nothing for
 * a site that has not switched diagnostics on: {@see Reporter::report()} looks
 * at the choice first, so this event costs a site that never made it one
 * option read a day. The first report after the switch is turned on is a
 * single event of the same hook.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Jobs;

use Webhead\WP\SearchCloud\Diagnostics\Reporter;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Attributes\Cron_Event;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Contracts\Jobs\Job;

defined( 'ABSPATH' ) || exit;

#[Cron_Event(
	hook: Reporter::HOOK,
	recurrence: 'daily',
	use_lock: true
)]
final class Diagnostics_Report_Job implements Job {
	public function __construct( private Reporter $reporter ) {}

	public function __invoke( mixed ...$args ): void {
		$this->reporter->report();
	}
}
