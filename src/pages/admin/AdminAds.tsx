import { useState, useRef, DragEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAllPlatformAds, type AdSlide } from '@/hooks/usePlatformAds';
import { useAuth } from '@/hooks/useAuth';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Progress } from '@/components/ui/progress';
import { Trash2, Plus, ImagePlus, Loader2, Sparkles, ArrowUp, ArrowDown, Film, Image as ImageIcon, Megaphone } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { AdminEmptyState } from '@/components/admin/AdminEmptyState';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const VIDEO_TYPES = ['video/mp4', 'video/webm'];
const ACCEPTED_TYPES = [...IMAGE_TYPES, ...VIDEO_TYPES];
const MAX_IMAGE_MB = 3;
const MAX_VIDEO_MB = 10;
const MAX_SLIDES = 15;
const RECOMMENDED = { w: 1200, h: 600, ratio: '2:1' };

const AdminAds = () => {
  const { data: ads } = useAllPlatformAds();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<{ title: string; link_url: string; position: number; slides: AdSlide[] }>({
    title: '', link_url: '', position: 1, slides: [],
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['platform-ads-all'] });
    qc.invalidateQueries({ queryKey: ['platform-ads-active'] });
  };

  const validateAndUpload = async (file: File) => {
    if (!user?.id) {
      toast({ title: 'Login required', variant: 'destructive' });
      return;
    }
    if (form.slides.length >= MAX_SLIDES) {
      toast({ title: `Max ${MAX_SLIDES} slides`, description: 'Age ekta remove korun', variant: 'destructive' });
      return;
    }
    const isImage = IMAGE_TYPES.includes(file.type);
    const isVideo = VIDEO_TYPES.includes(file.type);
    if (!isImage && !isVideo) {
      toast({ title: 'Format thik nei', description: 'JPG/PNG/WEBP or MP4/WEBM', variant: 'destructive' });
      return;
    }
    const maxMB = isVideo ? MAX_VIDEO_MB : MAX_IMAGE_MB;
    if (file.size > maxMB * 1024 * 1024) {
      toast({
        title: 'File onek boro',
        description: `Max ${maxMB}MB. Apnar file: ${(file.size / 1024 / 1024).toFixed(1)}MB`,
        variant: 'destructive',
      });
      return;
    }

    setUploading(true);
    setProgress(10);
    const tick = setInterval(() => setProgress((p) => (p < 85 ? p + Math.random() * 12 : p)), 200);

    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
      const folder = isVideo ? 'ads/videos' : 'ads';
      const path = `${user.id}/${folder}/${Date.now()}-${safeName}`;
      const { error: upErr } = await supabase.storage
        .from('restaurant-assets')
        .upload(path, file, { upsert: true, contentType: file.type });
      if (upErr) throw upErr;
      const { data } = supabase.storage.from('restaurant-assets').getPublicUrl(path);
      setProgress(100);
      setForm((f) => ({
        ...f,
        slides: [...f.slides, { type: isVideo ? 'video' : 'image', url: data.publicUrl }],
      }));
      toast({ title: '✅ Slide added', description: file.name });
    } catch (e: any) {
      toast({ title: 'Upload failed', description: String(e?.message || 'Failed'), variant: 'destructive' });
    } finally {
      clearInterval(tick);
      setTimeout(() => setProgress(0), 800);
      setUploading(false);
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) void uploadMultiple(files);
  };

  const uploadMultiple = async (files: File[]) => {
    const remaining = MAX_SLIDES - form.slides.length;
    const toUpload = files.slice(0, remaining);
    for (const file of toUpload) {
      await validateAndUpload(file);
    }
    if (files.length > remaining) {
      toast({ title: `শুধু ${remaining}টা upload হয়েছে`, description: `Max ${MAX_SLIDES} slides allowed`, variant: 'destructive' });
    }
  };

  const moveSlide = (i: number, dir: -1 | 1) => {
    setForm((f) => {
      const next = [...f.slides];
      const j = i + dir;
      if (j < 0 || j >= next.length) return f;
      [next[i], next[j]] = [next[j], next[i]];
      return { ...f, slides: next };
    });
  };

  const removeSlide = (i: number) => {
    setForm((f) => ({ ...f, slides: f.slides.filter((_, idx) => idx !== i) }));
  };

  const create = useMutation({
    mutationFn: async () => {
      if (!form.title) throw new Error('Title din');
      if (form.slides.length === 0) throw new Error('Kompokse 1 ta slide din');
      const firstImage = form.slides.find((s) => s.type === 'image');
      const { error } = await supabase.from('platform_ads').insert({
        title: form.title,
        image_url: firstImage?.url || form.slides[0].url,
        link_url: form.link_url || null,
        position: form.position,
        is_active: true,
        created_by: user?.id,
        slides: form.slides as any,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: '✅ Ad created' });
      setForm({ title: '', link_url: '', position: 1, slides: [] });
      refresh();
    },
    onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'destructive' }),
  });

  const toggle = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase.from('platform_ads').update({ is_active: active }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('platform_ads').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  return (
    <div className="p-4 md:p-6 max-w-5xl space-y-6">
      <h2 className="text-2xl font-extrabold">In-App Ads</h2>

      <Card className="p-4">
        <h3 className="font-bold mb-3 flex items-center gap-2"><Plus className="w-4 h-4" /> Create New Ad</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <Label>Title</Label>
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div>
            <Label>Order (1 = first ad shown)</Label>
            <Input type="number" min={1} max={99} value={form.position} onChange={(e) => setForm({ ...form, position: Number(e.target.value) })} />
            <p className="text-[11px] text-muted-foreground mt-1">Ads automatically appear after every 6 menu items. Order shudhu kon ad-ta age dekhabe ta thik kore.</p>
          </div>
          <div className="md:col-span-2">
            <Label>Link URL (optional)</Label>
            <Input value={form.link_url} onChange={(e) => setForm({ ...form, link_url: e.target.value })} placeholder="https://..." />
          </div>

          <div className="md:col-span-2">
            <div className="flex items-center justify-between mb-2">
              <Label>Slides ({form.slides.length} / {MAX_SLIDES})</Label>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">IMG: JPG/PNG/WEBP ≤{MAX_IMAGE_MB}MB</span>
                <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">VIDEO: MP4/WEBM ≤{MAX_VIDEO_MB}MB</span>
                <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> {RECOMMENDED.w}×{RECOMMENDED.h}px ({RECOMMENDED.ratio})
                </span>
              </div>
            </div>

            {/* Existing slide rows */}
            {form.slides.length > 0 && (
              <div className="space-y-2 mb-3">
                {form.slides.map((s, i) => (
                  <div key={i} className="flex items-center gap-2 border border-border rounded-lg p-2 bg-card">
                    <div className="w-16 h-16 rounded-md overflow-hidden bg-muted shrink-0 grid place-items-center">
                      {s.type === 'video' ? (
                        <video src={s.url} className="w-full h-full object-cover" muted />
                      ) : (
                        <img src={s.url} alt="" className="w-full h-full object-cover" loading="lazy" decoding="async"/>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${s.type === 'video' ? 'bg-purple-500/15 text-purple-600' : 'bg-blue-500/15 text-blue-600'} flex items-center gap-1`}>
                          {s.type === 'video' ? <Film className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                          {s.type.toUpperCase()}
                        </span>
                        <span className="text-[10px] text-muted-foreground">Slide {i + 1}</span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">{s.url.split('/').pop()}</p>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <Button type="button" size="icon" variant="ghost" className="h-6 w-6" disabled={i === 0} onClick={() => moveSlide(i, -1)}>
                        <ArrowUp className="w-3 h-3" />
                      </Button>
                      <Button type="button" size="icon" variant="ghost" className="h-6 w-6" disabled={i === form.slides.length - 1} onClick={() => moveSlide(i, 1)}>
                        <ArrowDown className="w-3 h-3" />
                      </Button>
                    </div>
                    <Button type="button" size="icon" variant="ghost" onClick={() => removeSlide(i)}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {/* Drop zone */}
            {form.slides.length < MAX_SLIDES && (
              <div
                onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                onDragLeave={() => setDragActive(false)}
                onDrop={onDrop}
                onClick={() => !uploading && fileInputRef.current?.click()}
                className={`relative cursor-pointer rounded-xl border-2 border-dashed transition-all p-6 text-center
                  ${dragActive ? 'border-primary bg-primary/5 scale-[1.01]' : 'border-border hover:border-primary/50 hover:bg-muted/30'}
                  ${uploading ? 'pointer-events-none opacity-80' : ''}`}
              >
                {uploading ? (
                  <div className="space-y-2">
                    <Loader2 className="w-7 h-7 mx-auto animate-spin text-primary" />
                    <p className="text-sm font-semibold">Uploading... {Math.round(progress)}%</p>
                    <Progress value={progress} className="h-2 max-w-xs mx-auto" />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className={`w-12 h-12 mx-auto rounded-full grid place-items-center transition-colors
                      ${dragActive ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                      <ImagePlus className="w-6 h-6" />
                    </div>
                    <p className="font-semibold text-sm">+ Slides add করুন (image বা video)</p>
                    <p className="text-[11px] text-muted-foreground">একসাথে একাধিক ছবি select করা যাবে। আরো {MAX_SLIDES - form.slides.length}টা add করা যাবে।</p>
                  </div>
                )}
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_TYPES.join(',')}
              className="hidden"
              multiple
              onChange={(e) => { const files = Array.from(e.target.files || []); if (files.length) void uploadMultiple(files); }}
              disabled={uploading}
            />
          </div>
        </div>
        <Button className="mt-3" onClick={() => create.mutate()} disabled={create.isPending || form.slides.length === 0}>
          Create Ad
        </Button>
      </Card>

      <Card className="p-4">
        <h3 className="font-bold mb-3">All Ads ({ads?.length ?? 0})</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ads?.map((ad) => {
            const slideCount = Array.isArray(ad.slides) && ad.slides.length > 0 ? ad.slides.length : 1;
            return (
              <div key={ad.id} className="border border-border rounded-lg p-3 flex gap-3">
                <img src={ad.image_url} alt={ad.title} className="w-20 h-20 rounded-lg object-cover" loading="lazy" decoding="async"/>
                <div className="flex-1 min-w-0">
                  <p className="font-bold truncate">{ad.title}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    Pos {ad.position} · {slideCount} slide{slideCount > 1 ? 's' : ''} · {ad.link_url || 'no link'}
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    <Switch checked={ad.is_active} onCheckedChange={(v) => toggle.mutate({ id: ad.id, active: v })} />
                    <span className="text-xs">{ad.is_active ? 'Active' : 'Inactive'}</span>
                    <Button size="sm" variant="ghost" className="ml-auto" onClick={() => remove.mutate(ad.id)}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
          {!ads?.length && (
            <div className="col-span-full">
              <AdminEmptyState
                icon={Megaphone}
                title="কোনো Ad নেই"
                description="উপরে 'Create New Ad' থেকে প্রথম in-app ad তৈরি করুন। Menu-তে প্রতি ৬টা item-এর পর automatically দেখাবে।"
                colorClass="text-orange-600"
                bgClass="bg-orange-500/10"
              />
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};

export default AdminAds;
