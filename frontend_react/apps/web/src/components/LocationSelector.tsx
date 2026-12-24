'use client';
import { useT } from '@/lib/i18n';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@eventmind/api';
import { CITIES, type City } from '@eventmind/store';
import { inputCls } from '@/components/FormControls';
import { OUTLINE_BUTTON } from '@/lib/controls';

export function LocationSelector({value,onChange}:{value:City;onChange:(city:City)=>void}) {
  const tr = useT();
  const [query,setQuery]=useState('');
  const [search,setSearch]=useState('');
  const [message,setMessage]=useState('');
  const places=useQuery({queryKey:['places',search],queryFn:()=>apiClient.get<{items:City[]}>('/event/locations',{params:{q:search}}).then(r=>r.data.items),enabled:search.length>=2,staleTime:86400000});
  const fallback=CITIES.filter(c=>!search||c.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  const results=places.data?.length?places.data:fallback;
  return <div className="space-y-3 min-w-0">
    <p className="font-semibold break-words">{tr(value.name)}{value.country?` · ${value.country}`:''}</p>
    <div className="flex gap-2"><label className="flex-1 min-w-0"><span className="sr-only">{tr("Town or city")}</span><input className={`${inputCls(false)} w-full`} value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();setSearch(query.trim());}}} placeholder={tr("Search town or city")} maxLength={100}/></label><button type="button" className={`nf-btn-sm px-3 py-2 rounded-lg ${OUTLINE_BUTTON}`} onClick={()=>setSearch(query.trim())}>{tr("Find")}</button></div>
    <button type="button" className={`nf-btn-sm w-full px-3 py-2 rounded-lg ${OUTLINE_BUTTON}`} onClick={()=>{
      if(!navigator.geolocation){setMessage(tr("Location is unavailable. Choose a town instead."));return;}
      setMessage(tr("Requesting your location…"));navigator.geolocation.getCurrentPosition(position=>{onChange({name:'Current location',country:'',lat:Number(position.coords.latitude.toFixed(3)),lng:Number(position.coords.longitude.toFixed(3)),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone});setMessage(tr("Location selected. It is used to search nearby events."));},()=>setMessage(tr("Location permission was declined or unavailable. You can choose a town instead.")),{enableHighAccuracy:false,timeout:10000,maximumAge:300000});
    }}>{tr("Use my location")}</button>
    {message&&<p role="status" className="text-meta">{tr(message)}</p>}
    {places.isFetching?<p>{tr("Finding places…")}</p>:<ul className="max-h-48 overflow-y-auto">{results.slice(0,20).map(city=><li key={`${city.name}-${city.country}-${city.lat}`}><button type="button" className="block w-full min-w-0 [@media(pointer:coarse)]:min-h-11 break-words text-left p-2 rounded-lg hover:bg-[var(--brand-green)] hover:text-[var(--brand-on-green)]" onClick={()=>onChange(city)}>{tr(city.name)}{city.country?` · ${city.country}`:''}</button></li>)}</ul>}
    {!!search&&!places.isFetching&&!results.length&&<p>{tr("No matching town found. Try a different spelling or a nearby city.")}</p>}
    <p className="text-meta">{tr("Location data provided by")} <a href="https://www.geonames.org/" target="_blank" rel="noreferrer" className="underline underline-offset-2">{tr("GeoNames")}</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="whitespace-nowrap underline underline-offset-2">{tr("CC BY 4.0")}</a>).</p>
  </div>;
}
