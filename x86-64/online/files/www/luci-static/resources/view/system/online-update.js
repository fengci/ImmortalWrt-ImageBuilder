'use strict';
'require view';
'require fs';
'require ui';
'require poll';

const helper = '/usr/libexec/fengci-update';
const release = 'https://github.com/fengci/ImmortalWrt-ImageBuilder/releases/tag/online-x86-64';
const busy = ['checking', 'downloading', 'verifying', 'preparing', 'flashing'];

function mib(bytes) {
    return (bytes / 1048576).toFixed(1) + ' MiB';
}

function version(name, timestamp) {
    const date = timestamp ? new Date(timestamp * 1000).toLocaleString() : '';
    return 'ImmortalWrt ' + name + (date ? ' · ' + date : '');
}

function row(label, value) {
    return E('div', { 'class': 'cbi-value' }, [
        E('div', { 'class': 'cbi-value-title' }, label),
        E('div', { 'class': 'cbi-value-field', 'style': 'overflow-wrap:anywhere' }, value)
    ]);
}

async function command(args) {
    const result = await fs.exec(helper, args);
    if (result.code !== 0)
        throw new Error('任务状态已变化或设备不兼容，请刷新页面后重试。');
    if (args[0] === 'status')
        return JSON.parse(result.stdout);
}

return view.extend({
    handleSaveApply: null,
    handleSave: null,
    handleReset: null,

    load() {
        return command(['status']);
    },

    render(initial) {
        const panel = E('div', { 'class': 'cbi-section' });
        let current = initial;
        let pending = false;
        let reconnecting = false;

        async function refresh() {
            const next = await command(['status']);
            current = next;
            draw();
        }

        async function run(action, digest) {
            if (pending) return;
            pending = true;
            try {
                await command(digest ? [action, digest] : [action]);
            } catch (err) {
                ui.addNotification(null, E('p', {}, err.message));
            } finally {
                pending = false;
                await refresh();
            }
        }

        function button(label, style, handler) {
            return E('button', {
                'type': 'button', 'class': 'btn ' + style,
                'click': ui.createHandlerFn(null, handler)
            }, label);
        }

        function confirm(data) {
            ui.showModal('确认保留配置升级？', [
                E('p', {}, version(data.version, data.build)),
                E('p', {}, '系统会再次校验固件、保存当前配置并重启旁路由。升级期间网络会短暂中断，请保持虚拟机供电。'),
                E('div', { 'class': 'right' }, [
                    button('取消', '', () => ui.hideModal()), ' ',
                    button('确认升级并重启', 'cbi-button-negative', () => {
                        ui.hideModal();
                        return run('install', data.digest);
                    })
                ])
            ]);
        }

        function draw() {
            const data = current;
            const rows = [
                row('当前版本', version(data.current, data.installed)),
                row('更新来源', E('a', { href: release, target: '_blank', rel: 'noreferrer' },
                    'fengci/ImmortalWrt-ImageBuilder · x86-64'))
            ];
            if (data.version) {
                rows.push(row('发布版本', version(data.version, data.build)));
                rows.push(row('镜像大小', mib(data.size)));
            }
            if (data.phase === 'downloading') {
                const received = data.received || 0;
                rows.push(row('下载进度', [
                    E('progress', { max: data.size, value: received }),
                    ' ' + mib(received) + ' / ' + mib(data.size)
                ]));
            }
            if (data.config_size) {
                rows.push(row('SHA-256', E('code', {}, data.digest)));
                rows.push(row('保留配置', '配置包 ' + mib(data.config_size) + '，新启动分区可用 ' + mib(data.boot_free)));
            }
            if (data.message) {
                const style = data.phase === 'error' ? 'alert-message error' : busy.includes(data.phase) ? 'spinning' : '';
                rows.push(E('p', { 'class': style, 'aria-live': 'polite' }, data.message));
            }
            if (!busy.includes(data.phase) && L.hasViewPermission()) {
                const buttons = [];
                if (data.phase === 'ready') {
                    buttons.push(button('保留配置升级', 'cbi-button-action', () => confirm(data)), ' ',
                        button('清理下载', '', () => run('discard')));
                } else {
                    if (data.phase === 'available')
                        buttons.push(button('下载并校验', 'cbi-button-action', () => run('download', data.digest)), ' ');
                    buttons.push(button('检查更新', buttons.length ? '' : 'cbi-button-action', () => run('check')));
                }
                rows.push(E('div', { 'class': 'cbi-page-actions' }, buttons));
            }
            panel.replaceChildren(...rows);
            if (data.phase === 'flashing' && !reconnecting) {
                reconnecting = true;
                setTimeout(() => {
                    if (current.phase === 'flashing') ui.awaitReconnect(window.location.host);
                }, 20000);
            }
        }

        draw();
        poll.add(() => {
            if (busy.includes(current.phase) && !pending) return refresh();
        }, 2);
        return E('div', { 'class': 'cbi-map' }, [E('h2', {}, '在线更新'), panel]);
    }
});
