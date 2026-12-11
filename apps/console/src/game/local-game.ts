import { manifestSchema, normalizeLocalGameUrl, type Manifest } from '@capslock/protocol';

export type LocalManifest =
  { ok: true; url: string; manifest: Manifest } | { ok: false; message: string };

// La console lit le manifeste du jeu local : le serveur ne voit pas le localhost du développeur.
export async function readLocalManifest(
  address: string,
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url),
): Promise<LocalManifest> {
  const url = normalizeLocalGameUrl(address);
  if (url === null) {
    return {
      ok: false,
      message: 'Seules les adresses localhost, 127.0.0.1 et [::1] sont acceptées.',
    };
  }
  let raw: unknown;
  try {
    const response = await fetcher(new URL('manifest.json', url).href);
    if (!response.ok) return { ok: false, message: `manifest.json introuvable à ${url}.` };
    raw = await response.json();
  } catch {
    return { ok: false, message: `Jeu local injoignable à ${url}. Son serveur tourne-t-il ?` };
  }
  const parsed = manifestSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      message: `Manifeste invalide : ${first?.path.join('.') || '(racine)'} : ${first?.message}`,
    };
  }
  return { ok: true, url, manifest: parsed.data };
}
