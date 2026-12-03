#!/usr/bin/env bash
#
# Unpacks the current stable release of a WordPress.org plugin into
# <destination>/<slug>/.
#
#   fetch-stable-plugin.sh <slug> <destination>
#
# The unversioned download (`/plugin/<slug>.zip`) is not always the stable
# release: on 1 December 2026 `woocommerce.zip` held 11.4.0-beta.1 while the
# stable release was 11.3.1. The plugin information names the stable release's
# own zip, so that one is fetched and unpacked into a folder named after the
# plugin, which is what wp-env mounts it as (it names a plugin's folder after
# its zip, so a versioned zip would land in a folder nothing looks for).

set -euo pipefail

slug="${1:?the slug of the plugin}"
destination="${2:?the folder to unpack it into}"

info="https://api.wordpress.org/plugins/info/1.2/?action=plugin_information&request%5Bslug%5D=${slug}"
link="$(curl --fail --silent --show-error --location --retry 3 "${info}" | jq -r '.download_link // empty')"

case "${link}" in
	"https://downloads.wordpress.org/plugin/${slug}."*.zip) ;;
	*)
		echo "::error::WordPress.org named no stable release zip for ${slug} (got '${link}')."
		exit 1
		;;
esac

mkdir -p "${destination}"
archive="$(mktemp --suffix=.zip)"
curl --fail --silent --show-error --location --retry 3 --output "${archive}" "${link}"
unzip -q -o "${archive}" -d "${destination}"
rm -f "${archive}"

if [ ! -d "${destination}/${slug}" ]; then
	echo "::error::The zip of ${slug} did not unpack into ${destination}/${slug}."
	exit 1
fi

echo "${slug}: ${link}"
