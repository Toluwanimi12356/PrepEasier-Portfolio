import{PaymentLab,FakeProvider}from'./coordinator.mjs';
const provider=new FakeProvider(),lab=new PaymentLab(provider);provider.timeoutAfterInitialization=true;
const order=lab.createIntent({owner:'fictional-learner',purchase:'demonstration-pass',amountMinor:12300,currency:'NGN'});
const uncertain=await lab.start(order.owner,order.id);provider.settle(order.id);const recovered=await lab.reconcile(order.owner,order.id);
console.log(JSON.stringify({scenario:'Fictional response-loss recovery',before:uncertain.state,after:recovered.state,initializations:provider.calls,accessGrants:recovered.grantCount},null,2));
