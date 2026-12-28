import { service, type Message } from './service';

const worker = service(reply=>self.postMessage(reply));
self.onmessage = ({data}:MessageEvent<Message>)=>worker.receive(data);
