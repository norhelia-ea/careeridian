import { Camera, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { useSession } from "../state/store";

const MAX = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

/**
 * Profile photo for REGISTERED users: choose -> preview -> upload (replace) / remove. The server validates the real image content and
 * re-encodes it without metadata; this client check only gives quick feedback. Without a photo the monogram is shown everywhere.
 * Local demo identity: this is not authenticated ownership (see README).
 */
export function PhotoManager() {
  const { me, refresh } = useSession();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const has = !!me.avatar.photo;
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = (f: File | undefined) => {
    setErr("");
    if (!f) return;
    if (!TYPES.includes(f.type)) return setErr("Please choose a JPG, PNG or WebP image.");
    if (f.size > MAX) return setErr("That file is larger than 5 MB.");
    if (preview) URL.revokeObjectURL(preview);
    setFile(f); setPreview(URL.createObjectURL(f));
  };
  const cancel = () => { setFile(null); if (preview) URL.revokeObjectURL(preview); setPreview(null); if (input.current) input.current.value = ""; };
  const upload = async () => {
    if (!file) return;
    setBusy(true); setErr("");
    try { await api.uploadPhoto(me.id, file); await refresh(); cancel(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true); setErr("");
    try { await api.deletePhoto(me.id); await refresh(); cancel(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <section aria-label="Profile photo" className="flex flex-col items-center gap-3 rounded-tile bg-cloud p-5 text-center" data-testid="photo-manager">
      {preview && <img src={preview} alt="Preview of your new photo" className="h-28 w-28 rounded-full object-cover object-top ring-2 ring-lavender" />}
      <div className="w-full">
        <h2 className="text-base font-extrabold">Your profile photo</h2>
        <p className="mt-1 text-sm text-muted">Help others recognize you before your coffee chat.</p>
      </div>
      <input ref={input} id="photo-file" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
      <div className="flex w-full flex-col gap-2">
        {!file && <label htmlFor="photo-file" className="btn-ghost w-full cursor-pointer justify-center"><Camera size={16} aria-hidden />{has ? "Replace photo" : "Choose photo"}</label>}
        {file && <>
          <button className="btn-primary w-full justify-center" disabled={busy} onClick={upload}><Upload size={16} aria-hidden />{busy ? "Uploading…" : has ? "Replace with this photo" : "Use this photo"}</button>
          <button className="btn-ghost w-full justify-center" disabled={busy} onClick={cancel}>Cancel</button>
        </>}
        {has && !file && <button className="btn-ghost w-full justify-center" disabled={busy} onClick={remove}><Trash2 size={16} aria-hidden />Remove photo</button>}
      </div>
      <p className="text-xs text-muted">JPG, PNG or WebP · Up to 5 MB</p>
      <p className="text-xs text-muted">Optional. You can change or remove it anytime.</p>
      {err && <p role="alert" className="w-full rounded-tile bg-peach/60 p-2 text-sm font-semibold">{err}</p>}
    </section>
  );
}
