import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useCustomerAccount, useUpdateCustomerAccount } from '@/hooks/useCustomerAccount';
import {
  useCustomerAddresses, useSaveAddress, useDeleteAddress, useSetDefaultAddress, CustomerAddress,
} from '@/hooks/useCustomerAddresses';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { ArrowLeft, LogOut, MapPin, Plus, Pencil, Trash2, Star, StarOff, Camera, ShieldCheck, Heart, Wallet, Gift, Sparkles, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import WishlistDialog from '@/components/online/WishlistDialog';
import { useWishlist } from '@/hooks/useWishlist';
import { useMyOnlineOrders } from '@/hooks/useOnlineReviews';
import { toAuthEmail, fromAuthEmail } from '@/lib/appEmail';




type Mode = 'login' | 'signup' | 'forgot';
type ForgotStep = 'email' | 'answer';

const SECURITY_QUESTIONS = [
  'Your mother\'s name?',
  'Your favorite food?',
  'Your birthplace (city)?',
  'Your first school name?',
  'Your favorite color?',
  'Favorite teacher\'s name?',
];

const emptyAddr = {
  label: 'Home', customer_name: '', phone: '',
  house: '', road: '', area: '', thana: '', district: '',
  postcode: '', landmark: '', latitude: null as number | null, longitude: null as number | null,
};

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
const normalizeAns = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export default function OnlineAccount() {
  const nav = useNavigate();
  const [search] = useSearchParams();
  const { user, loading } = useAuth();
  const { data: profile } = useCustomerAccount();
  const updateProfile = useUpdateCustomerAccount();
  const { data: addresses = [] } = useCustomerAddresses();
  const saveAddr = useSaveAddress();
  const delAddr = useDeleteAddress();
  const setDefault = useSetDefaultAddress();

  const redirectTo = search.get('redirect');
  const goBack = () => { if (redirectTo) nav(redirectTo); else if (window.history.length > 1) nav(-1); else nav('/order'); };

  // ---------- Auth state ----------
  const [mode, setMode] = useState<Mode>((search.get('mode') as Mode) || 'login');
  const [busy, setBusy] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [secQuestion, setSecQuestion] = useState(SECURITY_QUESTIONS[0]);
  const [secAnswer, setSecAnswer] = useState('');

  // Forgot flow
  const [forgotStep, setForgotStep] = useState<ForgotStep>('email');
  const [forgotQuestion, setForgotQuestion] = useState('');
  const [forgotAnswer, setForgotAnswer] = useState('');

  const handleLogin = async () => {
    if (!email || !password) return toast.error('Enter email and password');
    setBusy(true);
    // Try the per-app aliased email first (new accounts), then fall back to
    // the raw email so legacy customer accounts keep working.
    const aliased = toAuthEmail(email, 'online');
    let { error } = await supabase.auth.signInWithPassword({ email: aliased, password });
    let usedFallback = false;
    if (error) {
      const fallback = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      error = fallback.error;
      usedFallback = !error;
    }
    if (error) {
      setBusy(false);
      return toast.error('Wrong email or password for Online Hub. If you haven\'t signed up yet, tap "Sign Up".');
    }
    const { data: { user: u } } = await supabase.auth.getUser();
    if (u) {
      const { getPanelAccess, panelDeniedMessage } = await import('@/lib/panelAccess');
      const access = await getPanelAccess(u.id);
      const denied = panelDeniedMessage('customer', access, u.email);
      if (denied) {
        setBusy(false);
        await supabase.auth.signOut();
        toast.error(denied);
        // If they used legacy fallback (i.e. an Owner/Rider account), nudge
        // them to the Sign Up tab so they can create a separate Online Hub
        // account with the same email.
        if (usedFallback) { setMode('signup'); setPassword(''); }
        return;
      }
      // Pull in past customer history that lived under any prior account
      // sharing the same base email (e.g. +rider/+entry siblings, or legacy raw).
      try { await (supabase as any).rpc('link_online_history_to_current_user'); } catch { /* best effort */ }
    }
    setBusy(false);
    toast.success('Login Successful');
    goBack();
  };

  const handleSignup = async () => {
    if (!name.trim()) return toast.error('Enter name');
    if (!email.trim()) return toast.error('Enter email');
    if (password.length < 6) return toast.error('Password 6+ Chars');
    setBusy(true);
    // Online Hub gets its own namespace so the same real email can sign up
    // independently on Rider / Owner without colliding here.
    const authEmail = toAuthEmail(email, 'online');
    const { data, error } = await supabase.auth.signUp({
      email: authEmail,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/order`,
        data: {
          is_customer_user: 'true',
          name: name.trim(),
          phone: phone.trim(),
          display_email: email.trim().toLowerCase(),
          app_namespace: 'online',
        },
      },
    });
    if (error) {
      setBusy(false);
      const isDup = /registered|exists/i.test(error.message);
      if (isDup) {
        toast.error('You already have an Online Hub account with this email. Please tap "Login".');
        setMode('login');
        return;
      }
      return toast.error(error.message);
    }

    // Save profile + optional security question
    const userId = data.user?.id;
    if (userId) {
      try {
        const payload: any = {
          user_id: userId,
          email: email.trim().toLowerCase(),
          name: name.trim(),
          phone: phone.trim() || null,
        };
        if (secAnswer.trim()) {
          payload.security_question = secQuestion;
          payload.security_answer_hash = await sha256Hex(normalizeAns(secAnswer));
        }
        await (supabase as any).from('customer_user_profiles').upsert(payload, { onConflict: 'user_id' });
        // Auto-link any prior history that lived under a sibling email alias.
        try { await (supabase as any).rpc('link_online_history_to_current_user'); } catch { /* best effort */ }
      } catch (e) {
        console.warn('save profile failed', e);
      }
    }
    // If Supabase returned no immediate session (email confirmation required),
    // try signing in right away so the user lands as authenticated.
    if (!data.session && data.user) {
      const { data: siData, error: siErr } = await supabase.auth.signInWithPassword({ email: authEmail, password });
      if (siErr || !siData.session) {
        setBusy(false);
        toast.info('Account created! Please check your email to confirm, then log in.');
        setMode('login');
        return;
      }
    }
    setBusy(false);
    try {
      const { trackCompleteRegistration } = await import('@/lib/trackingEvents');
      trackCompleteRegistration(null, null, { method: 'email', userId, customerPhone: phone.trim() });
    } catch { /* swallow */ }
    toast.success('Welcome! You are now logged in.');
    goBack();
  };


  const callForgot = async (action: 'question' | 'reset', extra: Record<string, any> = {}) => {
    // Try aliased first (new accounts), fall back to plain (legacy).
    const aliased = toAuthEmail(email, 'online');
    let res = await supabase.functions.invoke('customer-forgot-password', {
      body: { action, email: aliased, ...extra },
    });
    if ((res.data as any)?.error === 'not_found') {
      res = await supabase.functions.invoke('customer-forgot-password', {
        body: { action, email: email.trim().toLowerCase(), ...extra },
      });
    }
    return res;
  };

  const fetchForgotQuestion = async () => {
    if (!email.trim()) return toast.error('Enter Email');
    setBusy(true);
    const { data, error } = await callForgot('question');
    setBusy(false);
    if (error || (data as any)?.error) {
      const code = (data as any)?.error || error?.message;
      if (code === 'not_found') return toast.error('No account exists for this email');
      if (code === 'no_security_question') return toast.error('Security questions not set for this account. Please try again later.');
    }
    setForgotQuestion((data as any)?.question || '');
    setForgotStep('answer');
  };

  const submitForgotReset = async () => {
    if (!forgotAnswer.trim()) return toast.error('Reply');
    if (password.length < 6) return toast.error('New password 6+ Chars');
    setBusy(true);
    const { data, error } = await callForgot('reset', { answer: forgotAnswer, newPassword: password });
    setBusy(false);
    if (error || (data as any)?.error) {
      const code = (data as any)?.error;
      if (code === 'wrong_answer') return toast.error('Wrong Answer');
      if (code === 'weak_password') return toast.error('Password 6+ Characters');
      return toast.error('Something went wrong');
    }
    toast.success('Password changed — Log in now');
    resetAuthForm('login');
  };


  const resetAuthForm = (m: Mode) => {
    setMode(m);
    setForgotStep('email');
    setForgotQuestion('');
    setForgotAnswer('');
    setPassword('');
  };

  // ---------- Avatar upload ----------
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const uploadAvatar = async (file: File) => {
    if (!user?.id) return;
    if (file.size > 5 * 1024 * 1024) return toast.error('Image must be under 5MB');
    setUploadingAvatar(true);
    try {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
      const path = `${user.id}/avatar-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('customer-avatars')
        .upload(path, file, { upsert: true, contentType: file.type });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from('customer-avatars').getPublicUrl(path);
      await updateProfile.mutateAsync({ avatar_url: pub.publicUrl } as any);
      toast.success('Profile photo updated');
    } catch (e: any) {
      toast.error(e?.message || 'Upload Failed');
    } finally {
      setUploadingAvatar(false);
    }
  };

  // ---------- Security question edit ----------
  const [secEditOpen, setSecEditOpen] = useState(false);
  const [editSecQ, setEditSecQ] = useState(SECURITY_QUESTIONS[0]);
  const [editSecA, setEditSecA] = useState('');
  const openSecEdit = () => {
    setEditSecQ(profile?.security_question || SECURITY_QUESTIONS[0]);
    setEditSecA('');
    setSecEditOpen(true);
  };
  const saveSecQuestion = async () => {
    if (!editSecA.trim()) return toast.error('Reply');
    try {
      const hash = await sha256Hex(normalizeAns(editSecA));
      await updateProfile.mutateAsync({
        security_question: editSecQ,
        security_answer_hash: hash,
      } as any);
      setSecEditOpen(false);
      toast.success('Security question updated');
    } catch (e: any) {
      toast.error(e?.message || 'Save Failed');
    }
  };

  // ---------- Address dialog ----------
  const [addrOpen, setAddrOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<CustomerAddress> | null>(null);

  const openNew = () => {
    setEditing({
      ...emptyAddr,
      customer_name: profile?.name || '',
      phone: profile?.phone || '',
    });
    setAddrOpen(true);
  };
  const openEdit = (a: CustomerAddress) => { setEditing({ ...a }); setAddrOpen(true); };

  const submitAddr = async () => {
    if (!editing) return;
    if (!editing.label) return toast.error('Add label (e.g., Home, Office))');
    if (!editing.district || !editing.thana) return toast.error('District & Thana required');
    try {
      await saveAddr.mutateAsync(editing);
      setAddrOpen(false);
      toast.success('Address saved');
    } catch (e: any) { toast.error(e?.message || 'Save Failed'); }
  };

  const detectLocation = () => {
    if (!editing) return;
    if (!navigator.geolocation) return toast.error('Location not supported');
    toast.loading('Getting location…', { id: 'geo' });
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const lat = p.coords.latitude, lng = p.coords.longitude;
        // Always save coords immediately so the address has a pin even if
        // reverse-geocoding fails.
        setEditing((f) => (f ? { ...f, latitude: lat, longitude: lng } : f));
        let filled = false;
        // Try Nominatim first
        try {
          const r = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
            { headers: { Accept: 'application/json' } },
          );
          if (r.ok) {
            const j = await r.json();
            const a = j.address || {};
            setEditing((f) => f ? ({
              ...f,
              house: f.house || a.house_number || '',
              road: f.road || a.road || '',
              area: f.area || a.suburb || a.neighbourhood || a.village || '',
              thana: f.thana || a.city_district || a.town || a.county || '',
              district: f.district || a.state_district || a.state || a.city || '',
              postcode: f.postcode || a.postcode || '',
            }) : f);
            filled = true;
          }
        } catch { /* try fallback */ }
        // Fallback: BigDataCloud (CORS-friendly, no key)
        if (!filled) {
          try {
            const r2 = await fetch(
              `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`,
            );
            if (r2.ok) {
              const j2 = await r2.json();
              setEditing((f) => f ? ({
                ...f,
                area: f.area || j2.locality || j2.city || '',
                thana: f.thana || j2.localityInfo?.administrative?.[3]?.name || j2.city || '',
                district: f.district || j2.principalSubdivision || '',
                postcode: f.postcode || j2.postcode || '',
              }) : f);
              filled = true;
            }
          } catch { /* ignore */ }
        }
        toast.dismiss('geo');
        if (filled) toast.success('Location set');
        else toast.success(`Location pin saved (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
      },
      (err) => {
        toast.dismiss('geo');
        const msg = err.code === 1
          ? 'Location permission denied — enable it in browser settings'
          : err.code === 2
            ? 'Location unavailable — check GPS/network'
            : err.code === 3
              ? 'Location request timed out'
              : 'Failed to get location';
        toast.error(msg);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };


  const logout = async () => {
    await supabase.auth.signOut();
    toast.success('Logout Complete');
    nav('/order');
  };

  // ---------- Profile basic info ----------
  const [pf, setPf] = useState({ name: '', phone: '' });
  useEffect(() => {
    if (profile) setPf({ name: profile.name || '', phone: profile.phone || '' });
  }, [profile]);
  const saveProfile = async () => {
    try {
      await updateProfile.mutateAsync({ name: pf.name || null, phone: pf.phone || null } as any);
      toast.success('Profile saved');
    } catch (e: any) { toast.error(e?.message || 'Save Failed'); }
  };

  if (loading) return <div className="p-6 text-center text-sm">Loading...</div>;

  // ===================== LOGGED-IN VIEW =====================
  if (user) {
    const avatarUrl = (profile as any)?.avatar_url as string | null;
    const initial = (profile?.name || user.email || '?').trim().charAt(0).toUpperCase();
    return (
      <div className="min-h-screen bg-muted/20 p-4">
        <div className="max-w-md mx-auto space-y-3">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={goBack}><ArrowLeft className="w-4 h-4" /></Button>
            <h1 className="text-lg font-bold flex-1">My Account</h1>
            <Button size="sm" variant="outline" onClick={logout}><LogOut className="w-3.5 h-3.5 mr-1" /> Logout</Button>
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Profile</CardTitle>
              <p className="text-[11px] text-muted-foreground">{fromAuthEmail(user.email)}</p>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <div className="w-16 h-16 rounded-full bg-primary/15 flex items-center justify-center overflow-hidden border-2 border-primary/30">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt="profile" className="w-full h-full object-cover" loading="lazy" decoding="async"/>
                    ) : (
                      <span className="text-xl font-bold text-primary">{initial}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="absolute -bottom-1 -right-1 bg-primary text-primary-foreground rounded-full p-1.5 shadow"
                    disabled={uploadingAvatar}
                    title="Change Photo"
                  >
                    <Camera className="w-3 h-3" />
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) uploadAvatar(f);
                      e.target.value = '';
                    }}
                  />
                </div>
                <div className="flex-1 text-xs text-muted-foreground">
                  {uploadingAvatar ? 'Uploading...' : 'Tap the camera icon to add/change profile photo (max 5MB)'}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div><Label className="text-xs">Name *</Label><Input value={pf.name} onChange={(e) => setPf({ ...pf, name: e.target.value })} /></div>
                <div><Label className="text-xs">Phone *</Label><Input inputMode="tel" value={pf.phone} onChange={(e) => setPf({ ...pf, phone: e.target.value })} /></div>
              </div>
              <Button onClick={saveProfile} disabled={updateProfile.isPending} className="w-full" size="sm">Save</Button>

              <div className="pt-2 border-t">
                <Button variant="outline" size="sm" className="w-full" onClick={openSecEdit}>
                  <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
                  Security question {profile?.security_question ? 'Change' : 'Set'}
                </Button>
                {profile?.security_question && (
                  <p className="text-[10px] text-muted-foreground mt-1 text-center">
                    Current: "{profile.security_question}"
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          

          <FeaturesShortcutsCard />

          <WishlistCard />

          <OrderHistoryCard />




          <Card>
            <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm">My Addresses ({addresses.length})</CardTitle>
              <Button size="sm" onClick={openNew}><Plus className="w-3.5 h-3.5 mr-1" /> New</Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {addresses.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-4">
                  No address added yet. Add one here to avoid re-entering it when ordering.
                </p>
              )}
              {addresses.map((a) => (
                <div key={a.id} className="border rounded-lg p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold flex items-center gap-1.5">
                      {a.is_default && <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />}
                      {a.label}
                    </p>
                    <div className="flex gap-1">
                      {!a.is_default && (
                        <Button size="icon" variant="ghost" className="h-7 w-7" title="Default" onClick={() => setDefault.mutate(a.id)}>
                          <StarOff className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(a)}><Pencil className="w-3.5 h-3.5" /></Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => { if (confirm('Delete??')) delAddr.mutate(a.id); }}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {[a.house, a.road, a.area, a.thana, a.district, a.postcode].filter(Boolean).join(', ')}
                  </p>
                  {a.phone && <p className="text-[11px] text-muted-foreground">📞 {a.phone}</p>}
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Address dialog */}
          <Dialog open={addrOpen} onOpenChange={setAddrOpen}>
            <DialogContent className="max-w-md">
              <DialogHeader><DialogTitle>{editing?.id ? 'Edit address' : 'New address'}</DialogTitle></DialogHeader>
              {editing && (
                <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label className="text-xs">Label *</Label><Input value={editing.label || ''} onChange={(e) => setEditing({ ...editing, label: e.target.value })} placeholder="Home / Office" /></div>
                    <div><Label className="text-xs">Phone</Label><Input value={editing.phone || ''} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} /></div>
                  </div>
                  <div><Label className="text-xs">Recipient Name</Label><Input value={editing.customer_name || ''} onChange={(e) => setEditing({ ...editing, customer_name: e.target.value })} /></div>
                  <Button variant="outline" size="sm" className="w-full" onClick={detectLocation}>
                    <MapPin className="w-3.5 h-3.5 mr-1.5" /> Set from location
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label className="text-xs">District *</Label><Input value={editing.district || ''} onChange={(e) => setEditing({ ...editing, district: e.target.value })} /></div>
                    <div><Label className="text-xs">Upazila *</Label><Input value={editing.thana || ''} onChange={(e) => setEditing({ ...editing, thana: e.target.value })} /></div>
                    <div><Label className="text-xs">Area</Label><Input value={editing.area || ''} onChange={(e) => setEditing({ ...editing, area: e.target.value })} /></div>
                    <div><Label className="text-xs">Home</Label><Input value={editing.house || ''} onChange={(e) => setEditing({ ...editing, house: e.target.value })} /></div>
                    <div><Label className="text-xs">Road</Label><Input value={editing.road || ''} onChange={(e) => setEditing({ ...editing, road: e.target.value })} /></div>
                    <div><Label className="text-xs">Postal Code</Label><Input value={editing.postcode || ''} onChange={(e) => setEditing({ ...editing, postcode: e.target.value })} /></div>
                    <div className="col-span-2"><Label className="text-xs">Sign</Label><Input value={editing.landmark || ''} onChange={(e) => setEditing({ ...editing, landmark: e.target.value })} /></div>
                  </div>
                  <label className="flex items-center gap-2 text-xs pt-1">
                    <input type="checkbox" className="h-4 w-4" checked={!!editing.is_default} onChange={(e) => setEditing({ ...editing, is_default: e.target.checked })} />
                    Set as default address
                  </label>
                </div>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setAddrOpen(false)}>Cancel</Button>
                <Button onClick={submitAddr} disabled={saveAddr.isPending}>Save</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Security question edit dialog */}
          <Dialog open={secEditOpen} onOpenChange={setSecEditOpen}>
            <DialogContent className="max-w-sm">
              <DialogHeader><DialogTitle>Security question</DialogTitle></DialogHeader>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Answer this to reset password.</p>
                <div>
                  <Label className="text-xs">Question</Label>
                  <Select value={editSecQ} onValueChange={setEditSecQ}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {SECURITY_QUESTIONS.map((q) => <SelectItem key={q} value={q}>{q}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Answer *</Label>
                  <Input value={editSecA} onChange={(e) => setEditSecA(e.target.value)} placeholder="Memorable answer" />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setSecEditOpen(false)}>Cancel</Button>
                <Button onClick={saveSecQuestion} disabled={updateProfile.isPending}>Save</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    );
  }

  // ===================== LOGGED-OUT VIEW =====================
  return (
    <div className="min-h-screen bg-muted/20 p-4">
      <div className="max-w-md mx-auto space-y-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={goBack}><ArrowLeft className="w-4 h-4" /></Button>
          <h1 className="text-lg font-bold">Account</h1>
        </div>

        <Card>
          <CardContent className="pt-4">
            <Tabs value={mode} onValueChange={(v) => resetAuthForm(v as Mode)}>
              <TabsList className="grid grid-cols-3 w-full">
                <TabsTrigger value="login">Login</TabsTrigger>
                <TabsTrigger value="signup">Sign Up</TabsTrigger>
                <TabsTrigger value="forgot">Forgot</TabsTrigger>
              </TabsList>

              {/* LOGIN */}
              <TabsContent value="login" className="space-y-2 pt-3">
                <div><Label className="text-xs">Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
                <div><Label className="text-xs">Password</Label><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
                <Button className="w-full" disabled={busy} onClick={handleLogin}>{busy ? 'Logging in...' : 'Login'}</Button>
                <button className="text-xs text-primary hover:underline w-full text-center pt-1" onClick={() => resetAuthForm('forgot')}>Forgot password?</button>
              </TabsContent>

              {/* SIGNUP — email only, no verification */}
              <TabsContent value="signup" className="space-y-2 pt-3">
                <p className="text-[11px] text-muted-foreground bg-primary/5 rounded p-2">
                  ✅ No email verification needed — Signing up logs you in automatically. Log in from any device with the same email to retrieve all your orders, reviews, and addresses.
                </p>
                <div><Label className="text-xs">Name *</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
                <div><Label className="text-xs">Email *</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
                <div><Label className="text-xs">Password * (6+ Chars)</Label><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
                <div><Label className="text-xs">Phone (Optional))</Label><Input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
                <details className="pt-1 border-t mt-2">
                  <summary className="text-xs text-primary cursor-pointer">Set security question (optional — Useful for forgotten passwords)</summary>
                  <div className="mt-2 space-y-2">
                    <Label className="text-xs">Question</Label>
                    <Select value={secQuestion} onValueChange={setSecQuestion}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {SECURITY_QUESTIONS.map((q) => <SelectItem key={q} value={q}>{q}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Label className="text-xs">Answer</Label>
                    <Input value={secAnswer} onChange={(e) => setSecAnswer(e.target.value)} placeholder="Memorable answer" />
                  </div>
                </details>
                <Button className="w-full" disabled={busy} onClick={handleSignup}>{busy ? 'Preparing...' : 'Create account'}</Button>
              </TabsContent>

              {/* FORGOT — security question, no email */}
              <TabsContent value="forgot" className="space-y-2 pt-3">
                {forgotStep === 'email' && (
                  <>
                    <p className="text-[11px] text-muted-foreground">Enter Email — We'll show your security question.</p>
                    <div><Label className="text-xs">Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
                    <Button className="w-full" disabled={busy} onClick={fetchForgotQuestion}>
                      <ShieldCheck className="w-4 h-4 mr-1.5" /> {busy ? 'Searching...' : 'Continue'}
                    </Button>
                  </>
                )}
                {forgotStep === 'answer' && (
                  <>
                    <div className="text-xs bg-primary/10 text-primary rounded p-2">
                      Security question: <b>{forgotQuestion}</b>
                    </div>
                    <div><Label className="text-xs">Answer *</Label><Input value={forgotAnswer} onChange={(e) => setForgotAnswer(e.target.value)} /></div>
                    <div><Label className="text-xs">New Password * (6+ Chars)</Label><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
                    <Button className="w-full" disabled={busy} onClick={submitForgotReset}>{busy ? 'Resetting...' : 'Password Reset'}</Button>
                    <button className="text-xs text-primary hover:underline w-full text-center" onClick={() => setForgotStep('email')}>← Change Email</button>
                  </>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function WishlistCard() {
  const { data: items = [] } = useWishlist();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Card>
        <CardContent className="p-3 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center">
            <Heart className="w-5 h-5 fill-red-500 text-red-500" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-bold">My Wishlist</p>
            <p className="text-[11px] text-muted-foreground">{items.length} favorite dishes</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>View</Button>
        </CardContent>
      </Card>
      <WishlistDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

function OrderHistoryCard() {
  const nav = useNavigate();
  const { data: orders = [], isLoading } = useMyOnlineOrders();

  const STATUS_LABEL: Record<string, string> = {
    pending: '⏳ Pending', confirmed: '✅ Confirm', preparing: '👨‍🍳 Preparing',
    ready: '📦 Prepared', picked_up: '🛵 Pickup', on_the_way: '🛵 On the way', delivered: '✅ Delivered', cancelled: '❌ Cancel',
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">My Orders ({orders.length})</CardTitle>
        <p className="text-[11px] text-muted-foreground">
          View all orders from all devices after logging in
        </p>
      </CardHeader>
      <CardContent className="space-y-2">
        {isLoading ? (
          <p className="text-xs text-muted-foreground text-center py-3">Loading...</p>
        ) : orders.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4">
            No orders yet. All your orders will be saved here after you place them.
          </p>
        ) : (
          orders.slice(0, 10).map((o: any) => {
            const reorderable = Array.isArray(o.items) && o.items.length > 0 && o.restaurant_id;
            const doReorder = (e: React.MouseEvent) => {
              e.stopPropagation();
              try {
                const items = (o.items || []).map((it: any) => ({
                  menu_item_id: it.menu_item_id,
                  name: it.name,
                  unit_price: Number(it.unit_price),
                  qty: Number(it.qty || it.quantity || 1),
                }));
                localStorage.setItem('online_cart', JSON.stringify({ restaurantId: o.restaurant_id, items }));
                nav('/order/checkout');
              } catch { /* ignore */ }
            };
            return (
              <div key={o.id} className="border rounded-lg p-2.5 hover:bg-muted/40 transition">
                <button onClick={() => nav(`/order/track/${o.order_code}`)} className="w-full text-left">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold truncate">{o.restaurants?.name || 'Restaurant'}</p>
                    <span className="text-[11px] font-semibold">৳{Number(o.total).toFixed(0)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <span className="text-[11px] text-muted-foreground">{o.order_code}</span>
                    <span className="text-[11px]">{STATUS_LABEL[o.status] || o.status}</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {new Date(o.created_at).toLocaleString('bn-BD')}
                  </p>
                </button>
                {reorderable && (
                  <Button size="sm" variant="outline" className="w-full mt-2 h-7 text-[11px]" onClick={doReorder}>
                    🔁 Order again
                  </Button>
                )}
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}


function FeaturesShortcutsCard() {
  const nav = useNavigate();
  const items = [
    { label: 'Member Offers', desc: 'Special offers for you', icon: Gift, path: '/order/member-offers', color: 'text-pink-600 bg-pink-50' },
    { label: 'Recommendations', desc: 'Your favorite restaurants', icon: Sparkles, path: '/order', color: 'text-purple-600 bg-purple-50' },
    { label: 'My Reviews', desc: 'All your reviews', icon: Star, path: '/order/my-reviews', color: 'text-yellow-600 bg-yellow-50' },
    { label: 'Invite Friends', desc: 'Invite friend and earn reward', icon: Heart, path: '/order/invite', color: 'text-rose-600 bg-rose-50' },
    { label: 'More Services', desc: 'All features in one place', icon: Plus, path: '/order/more', color: 'text-blue-600 bg-blue-50' },
  ];
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Features & Services</CardTitle>
      </CardHeader>
      <CardContent className="space-y-1.5">
        {items.map((it) => (
          <button
            key={it.path}
            onClick={() => nav(it.path)}
            className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-muted/60 transition text-left"
          >
            <div className={`w-9 h-9 rounded-full flex items-center justify-center ${it.color}`}>
              <it.icon className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">{it.label}</p>
              <p className="text-[11px] text-muted-foreground truncate">{it.desc}</p>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground" />
          </button>
        ))}
      </CardContent>
    </Card>
  );
}


