'use client';
import { useT } from '@/lib/i18n';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiClient, isAxiosError } from '@eventmind/api';
import { useAuthStore } from '@eventmind/store';
import { Navbar } from '@/components/navbar/Navbar';
import { inputCls } from '@/components/FormControls';
export function AccountRecovery({mode}:{mode:'forgot-password'|'reset-password'|'verify-email'}) {
  const tr = useT();
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[token,setToken]=useState('');
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  useEffect(()=>{const value=new URLSearchParams(window.location.hash.slice(1)).get('token');if(value){queueMicrotask(()=>setToken(value));window.history.replaceState(null,'',window.location.pathname);}},[]);
  const title=mode==='forgot-password'?tr("Reset your password"):mode==='reset-password'?tr("Choose a new password"):tr("Verify your email");
  async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{const {data}=await apiClient.post(`/auth/${mode}`,mode==='forgot-password'?{email}:mode==='reset-password'?{token,password}:{token});setMessage(data.message);setToken('');if(mode==='reset-password')useAuthStore.getState().clearAuth();}catch(e){setError(isAxiosError(e)&&typeof e.response?.data?.detail==='string'?e.response.data.detail:tr("The request could not be completed. Please try again."));}finally{setBusy(false);}}
  return <div className="min-h-screen bg-[var(--brand-bg)] text-[var(--brand-text)]"><Navbar/><main className="max-w-lg mx-auto px-5 py-8 lg:py-12"><h1 className="text-heading font-bold mb-6">{tr(title)}</h1>{message?<p role="status">{tr(message)}</p>:<form onSubmit={submit} className="space-y-5">{mode==='forgot-password'?<label className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-3"><span>{tr("Account email")}</span><input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} className={`${inputCls(false)} w-full`}/></label>:<>{!token&&<p role="alert">{tr("Open the secure link from your email. Links expire after 30 minutes and work once.")}</p>}{mode==='reset-password'&&<label className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-3"><span>{tr("New password")}</span><input type="password" autoComplete="new-password" minLength={10} maxLength={72} required value={password} onChange={e=>setPassword(e.target.value)} className={`${inputCls(false)} w-full`}/></label>}</>}{/* "Return to sign in" left, the main action right, centred together (Gautham, 2026-12-01). */}<div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4"><Link href="/auth" className="nf-hit underline">{tr("Return to sign in")}</Link><button disabled={busy||(mode!=='forgot-password'&&!token)} className="nf-btn px-6 py-3 rounded-lg font-bold bg-[var(--brand-green)] text-[var(--brand-on-green)] disabled:opacity-50">{busy?tr("Please wait…"):mode==='forgot-password'?tr("Send recovery email"):mode==='reset-password'?tr("Update password"):tr("Verify email")}</button></div>{error&&<p role="alert">{tr(error)}</p>}</form>}{message&&<Link href="/auth" className="block mt-8 underline">{tr("Return to sign in")}</Link>}</main></div>;
}
