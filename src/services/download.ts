/** Trigger a real file download (works offline; no server involved). */
export function downloadBlob(data: BlobPart, filename: string, mime: string): void {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}

/** Largest file the app will read for import (backups with photos can be big, but not this big). */
export const MAX_IMPORT_BYTES = 60 * 1024 * 1024;

export function readFileText(file: File, maxBytes = MAX_IMPORT_BYTES): Promise<string> {
  return new Promise((ok, fail) => {
    if (file.size > maxBytes) { fail(new Error('file_too_large')); return; }
    const r = new FileReader();
    r.onload = () => ok(String(r.result ?? ''));
    r.onerror = () => fail(r.error);
    r.readAsText(file);
  });
}
