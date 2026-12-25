import { useEffect, useRef } from 'react';
import type { ViewName, ViewProps } from '@pterodactyl/sdk';
import { translateWithin } from './dom-translator.js';

export default function TranslationLayer<N extends ViewName>({ Default }: ViewProps<N>) {
    const root = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!root.current) return;
        return translateWithin(root.current);
    }, []);

    return (
        <div ref={root} style={{ display: 'contents' }}>
            <Default />
        </div>
    );
}
