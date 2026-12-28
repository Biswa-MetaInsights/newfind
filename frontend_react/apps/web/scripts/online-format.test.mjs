import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const source=fs.readFileSync(new URL('../src/app/explore/explore-client.tsx',import.meta.url),'utf8');
const handlers=source.slice(source.indexOf('  const lastPhysicalCity ='),source.indexOf('  const locationReady ='));
const london={name:'London',lat:51.5,lng:-0.1}, online={name:'Online',lat:0,lng:0}, fallback={name:'Brussels',lat:50.8,lng:4.3};
function fixture(city,eventType='All',remembered){
 const result={};const memory={current:remembered??(city.name==='Online'?fallback:city)};
 const compiled=ts.transpileModule(`function mount(city:any,eventType:string){${handlers};return {selectCity,selectFormat,effectiveEventType};}exports.mount=mount;`,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={};vm.runInNewContext(compiled,{exports,useRef:()=>memory,DEFAULT_CITY:fallback,EVENT_FORMATS:{online:'Online'},isOnlineCity:c=>c.name==='Online',setCity:c=>result.city=c,setStoredCity:c=>result.stored=c,setEventType:f=>result.format=f});
 return {...exports.mount(city,eventType),result,memory};
}
test('Online location overrides stale All and In-Person display with Online',()=>{
 for(const value of ['All','In-Person','Online'])assert.equal(fixture(online,value).effectiveEventType,'Online');
});
test('ordinary city keeps the explicit format',()=>{
 for(const value of ['All','In-Person','Online'])assert.equal(fixture(london,value).effectiveEventType,value);
});
test('All and In-Person leave Online location and restore remembered physical search',()=>{
 for(const value of ['All','In-Person']){const f=fixture(online,'All',london);f.selectFormat(value);assert.equal(f.result.city,london);assert.equal(f.result.stored,london);assert.equal(f.result.format,value);}
});
test('selecting Online does not replace the real city',()=>{
 const f=fixture(london);f.selectFormat('Online');assert.equal(f.result.city,undefined);assert.equal(f.result.format,'Online');
});
test('choosing a physical city from Online clears the implicit format',()=>{
 const f=fixture(online,'Online');f.selectCity(london);assert.equal(f.result.city,london);assert.equal(f.result.format,'All');assert.equal(f.memory.current,london);
});
test('switching a physical location preserves independent format filtering',()=>{
 const f=fixture(london,'In-Person');f.selectCity(fallback);assert.equal(f.result.format,undefined);assert.equal(f.result.city,fallback);
});

test('entering Online remembers the hydrated current city rather than an initial fallback',()=>{
 const f=fixture(london,'All',fallback);f.selectCity(online);assert.equal(f.memory.current,london);
});
