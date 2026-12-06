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
    <section aria-label="Profile photo" className="rounded-tile bg-cloud p-4">
      <div className="flex flex-wrap items-center gap-4">
        {preview && <img src={preview} alt="Preview of your new photo" className="h-20 w-20 rounded-full object-cover object-top ring-2 ring-lavender" />}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">Profile photo <span className="font-medium text-muted">Optional</span></p>
          <p className="text-xs text-muted">JPG, PNG or WebP, up to 5 MB. We re-save it as an optimised JPG without metadata. Without a photo, your initials are shown. Profile id: <code className="break-all">{me.id}</code></p>
        </div>
        <input ref={input} id="photo-file" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        <div className="flex flex-wrap gap-2">
          {!file && <label htmlFor="photo-file" className="btn-ghost cursor-pointer"><Camera size={16} aria-hidden />{has ? "Replace photo" : "Choose photo"}</label>}
          {file && <><button className="btn-primary" disabled={busy} onClick={upload}><Upload size={16} aria-hidden />{busy ? "Uploading…" : has ? "Replace with this photo" : "Use this photo"}</button><button className="btn-ghost" disabled={busy} onClick={cancel}>Cancel</button></>}
          {has && !file && <button className="btn-ghost" disabled={busy} onClick={remove}><Trash2 size={16} aria-hidden />Remove</button>}
        </div>
      </div>
      {err && <p role="alert" className="mt-3 rounded-tile bg-peach/60 p-2 text-sm font-semibold">{err}</p>}
    </section>
  );
}
