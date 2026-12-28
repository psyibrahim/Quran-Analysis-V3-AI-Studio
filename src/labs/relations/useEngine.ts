import { useEffect, useRef, useState } from 'react';
import type { PassageIndex } from '../passages/passageIndex';
import { service, type Message, type Reply } from './service';
import type { Request, Page, Batch } from './engine';

export function useEngine(index:PassageIndex, request?:Request, scan=false) {
  const [batches,setBatches]=useState<Batch[]>([]);
  const [reply,setReply]=useState<{page:Page;id:string}>();
  const [failed,setFailed]=useState(false);
  const [version,restart]=useState(0);
  const dispatch=useRef<(message:Message)=>void>(null);
  const id=JSON.stringify(request);
  const latest=useRef<Message>(null);
  useEffect(()=>{
    if (!index) return;
    let stopped=false, worker:Worker, local:ReturnType<typeof service>;
    setBatches([]);setReply(undefined);setFailed(false);
    const receive=(data:Reply)=>{
      if (stopped) return;
      if ('error' in data) setFailed(true);
      else if ('batch' in data) setBatches(prev=>[...prev,data.batch]);
      else setReply(data);
    };
    function fallback() {
      if (stopped || local) return;
      worker?.terminate();
      setBatches([]);
      local=service(receive);
      dispatch.current=local.receive;
      local.receive({index,scan});
      if (latest.current) local.receive(latest.current);
    }
    try {
      worker=new Worker(new URL('./relations.worker.ts',import.meta.url),{type:'module'});
      worker.onmessage=e=>receive(e.data);
      worker.onerror=worker.onmessageerror=fallback;
      dispatch.current=msg=>worker.postMessage(msg);
      dispatch.current({index,scan});
    } catch { fallback(); }
    return ()=>{stopped=true;worker?.terminate();local?.stop();dispatch.current=null;latest.current=null;};
  },[index,scan,version]);
  useEffect(()=>{
    latest.current=id ? {id,request:JSON.parse(id)} : null;
    if (index && latest.current) dispatch.current?.(latest.current);
  },[index,id,version,scan]);
  return {batches,page:reply && reply.id===id?reply.page:undefined,failed,retry:()=>restart(n=>n+1)};
}
