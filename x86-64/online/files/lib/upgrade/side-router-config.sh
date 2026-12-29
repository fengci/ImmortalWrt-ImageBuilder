# OpenClash re-registers its whole data directory on each installation.
# Keep profiles, rules, provider caches and history on this 32 MiB boot partition.
filter_router_upgrade_files() {
    local filelist="$1"
    [ -f "$filelist" ] || return 0
    sed -i '
        /^\/etc\/openclash\/core\//d
        /^\/etc\/openclash\/Geo\(IP\|Site\)\.dat$/d
        /^\/etc\/adguardhome\/data\/querylog\.json/d
        /^\/usr\/bin\/AdGuardHome$/d
    ' "$filelist"
}

sysupgrade_init_conffiles="$sysupgrade_init_conffiles filter_router_upgrade_files"
