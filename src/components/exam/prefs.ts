export type Size = 'normal' | 'large' | 'xlarge';
export type Contrast = 'standard' | 'black' | 'yellow';
/** Text size and contrast apply to the exam screens only. */
export function applyPrefs(size: Size, contrast: Contrast) { document.documentElement.dataset.size = size; document.documentElement.dataset.contrast = contrast; }
export function clearPrefs() { delete document.documentElement.dataset.size; delete document.documentElement.dataset.contrast; }
