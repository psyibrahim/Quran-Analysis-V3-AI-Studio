/// <reference types="vite/client" />
import init from './survey.wasm?init';
import { bloodCounter, type CountTrials } from './bloodSurvey';
import { service, type Message } from './service';

let count: CountTrials | undefined;
const worker = service(reply=>self.postMessage(reply), (rows,trials)=>count?.(rows,trials));
self.onmessage = ({data}:MessageEvent<Message>)=>{
  if ('index' in data && data.scan) {
    // Other families run first. Never block a request waiting for Wasm.
    init().then(instance => { count = bloodCounter(instance); })
      .catch(() => { count = undefined; });
  }
  worker.receive(data);
};
