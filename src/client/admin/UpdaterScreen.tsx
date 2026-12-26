import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
    Alert,
    Badge,
    Button,
    Card,
    LinkButton,
    PageContentBlock,
    PageHeading,
    Switch,
    httpErrorToHuman,
    toast,
    type ScreenComponentProps,
} from '@pterodactyl/sdk';
import {
    checkForUpdates,
    fetchUpdaterStatus,
    runUpdate,
    saveAutoUpdate,
    type UpdaterStatus,
} from '../api';
import { safeReleasePageUrl } from '../update-policy.js';

function formatDateTime(iso: string | null | undefined): string {
    if (typeof iso !== 'string' || iso === '') return '—';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';
    try {
        return date.toLocaleString('ja-JP', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return date.toISOString();
    }
}

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
            <span style={{ fontSize: '0.9rem', opacity: 0.85 }}>{label}</span>
            <span style={{ fontWeight: 600, textAlign: 'right' }}>{children}</span>
        </div>
    );
}

/**
 * /panel/pterodactyl-ja — GitHub Releases 連携の日本語化アップデート画面（root 管理者専用）.
 */
export default function UpdaterScreen(_props: ScreenComponentProps) {
    const [status, setStatus] = useState<UpdaterStatus | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [checking, setChecking] = useState(false);
    const [updating, setUpdating] = useState(false);
    const [savingToggle, setSavingToggle] = useState(false);
    const [updatedTo, setUpdatedTo] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            const next = await fetchUpdaterStatus();
            setStatus(next);
            setLoadError(null);
        } catch (cause) {
            setLoadError(httpErrorToHuman(cause));
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const onCheck = async () => {
        setChecking(true);
        try {
            const next = await checkForUpdates();
            setStatus(next);
            if (next.check_status === 'error') {
                toast.error(next.check_error ?? next.error ?? '最新バージョンの確認に失敗しました');
            } else if (next.latest?.update_available) {
                toast.success(`新しいバージョン v${next.latest.version} が見つかりました`);
            } else {
                toast.success('最新のバージョンです');
            }
        } catch (cause) {
            toast.error(httpErrorToHuman(cause));
        } finally {
            setChecking(false);
        }
    };

    const onUpdate = async () => {
        setUpdating(true);
        try {
            const next = await runUpdate();
            setStatus(next);
            setUpdatedTo(next.current_version);
            toast.success(next.message ?? `v${next.current_version} に更新しました`);
            window.setTimeout(() => window.location.reload(), 1800);
        } catch (cause) {
            toast.error(httpErrorToHuman(cause));
            await load();
        } finally {
            setUpdating(false);
        }
    };

    const onToggleAuto = async (checked: boolean) => {
        if (!status) return;
        const previous = status.auto_update_enabled;
        setStatus({ ...status, auto_update_enabled: checked });
        setSavingToggle(true);
        try {
            await saveAutoUpdate(checked);
            toast.success(checked ? '自動アップデートを有効にしました' : '自動アップデートを無効にしました');
        } catch (cause) {
            setStatus({ ...status, auto_update_enabled: previous });
            toast.error(httpErrorToHuman(cause));
        } finally {
            setSavingToggle(false);
        }
    };

    const latest = status?.latest ?? null;
    const updateAvailable = latest?.update_available === true;
    const releaseUrl = safeReleasePageUrl(latest?.html_url ?? status?.release_page_url);
    const lastUpdate = status?.last_update ?? null;

    return (
        <PageContentBlock title='日本語化アップデート'>
            <PageHeading
                title='日本語化アップデート'
                description='Pterodactyl-ja（日本語化拡張）の新しいバージョンを GitHub Releases から確認し、SHA-256 を検証してから更新します。Panel 本体のファイルは変更しません。'
                actions={
                    <Button color='primary' size='small' isLoading={checking} disabled={updating} onClick={() => void onCheck()}>
                        今すぐ確認
                    </Button>
                }
            />

            {loadError && (
                <div style={{ marginBottom: '1rem' }}>
                    <Alert type='danger' title='状態を読み込めませんでした'>
                        <p style={{ margin: '0 0 0.75rem' }}>{loadError}</p>
                        <Button size='small' isSecondary onClick={() => void load()}>
                            再読み込み
                        </Button>
                    </Alert>
                </div>
            )}

            {status === null && loadError === null && (
                <Card loading>
                    <div style={{ minHeight: '8rem' }} />
                </Card>
            )}

            {status && (
                <>
                    {updatedTo !== null && (
                        <div style={{ marginBottom: '1rem' }}>
                            <Alert type='success' title={`v${updatedTo} に更新しました`}>
                                <p style={{ margin: '0 0 0.75rem' }}>
                                    ページを再読み込みすると新しい画面に切り替わります。
                                </p>
                                <Button size='small' isSecondary onClick={() => window.location.reload()}>
                                    今すぐ再読み込み
                                </Button>
                            </Alert>
                        </div>
                    )}

                    {updatedTo === null && updateAvailable && latest && (
                        <div style={{ marginBottom: '1rem' }}>
                            <Alert type='warning' title={`新しいバージョン v${latest.version} が利用できます`}>
                                <p style={{ margin: '0 0 0.75rem' }}>
                                    現在のバージョンは v{status.current_version} です。下のボタンからワンクリックで更新できます。
                                </p>
                                <Button color='primary' isLoading={updating} disabled={status.update_in_progress} onClick={() => void onUpdate()}>
                                    {updating ? '更新しています…' : `v${latest.version} に更新`}
                                </Button>
                            </Alert>
                        </div>
                    )}

                    {updatedTo === null && status.update_in_progress && (
                        <div style={{ marginBottom: '1rem' }}>
                            <Alert type='info' title='更新処理が実行中です'>
                                別の更新処理が進行中です。完了してからもう一度お試しください。
                            </Alert>
                        </div>
                    )}

                    {status.check_status === 'error' && status.check_error && (
                        <div style={{ marginBottom: '1rem' }}>
                            <Alert type='danger' title='最新バージョンの確認に失敗しました'>
                                {status.check_error}
                            </Alert>
                        </div>
                    )}

                    {lastUpdate?.status === 'failed' && lastUpdate.error && (
                        <div style={{ marginBottom: '1rem' }}>
                            <Alert type='danger' title='前回の更新に失敗しました'>
                                {lastUpdate.error}
                            </Alert>
                        </div>
                    )}

                    <div style={{ display: 'grid', gap: '1rem', marginBottom: '1rem' }}>
                        <Card
                            title='バージョン情報'
                            actions={
                                <Button size='small' isSecondary isLoading={checking} onClick={() => void onCheck()}>
                                    今すぐ確認
                                </Button>
                            }
                        >
                            <div style={{ display: 'grid', gap: '0.6rem' }}>
                                <Row label='現在のバージョン'>
                                    <Badge tone='info' variant='soft'>
                                        v{status.current_version}
                                    </Badge>
                                </Row>
                                <Row label='最新バージョン'>
                                    {latest ? (
                                        <span>
                                            v{latest.version}{' '}
                                            <Badge tone={updateAvailable ? 'warning' : 'success'} variant='soft'>
                                                {updateAvailable ? '更新があります' : '最新です'}
                                            </Badge>
                                        </span>
                                    ) : (
                                        <span style={{ opacity: 0.7 }}>未確認</span>
                                    )}
                                </Row>
                                <Row label='最終チェック日時'>{formatDateTime(status.last_checked_at)}</Row>
                                <Row label='リリースページ'>
                                    <LinkButton
                                        size='small'
                                        isSecondary
                                        href={releaseUrl}
                                        target='_blank'
                                        rel='noopener noreferrer'
                                    >
                                        GitHub で開く
                                    </LinkButton>
                                </Row>
                            </div>
                        </Card>

                        <Card title='更新'>
                            <p style={{ marginTop: 0, fontSize: '0.9rem', opacity: 0.85 }}>
                                「今すぐ確認」で GitHub Releases の最新バージョンを確認し、新しければ「vX.Y.Z に更新」ボタンが表示されます。
                                更新時はパッケージと <code>SHA256SUMS.txt</code> の両方を取得し、SHA-256 が完全に一致した場合だけインストールします。
                            </p>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                                <Button
                                    color='primary'
                                    isLoading={updating}
                                    disabled={!updateAvailable || status.update_in_progress}
                                    onClick={() => void onUpdate()}
                                >
                                    {latest && updateAvailable ? `v${latest.version} に更新` : '最新です'}
                                </Button>
                                <span style={{ fontSize: '0.8rem', opacity: 0.7 }}>
                                    ダウンロードは 30 秒でタイムアウトし、失敗しても現在のバージョンはそのまま残ります。
                                </span>
                            </div>
                        </Card>

                        <Card title='自動アップデート'>
                            <Switch
                                checked={status.auto_update_enabled}
                                disabled={savingToggle || updating}
                                onChange={(checked) => void onToggleAuto(checked)}
                                label='自動アップデートを有効にする'
                                description='ON にすると、毎日1回の定期チェックで新しいバージョンが見つかったときに自動で取得・検証（SHA-256）・上書き更新します。OFF でも毎日チェックは行い、新しいバージョンがあれば管理画面に通知します（既定: OFF）。'
                            />
                        </Card>

                        <Card title='前回の更新'>
                            {lastUpdate ? (
                                <div style={{ display: 'grid', gap: '0.6rem' }}>
                                    <Row label='日時'>{formatDateTime(lastUpdate.at)}</Row>
                                    <Row label='バージョン'>
                                        v{lastUpdate.from} → v{lastUpdate.to}
                                    </Row>
                                    <Row label='実行方法'>{lastUpdate.trigger === 'scheduled' ? '定期（自動）' : '手動'}</Row>
                                    <Row label='結果'>
                                        <Badge tone={lastUpdate.status === 'success' ? 'success' : 'danger'} variant='soft'>
                                            {lastUpdate.status === 'success' ? '成功' : '失敗'}
                                        </Badge>
                                    </Row>
                                    {lastUpdate.error && (
                                        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--destructive, #ef4444)' }}>
                                            {lastUpdate.error}
                                        </p>
                                    )}
                                </div>
                            ) : (
                                <p style={{ margin: 0, fontSize: '0.9rem', opacity: 0.8 }}>
                                    まだアップデートは実行されていません。
                                </p>
                            )}
                        </Card>

                        <Card title='安全性について'>
                            <ul style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.85rem', lineHeight: 1.8, opacity: 0.9 }}>
                                <li>取得元は <code>api.github.com/repos/yuushi-labs/Pterodactyl-ja/releases/latest</code> と <code>github.com/yuushi-labs/Pterodactyl-ja/releases/download/…</code> のみに限定しています。</li>
                                <li><code>SHA256SUMS.txt</code> の SHA-256 が一致しない限り、インストール（<code>InstallsExtensions::install()</code>）は絶対に呼びません。</li>
                                <li>下書き・プレリリースは除外し、現在のバージョンより新しい <code>vX.Y.Z</code> の場合だけ更新します。</li>
                                <li>更新の実行中はロックをかけ、二重実行を防ぎます。一時ファイルは必ず削除します。</li>
                                <li>この画面と API は root 管理者のログインセッションでのみ利用できます。</li>
                            </ul>
                        </Card>
                    </div>
                </>
            )}
        </PageContentBlock>
    );
}
