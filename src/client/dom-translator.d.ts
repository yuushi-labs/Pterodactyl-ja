export interface ElementDescriptor {
    tagName: string;
    role?: string | null;
    className?: string;
    attributes?: Record<string, string>;
    isContentEditable?: boolean;
    isTextBlock?: boolean;
    ancestors?: ElementDescriptor[];
}

export const translations: Readonly<Record<string, string>>;
export function translateLabel(
    source: string,
    target: ElementDescriptor,
    attribute?: string | null,
): string;
export function translateTextNode(source: string, target: ElementDescriptor, textParent: ElementDescriptor): string;
export function translateWithin(root: HTMLElement): () => void;
