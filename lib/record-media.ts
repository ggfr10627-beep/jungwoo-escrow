export async function addSignedStorageUrls(db: any, value: any): Promise<any> {
  if (Array.isArray(value)) return Promise.all(value.map(item => addSignedStorageUrls(db, item)));
  if (!value || typeof value !== 'object') return value;
  const result: Record<string, any> = {};
  for (const [key, child] of Object.entries(value)) result[key] = await addSignedStorageUrls(db, child);
  const storage = result.storage;
  if (storage && typeof storage === 'object' && typeof storage.path === 'string' && storage.path) {
    const bucket = typeof storage.bucket === 'string' && storage.bucket ? storage.bucket : 'escrow-images';
    const signed = await db.storage.from(bucket).createSignedUrl(storage.path, 1800);
    result.storage = { ...storage, signed_url: signed.error ? null : signed.data?.signedUrl || null };
  } else if (typeof result.path === 'string' && result.path) {
    // Evidence metadata is stored directly as { bucket, path, filename, content_type }.
    const bucket = typeof result.bucket === 'string' && result.bucket ? result.bucket : 'escrow-images';
    const signed = await db.storage.from(bucket).createSignedUrl(result.path, 1800);
    result.signed_url = signed.error ? null : signed.data?.signedUrl || null;
  } else if (typeof result.storage_path === 'string' && result.storage_path) {
    const bucket = typeof result.storage_bucket === 'string' && result.storage_bucket ? result.storage_bucket : 'escrow-images';
    const signed = await db.storage.from(bucket).createSignedUrl(result.storage_path, 1800);
    result.signed_url = signed.error ? null : signed.data?.signedUrl || null;
  }
  return result;
}

export function redactPhoneText(value: any): any {
  if (Array.isArray(value)) return value.map(redactPhoneText);
  if (!value || typeof value !== 'object') return value;
  const clean: Record<string, any> = {};
  for (const [key, child] of Object.entries(value)) {
    if (/phone|mobile|tel|전화/i.test(key)) continue;
    if (key === 'content' && typeof child === 'string') clean[key] = child.replace(/(?:\+?82[-. ]?)?0?1[016789][-. ]?\d{3,4}[-. ]?\d{4}/g, '[전화번호 비공개]');
    else clean[key] = redactPhoneText(child);
  }
  return clean;
}