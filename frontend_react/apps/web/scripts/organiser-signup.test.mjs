import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const src = new URL('../src/', import.meta.url);
function compile(path, deps = {}, globals = {}) {
  const output = ts.transpileModule(fs.readFileSync(new URL(path, src), 'utf8'), {compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX }}).outputText;
  const exports = {};
  vm.runInNewContext(output, { exports, require: name => {if (!(name in deps)) throw new Error(`Unexpected dependency ${name}`);return deps[name];}, Date, console: { error() {} }, URL, ...globals });
  return exports;
}
const intent = compile('lib/organiser-signin.ts');
function storage() {const map = new Map();return { getItem: k => map.get(k) ?? null, setItem: (k,v) => map.set(k,v), removeItem: k => map.delete(k) };}
test('Google organiser intent matches exact OAuth state and is consumed once', () => {
  const s = storage(); intent.rememberOrganiserSignIn('organiser-state',s);
  assert.equal(intent.consumeSignInDestination('other-state',false,()=>s),'/dashboard');
  assert.equal(intent.consumeSignInDestination('organiser-state',false,()=>s),'/organizer/onboarding');
  assert.equal(intent.consumeSignInDestination('organiser-state',false,()=>s),'/dashboard');
});
test('Google account linking returns to profile even with organiser intent', () => {
  const s=storage();intent.rememberOrganiserSignIn('state',s);assert.equal(intent.consumeSignInDestination('state',true,()=>s),'/dashboard?tab=profile');
});
test('missing OAuth state cannot store organiser intent',()=>assert.throws(()=>intent.rememberOrganiserSignIn('',storage())));
test('expired, future or tampered storage cannot choose a redirect',()=>{
  for(const value of [String(Date.now()-16*60*1000),String(Date.now()+60*1000),'https://attacker.example','NaN','']) {
    const s=storage();s.setItem('newfind-organiser-signin:state',value);assert.equal(intent.consumeSignInDestination('state',false,()=>s),'/dashboard');
  }
});
test('blocked storage cannot turn successful authentication into failure',()=>{
  assert.equal(intent.consumeSignInDestination('state',false,()=>{throw Error('blocked')}),'/dashboard');
  assert.equal(intent.consumeSignInDestination('state',true,()=>{throw Error('blocked')}),'/dashboard?tab=profile');
});
// Exercise the shipping React handlers with controlled hooks and auth API calls.
// This verifies failure paths and routing without creating production accounts.
const jsx=(type,props)=>({type,props:props??{}});
function fixture(organiser, { authenticated=false, hydrated=true, fail='' }={}) {
  const state=[];let cursor=0;let effects=[];const calls=[];const routes=[];
  const store={setAuth:(...args)=>calls.push(['setAuth',...args]),isAuthenticated:authenticated,_hasHydrated:hydrated,sessionExpired:false};
  const api={register:async(...args)=>{calls.push(['register',...args]);if(fail==='register')throw {axios:true,response:{status:409,data:{detail:'Account already exists'}}};},login:async(...args)=>{calls.push(['login',...args]);if(fail==='login')throw {axios:true,response:{status:401,data:{}}};return {data:{access_token:'test-token'}};}};
  const component=compile('components/AuthForm.tsx',{
    'react/jsx-runtime':{jsx,jsxs:jsx},react:{useState:initial=>{const i=cursor++;if(!(i in state))state[i]=initial;return [state[i],v=>{state[i]=v;}];},useEffect:fn=>effects.push(fn)},
    'next/link':{default:'a'},'next/navigation':{useRouter:()=>({push:p=>routes.push(p),replace:p=>routes.push(p)})},
    '@/components/LanguageSelect':{LanguageSelect:'language'},'@/lib/i18n':{useT:()=>s=>s},
    '@eventmind/api':{authApi:api,isAxiosError:e=>e?.axios===true},'@eventmind/store':{useAuthStore:selector=>selector(store)},
    '@/lib/organiser-signin':intent,'@/components/brand':{BrandLogo:'logo'},'@/components/SocialSignIn':{SocialSignIn:'social'},
  },{window:{location:{search:''}},URLSearchParams}).AuthForm;
  function render(){cursor=0;effects=[];return component({organiser});}
  function all(node,predicate){if(!node||typeof node!=='object')return [];if(Array.isArray(node))return node.flatMap(n=>all(n,predicate));return [...(predicate(node)?[node]:[]),...all(node.props?.children,predicate)];}
  const find=(tree,predicate)=>{const found=all(tree,predicate);assert.ok(found.length,'Missing element');return found[0];};
  function fill(tree){for(const [id,value] of [['auth-name','QA Organiser'],['auth-email','qa@example.org'],['auth-password','test-password-123']]){const n=all(tree,n=>n.type==='input'&&n.props.id===id)[0];n?.props.onChange({target:{value}});}}
  return {render,find,all,fill,calls,routes,effects:()=>effects};
}
for(const organiser of [false,true])test(`${organiser?'organiser':'attendee'} default form, email authentication and destination`,async()=>{
 const f=fixture(organiser);let tree=f.render();assert.equal(f.all(tree,n=>n.type==='input'&&n.props.id==='auth-name').length,organiser?1:0);
 assert.equal(f.find(tree,n=>n.type==='social').props.organiser,organiser);
 f.fill(tree);tree=f.render();await f.find(tree,n=>n.type==='form').props.onSubmit({preventDefault(){}});
 assert.deepEqual(f.calls.filter(x=>['register','login'].includes(x[0])).map(x=>x[0]),organiser?['register','login']:['login']);
 assert.deepEqual(f.routes,[organiser?'/organizer/onboarding':'/']);assert.equal(f.calls.filter(x=>x[0]==='setAuth').length,1);
});
test('existing organiser can switch to email sign-in and keeps the organiser destination',async()=>{
 const f=fixture(true);let tree=f.render();f.find(tree,n=>n.type==='button'&&n.props.children==='Already have an account? Sign In').props.onClick();tree=f.render();f.fill(tree);tree=f.render();await f.find(tree,n=>n.type==='form').props.onSubmit({preventDefault(){}});
 assert.deepEqual(f.calls.filter(x=>['register','login'].includes(x[0])).map(x=>x[0]),['login']);assert.deepEqual(f.routes,['/organizer/onboarding']);
});
test('attendee registration keeps the ordinary destination',async()=>{
 const f=fixture(false);let tree=f.render();f.find(tree,n=>n.type==='button'&&n.props.children==="Don't have an account? Sign Up").props.onClick();tree=f.render();f.fill(tree);tree=f.render();await f.find(tree,n=>n.type==='form').props.onSubmit({preventDefault(){}});assert.deepEqual(f.routes,['/']);
});
for(const fail of ['register','login'])test(`organiser ${fail} failure shows an error without session or redirect`,async()=>{
 const f=fixture(true,{fail});let tree=f.render();f.fill(tree);tree=f.render();await f.find(tree,n=>n.type==='form').props.onSubmit({preventDefault(){}});tree=f.render();
 assert.equal(f.calls.filter(x=>x[0]==='setAuth').length,0);assert.deepEqual(f.routes,[]);assert.ok(f.find(tree,n=>n.props.role==='alert'));assert.equal(f.find(tree,n=>n.type==='button'&&n.props.type==='submit').props.disabled,false);
});
test('signed-in users go straight to company setup only after session hydration',()=>{
 for(const hydrated of [false,true]){const f=fixture(true,{authenticated:true,hydrated});f.render();f.effects().forEach(fn=>fn());assert.deepEqual(f.routes,hydrated?['/organizer/onboarding']:[]);}
});
test('both forms offer a distinct link to the other signup path',()=>{
 for(const organiser of [false,true]){const f=fixture(organiser);const tree=f.render();assert.ok(f.find(tree,n=>n.props.href===(organiser?'/auth':'/auth/organizer')&&n.props.children===(organiser?'Join as an attendee':'Become an organiser')));}
});
function socialFixture({organiser=true, mode='signin', target='https://accounts.google.com/o/oauth2/auth?state=secure-state', blocked=false}={}) {
 const s=storage();const navigations=[];const errors=[];
 const component=compile('components/SocialSignIn.tsx',{
  'react/jsx-runtime':{jsx,jsxs:jsx},react:{useState:initial=>[initial,value=>errors.push(value)],useEffect:()=>{},useRef:()=>({current:null})},
  '@/lib/i18n':{useT:()=>s=>s},'@tanstack/react-query':{useQuery:()=>({data:mode==='link'?{includes:()=>false}:{google:true,facebook:false},isPending:false,isError:false})},
  '@eventmind/api':{apiClient:{post:async()=>({data:{authorization_url:target}})},isAxiosError:()=>false},'@/lib/organiser-signin':intent,
 },{window:{get sessionStorage(){if(blocked)throw Error('blocked');return s;},location:{search:'',assign:url=>navigations.push(url)}},URLSearchParams}).SocialSignIn;
 function find(node){if(!node||typeof node!=='object')return null;if(Array.isArray(node))return node.map(find).find(Boolean);if(node.type==='button'&&node.props.onClick)return node;return find(node.props?.children);}
 return {start:()=>find(component({organiser,mode})).props.onClick(),s,navigations,errors};
}
test('shipping Google start saves state-bound organiser intent before leaving the website',async()=>{
 const f=socialFixture();f.start();await new Promise(setImmediate);assert.equal(f.navigations.length,1);assert.equal(intent.consumeSignInDestination('secure-state',false,()=>f.s),'/organizer/onboarding');
});
test('ordinary attendee Google sign-in does not inherit organiser intent',async()=>{
 const f=socialFixture({organiser:false});f.start();await new Promise(setImmediate);assert.equal(f.navigations.length,1);assert.equal(intent.consumeSignInDestination('secure-state',false,()=>f.s),'/dashboard');
});
for(const target of ['http://accounts.google.com/auth?state=x','https://accounts.google.com.attacker.example/auth?state=x','https://attacker.example/?state=x','https://accounts.google.com/auth'])test(`reject unsafe or stateless organiser provider destination ${target}`,async()=>{
 const f=socialFixture({target});f.start();await new Promise(setImmediate);assert.deepEqual(f.navigations,[]);assert.ok(f.errors.some(e=>typeof e==='string'&&e.includes('could not start')));
});
test('blocked storage keeps organiser on signup with a usable email fallback',async()=>{
 const f=socialFixture({blocked:true});f.start();await new Promise(setImmediate);assert.deepEqual(f.navigations,[]);assert.ok(f.errors.some(e=>typeof e==='string'&&e.includes('email and password')));
});

test('safe return paths reject external, protocol-relative and encoded path redirects',()=>{
 for(const path of ['https://evil.example','//evil.example','/\\evil.example','/event/%2f%2fevil.example','/admin','/auth'])assert.equal(intent.safeReturnPath(path),null);
 for(const path of ['/event/a-b','/chat/a-b','/dashboard?tab=tickets'])assert.equal(intent.safeReturnPath(path),path);
});
test('attendee OAuth return path is state-bound and single use',()=>{
 const s=storage();intent.rememberReturnPath('state','/event/a-b',s);assert.equal(intent.consumeReturnPath('wrong',s),null);assert.equal(intent.consumeReturnPath('state',s),'/event/a-b');assert.equal(intent.consumeReturnPath('state',s),null);
});
