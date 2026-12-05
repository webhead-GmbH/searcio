<?php
/**
 * What a release package can run without.
 *
 * A package holds no `vendor` directory and no `composer.json`: `.distignore`
 * leaves both out. A file WordPress loads that still asked for `vendor` would
 * stop the site it is installed on with a fatal error, and no suite would say
 * so, because `vendor` is on disk wherever the suites run. So what is read
 * here is the files themselves.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Unit\Release;

use PHPUnit\Framework\TestCase;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use SplFileInfo;

final class Package_Test extends TestCase {
	public function test_the_package_leaves_out_what_composer_installed(): void {
		$names = array_map( 'trim', (array) file( $this->root() . '/.distignore' ) );

		foreach ( [ 'vendor', 'composer.json', 'composer.lock' ] as $name ) {
			$this->assertContains( $name, $names, sprintf( '.distignore does not name %s.', $name ) );
		}
	}

	public function test_the_plugin_file_loads_the_plugins_own_autoloader(): void {
		$this->assertStringContainsString(
			"require_once __DIR__ . '/includes/autoload.php';",
			(string) file_get_contents( $this->root() . '/searcio.php' )
		);
	}

	public function test_nothing_wordpress_loads_asks_for_vendor(): void {
		$asking = [];

		foreach ( $this->shipped_php() as $file ) {
			if ( 1 === preg_match( '/^\s*(require|include)(_once)?\b.*vendor/m', (string) file_get_contents( $file ) ) ) {
				$asking[] = str_replace( '\\', '/', substr( $file, strlen( $this->root() ) + 1 ) );
			}
		}

		$this->assertSame( [], $asking, 'A release package has no vendor directory, and these files load from it.' );
	}

	/**
	 * The release workflow is the framework's (`composer framework:deploy-target
	 * wordpress-org`): one install from the lockfile, and the package built and
	 * checked by `composer framework:package`, which copies what .distignore does
	 * not name.
	 */
	public function test_the_release_workflow_makes_one_install(): void {
		$workflow = (string) file_get_contents( $this->root() . '/.github/workflows/deploy.yml' );

		$this->assertSame( 1, preg_match_all( '/^\s*run:\s*composer install\b/m', $workflow ), 'deploy.yml installs once.' );
		$this->assertMatchesRegularExpression( '/^\s*run:\s*composer framework:package\b/m', $workflow );
		$this->assertSame( 0, preg_match( '/^\s*run:.*--no-dev/m', $workflow ), 'deploy.yml makes a production install, which was there to empty a vendor directory the package no longer holds.' );
	}

	/**
	 * Without a build directory the deploy action copies the checkout itself
	 * to WordPress.org through .distignore: no build, and the translation
	 * sources with it. What goes to SVN is the package directory that was built
	 * and checked, and the zip attached to the release is the zip of it.
	 */
	public function test_the_release_workflow_deploys_the_package_it_built_and_attaches_that(): void {
		$workflow = (string) file_get_contents( $this->root() . '/.github/workflows/deploy.yml' );

		$this->assertMatchesRegularExpression( '/^\s*BUILD_DIR:\s*\$\{\{\s*env\.PACKAGE_DIR\s*\}\}\s*$/m', $workflow );
		$this->assertMatchesRegularExpression( '/^\s*run:\s*gh release upload\s+"\$\{TAG\}"\s+"\$\{PACKAGE_ZIP\}"/m', $workflow );
		$this->assertMatchesRegularExpression(
			'/uses:\s*10up\/action-wordpress-plugin-deploy@[0-9a-f]{40}\s*$/m',
			$workflow,
			'The action that is handed the SVN password is pinned to a commit, not to a tag or branch that can move.'
		);
	}

	/**
	 * The PHP of the plugin that a package holds, without the bundle Mozart
	 * writes: the main file, the uninstall routine, `includes` and the blocks.
	 *
	 * @return string[]
	 */
	private function shipped_php(): array {
		$files = [ $this->root() . '/searcio.php', $this->root() . '/uninstall.php' ];

		foreach ( [ 'includes', 'blocks' ] as $directory ) {
			$found = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $this->root() . '/' . $directory, RecursiveDirectoryIterator::SKIP_DOTS ) );

			/** @var SplFileInfo $file */
			foreach ( $found as $file ) {
				$path = str_replace( '\\', '/', $file->getPathname() );

				if ( 'php' === $file->getExtension() && ! str_contains( $path, '/includes/Dependencies/' ) ) {
					$files[] = $file->getPathname();
				}
			}
		}

		return $files;
	}

	private function root(): string {
		return dirname( __DIR__, 3 );
	}
}
