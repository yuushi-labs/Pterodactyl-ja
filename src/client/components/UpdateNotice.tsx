import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, LinkButton, httpErrorToHuman, toast } from '@pterodactyl/sdk';
import { fetchUpdaterStatus, runUpdate, type UpdaterStatus } from '../api';

/**
 * Admin overview / extensions page notice: shows a banner with a one-click update button
 * when a newer GitHub Release is available (populated by the daily check or "今すぐ確認").
 */
export default function UpdateNotice() {
    const [status, setStatus] = useState<UpdaterStatus | null>(null);
    const [updating, setUpdating] = useState(false);
    const [updatedTo, setUpdatedTo] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            setStatus(await fetchUpdaterStatus());
        } catch {
            // Only root administrators can read the status; ignore for everyone else.
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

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

    if (updatedTo !== null) {
        return (
            <div style={{ marginBottom: '1rem' }}>
                <Alert type='success' title={`v${updatedTo} に更新しました`}>
                    ページを再読み込みすると新しい画面に切り替わります。
                </Alert>
            </div>
        );
    }

    const latest = status?.latest;
    if (!status || !latest || !latest.update_available) return null;

    return (
        <div style={{ marginBottom: '1rem' }}>
            <Alert type='info' title={`Pterodactyl-ja の新しいバージョン v${latest.version} が利用できます`}>
                <p style={{ margin: '0 0 0.75rem' }}>
                    現在のバージョンは v{status.current_version} です。SHA-256 を検証してからワンクリックで更新できます。
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <Button
                        color='primary'
                        size='small'
                        isLoading={updating}
                        disabled={status.update_in_progress}
                        onClick={() => void onUpdate()}
                    >
                        {updating ? '更新しています…' : `v${latest.version} に更新`}
                    </Button>
                    <LinkButton size='small' isSecondary href='/panel/pterodactyl-ja'>
                        詳細を見る
                    </LinkButton>
                </div>
            </Alert>
        </div>
    );
}
