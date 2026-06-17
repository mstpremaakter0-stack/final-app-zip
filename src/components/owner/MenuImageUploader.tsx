import { useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Upload, Trash2, Loader2, Link as LinkIcon, ImageIcon } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { imgThumb } from '@/lib/imageTransform';

interface Props {
  value: string;
  onChange: (url: string) => void;
  restaurantId: string | undefined | null;
}

const BUCKET = 'restaurant-assets';
const TARGET_SIZE = 800; // pixels, square
const WEBP_QUALITY = 0.85;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('ছবি পড়া যায়নি (format unsupported?)')); };
    img.src = url;
  });
}

/** Always outputs exactly 800x800 WebP, center-cropped square. */
async function normalizeToSquareWebp(file: File): Promise<File> {
  const img = await loadImage(file);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const s = Math.min(w, h);
  const sx = (w - s) / 2;
  const sy = (h - s) / 2;

  const canvas = document.createElement('canvas');
  canvas.width = TARGET_SIZE;
  canvas.height = TARGET_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, s, s, 0, 0, TARGET_SIZE, TARGET_SIZE);

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('WebP encode ব্যর্থ'))),
      'image/webp',
      WEBP_QUALITY,
    );
  });
  return new File([blob], 'menu.webp', { type: 'image/webp' });
}

export default function MenuImageUploader({ value, onChange, restaurantId }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [showUrl, setShowUrl] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const handleFile = async (file: File) => {
    if (!restaurantId) {
      toast({ title: 'রেস্টুরেন্ট পাওয়া যায়নি', variant: 'destructive' });
      return;
    }
    if (!file.type.startsWith('image/')) {
      toast({ title: 'শুধু ছবি আপলোড করুন', variant: 'destructive' });
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast({ title: 'ছবি ১৫MB এর বেশি হতে পারবে না', variant: 'destructive' });
      return;
    }

    setUploading(true);
    try {
      const compressed = await normalizeToSquareWebp(file);
      const ext = 'webp';
      const path = `${restaurantId}/menu/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

      const { error } = await supabase.storage.from(BUCKET).upload(path, compressed, {
        cacheControl: '31536000',
        contentType: compressed.type,
        upsert: false,
      });
      if (error) throw error;

      const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);

      // Best-effort: delete previous image if it belongs to this restaurant
      if (value && value.includes(`/${BUCKET}/`) && value.includes(`/${restaurantId}/menu/`)) {
        try {
          const old = value.split(`/${BUCKET}/`)[1]?.split('?')[0];
          if (old) await supabase.storage.from(BUCKET).remove([old]);
        } catch {}
      }

      onChange(data.publicUrl);
      const kb = Math.round(compressed.size / 1024);
      toast({ title: '✅ আপলোড হয়েছে', description: `${kb} KB` });
    } catch (e: any) {
      toast({ title: 'আপলোড ব্যর্থ', description: e?.message, variant: 'destructive' });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleRemove = async () => {
    if (value && value.includes(`/${BUCKET}/`) && restaurantId && value.includes(`/${restaurantId}/menu/`)) {
      try {
        const old = value.split(`/${BUCKET}/`)[1]?.split('?')[0];
        if (old) await supabase.storage.from(BUCKET).remove([old]);
      } catch {}
    }
    onChange('');
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) handleFile(f);
  };

  return (
    <div className="space-y-2">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
        }}
      />

      {value ? (
        <div className="relative rounded-lg border bg-muted/30 p-2 flex items-center gap-3">
          <img
            src={imgThumb(value) || value}
            alt="preview"
            loading="lazy"
            decoding="async"
            className="w-20 h-20 object-cover rounded-md border bg-background"
            onError={(e) => { (e.currentTarget as HTMLImageElement).src = value; }}
          />
          <div className="flex-1 min-w-0">
            <p className="text-xs text-muted-foreground truncate">{value.split('/').pop()}</p>
            <div className="flex gap-2 mt-2">
              <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span className="ml-1">বদলান</span>
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={handleRemove} disabled={uploading}>
                <Trash2 className="w-3.5 h-3.5 text-destructive" />
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          disabled={uploading}
          className={`w-full rounded-lg border-2 border-dashed p-5 flex flex-col items-center justify-center gap-1.5 transition-colors ${
            dragOver ? 'border-primary bg-primary/5' : 'border-border bg-muted/30 hover:bg-muted/50'
          }`}
        >
          {uploading ? (
            <>
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <span className="text-xs text-muted-foreground">আপলোড হচ্ছে…</span>
            </>
          ) : (
            <>
              <ImageIcon className="w-6 h-6 text-muted-foreground" />
              <span className="text-sm font-semibold">📷 ছবি আপলোড করুন</span>
              <span className="text-xs text-muted-foreground">ক্লিক করুন বা টেনে ছাড়ুন · max 15MB</span>
            </>
          )}
        </button>
      )}

      <button
        type="button"
        onClick={() => setShowUrl((v) => !v)}
        className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
      >
        <LinkIcon className="w-3 h-3" />
        {showUrl ? 'URL লুকান' : 'অথবা URL দিন'}
      </button>
      {showUrl && (
        <Input
          placeholder="https://..."
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="text-xs"
        />
      )}
    </div>
  );
}
