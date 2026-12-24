'use client';

import { useT } from '@/lib/i18n';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@eventmind/api';
import { currentUserId, loadProfile, privateImage, uploadImage } from '@/lib/operations';
import { fileToAvatarDataUrl } from '@/lib/image-upload';
import { inputCls } from '@/components/FormControls';
import { OUTLINE_BUTTON } from '@/lib/controls';
import { SocialSignIn } from '@/components/SocialSignIn';

export function ParticipantProfile() {
  const tr = useT();
  const client = useQueryClient();
  const [message, setMessage] = useState('');
  const userId = currentUserId();
  const profile = useQuery({ queryKey: ['participant-profile', userId], queryFn: loadProfile });
  const avatar = useQuery({ queryKey: ['participant-avatar', profile.data?.avatar_url], queryFn: () => privateImage(profile.data!.avatar_url!), enabled: !!profile.data?.avatar_url?.startsWith('/api/') });
  const save = useMutation({
    mutationFn: (values: {full_name?: string; bio?: string; interests?: string[]; avatar_url?: string}) => apiClient.patch(`/user/${userId}`, values),
    onSuccess: () => { void client.invalidateQueries({queryKey: ['participant-profile', userId]}); setMessage(tr("Profile saved.")); },
    onError: () => setMessage(tr("Your profile could not be saved. Please try again.")),
  });
  if (profile.isPending) return <p>{tr("Loading profile…")}</p>;
  if (!profile.data) return <p role="alert">{tr("Your profile could not be loaded. Please sign in again.")}</p>;
  const data = profile.data;
  return <section className="max-w-2xl sm:mx-auto space-y-6">
    <h2 className="text-heading font-bold">{tr("Your profile")}</h2>
    <p className="text-body">{tr("Save your name and interests for more relevant event suggestions. Your profile picture is private to your account.")}</p>
    {avatar.data && <img src={avatar.data} alt={tr("Your profile picture")} className="w-28 h-28 rounded-full object-cover" /> /* eslint-disable-line @next/next/no-img-element -- authenticated image loaded as a data URL */}
    <label className="block text-small font-semibold">{tr("Profile picture")}
      <input type="file" accept="image/png,image/jpeg,image/webp" disabled={save.isPending} className="block mt-2 max-w-full" onChange={async (event) => {
        const file = event.target.files?.[0]; if (!file) return;
        setMessage(tr("Uploading picture…"));
        try { const image = await fileToAvatarDataUrl(file); if (!image.ok) {setMessage(image.message); return;} const url = await uploadImage(image.dataUrl, 'avatar'); save.mutate({avatar_url: url}); }
        catch { setMessage(tr("The picture could not be uploaded. Try a smaller PNG or JPEG.")); }
      }} />
    </label>
    <form key={data.updated_at} className="space-y-5" onSubmit={(event) => {
      event.preventDefault(); const form = new FormData(event.currentTarget);
      save.mutate({ full_name: String(form.get('name')).trim(), bio: String(form.get('bio')).trim(), interests: String(form.get('interests')).split(',').map(s=>s.trim()).filter(Boolean).slice(0,30) });
    }}>
      <label className="block text-small font-semibold">{tr("Full name")}<input name="name" defaultValue={data.full_name} required maxLength={200} className={`${inputCls(false)} mt-2 w-full`} /></label>
      <label className="block text-small font-semibold">{tr("About you")}<textarea name="bio" defaultValue={data.bio ?? ''} maxLength={4000} rows={3} className={`${inputCls(false)} mt-2 w-full`} /></label>
      <label className="block text-small font-semibold">{tr("Interests")}<input name="interests" defaultValue={data.interests.join(', ')} maxLength={1000} placeholder={tr("Music, technology, family activities")} className={`${inputCls(false)} mt-2 w-full`} /></label>
      <p>{tr("Separate interests with commas.")}</p>
      <button type="submit" disabled={save.isPending} className="nf-btn px-6 py-3 rounded-lg bg-[var(--brand-green)] text-[var(--brand-on-green)] font-bold">{save.isPending ? tr("Saving…") : tr("Save profile")}</button>
    </form>
    <button className={`nf-btn-sm px-5 py-3 rounded-lg ${OUTLINE_BUTTON}`} onClick={async () => { try { await apiClient.post('/auth/request-verification'); setMessage(tr("Verification email requested.")); } catch {setMessage(tr("Email verification is not available yet."));} }}>{tr("Verify email address")}</button>
    {message && <p role="status">{tr(message)}</p>}
    <section className="space-y-4 border-t border-[var(--brand-border)] pt-6">
      <h3 className="text-title font-bold leading-snug">{tr("Connected sign-in accounts")}</h3>
      <p className="text-meta">{tr("Connect a provider here to sign in to this same NewFind account. Your events and tickets stay together.")}</p>
      <SocialSignIn mode="link" />
    </section>
  </section>;
}
