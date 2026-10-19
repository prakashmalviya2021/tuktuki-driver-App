import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/components/language';
export const Route=createFileRoute('/_authenticated/admin/fares')({head:()=>({meta:[{title:'Fares & Commission | Tuktuki'},{name:'description',content:'Manage Tuktuki vehicle fares and commission.'},{property:'og:title',content:'Fares & Commission | Tuktuki'},{property:'og:description',content:'Manage Tuktuki vehicle fares and commission.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),component:FaresAdmin});
type Row={category:string;label:string;base_fare:number;per_km:number;commission_pct:number};
function FaresAdmin(){const {t}=useLanguage();const q=useQuery({queryKey:['admin-fares'],queryFn:async()=>{const {data,error}=await supabase.from('fare_settings').select('*').order('base_fare');if(error)throw error;return data as Row[];}});
 const [rows,setRows]=useState<Row[]>([]);useEffect(()=>{if(q.data)setRows(q.data);},[q.data]);const [msg,setMsg]=useState('');
 async function save(r:Row){setMsg('');const {error}=await supabase.from('fare_settings').update({base_fare:r.base_fare,per_km:r.per_km,commission_pct:r.commission_pct,updated_at:new Date().toISOString()}).eq('category',r.category);setMsg(error?error.message:t(`${r.label} saved.`,`${r.label} सेव हो गया।`));}
 const set=(i:number,k:keyof Row,v:string)=>setRows(rs=>rs.map((r,j)=>j===i?{...r,[k]:Number(v)}:r));
 return <section className="app-page"><h1>{t('Fares & commission','किराया और कमीशन')}</h1>{msg&&<p className="form-note">{msg}</p>}{rows.map((r,i)=><div key={r.category} className="panel"><strong>{r.label}</strong><div className="form-grid three"><label className="field"><span>{t('Base fare ₹','बेस किराया ₹')}</span><input type="number" min={0} value={r.base_fare} onChange={e=>set(i,'base_fare',e.target.value)}/></label><label className="field"><span>{t('Per km ₹','प्रति km ₹')}</span><input type="number" min={0} step="0.5" value={r.per_km} onChange={e=>set(i,'per_km',e.target.value)}/></label><label className="field"><span>{t('Commission %','कमीशन %')}</span><input type="number" min={0} max={100} value={r.commission_pct} onChange={e=>set(i,'commission_pct',e.target.value)}/></label></div><Button size="sm" onClick={()=>save(r)}>{t('Save','सेव करें')}</Button></div>)}</section>;}
