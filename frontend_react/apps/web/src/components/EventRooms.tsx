'use client';
import { useT } from '@/lib/i18n';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@eventmind/store';
import { collaboration, currentUserId } from '@/lib/operations';
import { Navbar } from '@/components/navbar/Navbar';
import { GUTTERS } from '@/lib/layout';
import { inputCls } from '@/components/FormControls';

export function EventRooms({roomId}: {roomId?: string}) {
  return <PrivateConversation key={roomId ?? "inbox"} roomId={roomId} />;
}

function PrivateConversation({roomId}: {roomId?: string}) {
  const tr = useT();
  const router = useRouter();
  const ready = useAuthStore(s=>s._hasHydrated);
  const authenticated = useAuthStore(s=>s.isAuthenticated);
  const client = useQueryClient();
  const [text, setText] = useState('');
  const request = useRef({id: '', text: ''});
  const listRef = useRef<HTMLDivElement>(null);
  // True while the reader is at (or near) the bottom: new messages then scroll into view. Scrolled up
  // to read history, they do not yank the list away.
  const stick = useRef(true);
  const heightBeforeOlder = useRef(0);
  const userId = currentUserId();
  useEffect(()=>{if (ready && !authenticated) router.replace(`/auth?next=${encodeURIComponent(roomId ? `/chat/${roomId}` : '/chat')}`);},[ready, authenticated, router, roomId]);
  const rooms = useQuery({queryKey:['event-rooms',userId],queryFn:()=>collaboration.rooms().then(r=>r.data),enabled:ready&&authenticated,refetchInterval:15000});
  const messages = useInfiniteQuery({queryKey:['event-messages',roomId,userId],initialPageParam:undefined as string|undefined,queryFn:({pageParam})=>collaboration.messages(roomId!,pageParam).then(r=>r.data),getNextPageParam:last=>last.length===50?last[0].created_at:undefined,enabled:ready&&authenticated&&!!roomId,refetchInterval:2000});
  const history=messages.data?.pages.slice().reverse().flat();
  const latest = messages.data?.pages[0]?.at(-1)?.id;
  const newest = history?.at(-1);
  // Opening another room starts at its newest message.
  useEffect(()=>{stick.current=true;},[roomId]);
  useEffect(()=>{const el=listRef.current;if(el&&stick.current)el.scrollTop=el.scrollHeight;},[latest,roomId]);
  // "Load older messages" adds rows ABOVE the view: keep the reader on the message they were reading.
  const pageCount = messages.data?.pages.length;
  useEffect(()=>{const el=listRef.current;if(el&&heightBeforeOlder.current){el.scrollTop+=el.scrollHeight-heightBeforeOlder.current;heightBeforeOlder.current=0;}},[pageCount]);
  useEffect(()=>{if(roomId && latest) void collaboration.readRoom(roomId,latest).then(()=>client.invalidateQueries({queryKey:['event-rooms',userId]})).catch(()=>{});},[roomId,latest,client,userId]);
  const post = useMutation({mutationFn:()=> {
    if(request.current.text!==text || !request.current.id) request.current={id:crypto.randomUUID(),text};
    return collaboration.post(roomId!,text,request.current.id);
  },onSuccess:()=>{stick.current=true;setText('');request.current={id:'',text:''};void client.invalidateQueries({queryKey:['event-messages',roomId,userId]});}});
  // Never a blank page: the navbar and heading stay while the saved sign-in loads, or while a signed-out
  // visitor is redirected to /auth.
  if(!ready||!authenticated) return <div className="min-h-screen bg-[var(--brand-bg)] text-[var(--brand-text)]"><Navbar/><main className={`py-5 lg:py-8 ${GUTTERS}`}>
    <h1 className="text-heading font-bold mb-6">{tr("Private messages")}</h1>
    <p>{!ready?tr("Loading…"):tr("Redirecting to sign in…")}</p>
  </main></div>;
  const room = rooms.data?.find(r=>r.id===roomId);
  return <div className="min-h-screen bg-[var(--brand-bg)] text-[var(--brand-text)]"><Navbar/><main className={`py-5 lg:py-8 ${GUTTERS}`}>
    <h1 className="text-heading font-bold mb-6">{tr("Private messages")}</h1>
    <div className="grid grid-cols-1 md:max-lg:grid-cols-[220px_1fr] lg:grid-cols-[280px_1fr] gap-4 lg:gap-6">
      <nav aria-label={tr("Private conversations")} className="border border-[var(--brand-border)] rounded-lg p-4 space-y-3">
        {rooms.isPending?<p>{tr("Loading conversations…")}</p>:rooms.isError?<p role="alert">{tr("Conversations could not be loaded.")}</p>:rooms.data?.length?rooms.data.map(r=><Link key={r.id} href={`/chat/${r.id}`} className={`block p-3 rounded-lg hover:bg-[var(--brand-green)] hover:text-[var(--brand-on-green)] ${r.id===roomId?'font-bold':''}`}><span className="block font-semibold break-words">{r.participant_name}</span><span className="block text-sm break-words">{r.name}</span>{r.unread_count>0&&<span className="ml-2">{tr("({unread_count} unread)", { unread_count: r.unread_count })}</span>}</Link>):<p>{tr("No private conversations yet. Open an event to message its organiser, or choose an attendee from your attendee list.")}</p>}
      </nav>
      <section className="border border-[var(--brand-border)] rounded-lg p-4 lg:p-6 min-w-0">
        {!roomId?<p>{tr("Choose a private conversation.")}</p>:<>
          <h2 className="text-subhead font-bold">{room?.participant_name ?? tr("Private conversation")}</h2>
          {room && <Link href={`/event/${room.event_id}`} className="block underline my-2 break-words">{room.name}</Link>}
          <p className="my-3">{tr("Only you and this person can read this conversation. Other attendees cannot see your messages.")}</p>
          {messages.isPending?<p>{tr("Loading messages…")}</p>:messages.isError?<p role="alert">{tr("This conversation is unavailable. Sign in with the account that belongs to it.")}</p>:<>
            {/* Only the NEWEST message is announced, so older ones added at the top are not read out. */}
            <p className="sr-only" role="status" aria-live="polite">{newest?tr("Latest message from {name}: {n}", { name: newest.name, n: newest.content.slice(0,200) }):''}</p>
            <div ref={listRef} role="region" tabIndex={0} aria-label={tr("Messages")} onScroll={e=>{const el=e.currentTarget;stick.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;}} className="space-y-4 max-h-[55dvh] overflow-y-auto py-4">
              {messages.hasNextPage&&<button className="nf-hit underline p-3" disabled={messages.isFetchingNextPage} onClick={()=>{heightBeforeOlder.current=listRef.current?.scrollHeight??0;void messages.fetchNextPage();}}>{messages.isFetchingNextPage?tr("Loading…"):tr("Load older messages")}</button>}
              {!history?.length&&<p>{tr("No messages yet. Start the conversation.")}</p>}
              {history?.map(message=><article key={message.id} className="rounded-lg border border-[var(--brand-border)] p-4 break-words">
                <p className="font-bold">{message.name}{message.is_organizer?tr(" · Organiser"):''}</p>
                <time className="text-meta" dateTime={message.created_at}>{new Date(message.created_at.endsWith('Z')?message.created_at:message.created_at+'Z').toLocaleString()}</time>
                <p className="mt-2 whitespace-pre-wrap text-body">{message.content}</p>
              </article>)}
            </div>
            <form onSubmit={e=>{e.preventDefault();if(text.trim())post.mutate();}} className="space-y-3">
              <label className="block font-semibold">{tr("Your message")}<textarea className={`${inputCls(false)} block w-full mt-2`} value={text} onChange={e=>setText(e.target.value)} maxLength={4000} required rows={3}/></label>
              <button disabled={post.isPending||!text.trim()} className="nf-btn px-6 py-3 rounded-lg font-bold bg-[var(--brand-green)] text-[var(--brand-on-green)] transition-colors enabled:hover:bg-[var(--brand-green-hover)] disabled:opacity-60 disabled:cursor-not-allowed">{post.isPending?tr("Sending…"):tr("Send message")}</button>
              {post.isError&&<p role="alert">{tr("The message could not be sent. Retry to send the same message safely.")}</p>}
            </form>
          </>}
        </>}
      </section>
    </div>
  </main></div>;
}
