'use client';
import { useT } from '@/lib/i18n';
import { useAuthStore } from '@eventmind/store';
import Link from 'next/link';
import { Navbar } from '@/components/navbar/Navbar';
import { NotificationList } from '@/components/NotificationBell';
import { GUTTERS } from '@/lib/layout';
export default function NotificationsPage(){
  const tr = useT();const ready=useAuthStore(s=>s._hasHydrated);const auth=useAuthStore(s=>s.isAuthenticated);return <><Navbar/><main className={`py-6 lg:py-10 ${GUTTERS}`}>{!ready?<p>{tr("Loading…")}</p>:auth?<NotificationList/>:<p><Link href="/auth">{tr("Sign in to view notifications")}</Link></p>}</main></>;}
