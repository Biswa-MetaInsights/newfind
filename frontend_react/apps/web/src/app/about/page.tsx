import Link from 'next/link';
import { Navbar } from '@/components/navbar/Navbar';
import { Footer } from '@/components/Footer';
import { GUTTERS } from '@/lib/layout';
export const metadata = { title: 'About NewFind', description: 'NewFind helps you discover online and in-person events across Europe and gives organisers a free place to publish and manage events.', alternates: { canonical: '/about' } };
export default function Page() { return <div className="min-h-screen bg-[var(--brand-bg)] text-[var(--brand-text)]"><Navbar/><main className={`py-8 lg:py-12 min-h-[60dvh] ${GUTTERS}`}><h1 className="text-heading font-extrabold mb-6">About NewFind</h1><p className="max-w-3xl text-body leading-relaxed">NewFind helps you discover online and in-person events and gives organisers a place to publish and manage their events. Developed and powered by MetaInsights BV.</p><div className="flex flex-wrap gap-4 lg:gap-6 mt-5 lg:mt-8"><Link className="underline" href="/explore">Explore events</Link><Link className="underline" href="/dashboard">My dashboard</Link><Link className="underline" href="/forgot-password">Reset your password</Link></div></main><Footer/></div>; }
