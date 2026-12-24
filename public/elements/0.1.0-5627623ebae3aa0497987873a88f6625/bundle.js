var _e=globalThis.HTMLElement||class{},we=(e)=>String(e??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#039;"),Y=(e,t)=>{let s=t.trim().split(".");if(s[0]==="this")s.shift();if(!s.length)return e;let o=s.shift(),i=e._values&&Object.prototype.hasOwnProperty.call(e._values,o)?e._values[o]:e[o];for(let l of s)i=i?.[l];return typeof i==="function"?i.call(e):i},Se=(e,t,s)=>{if(e===null)return t==="boolean"?!1:s;if(t==="boolean")return e!=="false"&&e!=="0";if(t==="number")return Number(e);if(t==="object"||t==="array")try{return JSON.parse(e)}catch{return s}return e},nt=(e,t)=>{if(e==null||e===!1)return null;if(t==="boolean")return"";if(t==="object"||t==="array")return JSON.stringify(e);return String(e)},it=(e,t)=>{if(e==null||t!=="object"&&t!=="array")return e;if(typeof structuredClone==="function")return structuredClone(e);return JSON.parse(JSON.stringify(e))},fe=(e)=>it(e.default??{string:"",number:0,boolean:!1,object:{},array:[]}[e.type],e.type);class K extends _e{static definition={};static get observedAttributes(){return this.definition.observedAttributes||[]}constructor(){super();this._values=Object.create(null),this._reflecting=!1,this._connected=!1,this._hasConnected=!1,this._initializing=!1,this._updatePending=!1,this._listeners=new Map,this._scopeStates=[],this._scopeDerived=[],this._scopeEffects=[],this._scopeSubscriptions=[],this._scopeMounts=[],this._scopeDestroys=[],this._scopeConnectionDestroys=[],this._scopeMountCleanups=[];let e=this.constructor.definition;for(let[t,s]of Object.entries(e.properties||{}))this._values[t]=fe(s);if(e.shadowMode&&this.attachShadow&&!this.shadowRoot)this._closedRoot=this.attachShadow({mode:e.shadowMode})}get updateComplete(){return this._updateComplete||Promise.resolve()}get renderRoot(){return this._closedRoot||this.shadowRoot||this}connectedCallback(){if(this._connected)return;this._connected=!0,this._initializing=!0;let e=this.constructor.definition;for(let[i,l]of Object.entries(e.properties||{})){let c=l.attribute===!1?null:l.attribute||i.replace(/[A-Z]/g,(u)=>"-"+u.toLowerCase());if(c&&this.hasAttribute?.(c))this._values[i]=Se(this.getAttribute(c),l.type,fe(l))}for(let i of Object.keys(e.properties||{}))this._upgradeProperty(i);this._initializing=!1;let s=[...this.renderRoot.childNodes||[]].some((i)=>i.nodeType!==3||i.textContent.trim()),o=!this._hasConnected;if(!(o&&e.progressive&&s))this._render();else{if(typeof this.render==="function")this.render(ge);this._upgradeDeclarativeEvents()}if(this._bindEvents(),o)this._hasConnected=!0,this.setAttribute?.("hydrated",""),this.dispatchEvent?.(new CustomEvent("stx:hydrated",{bubbles:!0,composed:!0}));this._runScopeMounts();try{this.onConnect?.()}catch(i){console.error("[stx] onConnect failed",i)}}disconnectedCallback(){this._connected=!1;try{this.onDisconnect?.()}catch(e){console.error("[stx] onDisconnect failed",e)}finally{this._disposeScopeEffects();for(let e of this._scopeSubscriptions.splice(0))try{e?.()}catch(t){console.error("[stx] scope subscription cleanup failed",t)}for(let e of[...this._scopeDestroys.splice(0),...this._scopeConnectionDestroys.splice(0),...this._scopeMountCleanups.splice(0)])try{e()}catch(t){console.error("[stx] scope cleanup failed",t)}for(let[e,t]of this._listeners)if(typeof t==="function")this.renderRoot.removeEventListener(e,t);else this.renderRoot.removeEventListener(e,t.listener,t.capture);this._listeners.clear()}}attributeChangedCallback(e,t,s){if(t===s||this._reflecting)return;let o=this.constructor.definition,i=o.attributeToProperty?.[e];if(!i)return;let l=o.properties[i],c=Se(s,l.type,fe(l));if(!Object.is(this._values[i],c))this._values[i]=c,this.requestUpdate()}_props(){return this._values}requestUpdate(){if(!this._connected||this._initializing||this._updatePending)return this.updateComplete;return this._updatePending=!0,this._updateComplete=new Promise((e)=>{queueMicrotask(()=>{if(this._updatePending=!1,this._connected)this._render();e()})}),this._updateComplete}emit(e,t,s={}){return this.dispatchEvent(new CustomEvent(e,{detail:t,bubbles:!0,composed:!0,...s}))}_disposeScopeEffects(){for(let e of this._scopeEffects.splice(0))try{e()}catch(t){console.error("[stx] effect cleanup failed",t)}}_runScopeMounts(){for(let e of this._scopeMounts)try{let t=e();if(typeof t==="function")this._scopeMountCleanups.push(t)}catch(t){console.error("[stx] onMount failed",t)}}_emitScope(e,...t){return this.emit(e,t.length===1?t[0]:t,{cancelable:!0})}_callScopeMethod(e,t){if(!this._scopeRenderDepth&&(!this._scopeMethods||this._updatePending))this.render(ge);return this._scopeMethods[e].apply(this,t)}_upgradeProperty(e){if(!Object.prototype.hasOwnProperty.call(this,e))return;let t=this[e];delete this[e],this[e]=t}_upgradeDeclarativeEvents(){for(let e of this.renderRoot.querySelectorAll?.("*")||[]){let t=e.getAttributeNames?.()||[...e.attributes||[]].filter(Boolean).map((s)=>s.name);for(let s of t){if(!s?.startsWith("@"))continue;let[o,...i]=s.slice(1).split(".");if(e.setAttribute("data-stx-on-"+o,e.getAttribute(s)),i.length)e.setAttribute("data-stx-mod-"+o,i.join(" "));e.removeAttribute(s)}}}_bindEvents(){let e=new Set(["focus","blur","mouseenter","mouseleave","scroll","load","error"]);for(let t of this.constructor.definition.eventTypes||[]){if(this._listeners.has(t))continue;let s=e.has(t),o=(i)=>{let l="[data-stx-on-"+t+"]",c=i.target?.closest?.(l);if(!c||!this.renderRoot.contains(c))return;let u=(c.getAttribute("data-stx-mod-"+t)||"").split(" ");if(u.includes("self")&&c!==i.target)return;if(u.includes("prevent"))i.preventDefault();if(u.includes("stop"))i.stopPropagation();let p=c.getAttribute("data-stx-on-"+t);if(this._handlers?.[p])this._handlers[p](i);else if(typeof this[p]==="function")this[p](i)};this.renderRoot.addEventListener(t,o,s),this._listeners.set(t,{listener:o,capture:s})}}_render(){let e=this.constructor.definition,t=this.renderRoot,s=t.activeElement||(t.contains?.(globalThis.document?.activeElement)?globalThis.document.activeElement:null),o=s?.getAttribute?.("data-key")?"data-key":s?.id?"id":"name",i=s?.getAttribute?.(o),l=o==="name"&&s?.type==="radio"?s.value:null,c=s?.selectionStart,u=s?.selectionEnd,p=Number.isInteger(c)&&Number.isInteger(u)?[c,u,s.selectionDirection]:null,f=typeof this.render==="function"?this.render(ge):e.template.replace(new RegExp("\\{!!\\s*([\\w$.]+)\\s*!!\\}","g"),(q,m)=>String(Y(this,m)??"")).replace(new RegExp("\\{\\{\\s*([\\w$.]+)\\s*\\}\\}","g"),(q,m)=>we(Y(this,m)));if(e.shadowMode&&e.styles)f="<style>"+e.styles+"</style>"+f;if(t.innerHTML=f,this._applyBindings(),this._bindEvents(),i){let q=globalThis.CSS?.escape?globalThis.CSS.escape(i):i.replace(/["\\]/g,"$&"),m="["+o+'="'+q+'"]',y=l===null?t.querySelector(m):[...t.querySelectorAll(m)].find((v)=>v.type==="radio"&&v.value===l);if(y?.focus?.(),p&&Number.isInteger(y?.selectionStart)&&Number.isInteger(y?.selectionEnd)&&typeof y?.setSelectionRange==="function")y.setSelectionRange(p[0],p[1],p[2]||"none")}this.dispatchEvent?.(new CustomEvent("stx:updated",{bubbles:!1}))}_applyBindingValue(e,t,s){if(t==="class")e.className=s||"";else if(t==="style"&&s!==null&&typeof s==="object")Object.assign(e.style,s);else if(typeof s==="boolean"){if(e.toggleAttribute(t,s),t in e)e[t]=s}else if(s==null||s===!1)e.removeAttribute(t);else e.setAttribute(t,String(s))}_applyBindings(){if(Array.isArray(this._bindings)){for(let e=0;e<this._bindings.length;e++){let[t,s,o]=this._bindings[e],i=this.renderRoot.querySelector("[data-stx-bind-"+t+'="'+e+'"]');if(!i)continue;this._applyBindingValue(i,s,o)}return}for(let e of this.constructor.definition.bindings||[]){let t=this.renderRoot.querySelector("[data-stx-bind-"+e.id+"]");if(!t)continue;this._applyBindingValue(t,e.name,Y(this,e.expression))}}}var ge={escape:we,raw:(e)=>String(e??""),values:(e)=>e==null?[]:e[Symbol.iterator]?e:Object.values(e),entries:(e)=>e==null?[]:Array.isArray(e)?e.entries():Object.entries(e),valueAt:Y};function X(e,t){let s=t.properties||{},o={},i=[];for(let[c,u]of Object.entries(s)){let p=u.attribute===!1?null:u.attribute||c.replace(/[A-Z]/g,(f)=>"-"+f.toLowerCase());if(p)o[p]=c,i.push(p);if(c in _e.prototype){if(!p)throw TypeError('STX prop "'+c+'" overlaps the native DOM API and needs an attribute binding');continue}Object.defineProperty(e.prototype,c,{configurable:!0,enumerable:!0,get(){return this._values[c]},set(f){let q=this._values[c];if(Object.is(q,f))return;if(this._values[c]=f,u.reflect&&p&&!this._reflecting){let m=nt(f,u.type);if(this._reflecting=!0,m===null)this.removeAttribute(p);else this.setAttribute(p,m);this._reflecting=!1}this.requestUpdate(),this.dispatchEvent?.(new CustomEvent(c+"-changed",{detail:{value:f,oldValue:q},bubbles:!0,composed:!0}))}})}e.definition={...t,attributeToProperty:o,observedAttributes:i};let l=globalThis.customElements||globalThis.window?.customElements;if(l&&!l.get(t.tag))l.define(t.tag,e);return e}function at(e){if(Array.isArray(e))return e.filter(E).map(Ce);if(typeof e!=="string")return[];let t=e.trim();if(!t)return[];try{let s=t.startsWith("%5B")||t.startsWith("%7B")?decodeURIComponent(t):t,o=JSON.parse(s);return Array.isArray(o)?o.filter(E).map(Ce):[]}catch{return[]}}function j(e){if(Array.isArray(e))return e.map((t)=>String(t).trim()).filter(Boolean);if(typeof e!=="string")return[];return e.split(",").map((t)=>t.trim()).filter(Boolean)}function E(e){return Boolean(e)&&typeof e==="object"&&!Array.isArray(e)}function Ce(e,t){return{id:String(e.id??`local-${t}`),title:String(e.title??e.name??""),subtitle:e.subtitle?String(e.subtitle):e.description?String(e.description):void 0,category:e.category?String(e.category):void 0,href:e.href?String(e.href):e.url?String(e.url):void 0,keywords:e.keywords?String(e.keywords):void 0,badges:Array.isArray(e.badges)?e.badges.map(String):void 0,source:"local"}}function ct(e,t,s=8){let o=t.trim().toLowerCase();if(!o)return e.slice(0,s);let i=o.split(/\s+/).filter(Boolean),l=[];for(let c of e){let u=c.title.toLowerCase(),p=`${u} ${c.subtitle??""} ${c.category??""} ${c.keywords??""}`.toLowerCase();if(!i.every((q)=>p.includes(q)))continue;let f=1;if(u===o)f+=20;else if(u.startsWith(o))f+=12;else if(u.includes(o))f+=6;else if(i.every((q)=>u.includes(q)))f+=4;else if(i.some((q)=>u.includes(q)))f+=2;else if(i.every((q)=>c.subtitle?.toLowerCase().includes(q)))f+=1;l.push({item:c,score:f})}return l.sort((c,u)=>u.score-c.score),l.slice(0,s).map((c)=>c.item)}function P(e,t){let s=String(t||"auto").toLowerCase();if(s==="native"||s==="typesense"||s==="meilisearch"||s==="demo")return s;if(e.includes("/api/demo/search"))return"demo";if(e.includes("/indexes/"))return"meilisearch";if(e.includes("/collections/")&&e.includes("/documents/search"))return"typesense";return"native"}function Re(e){let t=e?.trim();if(!t)return!1;let s=globalThis.location?.href??"https://site.invalid/";try{let o=new URL(t,s);if(o.protocol!=="http:"&&o.protocol!=="https:")return!1;return/^https?:\/\//i.test(t)||o.origin===new URL(s).origin}catch{return!1}}function be(e){return e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function Me(e,t){let s=String(t||"").split(/\s+/).filter((o)=>o.length>=2).slice(0,5).sort((o,i)=>i.length-o.length).map((o)=>o.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));if(!s.length)return be(String(e||""));return String(e||"").split(new RegExp(`(${s.join("|")})`,"gi")).map((o,i)=>i%2?`<mark class="shq-mark">${be(o)}</mark>`:be(o)).join("")}function ee(e){try{let t=globalThis.localStorage?.getItem(e);if(!t)return[];let s=JSON.parse(t);return Array.isArray(s)?s.filter((o)=>typeof o==="string"&&o.trim().length>0).slice(0,4):[]}catch{return[]}}function Ie(e,t){let s=t.trim();if(s.length<2)return ee(e);let o=ee(e).filter((l)=>l.toLowerCase()!==s.toLowerCase()),i=[s,...o].slice(0,4);try{globalThis.localStorage?.setItem(e,JSON.stringify(i))}catch{}return i}function Fe(e){try{globalThis.localStorage?.removeItem(e)}catch{}}function lt(e){let t=String(e||"auto").toLowerCase();if(t==="dark"||t==="light")return t;let s=globalThis.document;if(s?.documentElement){if(s.documentElement.classList.contains("dark"))return"dark";if(s.documentElement.getAttribute("data-theme")==="dark")return"dark";if(s.documentElement.classList.contains("light")||s.documentElement.getAttribute("data-theme")==="light")return"light";if(typeof globalThis.getComputedStyle==="function"){let o=globalThis.getComputedStyle(s.documentElement).colorScheme?.trim().toLowerCase();if(o==="light")return"light";if(o==="dark")return"dark"}}if(typeof globalThis.matchMedia==="function"&&globalThis.matchMedia("(prefers-color-scheme: dark)").matches)return"dark";return"light"}function Z(e,t,s){for(let o of[t,...s]){let i=e[o];if(typeof i==="string"&&i.trim())return i.trim()}return""}var ht={native:(e)=>`/v1/collections/${e}/search`,typesense:(e)=>`/collections/${e}/documents/search`,meilisearch:(e)=>`/indexes/${e}/search`},ut=/\/(?:v1\/collections\/[^/]+\/search|collections\/[^/]+\/documents\/search|indexes\/[^/]+\/search)$/;function me(e,t,s){let o=e.trim().replace(/\/+$/,"");return ut.test(o)?o:`${o}${ht[t](encodeURIComponent(s))}`}function dt(e,t="",s=[]){let o=(l)=>`"${l.replace(/\\/g,"\\\\").replace(/"/g,"\\\"")}"`,i=t.trim();return[...i?[i]:[],...s.map(({field:l,value:c})=>e==="typesense"?`${l}:=\`${c}\``:`${l} = ${o(c)}`)]}var Ee=(e,t)=>e.length>1?e.map((s)=>`(${s})`).join(t):e[0];function pt(e){let t=(o,i)=>({field:String(o??""),values:(Array.isArray(i)?i:[]).filter(E).map((l)=>({value:String(l.value??""),count:Number(l.count)||0})).filter((l)=>l.value&&l.count>0)});return(E(e.facetDistribution)?Object.entries(e.facetDistribution).map(([o,i])=>t(o,Object.entries(E(i)?i:{}).map(([l,c])=>({value:l,count:c})))):Array.isArray(e.facet_counts)?e.facet_counts.filter(E).map((o)=>t(o.field_name,o.counts)).map((o)=>({...o,values:o.values.filter(({value:i})=>!i.includes("`"))})):(Array.isArray(e.facets)?e.facets:[]).filter(E).map((o)=>t(o.column,o.values))).filter((o)=>o.field).map((o)=>({...o,values:o.values.sort((i,l)=>l.count-i.count)}))}async function ft(e){let t=e.endpoint.trim().replace(/\/+$/,"");if(!t)return{hits:[],found:0,tookMs:0,facets:[]};if(!t.startsWith("/")&&!/^https?:\/\//i.test(t))throw Error("SearchHQ endpoint must be a relative path or HTTP(S) URL.");let s=P(t,e.protocol),o=(e.collection||"documents").trim(),i=e.limit??6,l=e.titleField||"title",c=e.subtitleField||"subtitle",u=e.urlField||"url",p=e.categoryField||"category",f=s==="demo"?[]:dt(s,e.filter,e.chosen),q=e.facets??[],m=performance.now(),y=t,v={Accept:"application/json"},S={method:"GET",headers:v,signal:e.signal};if(s==="demo"){let M=new URLSearchParams({q:e.query,stem:e.stem||"en",typos:String(e.typos??1)});y=`${t}${t.includes("?")?"&":"?"}${M.toString()}`}else if(s==="typesense"){let M=new URLSearchParams({q:e.query,query_by:e.queryBy||`${l},${c}`,per_page:String(i),...f.length?{filter_by:Ee(f," && ")}:{},...q.length?{facet_by:q.join(",")}:{}});if(y=`${me(t,s,o)}?${M.toString()}`,e.apiKey)v["X-TYPESENSE-API-KEY"]=e.apiKey}else if(s==="meilisearch"){if(y=me(t,s,o),S.method="POST",v["Content-Type"]="application/json",e.apiKey)v.Authorization=`Bearer ${e.apiKey}`;S.body=JSON.stringify({q:e.query,limit:i,...f.length?{filter:f}:{},...q.length?{facets:q}:{}})}else{if(y=me(t,s,o),S.method="POST",v["Content-Type"]="application/json",e.apiKey)v.Authorization=`Bearer ${e.apiKey}`;S.body=JSON.stringify({q:e.query,limit:i,typos:e.typos??1,...f.length?{filter:Ee(f," AND ")}:{},...q.length?{facets:q.join(",")}:{}})}let C=await fetch(y,S),w=await C.json().catch(()=>null);if(!C.ok){let M=w?.error?.message||w?.message||`Search request failed (${C.status})`;throw Error(String(M))}let L=Math.max(0.1,Number((performance.now()-m).toFixed(1))),k=E(w?.data)?w.data:E(w)?w:{};if(!Array.isArray(k.hits))throw Error("The endpoint did not answer with search results.");let b=k.hits,T=Number(k.found??k.estimatedTotalHits??b.length),_=Number(k.took_ms??k.search_time_ms??k.processingTimeMs??L);return{hits:b.slice(0,i).map((M,R)=>{let I=E(M)?M:{},A=E(I.document)?I.document:I,D=Z(A,l,["title","name","heading","id"])||`Result #${R+1}`,H=Z(A,c,["subtitle","description","excerpt","body","city"]),g=Z(A,u,["url","href","path","permalink"]),O=Z(A,p,["category","type","section","group"]);return{id:String(I.id??A.id??`live-${R}`),title:D,subtitle:H||void 0,href:g||void 0,category:O||void 0,source:"live"}}),found:T,tookMs:_,facets:pt(k)}}var Ae=new WeakMap;function z(e){let t=Ae.get(e);if(!t)t={composing:!1},Ae.set(e,t);return t}var Le="Search is not working right now. Try again in a moment.",gt=80,bt=8;function Te(e){let t=z(e),s=String(e.items||"");if(t.itemsRaw!==s||!t.items)t.itemsRaw=s,t.items=at(s);return t.items}function qe(e,t,s,o=!1){return e.dispatchEvent(new CustomEvent(t,{detail:s,bubbles:!0,composed:!0,cancelable:o}))}function B(e){let t=z(e);t.request?.abort(),t.request=void 0,t.held=void 0,clearTimeout(t.timer)}function te(e,t,{idleItems:s,fallbackHref:o}){B(e);let i=z(e),l=t.trim(),c=String(e.endpoint||"").trim(),u=l?e.chosen:[],p=u.length?[]:l?ct(Te(e),l,6):Te(e).slice(0,s);if(e.query=t,e.activeIdx=0,e.results=p,e.totalFound=p.length,e.tookMs=-1,e.notice="",!l)e.chosen=[],e.facetCounts=[];if(e.pending=Boolean(l&&c),!e.pending)return;let f=new AbortController;i.request=f;let q=(m)=>{if(i.request!==f)return;let y=()=>{i.request=void 0,e.pending=!1,m()};if(i.composing)i.held=y;else y()};i.timer=setTimeout(async()=>{try{let m=await ft({endpoint:c,collection:e.collection,apiKey:e.apiKey,protocol:e.protocol,query:l,limit:6,stem:e.stemEnabled?e.stem||"en":"none",typos:Number(e.typos??1),queryBy:e.queryBy,titleField:e.titleField,subtitleField:e.subtitleField,urlField:e.urlField,categoryField:e.categoryField,filter:e.filter,facets:j(e.facets),chosen:u,signal:f.signal});q(()=>{let y=o?`${o}${o.includes("?")?"&":"?"}q=${encodeURIComponent(l)}`:void 0;e.results=[...p,...m.hits.map((v)=>({...v,href:v.href||y}))],e.tookMs=m.tookMs,e.totalFound=m.found+p.length,e.facetCounts=m.facets,qe(e,"searchhq:results",{query:l,hits:m.hits,found:m.found,tookMs:m.tookMs,facets:m.facets,chosen:u})})}catch(m){q(()=>{e.notice=Le,qe(e,"searchhq:error",{message:m instanceof Error?m.message:Le,query:l})})}},gt)}function se(e){return e.isComposing||e.keyCode===229}function re(e){z(e).composing=!0}function oe(e){let t=z(e);t.composing=!1,t.held?.(),t.held=void 0}var ye=(e)=>e.results;function ne(e){return ye(e).map((t,s)=>({idx:s,id:`shq-option-${s}`,active:s===e.activeIdx,href:Re(t.href)?t.href:null,titleHtml:Me(t.title,e.query),subtitleHtml:t.subtitle?Me(t.subtitle,e.query):"",category:t.category??"",badges:t.badges??[],live:t.source==="live"}))}function ie(e){let t=e.chosen;return e.facetCounts.map(({field:s,values:o})=>{let i=t.filter((c)=>c.field===s).map((c)=>c.value),l=[...i.map((c)=>({value:c,count:o.find((u)=>u.value===c)?.count??0})),...o.filter((c)=>!i.includes(c.value))].slice(0,Math.max(bt,i.length));return{field:s,label:s.replace(/[_.]+/g," "),chips:l.map((c)=>({...c,key:`${s}:${c.value}`,field:s,on:i.includes(c.value),class:i.includes(c.value)?"shq-chip shq-chip-on":"shq-chip"}))}}).filter((s)=>s.chips.length>0)}function ae(e,t){let s=t.target?.closest?.("[data-facet]"),o=s?.getAttribute("data-facet"),i=s?.getAttribute("data-value");if(!o||i===null||i===void 0)return!1;let l=e.chosen,c=l.filter((u)=>u.field!==o||u.value!==i);return e.chosen=c.length<l.length?c:[...l,{field:o,value:i}],!0}function ce(e,t){let s=ye(e).length;if(s)e.activeIdx=(e.activeIdx+t+s)%s}function U(e){let t=e.target?.closest?.("[data-idx]");return Number(t?.getAttribute("data-idx")??-1)}function Q(e,t,s){let o=ye(e)[t];if(!o)return!1;let i=qe(e,"searchhq:select",{item:o,query:e.query,source:o.source??"live"},!0);if(s instanceof MouseEvent&&(s.metaKey||s.ctrlKey||s.shiftKey)){if(!i)s.preventDefault();return!1}if(s.preventDefault(),i&&Re(o.href))globalThis.location.assign(o.href);return!0}function le(e){if(e.pending||e.notice||!e.query.trim())return"";return e.totalFound===1?"1 result":`${e.totalFound} results`}function he(e){let t=()=>{let i=lt(e.theme);if(e.getAttribute("data-resolved-theme")!==i)e.setAttribute("data-resolved-theme",i)};t(),e.addEventListener("stx:updated",t);let s=new MutationObserver(t);s.observe(document.documentElement,{attributes:!0,attributeFilter:["class","data-theme"]});let o=matchMedia("(prefers-color-scheme: dark)");return o.addEventListener("change",t),()=>{e.removeEventListener("stx:updated",t),s.disconnect(),o.removeEventListener("change",t)}}var De=new WeakMap;function J(e){let t=De.get(e);if(!t)t={caret:0},De.set(e,t);return t}var W=(e,t)=>e.shadowRoot?.querySelector(t)??null;function G(e,t){J(e).caret=t}function mt(e){let t=J(e),s=document.activeElement;t.caret=0,t.opener=s instanceof HTMLElement&&s!==document.body&&s!==e?s:void 0,t.unlock??=yt(e)}function He(e){let t=J(e);t.unlock?.(),t.unlock=void 0,e.updateComplete.then(()=>{if(e.isConnected)(t.opener?.isConnected?t.opener:W(e,".shq-trigger"))?.focus();t.opener=void 0})}function qt(e){let t=W(e,"#shq-dialog");if(!t||!e.opened)return;if(!t.open)t.showModal();let s=W(e,"#shq-input");s?.focus(),s?.setSelectionRange(J(e).caret,J(e).caret),W(e,".shq-item-active")?.scrollIntoView({block:"nearest"})}function yt(e){let{documentElement:t,body:s}=document,o={root:t.style.overflow,body:s.style.overflow,padding:s.style.paddingRight},i=Math.max(0,globalThis.innerWidth-t.clientWidth),l=Number.parseFloat(getComputedStyle(s).paddingRight)||0;if(t.style.overflow="hidden",s.style.overflow="hidden",i)s.style.paddingRight=`${l+i}px`;let c=(u)=>{let p=W(e,".shq-body");if(p&&u.composedPath().includes(p)&&p.scrollHeight>p.clientHeight){if(!(u instanceof WheelEvent))return;if(!(u.deltaY<0?p.scrollTop<=0:p.scrollTop+p.clientHeight>=p.scrollHeight-1))return}u.preventDefault()};return globalThis.addEventListener("wheel",c,{passive:!1}),globalThis.addEventListener("touchmove",c,{passive:!1}),e.setAttribute("data-open","true"),()=>{globalThis.removeEventListener("wheel",c),globalThis.removeEventListener("touchmove",c),t.style.overflow=o.root,s.style.overflow=o.body,s.style.paddingRight=o.padding,e.removeAttribute("data-open")}}function Be(e){let t=String(e.shortcut??"").trim().toLowerCase();return t==="none"?"":t}function vt(e){let t=Be(e);if(!t||t==="/")return t;return/mac|iphone|ipad/i.test(navigator.platform)?`⌘${t.toUpperCase()}`:`Ctrl ${t.toUpperCase()}`}function xt(e,t){let s=Be(e);if(!s)return!1;if(s!=="/")return(t.metaKey||t.ctrlKey)&&!t.altKey&&t.key.toLowerCase()===s;let o=t.composedPath()[0];return!(o instanceof HTMLElement&&(o.isContentEditable||o.matches("input, textarea, select")))&&t.key==="/"&&!t.metaKey&&!t.ctrlKey&&!t.altKey}class ue extends K{suggestionList(...e){return this._callScopeMethod("suggestionList",e)}recentList(...e){return this._callScopeMethod("recentList",e)}facetGroups(...e){return this._callScopeMethod("facetGroups",e)}rows(...e){return this._callScopeMethod("rows",e)}count(...e){return this._callScopeMethod("count",e)}activeId(...e){return this._callScopeMethod("activeId",e)}shortcutBadge(...e){return this._callScopeMethod("shortcutBadge",e)}recentKey(...e){return this._callScopeMethod("recentKey",e)}clearHistory(...e){return this._callScopeMethod("clearHistory",e)}onConnect(...e){return this._callScopeMethod("onConnect",e)}onDisconnect(...e){return this._callScopeMethod("onDisconnect",e)}runSearch(...e){return this._callScopeMethod("runSearch",e)}open(...e){return this._callScopeMethod("open",e)}close(...e){return this._callScopeMethod("close",e)}onDialogCancel(...e){return this._callScopeMethod("onDialogCancel",e)}onDialogClick(...e){return this._callScopeMethod("onDialogClick",e)}onInput(...e){return this._callScopeMethod("onInput",e)}onComposeStart(...e){return this._callScopeMethod("onComposeStart",e)}onComposeEnd(...e){return this._callScopeMethod("onComposeEnd",e)}clearQuery(...e){return this._callScopeMethod("clearQuery",e)}pickSuggestion(...e){return this._callScopeMethod("pickSuggestion",e)}pickFacet(...e){return this._callScopeMethod("pickFacet",e)}canToggleStem(...e){return this._callScopeMethod("canToggleStem",e)}toggleStem(...e){return this._callScopeMethod("toggleStem",e)}choose(...e){return this._callScopeMethod("choose",e)}onSelectItem(...e){return this._callScopeMethod("onSelectItem",e)}onHoverItem(...e){return this._callScopeMethod("onHoverItem",e)}onKeydown(...e){return this._callScopeMethod("onKeydown",e)}render(e){this._scopeRenderDepth=(this._scopeRenderDepth||0)+1;try{let t=function(){return j(this.suggestions)},s=function(){return this.recent},o=function(){return ie(this)},i=function(){return ne(this)},l=function(){return le(this)},c=function(){return this.results.length>0?`shq-option-${this.activeIdx}`:""},u=function(){return vt(this)},p=function(){return`searchhq:recent:${this.collection||"default"}`},f=function(){Fe(this.recentKey()),this.recent=[]},q=function(){this.stemEnabled=String(this.stem||"en").toLowerCase()!=="none";let a=he(this),d=()=>qt(this),V=(ke)=>{if(!xt(this,ke))return;if(ke.preventDefault(),this.opened)this.close();else this.open()};this.addEventListener("stx:updated",d),globalThis.addEventListener("keydown",V),xe.set(this,()=>{a(),this.removeEventListener("stx:updated",d),globalThis.removeEventListener("keydown",V)})},m=function(){xe.get(this)?.(),B(this),this.opened=!1,He(this)},y=function(a){te(this,a,{idleItems:8,fallbackHref:this.fallbackHref})},v=function(){if(this.opened)return;this.recent=this.noHistory?[]:ee(this.recentKey()),this.runSearch(""),mt(this),this.opened=!0,this.emit("searchhq:open",{endpoint:this.endpoint,collection:this.collection})},S=function(){if(!this.opened)return;B(this),this.pending=!1,this.opened=!1,He(this),this.emit("searchhq:close",{})},C=function(a){a.preventDefault(),this.close()},w=function(a){if(a.target.id==="shq-dialog")this.close()},L=function(a){let d=a.target;if(a.isComposing)return;G(this,d.selectionStart??d.value.length),this.runSearch(d.value)},k=function(){re(this)},b=function(a){let d=a.target;oe(this),G(this,d.selectionStart??d.value.length),this.runSearch(d.value)},T=function(){G(this,0),this.runSearch("")},_=function(a){let d=a.target.closest("[data-suggestion]")?.getAttribute("data-suggestion");if(!d)return;G(this,d.length),this.runSearch(d)},N=function(a){if(ae(this,a))this.runSearch(this.query)},M=function(){return this.endpoint!==""&&P(this.endpoint,this.protocol)==="demo"},R=function(){if(this.stemEnabled=!this.stemEnabled,this.query.trim())this.runSearch(this.query)},I=function(a,d){if(!this.results[a])return;if(!this.noHistory&&this.query.trim().length>=2)Ie(this.recentKey(),this.query);if(Q(this,a,d))this.close()},A=function(a){this.choose(U(a),a)},D=function(a){let d=U(a);if(d>=0&&d!==this.activeIdx)this.activeIdx=d},H=function(a){if(se(a))return;if(a.key==="Escape")a.preventDefault(),this.close();else if(a.key==="ArrowDown"||a.key==="ArrowUp"){a.preventDefault();let d=a.target;G(this,d.selectionStart??d.value.length),ce(this,a.key==="ArrowDown"?1:-1)}else if(a.key==="Enter")this.choose(this.activeIdx,a)},{escape:g,raw:O,values:F,entries:$e,valueAt:Ne}=e,{endpoint:Oe,collection:Ke,apiKey:je,protocol:Pe,placeholder:ze,buttonLabel:Ue,ariaLabel:Qe,shortcut:Ge,theme:We,stem:Je,typos:Ve,queryBy:Ye,titleField:Xe,subtitleField:Ze,urlField:et,categoryField:tt,filter:st,facets:rt,items:ot,suggestions:pe,fallbackHref:n,hideBranding:h,noHistory:x,hideTrigger:ve,opened:_t,query:wt,activeIdx:Ct,results:Mt,pending:Et,tookMs:At,totalFound:Lt,notice:Tt,facetCounts:Rt,chosen:It,stemEnabled:Ft,recent:Dt}=this._props(),xe=new WeakMap;this._scopeMethods={suggestionList:t,recentList:s,facetGroups:o,rows:i,count:l,activeId:c,shortcutBadge:u,recentKey:p,clearHistory:f,onConnect:q,onDisconnect:m,runSearch:y,open:v,close:S,onDialogCancel:C,onDialogClick:w,onInput:L,onComposeStart:k,onComposeEnd:b,clearQuery:T,pickSuggestion:_,pickFacet:N,canToggleStem:M,toggleStem:R,choose:I,onSelectItem:A,onHoverItem:D,onKeydown:H},this._handlers=[],this._bindings=[];let r="";if(!this.hideTrigger){if(r+=`
            <button
              type="button"
              class="shq-trigger"
              `,r+='data-stx-on-click="'+(this._handlers.push((a)=>(typeof v==="function"?v:this.open).call(this,a))-1)+'"',r+=`
              aria-label="`,r+=g(this.ariaLabel||"Search site"),r+=`"
              aria-haspopup="dialog"
              aria-expanded="`,r+=g(this.opened?"true":"false"),r+=`"
            >
      
              <svg class="shq-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.8" />
                <path d="M13.2 13.2L16.5 16.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              </svg>
              <span class="shq-trigger-label">`,r+=g(this.buttonLabel||"Search"),r+=`</span>
              `,this.shortcutBadge())r+=`
                <kbd class="shq-kbd">`,r+=g(this.shortcutBadge()),r+=`</kbd>
              `;r+=`</button>
          `}if(this.opened){if(r+=`
            <dialog
              id="shq-dialog"
              class="shq-dialog"
              aria-label="`,r+=g(this.ariaLabel||"Search"),r+=`"
              `,r+='data-stx-on-cancel="'+(this._handlers.push((a)=>(typeof C==="function"?C:this.onDialogCancel).call(this,a))-1)+'"',r+=`
              `,r+='data-stx-on-click="'+(this._handlers.push((a)=>(typeof w==="function"?w:this.onDialogClick).call(this,a))-1)+'"',r+=`
            >
              <div class="shq-panel">
                <div class="shq-head">
                  <svg class="shq-head-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.8" />
                    <path d="M13.2 13.2L16.5 16.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
                  </svg>
                  <input
                    id="shq-input"
                    type="text"
                    inputmode="search"
                    enterkeyhint="search"
                    class="shq-input"
                    role="combobox"
                    aria-label="`,r+=g(this.ariaLabel||"Search"),r+=`"
                    aria-autocomplete="list"
                    aria-controls="shq-results"
                    aria-expanded="`,r+=g(this.results.length>0?"true":"false"),r+=`"
                    aria-activedescendant="`,r+=g(this.activeId()),r+=`"
                    value="`,r+=g(this.query),r+=`"
                    placeholder="`,r+=g(this.placeholder),r+=`"
                    autocomplete="off"
                    autocapitalize="off"
                    spellcheck="false"
                    `,r+='data-stx-on-input="'+(this._handlers.push((a)=>(typeof L==="function"?L:this.onInput).call(this,a))-1)+'"',r+=`
                    `,r+='data-stx-on-compositionstart="'+(this._handlers.push((a)=>(typeof k==="function"?k:this.onComposeStart).call(this,a))-1)+'"',r+=`
                    `,r+='data-stx-on-compositionend="'+(this._handlers.push((a)=>(typeof b==="function"?b:this.onComposeEnd).call(this,a))-1)+'"',r+=`
                    `,r+='data-stx-on-keydown="'+(this._handlers.push((a)=>(typeof H==="function"?H:this.onKeydown).call(this,a))-1)+'"',r+=`
                  >
                  `,this.pending)r+=`
                    <span class="shq-spinner" aria-hidden="true"></span>
                  `;if(this.tookMs>=0&&!this.pending)r+=`
                    <span class="shq-metric">`,r+=g(this.tookMs),r+=` ms</span>
                  `;if(this.canToggleStem())r+=`
                    <button
                      type="button"
                      class="`,r+=g(this.stemEnabled?"shq-stem shq-stem-on":"shq-stem"),r+=`"
                      aria-pressed="`,r+=g(this.stemEnabled?"true":"false"),r+=`"
                      `,r+='data-stx-on-click="'+(this._handlers.push((a)=>(typeof R==="function"?R:this.toggleStem).call(this,a))-1)+'"',r+=`
                    >Stemming</button>
                  `;if(this.query)r+=`
                    <button type="button" class="shq-clear" `,r+='data-stx-on-click="'+(this._handlers.push((a)=>(typeof T==="function"?T:this.clearQuery).call(this,a))-1)+'"',r+=` aria-label="Clear search">&times;</button>
                  `;if(r+='<button type="button" class="shq-esc" ',r+='data-stx-on-click="'+(this._handlers.push((a)=>(typeof S==="function"?S:this.close).call(this,a))-1)+'"',r+=` aria-label="Close search">ESC</button>
                </div>

                `,!this.query&&this.recentList().length>0){r+=`
                  <div class="shq-chips" role="group" aria-label="Recent searches">
                    <span class="shq-chips-label">Recent:</span>
                    `;for(let a of F(this.recentList()))r+=`
                      <button type="button" class="shq-chip" data-suggestion="`,r+=g(a),r+='" ',r+='data-stx-on-click="'+(this._handlers.push((d)=>(typeof _==="function"?_:this.pickSuggestion).call(this,d))-1)+'"',r+=">",r+=g(a),r+=`</button>
                    `;r+='<button type="button" class="shq-history-clear" ',r+='data-stx-on-click="'+(this._handlers.push((a)=>(typeof f==="function"?f:this.clearHistory).call(this,a))-1)+'"',r+=`>Clear</button>
                  </div>
                `}if(!this.query&&this.suggestionList().length>0){r+=`
                  <div class="shq-chips" role="group" aria-label="Suggested searches">
                    <span class="shq-chips-label">Try:</span>
                    `;for(let a of F(this.suggestionList()))r+=`
                      <button type="button" class="shq-chip" data-suggestion="`,r+=g(a),r+='" ',r+='data-stx-on-click="'+(this._handlers.push((d)=>(typeof _==="function"?_:this.pickSuggestion).call(this,d))-1)+'"',r+=">",r+=g(a),r+=`</button>
                    `;r+=`</div>
                `}for(let a of F(this.facetGroups())){r+=`
                  <div class="shq-chips" role="group" aria-label="Narrow by `,r+=g(a.label),r+=`">
                    <span class="shq-chips-label">`,r+=g(a.label),r+=`:</span>
                    `;for(let d of F(a.chips))r+=`
                      <button
                        type="button"
                        class="`,r+=g(d.class),r+=`"
                        data-key="`,r+=g(d.key),r+=`"
                        data-facet="`,r+=g(d.field),r+=`"
                        data-value="`,r+=g(d.value),r+=`"
                        aria-pressed="`,r+=g(d.on?"true":"false"),r+=`"
                        `,r+='data-stx-on-click="'+(this._handlers.push((V)=>(typeof N==="function"?N:this.pickFacet).call(this,V))-1)+'"',r+=`
                      >`,r+=g(d.value),r+=' <span class="shq-chip-count">',r+=g(d.count),r+=`</span></button>
                    `;r+=`</div>
                `}if(r+='<p class="shq-sr" role="status">',r+=g(this.count()),r+=`</p>

                <div class="shq-body">
                  `,this.notice)r+=`
                    <p class="shq-notice" role="alert">`,r+=g(this.notice),r+=`</p>
                  `;if(this.query.trim()&&this.results.length===0&&!this.pending&&!this.notice)r+=`
                    <div class="shq-empty">
                      <p class="shq-empty-title">No matching results</p>
                      <p class="shq-empty-sub">Try a shorter or a different word.</p>
                    </div>
                  `;if(this.results.length>0){r+=`
                    <div id="shq-results" class="shq-list" role="listbox" aria-label="Results">
                      `;for(let a of F(this.rows())){if(r+=`
                        <a
                          id="`,r+=g(a.id),r+=`"
                          role="option"
                          tabindex="-1"
                          aria-selected="`,r+=g(a.active?"true":"false"),r+=`"
                          class="`,r+=g(a.active?"shq-item shq-item-active":"shq-item"),r+=`"
                          data-idx="`,r+=g(a.idx),r+=`"
                          `,r+='data-stx-bind-0="'+(this._bindings.push([0,"href",a.href])-1)+'"',r+=`
                          `,r+='data-stx-on-click="'+(this._handlers.push((d)=>(typeof A==="function"?A:this.onSelectItem).call(this,d))-1)+'"',r+=`
                          `,r+='data-stx-on-mouseenter="'+(this._handlers.push((d)=>(typeof D==="function"?D:this.onHoverItem).call(this,d))-1)+'"',r+=`
                        >
                          <span class="shq-item-main">
                            <span class="shq-item-title">`,r+=O(a.titleHtml),r+=`</span>
                            `,a.subtitleHtml)r+=`
                              <span class="shq-item-sub">`,r+=O(a.subtitleHtml),r+=`</span>
                            `;if(r+=`</span>
                          <span class="shq-item-meta">
                            `,a.live)r+=`
                              <span class="shq-badge shq-badge-live">Live</span>
                            `;for(let d of F(a.badges))r+=`
                              <span class="shq-badge shq-badge-kind">`,r+=g(d),r+=`</span>
                            `;if(a.category)r+=`
                              <span class="shq-badge">`,r+=g(a.category),r+=`</span>
                            `;r+=`</span>
                        </a>
                      `}r+=`</div>
                  `}if(r+=`</div>

                <div class="shq-foot">
                  <span class="shq-hints" aria-hidden="true">&uarr;&darr; navigate &middot; &crarr; open &middot; esc close</span>
                  `,!this.hideBranding)r+=`
                    <a class="shq-brand" href="https://searchhq.org/features/web-component" target="_top">Powered by <strong>SearchHQ</strong></a>
                  `;r+=`</div>
              </div>
            </dialog>
          `}return r}finally{this._scopeRenderDepth--}}}X(ue,{tag:"searchhq-search",template:`@if(!this.hideTrigger)
    <button
      type="button"
      class="shq-trigger"
      data-stx-on-click="0"
      aria-label="{{ this.ariaLabel || 'Search site' }}"
      aria-haspopup="dialog"
      aria-expanded="{{ this.opened ? 'true' : 'false' }}"
    >
      {{-- Drawn here because an icon font or stylesheet cannot reach into a shadow DOM. --}}
      <svg class="shq-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.8" />
        <path d="M13.2 13.2L16.5 16.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
      </svg>
      <span class="shq-trigger-label">{{ this.buttonLabel || 'Search' }}</span>
      @if(this.shortcutBadge())
        <kbd class="shq-kbd">{{ this.shortcutBadge() }}</kbd>
      @endif
    </button>
  @endif

  @if(this.opened)
    <dialog
      id="shq-dialog"
      class="shq-dialog"
      aria-label="{{ this.ariaLabel || 'Search' }}"
      data-stx-on-cancel="1"
      data-stx-on-click="2"
    >
      <div class="shq-panel">
        <div class="shq-head">
          <svg class="shq-head-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.8" />
            <path d="M13.2 13.2L16.5 16.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          </svg>
          <input
            id="shq-input"
            type="text"
            inputmode="search"
            enterkeyhint="search"
            class="shq-input"
            role="combobox"
            aria-label="{{ this.ariaLabel || 'Search' }}"
            aria-autocomplete="list"
            aria-controls="shq-results"
            aria-expanded="{{ this.results.length > 0 ? 'true' : 'false' }}"
            aria-activedescendant="{{ this.activeId() }}"
            value="{{ this.query }}"
            placeholder="{{ this.placeholder }}"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            data-stx-on-input="3"
            data-stx-on-compositionstart="4"
            data-stx-on-compositionend="5"
            data-stx-on-keydown="6"
          >
          @if(this.pending)
            <span class="shq-spinner" aria-hidden="true"></span>
          @endif
          @if(this.tookMs >= 0 && !this.pending)
            <span class="shq-metric">{{ this.tookMs }} ms</span>
          @endif
          @if(this.canToggleStem())
            <button
              type="button"
              class="{{ this.stemEnabled ? 'shq-stem shq-stem-on' : 'shq-stem' }}"
              aria-pressed="{{ this.stemEnabled ? 'true' : 'false' }}"
              data-stx-on-click="7"
            >Stemming</button>
          @endif
          @if(this.query)
            <button type="button" class="shq-clear" data-stx-on-click="8" aria-label="Clear search">&times;</button>
          @endif
          <button type="button" class="shq-esc" data-stx-on-click="9" aria-label="Close search">ESC</button>
        </div>

        @if(!this.query && this.recentList().length > 0)
          <div class="shq-chips" role="group" aria-label="Recent searches">
            <span class="shq-chips-label">Recent:</span>
            @foreach(this.recentList() as term)
              <button type="button" class="shq-chip" data-suggestion="{{ term }}" data-stx-on-click="10">{{ term }}</button>
            @endforeach
            <button type="button" class="shq-history-clear" data-stx-on-click="11">Clear</button>
          </div>
        @endif

        @if(!this.query && this.suggestionList().length > 0)
          <div class="shq-chips" role="group" aria-label="Suggested searches">
            <span class="shq-chips-label">Try:</span>
            @foreach(this.suggestionList() as term)
              <button type="button" class="shq-chip" data-suggestion="{{ term }}" data-stx-on-click="12">{{ term }}</button>
            @endforeach
          </div>
        @endif

        @foreach(this.facetGroups() as group)
          <div class="shq-chips" role="group" aria-label="Narrow by {{ group.label }}">
            <span class="shq-chips-label">{{ group.label }}:</span>
            @foreach(group.chips as chip)
              <button
                type="button"
                class="{{ chip.class }}"
                data-key="{{ chip.key }}"
                data-facet="{{ chip.field }}"
                data-value="{{ chip.value }}"
                aria-pressed="{{ chip.on ? 'true' : 'false' }}"
                data-stx-on-click="13"
              >{{ chip.value }} <span class="shq-chip-count">{{ chip.count }}</span></button>
            @endforeach
          </div>
        @endforeach

        <p class="shq-sr" role="status">{{ this.count() }}</p>

        <div class="shq-body">
          @if(this.notice)
            <p class="shq-notice" role="alert">{{ this.notice }}</p>
          @endif

          @if(this.query.trim() && this.results.length === 0 && !this.pending && !this.notice)
            <div class="shq-empty">
              <p class="shq-empty-title">No matching results</p>
              <p class="shq-empty-sub">Try a shorter or a different word.</p>
            </div>
          @endif

          @if(this.results.length > 0)
            <div id="shq-results" class="shq-list" role="listbox" aria-label="Results">
              @foreach(this.rows() as row)
                <a
                  id="{{ row.id }}"
                  role="option"
                  tabindex="-1"
                  aria-selected="{{ row.active ? 'true' : 'false' }}"
                  class="{{ row.active ? 'shq-item shq-item-active' : 'shq-item' }}"
                  data-idx="{{ row.idx }}"
                  data-stx-bind-0=""
                  data-stx-on-click="14"
                  data-stx-on-mouseenter="15"
                >
                  <span class="shq-item-main">
                    <span class="shq-item-title">{!! row.titleHtml !!}</span>
                    @if(row.subtitleHtml)
                      <span class="shq-item-sub">{!! row.subtitleHtml !!}</span>
                    @endif
                  </span>
                  <span class="shq-item-meta">
                    @if(row.live)
                      <span class="shq-badge shq-badge-live">Live</span>
                    @endif
                    @foreach(row.badges as badge)
                      <span class="shq-badge shq-badge-kind">{{ badge }}</span>
                    @endforeach
                    @if(row.category)
                      <span class="shq-badge">{{ row.category }}</span>
                    @endif
                  </span>
                </a>
              @endforeach
            </div>
          @endif
        </div>

        <div class="shq-foot">
          <span class="shq-hints" aria-hidden="true">&uarr;&darr; navigate &middot; &crarr; open &middot; esc close</span>
          @if(!this.hideBranding)
            <a class="shq-brand" href="https://searchhq.org/features/web-component" target="_top">Powered by <strong>SearchHQ</strong></a>
          @endif
        </div>
      </div>
    </dialog>
  @endif`,styles:`:host {
  --shq-font-sans: Geist, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --shq-font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  --shq-panel: #ffffff;
  --shq-surface: #f4f4f2;
  --shq-surface-hover: #eaeae7;
  --shq-fg: #18181b;
  --shq-muted: #52525b;
  --shq-soft: #71717a;
  --shq-line: #e5e5e3;
  --shq-line-strong: #d4d4d0;
  --shq-accent: #c2410c;
  --shq-accent-soft: #fff7ed;
  --shq-accent-ink: #9a3412;
  --shq-accent-border: rgba(234, 88, 12, 0.28);
  --shq-success-bg: #ecfdf5;
  --shq-success-ink: #047857;
  --shq-radius: 14px;
  --shq-control-radius: 8px;
  display: inline-flex;
  align-items: center;
  font-family: var(--shq-font-sans);
  color: var(--shq-fg);
}
:host([theme="dark"]),
:host([data-resolved-theme="dark"]) {
  --shq-panel: #121216;
  --shq-surface: #18181d;
  --shq-surface-hover: #222228;
  --shq-fg: #f4f4f5;
  --shq-muted: #a1a1aa;
  --shq-soft: #8f8f99;
  --shq-line: #27272d;
  --shq-line-strong: #3a3a44;
  --shq-accent: #fb923c;
  --shq-accent-soft: rgba(234, 88, 12, 0.16);
  --shq-accent-ink: #fdba74;
  --shq-accent-border: rgba(251, 146, 60, 0.34);
  --shq-success-bg: rgba(34, 197, 94, 0.15);
  --shq-success-ink: #4ade80;
}
* { box-sizing: border-box; }
.shq-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  font: 500 12.5px/1 var(--shq-font-sans);
  color: var(--shq-muted);
  background: var(--shq-surface);
  border: 1px solid var(--shq-line);
  border-radius: var(--shq-control-radius);
  cursor: pointer;
  transition: color 0.15s ease, background 0.15s ease, border-color 0.15s ease;
}
.shq-trigger:hover {
  color: var(--shq-fg);
  background: var(--shq-surface-hover);
  border-color: var(--shq-line-strong);
}
.shq-trigger:focus-visible {
  outline: 2px solid var(--shq-accent);
  outline-offset: 2px;
}
.shq-icon { width: 14px; height: 14px; flex-shrink: 0; }
.shq-kbd {
  padding: 2px 6px;
  font: 500 10px/1.2 var(--shq-font-mono);
  color: var(--shq-soft);
  background: var(--shq-panel);
  border: 1px solid var(--shq-line);
  border-radius: 5px;
}
.shq-dialog {
  width: 100%;
  max-width: 600px;
  margin: min(12vh, 96px) auto auto;
  padding: 0 16px;
  border: 0;
  background: transparent;
  color: var(--shq-fg);
  overflow: visible;
  overscroll-behavior: contain;
}
.shq-dialog::backdrop {
  background: rgba(9, 9, 11, 0.56);
  backdrop-filter: blur(5px);
  -webkit-backdrop-filter: blur(5px);
}
.shq-panel {
  overflow: hidden;
  background: var(--shq-panel);
  border: 1px solid var(--shq-line-strong);
  border-radius: var(--shq-radius);
  box-shadow: 0 28px 70px -18px rgba(0, 0, 0, 0.42), 0 0 0 1px rgba(255, 255, 255, 0.04) inset;
}
.shq-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--shq-line);
}
.shq-head-icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  color: var(--shq-accent);
}
.shq-input {
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  color: var(--shq-fg);
  /* iOS zooms into a field with smaller text. */
  font: 400 16px/1.4 var(--shq-font-sans);
  outline: none;
}
.shq-input::placeholder { color: var(--shq-soft); }
.shq-head:focus-within { box-shadow: inset 0 -2px 0 var(--shq-accent); }
.shq-dialog :is(button, a):focus-visible { outline: 2px solid var(--shq-accent); outline-offset: 2px; }
.shq-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.shq-metric {
  flex-shrink: 0;
  padding: 2px 7px;
  font: 600 10.5px/1.4 var(--shq-font-mono);
  color: var(--shq-success-ink);
  background: var(--shq-success-bg);
  border-radius: 999px;
}
.shq-stem {
  flex-shrink: 0;
  padding: 3px 7px;
  font: 500 10.5px/1.3 var(--shq-font-mono);
  color: var(--shq-muted);
  background: var(--shq-surface);
  border: 1px solid var(--shq-line);
  border-radius: 6px;
  cursor: pointer;
}
.shq-stem-on {
  color: var(--shq-accent-ink);
  background: var(--shq-accent-soft);
  border-color: var(--shq-accent-border);
}
.shq-clear {
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--shq-soft);
  font-size: 16px;
  cursor: pointer;
}
.shq-clear:hover { color: var(--shq-fg); background: var(--shq-surface); }
.shq-esc {
  flex-shrink: 0;
  padding: 3px 7px;
  font: 500 10.5px/1.3 var(--shq-font-mono);
  color: var(--shq-muted);
  background: var(--shq-surface);
  border: 1px solid var(--shq-line);
  border-radius: 6px;
  cursor: pointer;
}
.shq-esc:hover { color: var(--shq-fg); }
.shq-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  background: var(--shq-surface);
  border-bottom: 1px solid var(--shq-line);
}
.shq-chips-label {
  font: 500 11px/1 var(--shq-font-mono);
  color: var(--shq-soft);
}
.shq-chip {
  padding: 3px 8px;
  font: 500 11px/1.3 var(--shq-font-mono);
  color: var(--shq-muted);
  background: var(--shq-panel);
  border: 1px solid var(--shq-line);
  border-radius: 6px;
  cursor: pointer;
}
.shq-chip:hover { color: var(--shq-fg); border-color: var(--shq-line-strong); }
.shq-chip-on,
.shq-chip-on:hover { color: var(--shq-accent-ink); background: var(--shq-accent-soft); border-color: var(--shq-accent-border); }
.shq-chip-count { opacity: 0.75; }
.shq-body {
  max-height: min(56vh, 380px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 8px;
}
.shq-notice {
  margin: 4px 8px 8px;
  padding: 8px 10px;
  font-size: 12px;
  color: var(--shq-accent-ink);
  background: var(--shq-accent-soft);
  border: 1px solid var(--shq-accent-border);
  border-radius: 8px;
}
.shq-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.shq-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  text-align: left;
  border: 1px solid transparent;
  border-radius: 9px;
  background: transparent;
  color: var(--shq-fg);
  cursor: pointer;
  transition: background 0.1s ease;
  text-decoration: none;
}
.shq-item:hover { background: var(--shq-surface); }
.shq-item-active,
.shq-item-active:hover {
  background: var(--shq-accent-soft);
  border-color: var(--shq-accent-border);
  color: var(--shq-accent-ink);
}
.shq-item-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.shq-item-title {
  font: 500 13.5px/1.35 var(--shq-font-sans);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.shq-item-sub {
  font: 400 12px/1.35 var(--shq-font-sans);
  color: var(--shq-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.shq-item-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}
.shq-badge {
  padding: 2px 8px;
  font: 500 10.5px/1.4 var(--shq-font-mono);
  color: var(--shq-muted);
  background: var(--shq-panel);
  border: 1px solid var(--shq-line);
  border-radius: 999px;
}
.shq-badge-live {
  color: var(--shq-success-ink);
  background: var(--shq-success-bg);
  border-color: transparent;
}
.shq-badge-kind {
  color: var(--shq-accent-ink);
  background: var(--shq-accent-soft);
  border-color: var(--shq-accent-border);
}
.shq-mark {
  padding: 0 2px;
  border-radius: 3px;
  color: var(--shq-accent-ink);
  background: var(--shq-accent-soft);
  font-weight: 600;
}
.shq-history-clear {
  margin-left: auto;
  border: 0;
  background: transparent;
  font: 500 10.5px/1 var(--shq-font-mono);
  color: var(--shq-soft);
  cursor: pointer;
}
.shq-history-clear:hover { color: var(--shq-fg); }
.shq-spinner {
  flex-shrink: 0;
  width: 12px;
  height: 12px;
  border: 2px solid var(--shq-line-strong);
  border-top-color: var(--shq-accent);
  border-radius: 50%;
  animation: shq-spin 0.65s linear infinite;
}
@keyframes shq-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .shq-spinner { animation: none; }
}
.shq-empty {
  padding: 28px 16px;
  text-align: center;
}
.shq-empty-title {
  margin: 0;
  font: 600 13.5px/1.4 var(--shq-font-sans);
  color: var(--shq-fg);
}
.shq-empty-sub {
  margin: 4px 0 0;
  font: 400 12.5px/1.4 var(--shq-font-sans);
  color: var(--shq-muted);
}
.shq-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 14px;
  font: 400 11px/1.3 var(--shq-font-mono);
  color: var(--shq-soft);
  background: var(--shq-surface);
  border-top: 1px solid var(--shq-line);
}
.shq-brand {
  color: var(--shq-muted);
  text-decoration: none;
}
.shq-brand strong {
  color: var(--shq-fg);
  font-weight: 600;
}
.shq-brand:hover strong { color: var(--shq-accent); }
@media (max-width: 640px) {
  .shq-trigger-label, .shq-kbd, .shq-stem { display: none; }
  .shq-dialog { margin-top: 16px; padding: 0 10px; }
}`,shadowMode:"open",progressive:!0,properties:{endpoint:{type:"string",default:"",reflect:!0},collection:{type:"string",default:"documents",reflect:!0},apiKey:{type:"string",default:"",reflect:!0},protocol:{type:"string",default:"auto",reflect:!0},placeholder:{type:"string",default:"Search...",reflect:!0},buttonLabel:{type:"string",default:"Search",reflect:!0},ariaLabel:{type:"string",default:"Search site",reflect:!0},shortcut:{type:"string",default:"k",reflect:!0},theme:{type:"string",default:"auto",reflect:!0},stem:{type:"string",default:"en",reflect:!0},typos:{type:"number",default:1,reflect:!0},queryBy:{type:"string",default:"title,subtitle",reflect:!0},titleField:{type:"string",default:"title",reflect:!0},subtitleField:{type:"string",default:"subtitle",reflect:!0},urlField:{type:"string",default:"url",reflect:!0},categoryField:{type:"string",default:"category",reflect:!0},filter:{type:"string",default:"",reflect:!0},facets:{type:"string",default:"",reflect:!0},items:{type:"string",default:"",reflect:!0},suggestions:{type:"string",default:"",reflect:!0},fallbackHref:{type:"string",default:"",reflect:!0},hideBranding:{type:"boolean",default:!1,reflect:!0},noHistory:{type:"boolean",default:!1,reflect:!0},hideTrigger:{type:"boolean",default:!1,reflect:!0},opened:{type:"boolean",default:!1,attribute:!1,reflect:!1},query:{type:"string",default:"",attribute:!1,reflect:!1},activeIdx:{type:"number",default:0,attribute:!1,reflect:!1},results:{type:"array",default:[],attribute:!1,reflect:!1},pending:{type:"boolean",default:!1,attribute:!1,reflect:!1},tookMs:{type:"number",default:-1,attribute:!1,reflect:!1},totalFound:{type:"number",default:0,attribute:!1,reflect:!1},notice:{type:"string",default:"",attribute:!1,reflect:!1},facetCounts:{type:"array",default:[],attribute:!1,reflect:!1},chosen:{type:"array",default:[],attribute:!1,reflect:!1},stemEnabled:{type:"boolean",default:!0,attribute:!1,reflect:!1},recent:{type:"array",default:[],attribute:!1,reflect:!1}},eventTypes:["cancel","click","compositionend","compositionstart","input","keydown","mouseenter"],bindings:[{id:0,name:"href",expression:"row.href"}]});var kt=ue;class de extends K{suggestionList(...e){return this._callScopeMethod("suggestionList",e)}facetGroups(...e){return this._callScopeMethod("facetGroups",e)}rows(...e){return this._callScopeMethod("rows",e)}count(...e){return this._callScopeMethod("count",e)}activeId(...e){return this._callScopeMethod("activeId",e)}onConnect(...e){return this._callScopeMethod("onConnect",e)}onDisconnect(...e){return this._callScopeMethod("onDisconnect",e)}runSearch(...e){return this._callScopeMethod("runSearch",e)}clearQuery(...e){return this._callScopeMethod("clearQuery",e)}onInput(...e){return this._callScopeMethod("onInput",e)}onComposeStart(...e){return this._callScopeMethod("onComposeStart",e)}onComposeEnd(...e){return this._callScopeMethod("onComposeEnd",e)}onKeydown(...e){return this._callScopeMethod("onKeydown",e)}pickSuggestion(...e){return this._callScopeMethod("pickSuggestion",e)}pickFacet(...e){return this._callScopeMethod("pickFacet",e)}canToggleStem(...e){return this._callScopeMethod("canToggleStem",e)}toggleStem(...e){return this._callScopeMethod("toggleStem",e)}onSelectItem(...e){return this._callScopeMethod("onSelectItem",e)}render(e){this._scopeRenderDepth=(this._scopeRenderDepth||0)+1;try{let t=function(){return j(this.suggestions)},s=function(){return ie(this)},o=function(){return ne(this)},i=function(){return le(this)},l=function(){return this.results.length>0?`shq-option-${this.activeIdx}`:""},c=function(){this.stemEnabled=String(this.stem||"en").toLowerCase()!=="none",pe.set(this,he(this))},u=function(){pe.get(this)?.(),B(this)},p=function(h){te(this,h,{idleItems:0})},f=function(){this.runSearch("")},q=function(h){if(!h.isComposing)this.runSearch(h.target.value)},m=function(){re(this)},y=function(h){oe(this),this.runSearch(h.target.value)},v=function(h){if(se(h))return;if(h.key==="Escape")this.clearQuery();else if(h.key==="ArrowDown"||h.key==="ArrowUp")h.preventDefault(),ce(this,h.key==="ArrowDown"?1:-1);else if(h.key==="Enter")Q(this,this.activeIdx,h)},S=function(h){let x=h.target.closest("[data-suggestion]")?.getAttribute("data-suggestion");if(x)this.runSearch(x)},C=function(h){if(ae(this,h))this.runSearch(this.query)},w=function(){return this.endpoint!==""&&P(this.endpoint,this.protocol)==="demo"},L=function(){if(this.stemEnabled=!this.stemEnabled,this.query.trim())this.runSearch(this.query)},k=function(h){Q(this,U(h),h)},{escape:b,raw:T,values:_,entries:N,valueAt:M}=e,{endpoint:R,collection:I,apiKey:A,protocol:D,placeholder:H,theme:g,stem:O,typos:F,queryBy:$e,titleField:Ne,subtitleField:Oe,urlField:Ke,categoryField:je,filter:Pe,facets:ze,items:Ue,suggestions:Qe,label:Ge,hideBranding:We,query:Je,results:Ve,pending:Ye,tookMs:Xe,totalFound:Ze,notice:et,facetCounts:tt,chosen:st,stemEnabled:rt,activeIdx:ot}=this._props(),pe=new WeakMap;this._scopeMethods={suggestionList:t,facetGroups:s,rows:o,count:i,activeId:l,onConnect:c,onDisconnect:u,runSearch:p,clearQuery:f,onInput:q,onComposeStart:m,onComposeEnd:y,onKeydown:v,pickSuggestion:S,pickFacet:C,canToggleStem:w,toggleStem:L,onSelectItem:k},this._handlers=[],this._bindings=[];let n="";if(n+=`<div class="shq-box">
            <div class="shq-bar">
      
              <svg class="shq-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.8" />
                <path d="M13.2 13.2L16.5 16.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              </svg>
              <input
                id="shq-box-input"
                type="text"
                inputmode="search"
                enterkeyhint="search"
                class="shq-input"
                role="combobox"
                aria-label="`,n+=b(this.label),n+=`"
                aria-autocomplete="list"
                aria-controls="shq-results"
                aria-expanded="`,n+=b(this.results.length>0?"true":"false"),n+=`"
                aria-activedescendant="`,n+=b(this.activeId()),n+=`"
                value="`,n+=b(this.query),n+=`"
                placeholder="`,n+=b(this.placeholder),n+=`"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                `,n+='data-stx-on-input="'+(this._handlers.push((h)=>(typeof q==="function"?q:this.onInput).call(this,h))-1)+'"',n+=`
                `,n+='data-stx-on-compositionstart="'+(this._handlers.push((h)=>(typeof m==="function"?m:this.onComposeStart).call(this,h))-1)+'"',n+=`
                `,n+='data-stx-on-compositionend="'+(this._handlers.push((h)=>(typeof y==="function"?y:this.onComposeEnd).call(this,h))-1)+'"',n+=`
                `,n+='data-stx-on-keydown="'+(this._handlers.push((h)=>(typeof v==="function"?v:this.onKeydown).call(this,h))-1)+'"',n+=`
              >
              `,this.query)n+=`
                <button type="button" class="shq-clear" `,n+='data-stx-on-click="'+(this._handlers.push((h)=>(typeof f==="function"?f:this.clearQuery).call(this,h))-1)+'"',n+=` aria-label="Clear search">&times;</button>
              `;if(this.tookMs>=0)n+=`
                <span class="shq-metric">`,n+=b(this.tookMs),n+=` ms</span>
              `;if(this.canToggleStem())n+=`
                <button
                  type="button"
                  class="`,n+=b(this.stemEnabled?"shq-stem shq-stem-on":"shq-stem"),n+=`"
                  aria-pressed="`,n+=b(this.stemEnabled?"true":"false"),n+=`"
                  `,n+='data-stx-on-click="'+(this._handlers.push((h)=>(typeof L==="function"?L:this.toggleStem).call(this,h))-1)+'"',n+=`
                >Stemming</button>
              `;if(n+=`</div>

            `,this.suggestionList().length>0){n+=`
              <div class="shq-chips" role="group" aria-label="Suggested searches">
                `;for(let h of _(this.suggestionList()))n+=`
                  <button type="button" class="shq-chip" data-suggestion="`,n+=b(h),n+='" ',n+='data-stx-on-click="'+(this._handlers.push((x)=>(typeof S==="function"?S:this.pickSuggestion).call(this,x))-1)+'"',n+=">",n+=b(h),n+=`</button>
                `;n+=`</div>
            `}for(let h of _(this.facetGroups())){n+=`
              <div class="shq-chips" role="group" aria-label="Narrow by `,n+=b(h.label),n+=`">
                <span class="shq-chips-label">`,n+=b(h.label),n+=`:</span>
                `;for(let x of _(h.chips))n+=`
                  <button
                    type="button"
                    class="`,n+=b(x.class),n+=`"
                    data-key="`,n+=b(x.key),n+=`"
                    data-facet="`,n+=b(x.field),n+=`"
                    data-value="`,n+=b(x.value),n+=`"
                    aria-pressed="`,n+=b(x.on?"true":"false"),n+=`"
                    `,n+='data-stx-on-click="'+(this._handlers.push((ve)=>(typeof C==="function"?C:this.pickFacet).call(this,ve))-1)+'"',n+=`
                  >`,n+=b(x.value),n+=' <span class="shq-chip-count">',n+=b(x.count),n+=`</span></button>
                `;n+=`</div>
            `}if(n+='<p class="shq-sr" role="status">',n+=b(this.count()),n+=`</p>

            `,this.notice)n+=`
              <p class="shq-notice" role="alert">`,n+=b(this.notice),n+=`</p>
            `;if(this.query.trim()&&this.results.length===0&&!this.pending&&!this.notice)n+=`
              <p class="shq-empty">No matches for "`,n+=b(this.query),n+=`".</p>
            `;if(this.results.length>0){n+=`
              <div id="shq-results" class="shq-results" role="listbox" aria-label="Results">
                `;for(let h of _(this.rows())){if(n+=`
                  <a
                    id="`,n+=b(h.id),n+=`"
                    role="option"
                    tabindex="-1"
                    aria-selected="`,n+=b(h.active?"true":"false"),n+=`"
                    class="`,n+=b(h.active?"shq-row shq-row-active":"shq-row"),n+=`"
                    data-idx="`,n+=b(h.idx),n+=`"
                    `,n+='data-stx-bind-0="'+(this._bindings.push([0,"href",h.href])-1)+'"',n+=`
                    `,n+='data-stx-on-click="'+(this._handlers.push((x)=>(typeof k==="function"?k:this.onSelectItem).call(this,x))-1)+'"',n+=`
                  >
                    <span class="shq-row-main">
                      <span class="shq-row-title">`,n+=T(h.titleHtml),n+=`</span>
                      `,h.subtitleHtml)n+=`
                        <span class="shq-row-sub">`,n+=T(h.subtitleHtml),n+=`</span>
                      `;n+=`</span>
                    <span class="shq-row-meta">
                      `;for(let x of _(h.badges))n+=`
                        <span class="shq-badge shq-badge-kind">`,n+=b(x),n+=`</span>
                      `;if(h.category)n+=`
                        <span class="shq-badge">`,n+=b(h.category),n+=`</span>
                      `;n+=`</span>
                  </a>
                `}n+=`</div>
            `}if(!this.hideBranding)n+=`
              <div class="shq-foot">
                <span aria-hidden="true">`,n+=b(this.count()),n+=`</span>
                <a href="https://searchhq.org/features/web-component" target="_top">Powered by <strong>SearchHQ</strong></a>
              </div>
            `;return n+="</div>",n}finally{this._scopeRenderDepth--}}}X(de,{tag:"searchhq-search-box",template:`<div class="shq-box">
    <div class="shq-bar">
      {{-- Drawn here because an icon font or stylesheet cannot reach into a shadow DOM. --}}
      <svg class="shq-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.8" />
        <path d="M13.2 13.2L16.5 16.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
      </svg>
      <input
        id="shq-box-input"
        type="text"
        inputmode="search"
        enterkeyhint="search"
        class="shq-input"
        role="combobox"
        aria-label="{{ this.label }}"
        aria-autocomplete="list"
        aria-controls="shq-results"
        aria-expanded="{{ this.results.length > 0 ? 'true' : 'false' }}"
        aria-activedescendant="{{ this.activeId() }}"
        value="{{ this.query }}"
        placeholder="{{ this.placeholder }}"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        data-stx-on-input="0"
        data-stx-on-compositionstart="1"
        data-stx-on-compositionend="2"
        data-stx-on-keydown="3"
      >
      @if(this.query)
        <button type="button" class="shq-clear" data-stx-on-click="4" aria-label="Clear search">&times;</button>
      @endif
      @if(this.tookMs >= 0)
        <span class="shq-metric">{{ this.tookMs }} ms</span>
      @endif
      @if(this.canToggleStem())
        <button
          type="button"
          class="{{ this.stemEnabled ? 'shq-stem shq-stem-on' : 'shq-stem' }}"
          aria-pressed="{{ this.stemEnabled ? 'true' : 'false' }}"
          data-stx-on-click="5"
        >Stemming</button>
      @endif
    </div>

    @if(this.suggestionList().length > 0)
      <div class="shq-chips" role="group" aria-label="Suggested searches">
        @foreach(this.suggestionList() as term)
          <button type="button" class="shq-chip" data-suggestion="{{ term }}" data-stx-on-click="6">{{ term }}</button>
        @endforeach
      </div>
    @endif

    @foreach(this.facetGroups() as group)
      <div class="shq-chips" role="group" aria-label="Narrow by {{ group.label }}">
        <span class="shq-chips-label">{{ group.label }}:</span>
        @foreach(group.chips as chip)
          <button
            type="button"
            class="{{ chip.class }}"
            data-key="{{ chip.key }}"
            data-facet="{{ chip.field }}"
            data-value="{{ chip.value }}"
            aria-pressed="{{ chip.on ? 'true' : 'false' }}"
            data-stx-on-click="7"
          >{{ chip.value }} <span class="shq-chip-count">{{ chip.count }}</span></button>
        @endforeach
      </div>
    @endforeach

    <p class="shq-sr" role="status">{{ this.count() }}</p>

    @if(this.notice)
      <p class="shq-notice" role="alert">{{ this.notice }}</p>
    @endif

    @if(this.query.trim() && this.results.length === 0 && !this.pending && !this.notice)
      <p class="shq-empty">No matches for "{{ this.query }}".</p>
    @endif

    @if(this.results.length > 0)
      <div id="shq-results" class="shq-results" role="listbox" aria-label="Results">
        @foreach(this.rows() as row)
          <a
            id="{{ row.id }}"
            role="option"
            tabindex="-1"
            aria-selected="{{ row.active ? 'true' : 'false' }}"
            class="{{ row.active ? 'shq-row shq-row-active' : 'shq-row' }}"
            data-idx="{{ row.idx }}"
            data-stx-bind-0=""
            data-stx-on-click="8"
          >
            <span class="shq-row-main">
              <span class="shq-row-title">{!! row.titleHtml !!}</span>
              @if(row.subtitleHtml)
                <span class="shq-row-sub">{!! row.subtitleHtml !!}</span>
              @endif
            </span>
            <span class="shq-row-meta">
              @foreach(row.badges as badge)
                <span class="shq-badge shq-badge-kind">{{ badge }}</span>
              @endforeach
              @if(row.category)
                <span class="shq-badge">{{ row.category }}</span>
              @endif
            </span>
          </a>
        @endforeach
      </div>
    @endif

    @if(!this.hideBranding)
      <div class="shq-foot">
        <span aria-hidden="true">{{ this.count() }}</span>
        <a href="https://searchhq.org/features/web-component" target="_top">Powered by <strong>SearchHQ</strong></a>
      </div>
    @endif
  </div>`,styles:`:host {
  --shq-font-sans: Geist, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --shq-font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  --shq-panel: #ffffff;
  --shq-surface: #f4f4f2;
  --shq-fg: #18181b;
  --shq-muted: #52525b;
  --shq-soft: #71717a;
  --shq-line: #e5e5e3;
  --shq-line-strong: #d4d4d0;
  --shq-accent: #c2410c;
  --shq-accent-soft: #fff7ed;
  --shq-accent-ink: #9a3412;
  --shq-accent-border: rgba(234, 88, 12, 0.28);
  --shq-success-bg: #ecfdf5;
  --shq-success-ink: #047857;
  --shq-radius: 14px;
  display: block;
  font-family: var(--shq-font-sans);
  color: var(--shq-fg);
}
:host([theme="dark"]),
:host([data-resolved-theme="dark"]) {
  --shq-panel: #121216;
  --shq-surface: #18181d;
  --shq-fg: #f4f4f5;
  --shq-muted: #a1a1aa;
  --shq-soft: #8f8f99;
  --shq-line: #27272d;
  --shq-line-strong: #3a3a44;
  --shq-accent: #fb923c;
  --shq-accent-soft: rgba(234, 88, 12, 0.16);
  --shq-accent-ink: #fdba74;
  --shq-accent-border: rgba(251, 146, 60, 0.34);
  --shq-success-bg: rgba(34, 197, 94, 0.15);
  --shq-success-ink: #4ade80;
}
* { box-sizing: border-box; }
.shq-box {
  overflow: hidden;
  background: var(--shq-panel);
  border: 1px solid var(--shq-line-strong);
  border-radius: var(--shq-radius);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
}
.shq-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--shq-line);
}
.shq-icon { width: 16px; height: 16px; flex-shrink: 0; color: var(--shq-accent); }
.shq-input {
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  color: var(--shq-fg);
  /* iOS zooms into a field with smaller text. */
  font: 400 16px/1.4 var(--shq-font-sans);
  outline: none;
}
.shq-input::placeholder { color: var(--shq-soft); }
.shq-bar:focus-within { box-shadow: inset 0 0 0 2px var(--shq-accent); }
.shq-box > .shq-bar:first-child { border-radius: var(--shq-radius) var(--shq-radius) 0 0; }
:is(button, a):focus-visible { outline: 2px solid var(--shq-accent); outline-offset: 2px; }
.shq-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.shq-metric {
  padding: 2px 7px;
  font: 600 10.5px/1.4 var(--shq-font-mono);
  color: var(--shq-success-ink);
  background: var(--shq-success-bg);
  border-radius: 999px;
}
.shq-stem {
  padding: 3px 7px;
  font: 500 10.5px/1.3 var(--shq-font-mono);
  color: var(--shq-muted);
  background: var(--shq-surface);
  border: 1px solid var(--shq-line);
  border-radius: 6px;
  cursor: pointer;
}
.shq-stem-on {
  color: var(--shq-accent-ink);
  background: var(--shq-accent-soft);
  border-color: var(--shq-accent-border);
}
.shq-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 14px;
  background: var(--shq-surface);
  border-bottom: 1px solid var(--shq-line);
}
.shq-chips-label { align-self: center; font-size: 11px; color: var(--shq-muted); }
.shq-chip {
  padding: 3px 8px;
  font: 500 11px/1.3 var(--shq-font-mono);
  color: var(--shq-muted);
  background: var(--shq-panel);
  border: 1px solid var(--shq-line);
  border-radius: 6px;
  cursor: pointer;
}
.shq-chip:hover { color: var(--shq-fg); border-color: var(--shq-line-strong); }
.shq-chip-on,
.shq-chip-on:hover { color: var(--shq-accent-ink); background: var(--shq-accent-soft); border-color: var(--shq-accent-border); }
.shq-chip-count { opacity: 0.75; }
.shq-notice {
  margin: 10px 14px;
  padding: 8px 10px;
  font-size: 12px;
  color: var(--shq-accent-ink);
  background: var(--shq-accent-soft);
  border: 1px solid var(--shq-accent-border);
  border-radius: 8px;
}
.shq-empty {
  margin: 0;
  padding: 18px 14px;
  font-size: 13px;
  color: var(--shq-muted);
}
.shq-results {
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.shq-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 10px;
  text-align: left;
  border: 1px solid transparent;
  border-radius: 9px;
  background: transparent;
  color: var(--shq-fg);
  text-decoration: none;
  cursor: pointer;
}
.shq-row:hover,
.shq-row-active {
  background: var(--shq-accent-soft);
  border-color: var(--shq-accent-border);
}
.shq-row-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}
.shq-badge-kind {
  color: var(--shq-accent-ink);
  background: var(--shq-accent-soft);
  border-color: var(--shq-accent-border);
}
.shq-mark {
  padding: 0 2px;
  border-radius: 3px;
  color: var(--shq-accent-ink);
  background: var(--shq-accent-soft);
  font-weight: 600;
}
.shq-clear {
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--shq-soft);
  font-size: 16px;
  cursor: pointer;
}
.shq-clear:hover { color: var(--shq-fg); background: var(--shq-surface); }
.shq-row-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.shq-row-title { font: 500 13.5px/1.35 var(--shq-font-sans); }
.shq-row-sub {
  font: 400 12px/1.35 var(--shq-font-sans);
  color: var(--shq-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.shq-badge {
  flex-shrink: 0;
  padding: 2px 8px;
  font: 500 10.5px/1.4 var(--shq-font-mono);
  color: var(--shq-muted);
  background: var(--shq-surface);
  border: 1px solid var(--shq-line);
  border-radius: 999px;
}
.shq-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 14px;
  font: 400 11px/1.3 var(--shq-font-mono);
  color: var(--shq-soft);
  background: var(--shq-surface);
  border-top: 1px solid var(--shq-line);
}
.shq-foot a { color: var(--shq-muted); text-decoration: none; }
.shq-foot strong { color: var(--shq-fg); }`,shadowMode:"open",progressive:!0,properties:{endpoint:{type:"string",default:"",reflect:!0},collection:{type:"string",default:"documents",reflect:!0},apiKey:{type:"string",default:"",reflect:!0},protocol:{type:"string",default:"auto",reflect:!0},placeholder:{type:"string",default:"Search...",reflect:!0},theme:{type:"string",default:"auto",reflect:!0},stem:{type:"string",default:"en",reflect:!0},typos:{type:"number",default:1,reflect:!0},queryBy:{type:"string",default:"title,subtitle",reflect:!0},titleField:{type:"string",default:"title",reflect:!0},subtitleField:{type:"string",default:"subtitle",reflect:!0},urlField:{type:"string",default:"url",reflect:!0},categoryField:{type:"string",default:"category",reflect:!0},filter:{type:"string",default:"",reflect:!0},facets:{type:"string",default:"",reflect:!0},items:{type:"string",default:"",reflect:!0},suggestions:{type:"string",default:"",reflect:!0},label:{type:"string",default:"Search",reflect:!0},hideBranding:{type:"boolean",default:!1,reflect:!0},query:{type:"string",default:"",attribute:!1,reflect:!1},results:{type:"array",default:[],attribute:!1,reflect:!1},pending:{type:"boolean",default:!1,attribute:!1,reflect:!1},tookMs:{type:"number",default:-1,attribute:!1,reflect:!1},totalFound:{type:"number",default:0,attribute:!1,reflect:!1},notice:{type:"string",default:"",attribute:!1,reflect:!1},facetCounts:{type:"array",default:[],attribute:!1,reflect:!1},chosen:{type:"array",default:[],attribute:!1,reflect:!1},stemEnabled:{type:"boolean",default:!0,attribute:!1,reflect:!1},activeIdx:{type:"number",default:0,attribute:!1,reflect:!1}},eventTypes:["click","compositionend","compositionstart","input","keydown"],bindings:[{id:0,name:"href",expression:"row.href"}]});var St=de;export{de as SearchBox,St as SearchBoxElement,ue as SearchPalette,kt as SearchPaletteElement};
