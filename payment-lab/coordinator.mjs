// Independently written portfolio lab. No production or provider-specific payloads.
import {createHmac,timingSafeEqual,randomUUID} from 'node:crypto';
export class PaymentLab {
  #orders=new Map(); #intents=new Map(); #locks=new Map(); #grants=new Set();
  constructor(provider){this.provider=provider;}
  createIntent({owner,purchase,amountMinor,currency}){
    if(!owner||!purchase||!Number.isSafeInteger(amountMinor)||amountMinor<=0||!/^[A-Z]{3}$/.test(currency))throw Error('Invalid intent');
    const key=JSON.stringify([owner,purchase]);const existing=this.#intents.get(key);if(existing){const order=this.#orders.get(existing);if(order.amountMinor!==amountMinor||order.currency!==currency)throw Error('Conflicting intent');return structuredClone(order);}
    const order={id:randomUUID(),owner,purchase,amountMinor,currency,state:'ready',initializationAttempted:false,grantCount:0};this.#orders.set(order.id,order);this.#intents.set(key,order.id);return structuredClone(order);
  }
  async #serial(id,operation){const before=this.#locks.get(id)||Promise.resolve();const next=before.catch(()=>{}).then(operation);this.#locks.set(id,next);try{return await next;}finally{if(this.#locks.get(id)===next)this.#locks.delete(id);}}
  #owned(owner,id){const order=this.#orders.get(id);if(!order||order.owner!==owner)throw Error('Order unavailable');return order;}
  async start(owner,id){return this.#serial(id,async()=>{const order=this.#owned(owner,id);if(order.initializationAttempted)return structuredClone(order);order.initializationAttempted=true;order.state='awaiting';try{await this.provider.initialize(structuredClone(order));}catch{order.state='uncertain';}return structuredClone(order);});}
  async reconcile(owner,id){return this.#serial(id,async()=>{const order=this.#owned(owner,id);if(order.state==='active')return structuredClone(order);let receipt;try{receipt=await this.provider.verify(id);}catch{return {...structuredClone(order),verification:'temporarily-unavailable'};}
    if(receipt.status==='pending')return {...structuredClone(order),verification:'pending'};
    if(receipt.status!=='settled'||receipt.reference!==id||receipt.amountMinor!==order.amountMinor||receipt.currency!==order.currency){order.state='review';return structuredClone(order);}
    if(!this.#grants.has(id)){this.#grants.add(id);order.grantCount++;}order.state='active';return structuredClone(order);
  });}
  // An authenticated signal requests verification; its contents never grant access.
  async signal(owner,id,payload,signature,key){
    const expected=createHmac('sha256',key).update(JSON.stringify(payload)).digest();
    if(typeof signature!=='string'||!/^[a-f0-9]{64}$/i.test(signature)||!timingSafeEqual(expected,Buffer.from(signature,'hex')))throw Error('Signal rejected');
    return this.reconcile(owner,id);
  }
}
export class FakeProvider {
  calls=0; receipts=new Map(); timeoutAfterInitialization=false;
  async initialize(order){this.calls++;this.receipts.set(order.id,{status:'pending',reference:order.id,amountMinor:order.amountMinor,currency:order.currency});if(this.timeoutAfterInitialization)throw Error('Simulated response loss');}
  async verify(id){return structuredClone(this.receipts.get(id)||{status:'pending'});}
  settle(id,patch={}){this.receipts.set(id,{...this.receipts.get(id),status:'settled',...patch});}
}
