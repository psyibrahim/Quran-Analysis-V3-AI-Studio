import { createEngine, series, type Request, type Page, type Batch } from './engine';
import type { PassageIndex } from '../passages/passageIndex';
import type { CountTrials } from './bloodSurvey';

export type Message = {index:PassageIndex; scan:boolean} | {request:Request; id:string};
export type Reply = {batch:Batch} | {page:Page; id:string} | {error:true};

// Yield after each family so inspecting or editing a question takes priority
// over completing the exploratory sweep. Also works without Web Workers.
export function service(send:(reply:Reply)=>void, count?: CountTrials) {
  let engine:ReturnType<typeof createEngine>, step=0, timer:ReturnType<typeof setTimeout>;
  function advance() {
    try {
      send({batch:engine.batch(series[step++])});
      if (step<series.length) timer=setTimeout(advance,8);
    } catch { send({error:true}); }
  }
  function receive(message:Message) {
    try {
      if ('index' in message) {
        engine=createEngine(message.index,count);
        if (message.scan) timer=setTimeout(advance,0);
      } else send({page:engine.run(message.request),id:message.id});
    } catch { send({error:true}); }
  }
  return {receive,stop:()=>clearTimeout(timer)};
}
