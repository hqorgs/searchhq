var ye=globalThis.HTMLElement||class{},ve=(e)=>String(e??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#039;"),W=(e,t)=>{let s=t.trim().split(".");if(s[0]==="this")s.shift();if(!s.length)return e;let o=s.shift(),i=e._values&&Object.prototype.hasOwnProperty.call(e._values,o)?e._values[o]:e[o];for(let d of s)i=i?.[d];return typeof i==="function"?i.call(e):i},qe=(e,t,s)=>{if(e===null)return t==="boolean"?!1:s;if(t==="boolean")return e!=="false"&&e!=="0";if(t==="number")return Number(e);if(t==="object"||t==="array")try{return JSON.parse(e)}catch{return s}return e},Ge=(e,t)=>{if(e==null||e===!1)return null;if(t==="boolean")return"";if(t==="object"||t==="array")return JSON.stringify(e);return String(e)},Ve=(e,t)=>{if(e==null||t!=="object"&&t!=="array")return e;if(typeof structuredClone==="function")return structuredClone(e);return JSON.parse(JSON.stringify(e))},ce=(e)=>Ve(e.default??{string:"",number:0,boolean:!1,object:{},array:[]}[e.type],e.type);class K extends ye{static definition={};static get observedAttributes(){return this.definition.observedAttributes||[]}constructor(){super();this._values=Object.create(null),this._reflecting=!1,this._connected=!1,this._hasConnected=!1,this._initializing=!1,this._updatePending=!1,this._listeners=new Map,this._scopeStates=[],this._scopeDerived=[],this._scopeEffects=[],this._scopeSubscriptions=[],this._scopeMounts=[],this._scopeDestroys=[],this._scopeConnectionDestroys=[],this._scopeMountCleanups=[];let e=this.constructor.definition;for(let[t,s]of Object.entries(e.properties||{}))this._values[t]=ce(s);if(e.shadowMode&&this.attachShadow&&!this.shadowRoot)this._closedRoot=this.attachShadow({mode:e.shadowMode})}get updateComplete(){return this._updateComplete||Promise.resolve()}get renderRoot(){return this._closedRoot||this.shadowRoot||this}connectedCallback(){if(this._connected)return;this._connected=!0,this._initializing=!0;let e=this.constructor.definition;for(let[i,d]of Object.entries(e.properties||{})){let l=d.attribute===!1?null:d.attribute||i.replace(/[A-Z]/g,(u)=>"-"+u.toLowerCase());if(l&&this.hasAttribute?.(l))this._values[i]=qe(this.getAttribute(l),d.type,ce(d))}for(let i of Object.keys(e.properties||{}))this._upgradeProperty(i);this._initializing=!1;let s=[...this.renderRoot.childNodes||[]].some((i)=>i.nodeType!==3||i.textContent.trim()),o=!this._hasConnected;if(!(o&&e.progressive&&s))this._render();else{if(typeof this.render==="function")this.render(he);this._upgradeDeclarativeEvents()}if(this._bindEvents(),o)this._hasConnected=!0,this.setAttribute?.("hydrated",""),this.dispatchEvent?.(new CustomEvent("stx:hydrated",{bubbles:!0,composed:!0}));this._runScopeMounts();try{this.onConnect?.()}catch(i){console.error("[stx] onConnect failed",i)}}disconnectedCallback(){this._connected=!1;try{this.onDisconnect?.()}catch(e){console.error("[stx] onDisconnect failed",e)}finally{this._disposeScopeEffects();for(let e of this._scopeSubscriptions.splice(0))try{e?.()}catch(t){console.error("[stx] scope subscription cleanup failed",t)}for(let e of[...this._scopeDestroys.splice(0),...this._scopeConnectionDestroys.splice(0),...this._scopeMountCleanups.splice(0)])try{e()}catch(t){console.error("[stx] scope cleanup failed",t)}for(let[e,t]of this._listeners)if(typeof t==="function")this.renderRoot.removeEventListener(e,t);else this.renderRoot.removeEventListener(e,t.listener,t.capture);this._listeners.clear()}}attributeChangedCallback(e,t,s){if(t===s||this._reflecting)return;let o=this.constructor.definition,i=o.attributeToProperty?.[e];if(!i)return;let d=o.properties[i],l=qe(s,d.type,ce(d));if(!Object.is(this._values[i],l))this._values[i]=l,this.requestUpdate()}_props(){return this._values}requestUpdate(){if(!this._connected||this._initializing||this._updatePending)return this.updateComplete;return this._updatePending=!0,this._updateComplete=new Promise((e)=>{queueMicrotask(()=>{if(this._updatePending=!1,this._connected)this._render();e()})}),this._updateComplete}emit(e,t,s={}){return this.dispatchEvent(new CustomEvent(e,{detail:t,bubbles:!0,composed:!0,...s}))}_disposeScopeEffects(){for(let e of this._scopeEffects.splice(0))try{e()}catch(t){console.error("[stx] effect cleanup failed",t)}}_runScopeMounts(){for(let e of this._scopeMounts)try{let t=e();if(typeof t==="function")this._scopeMountCleanups.push(t)}catch(t){console.error("[stx] onMount failed",t)}}_emitScope(e,...t){return this.emit(e,t.length===1?t[0]:t,{cancelable:!0})}_callScopeMethod(e,t){if(!this._scopeRenderDepth&&(!this._scopeMethods||this._updatePending))this.render(he);return this._scopeMethods[e].apply(this,t)}_upgradeProperty(e){if(!Object.prototype.hasOwnProperty.call(this,e))return;let t=this[e];delete this[e],this[e]=t}_upgradeDeclarativeEvents(){for(let e of this.renderRoot.querySelectorAll?.("*")||[]){let t=e.getAttributeNames?.()||[...e.attributes||[]].filter(Boolean).map((s)=>s.name);for(let s of t){if(!s?.startsWith("@"))continue;let[o,...i]=s.slice(1).split(".");if(e.setAttribute("data-stx-on-"+o,e.getAttribute(s)),i.length)e.setAttribute("data-stx-mod-"+o,i.join(" "));e.removeAttribute(s)}}}_bindEvents(){let e=new Set(["focus","blur","mouseenter","mouseleave","scroll","load","error"]);for(let t of this.constructor.definition.eventTypes||[]){if(this._listeners.has(t))continue;let s=e.has(t),o=(i)=>{let d="[data-stx-on-"+t+"]",l=i.target?.closest?.(d);if(!l||!this.renderRoot.contains(l))return;let u=(l.getAttribute("data-stx-mod-"+t)||"").split(" ");if(u.includes("self")&&l!==i.target)return;if(u.includes("prevent"))i.preventDefault();if(u.includes("stop"))i.stopPropagation();let h=l.getAttribute("data-stx-on-"+t);if(this._handlers?.[h])this._handlers[h](i);else if(typeof this[h]==="function")this[h](i)};this.renderRoot.addEventListener(t,o,s),this._listeners.set(t,{listener:o,capture:s})}}_render(){let e=this.constructor.definition,t=this.renderRoot,s=t.activeElement||(t.contains?.(globalThis.document?.activeElement)?globalThis.document.activeElement:null),o=s?.getAttribute?.("data-key")?"data-key":s?.id?"id":"name",i=s?.getAttribute?.(o),d=o==="name"&&s?.type==="radio"?s.value:null,l=s?.selectionStart,u=s?.selectionEnd,h=Number.isInteger(l)&&Number.isInteger(u)?[l,u,s.selectionDirection]:null,b=typeof this.render==="function"?this.render(he):e.template.replace(new RegExp("\\{!!\\s*([\\w$.]+)\\s*!!\\}","g"),(f,m)=>String(W(this,m)??"")).replace(new RegExp("\\{\\{\\s*([\\w$.]+)\\s*\\}\\}","g"),(f,m)=>ve(W(this,m)));if(e.shadowMode&&e.styles)b="<style>"+e.styles+"</style>"+b;if(t.innerHTML=b,this._applyBindings(),this._bindEvents(),i){let f=globalThis.CSS?.escape?globalThis.CSS.escape(i):i.replace(/["\\]/g,"$&"),m="["+o+'="'+f+'"]',y=d===null?t.querySelector(m):[...t.querySelectorAll(m)].find((x)=>x.type==="radio"&&x.value===d);if(y?.focus?.(),h&&Number.isInteger(y?.selectionStart)&&Number.isInteger(y?.selectionEnd)&&typeof y?.setSelectionRange==="function")y.setSelectionRange(h[0],h[1],h[2]||"none")}this.dispatchEvent?.(new CustomEvent("stx:updated",{bubbles:!1}))}_applyBindingValue(e,t,s){if(t==="class")e.className=s||"";else if(t==="style"&&s!==null&&typeof s==="object")Object.assign(e.style,s);else if(typeof s==="boolean"){if(e.toggleAttribute(t,s),t in e)e[t]=s}else if(s==null||s===!1)e.removeAttribute(t);else e.setAttribute(t,String(s))}_applyBindings(){if(Array.isArray(this._bindings)){for(let e=0;e<this._bindings.length;e++){let[t,s,o]=this._bindings[e],i=this.renderRoot.querySelector("[data-stx-bind-"+t+'="'+e+'"]');if(!i)continue;this._applyBindingValue(i,s,o)}return}for(let e of this.constructor.definition.bindings||[]){let t=this.renderRoot.querySelector("[data-stx-bind-"+e.id+"]");if(!t)continue;this._applyBindingValue(t,e.name,W(this,e.expression))}}}var he={escape:ve,raw:(e)=>String(e??""),values:(e)=>e==null?[]:e[Symbol.iterator]?e:Object.values(e),entries:(e)=>e==null?[]:Array.isArray(e)?e.entries():Object.entries(e),valueAt:W};function J(e,t){let s=t.properties||{},o={},i=[];for(let[l,u]of Object.entries(s)){let h=u.attribute===!1?null:u.attribute||l.replace(/[A-Z]/g,(b)=>"-"+b.toLowerCase());if(h)o[h]=l,i.push(h);if(l in ye.prototype){if(!h)throw TypeError('STX prop "'+l+'" overlaps the native DOM API and needs an attribute binding');continue}Object.defineProperty(e.prototype,l,{configurable:!0,enumerable:!0,get(){return this._values[l]},set(b){let f=this._values[l];if(Object.is(f,b))return;if(this._values[l]=b,u.reflect&&h&&!this._reflecting){let m=Ge(b,u.type);if(this._reflecting=!0,m===null)this.removeAttribute(h);else this.setAttribute(h,m);this._reflecting=!1}this.requestUpdate(),this.dispatchEvent?.(new CustomEvent(l+"-changed",{detail:{value:b,oldValue:f},bubbles:!0,composed:!0}))}})}e.definition={...t,attributeToProperty:o,observedAttributes:i};let d=globalThis.customElements||globalThis.window?.customElements;if(d&&!d.get(t.tag))d.define(t.tag,e);return e}function Ye(e){if(Array.isArray(e))return e.filter(D).map(xe);if(typeof e!=="string")return[];let t=e.trim();if(!t)return[];try{let s=t.startsWith("%5B")||t.startsWith("%7B")?decodeURIComponent(t):t,o=JSON.parse(s);return Array.isArray(o)?o.filter(D).map(xe):[]}catch{return[]}}function Y(e){if(Array.isArray(e))return e.map((t)=>String(t).trim()).filter(Boolean);if(typeof e!=="string")return[];return e.split(",").map((t)=>t.trim()).filter(Boolean)}function D(e){return Boolean(e)&&typeof e==="object"&&!Array.isArray(e)}function xe(e,t){return{id:String(e.id??`local-${t}`),title:String(e.title??e.name??""),subtitle:e.subtitle?String(e.subtitle):e.description?String(e.description):void 0,category:e.category?String(e.category):void 0,href:e.href?String(e.href):e.url?String(e.url):void 0,keywords:e.keywords?String(e.keywords):void 0,badges:Array.isArray(e.badges)?e.badges.map(String):void 0,source:"local"}}function Xe(e,t,s=8){let o=t.trim().toLowerCase();if(!o)return e.slice(0,s);let i=o.split(/\s+/).filter(Boolean),d=[];for(let l of e){let u=l.title.toLowerCase(),h=`${u} ${l.subtitle??""} ${l.category??""} ${l.keywords??""}`.toLowerCase();if(!i.every((f)=>h.includes(f)))continue;let b=1;if(u===o)b+=20;else if(u.startsWith(o))b+=12;else if(u.includes(o))b+=6;d.push({item:l,score:b})}return d.sort((l,u)=>u.score-l.score),d.slice(0,s).map((l)=>l.item)}function O(e,t){let s=String(t||"auto").toLowerCase();if(s==="native"||s==="typesense"||s==="meilisearch"||s==="demo")return s;if(e.includes("/api/demo/search"))return"demo";if(e.includes("/indexes/"))return"meilisearch";if(e.includes("/collections/")&&e.includes("/documents/search"))return"typesense";return"native"}function Ce(e){let t=e?.trim();if(!t)return!1;let s=globalThis.location?.href??"https://site.invalid/";try{let o=new URL(t,s);if(o.protocol!=="http:"&&o.protocol!=="https:")return!1;return/^https?:\/\//i.test(t)||o.origin===new URL(s).origin}catch{return!1}}function de(e){return e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function ke(e,t){let s=String(t||"").split(/\s+/).filter((o)=>o.length>=2).slice(0,5).sort((o,i)=>i.length-o.length).map((o)=>o.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));if(!s.length)return de(String(e||""));return String(e||"").split(new RegExp(`(${s.join("|")})`,"gi")).map((o,i)=>i%2?`<mark class="shq-mark">${de(o)}</mark>`:de(o)).join("")}function V(e){try{let t=globalThis.localStorage?.getItem(e);if(!t)return[];let s=JSON.parse(t);return Array.isArray(s)?s.filter((o)=>typeof o==="string"&&o.trim().length>0).slice(0,4):[]}catch{return[]}}function Me(e,t){let s=t.trim();if(s.length<2)return V(e);let o=V(e).filter((d)=>d.toLowerCase()!==s.toLowerCase()),i=[s,...o].slice(0,4);try{globalThis.localStorage?.setItem(e,JSON.stringify(i))}catch{}return i}function Ee(e){try{globalThis.localStorage?.removeItem(e)}catch{}}function Ze(e){let t=String(e||"auto").toLowerCase();if(t==="dark"||t==="light")return t;let s=globalThis.document;if(s?.documentElement){if(s.documentElement.classList.contains("dark"))return"dark";if(s.documentElement.getAttribute("data-theme")==="dark")return"dark";if(s.documentElement.classList.contains("light")||s.documentElement.getAttribute("data-theme")==="light")return"light";if(typeof globalThis.getComputedStyle==="function"){let o=globalThis.getComputedStyle(s.documentElement).colorScheme?.trim().toLowerCase();if(o==="light")return"light";if(o==="dark")return"dark"}}if(typeof globalThis.matchMedia==="function"&&globalThis.matchMedia("(prefers-color-scheme: dark)").matches)return"dark";return"light"}function G(e,t,s){for(let o of[t,...s]){let i=e[o];if(typeof i==="string"&&i.trim())return i.trim()}return""}var et={native:(e)=>`/v1/collections/${e}/search`,typesense:(e)=>`/collections/${e}/documents/search`,meilisearch:(e)=>`/indexes/${e}/search`},tt=/\/(?:v1\/collections\/[^/]+\/search|collections\/[^/]+\/documents\/search|indexes\/[^/]+\/search)$/;function ue(e,t,s){let o=e.trim().replace(/\/+$/,"");return tt.test(o)?o:`${o}${et[t](encodeURIComponent(s))}`}async function st(e){let t=e.endpoint.trim().replace(/\/+$/,"");if(!t)return{hits:[],found:0,tookMs:0};if(!t.startsWith("/")&&!/^https?:\/\//i.test(t))throw Error("SearchHQ endpoint must be a relative path or HTTP(S) URL.");let s=O(t,e.protocol),o=(e.collection||"documents").trim(),i=e.limit??6,d=e.titleField||"title",l=e.subtitleField||"subtitle",u=e.urlField||"url",h=e.categoryField||"category",b=performance.now(),f=t,m={Accept:"application/json"},y={method:"GET",headers:m,signal:e.signal};if(s==="demo"){let S=new URLSearchParams({q:e.query,stem:e.stem||"en",typos:String(e.typos??1)});f=`${t}${t.includes("?")?"&":"?"}${S.toString()}`}else if(s==="typesense"){let S=new URLSearchParams({q:e.query,query_by:e.queryBy||`${d},${l}`,per_page:String(i)});if(f=`${ue(t,s,o)}?${S.toString()}`,e.apiKey)m["X-TYPESENSE-API-KEY"]=e.apiKey}else if(s==="meilisearch"){if(f=ue(t,s,o),y.method="POST",m["Content-Type"]="application/json",e.apiKey)m.Authorization=`Bearer ${e.apiKey}`;y.body=JSON.stringify({q:e.query,limit:i})}else{if(f=ue(t,s,o),y.method="POST",m["Content-Type"]="application/json",e.apiKey)m.Authorization=`Bearer ${e.apiKey}`;y.body=JSON.stringify({q:e.query,limit:i,typos:e.typos??1})}let x=await fetch(f,y),k=await x.json().catch(()=>null);if(!x.ok){let S=k?.error?.message||k?.message||`Search request failed (${x.status})`;throw Error(String(S))}let _=Math.max(0.1,Number((performance.now()-b).toFixed(1))),v=D(k?.data)?k.data:D(k)?k:{};if(!Array.isArray(v.hits))throw Error("The endpoint did not answer with search results.");let q=v.hits,E=Number(v.found??v.estimatedTotalHits??q.length),C=Number(v.took_ms??v.search_time_ms??v.processingTimeMs??_);return{hits:q.slice(0,i).map((S,A)=>{let T=D(S)?S:{},w=D(T.document)?T.document:T,R=G(w,d,["title","name","heading","id"])||`Result #${A+1}`,I=G(w,l,["subtitle","description","excerpt","body","city"]),g=G(w,u,["url","href","path","permalink"]),F=G(w,h,["category","type","section","group"]);return{id:String(T.id??w.id??`live-${A}`),title:R,subtitle:I||void 0,href:g||void 0,category:F||void 0,source:"live"}}),found:E,tookMs:C}}var Se=new WeakMap;function P(e){let t=Se.get(e);if(!t)t={composing:!1},Se.set(e,t);return t}var we="Search is not working right now. Try again in a moment.",rt=80;function _e(e){let t=P(e),s=String(e.items||"");if(t.itemsRaw!==s||!t.items)t.itemsRaw=s,t.items=Ye(s);return t.items}function pe(e,t,s,o=!1){return e.dispatchEvent(new CustomEvent(t,{detail:s,bubbles:!0,composed:!0,cancelable:o}))}function H(e){let t=P(e);t.request?.abort(),t.request=void 0,t.held=void 0,clearTimeout(t.timer)}function X(e,t,{idleItems:s,fallbackHref:o}){H(e);let i=P(e),d=t.trim(),l=d?Xe(_e(e),d,6):_e(e).slice(0,s),u=String(e.endpoint||"").trim();if(e.query=t,e.activeIdx=0,e.results=l,e.totalFound=l.length,e.tookMs=-1,e.notice="",e.pending=Boolean(d&&u),!e.pending)return;let h=new AbortController;i.request=h;let b=(f)=>{if(i.request!==h)return;let m=()=>{i.request=void 0,e.pending=!1,f()};if(i.composing)i.held=m;else m()};i.timer=setTimeout(async()=>{try{let f=await st({endpoint:u,collection:e.collection,apiKey:e.apiKey,protocol:e.protocol,query:d,limit:6,stem:e.stemEnabled?e.stem||"en":"none",typos:Number(e.typos??1),queryBy:e.queryBy,titleField:e.titleField,subtitleField:e.subtitleField,urlField:e.urlField,categoryField:e.categoryField,signal:h.signal});b(()=>{let m=o?`${o}${o.includes("?")?"&":"?"}q=${encodeURIComponent(d)}`:void 0;e.results=[...l,...f.hits.map((y)=>({...y,href:y.href||m}))],e.tookMs=f.tookMs,e.totalFound=f.found+l.length,pe(e,"searchhq:results",{query:d,hits:f.hits,found:f.found,tookMs:f.tookMs})})}catch(f){b(()=>{e.notice=we,pe(e,"searchhq:error",{message:f instanceof Error?f.message:we,query:d})})}},rt)}function Z(e){return e.isComposing||e.keyCode===229}function ee(e){P(e).composing=!0}function te(e){let t=P(e);t.composing=!1,t.held?.(),t.held=void 0}var fe=(e)=>e.results;function se(e){return fe(e).map((t,s)=>({idx:s,id:`shq-option-${s}`,active:s===e.activeIdx,href:Ce(t.href)?t.href:null,titleHtml:ke(t.title,e.query),subtitleHtml:t.subtitle?ke(t.subtitle,e.query):"",category:t.category??"",badges:t.badges??[],live:t.source==="live"}))}function re(e,t){let s=fe(e).length;if(s)e.activeIdx=(e.activeIdx+t+s)%s}function N(e){let t=e.target?.closest?.("[data-idx]");return Number(t?.getAttribute("data-idx")??-1)}function j(e,t,s){let o=fe(e)[t];if(!o)return!1;let i=pe(e,"searchhq:select",{item:o,query:e.query,source:o.source??"live"},!0);if(s instanceof MouseEvent&&(s.metaKey||s.ctrlKey||s.shiftKey)){if(!i)s.preventDefault();return!1}if(s.preventDefault(),i&&Ce(o.href))globalThis.location.assign(o.href);return!0}function oe(e){if(e.pending||e.notice||!e.query.trim())return"";return e.totalFound===1?"1 result":`${e.totalFound} results`}function ne(e){let t=()=>{let i=Ze(e.theme);if(e.getAttribute("data-resolved-theme")!==i)e.setAttribute("data-resolved-theme",i)};t(),e.addEventListener("stx:updated",t);let s=new MutationObserver(t);s.observe(document.documentElement,{attributes:!0,attributeFilter:["class","data-theme"]});let o=matchMedia("(prefers-color-scheme: dark)");return o.addEventListener("change",t),()=>{e.removeEventListener("stx:updated",t),s.disconnect(),o.removeEventListener("change",t)}}var Le=new WeakMap;function Q(e){let t=Le.get(e);if(!t)t={caret:0},Le.set(e,t);return t}var U=(e,t)=>e.shadowRoot?.querySelector(t)??null;function z(e,t){Q(e).caret=t}function ot(e){let t=Q(e),s=document.activeElement;t.caret=0,t.opener=s instanceof HTMLElement&&s!==document.body&&s!==e?s:void 0,t.unlock??=it(e)}function Ae(e){let t=Q(e);t.unlock?.(),t.unlock=void 0,e.updateComplete.then(()=>{if(e.isConnected)(t.opener?.isConnected?t.opener:U(e,".shq-trigger"))?.focus();t.opener=void 0})}function nt(e){let t=U(e,"#shq-dialog");if(!t||!e.opened)return;if(!t.open)t.showModal();let s=U(e,"#shq-input");s?.focus(),s?.setSelectionRange(Q(e).caret,Q(e).caret),U(e,".shq-item-active")?.scrollIntoView({block:"nearest"})}function it(e){let{documentElement:t,body:s}=document,o={root:t.style.overflow,body:s.style.overflow,padding:s.style.paddingRight},i=Math.max(0,globalThis.innerWidth-t.clientWidth),d=Number.parseFloat(getComputedStyle(s).paddingRight)||0;if(t.style.overflow="hidden",s.style.overflow="hidden",i)s.style.paddingRight=`${d+i}px`;let l=(u)=>{let h=U(e,".shq-body");if(h&&u.composedPath().includes(h)&&h.scrollHeight>h.clientHeight){if(!(u instanceof WheelEvent))return;if(!(u.deltaY<0?h.scrollTop<=0:h.scrollTop+h.clientHeight>=h.scrollHeight-1))return}u.preventDefault()};return globalThis.addEventListener("wheel",l,{passive:!1}),globalThis.addEventListener("touchmove",l,{passive:!1}),e.setAttribute("data-open","true"),()=>{globalThis.removeEventListener("wheel",l),globalThis.removeEventListener("touchmove",l),t.style.overflow=o.root,s.style.overflow=o.body,s.style.paddingRight=o.padding,e.removeAttribute("data-open")}}function Te(e){let t=String(e.shortcut??"").trim().toLowerCase();return t==="none"?"":t}function at(e){let t=Te(e);if(!t||t==="/")return t;return/mac|iphone|ipad/i.test(navigator.platform)?`⌘${t.toUpperCase()}`:`Ctrl ${t.toUpperCase()}`}function lt(e,t){let s=Te(e);if(!s)return!1;if(s!=="/")return(t.metaKey||t.ctrlKey)&&!t.altKey&&t.key.toLowerCase()===s;let o=t.composedPath()[0];return!(o instanceof HTMLElement&&(o.isContentEditable||o.matches("input, textarea, select")))&&t.key==="/"&&!t.metaKey&&!t.ctrlKey&&!t.altKey}class ie extends K{suggestionList(...e){return this._callScopeMethod("suggestionList",e)}recentList(...e){return this._callScopeMethod("recentList",e)}rows(...e){return this._callScopeMethod("rows",e)}count(...e){return this._callScopeMethod("count",e)}activeId(...e){return this._callScopeMethod("activeId",e)}shortcutBadge(...e){return this._callScopeMethod("shortcutBadge",e)}recentKey(...e){return this._callScopeMethod("recentKey",e)}clearHistory(...e){return this._callScopeMethod("clearHistory",e)}onConnect(...e){return this._callScopeMethod("onConnect",e)}onDisconnect(...e){return this._callScopeMethod("onDisconnect",e)}runSearch(...e){return this._callScopeMethod("runSearch",e)}open(...e){return this._callScopeMethod("open",e)}close(...e){return this._callScopeMethod("close",e)}onDialogCancel(...e){return this._callScopeMethod("onDialogCancel",e)}onDialogClick(...e){return this._callScopeMethod("onDialogClick",e)}onInput(...e){return this._callScopeMethod("onInput",e)}onComposeStart(...e){return this._callScopeMethod("onComposeStart",e)}onComposeEnd(...e){return this._callScopeMethod("onComposeEnd",e)}clearQuery(...e){return this._callScopeMethod("clearQuery",e)}pickSuggestion(...e){return this._callScopeMethod("pickSuggestion",e)}canToggleStem(...e){return this._callScopeMethod("canToggleStem",e)}toggleStem(...e){return this._callScopeMethod("toggleStem",e)}choose(...e){return this._callScopeMethod("choose",e)}onSelectItem(...e){return this._callScopeMethod("onSelectItem",e)}onHoverItem(...e){return this._callScopeMethod("onHoverItem",e)}onKeydown(...e){return this._callScopeMethod("onKeydown",e)}render(e){this._scopeRenderDepth=(this._scopeRenderDepth||0)+1;try{let t=function(){return Y(this.suggestions)},s=function(){return this.recent},o=function(){return se(this)},i=function(){return oe(this)},d=function(){return this.results.length>0?`shq-option-${this.activeIdx}`:""},l=function(){return at(this)},u=function(){return`searchhq:recent:${this.collection||"default"}`},h=function(){Ee(this.recentKey()),this.recent=[]},b=function(){this.stemEnabled=String(this.stem||"en").toLowerCase()!=="none";let a=ne(this),p=()=>nt(this),be=(me)=>{if(!lt(this,me))return;if(me.preventDefault(),this.opened)this.close();else this.open()};this.addEventListener("stx:updated",p),globalThis.addEventListener("keydown",be),ge.set(this,()=>{a(),this.removeEventListener("stx:updated",p),globalThis.removeEventListener("keydown",be)})},f=function(){ge.get(this)?.(),H(this),this.opened=!1,Ae(this)},m=function(a){X(this,a,{idleItems:8,fallbackHref:this.fallbackHref})},y=function(){if(this.opened)return;this.recent=this.noHistory?[]:V(this.recentKey()),this.runSearch(""),ot(this),this.opened=!0,this.emit("searchhq:open",{endpoint:this.endpoint,collection:this.collection})},x=function(){if(!this.opened)return;H(this),this.pending=!1,this.opened=!1,Ae(this),this.emit("searchhq:close",{})},k=function(a){a.preventDefault(),this.close()},_=function(a){if(a.target.id==="shq-dialog")this.close()},v=function(a){let p=a.target;if(a.isComposing)return;z(this,p.selectionStart??p.value.length),this.runSearch(p.value)},q=function(){ee(this)},E=function(a){let p=a.target;te(this),z(this,p.selectionStart??p.value.length),this.runSearch(p.value)},C=function(){z(this,0),this.runSearch("")},L=function(a){let p=a.target.closest("[data-suggestion]")?.getAttribute("data-suggestion");if(!p)return;z(this,p.length),this.runSearch(p)},S=function(){return this.endpoint!==""&&O(this.endpoint,this.protocol)==="demo"},A=function(){if(this.stemEnabled=!this.stemEnabled,this.query.trim())this.runSearch(this.query)},T=function(a,p){if(!this.results[a])return;if(!this.noHistory&&this.query.trim().length>=2)Me(this.recentKey(),this.query);if(j(this,a,p))this.close()},w=function(a){this.choose(N(a),a)},R=function(a){let p=N(a);if(p>=0&&p!==this.activeIdx)this.activeIdx=p},I=function(a){if(Z(a))return;if(a.key==="Escape")a.preventDefault(),this.close();else if(a.key==="ArrowDown"||a.key==="ArrowUp"){a.preventDefault();let p=a.target;z(this,p.selectionStart??p.value.length),re(this,a.key==="ArrowDown"?1:-1)}else if(a.key==="Enter")this.choose(this.activeIdx,a)},{escape:g,raw:F,values:B,entries:Re,valueAt:Ie}=e,{endpoint:De,collection:He,apiKey:Fe,protocol:Be,placeholder:Ke,buttonLabel:$e,ariaLabel:Oe,shortcut:Pe,theme:Ne,stem:je,typos:ze,queryBy:Ue,titleField:Qe,subtitleField:We,urlField:Je,categoryField:le,items:n,suggestions:c,fallbackHref:M,hideBranding:dt,noHistory:ut,hideTrigger:pt,opened:ft,query:gt,activeIdx:bt,results:mt,pending:qt,tookMs:yt,totalFound:vt,notice:xt,stemEnabled:kt,recent:St}=this._props(),ge=new WeakMap;this._scopeMethods={suggestionList:t,recentList:s,rows:o,count:i,activeId:d,shortcutBadge:l,recentKey:u,clearHistory:h,onConnect:b,onDisconnect:f,runSearch:m,open:y,close:x,onDialogCancel:k,onDialogClick:_,onInput:v,onComposeStart:q,onComposeEnd:E,clearQuery:C,pickSuggestion:L,canToggleStem:S,toggleStem:A,choose:T,onSelectItem:w,onHoverItem:R,onKeydown:I},this._handlers=[],this._bindings=[];let r="";if(!this.hideTrigger){if(r+=`
            <button
              type="button"
              class="shq-trigger"
              `,r+='data-stx-on-click="'+(this._handlers.push((a)=>(typeof y==="function"?y:this.open).call(this,a))-1)+'"',r+=`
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
              `,r+='data-stx-on-cancel="'+(this._handlers.push((a)=>(typeof k==="function"?k:this.onDialogCancel).call(this,a))-1)+'"',r+=`
              `,r+='data-stx-on-click="'+(this._handlers.push((a)=>(typeof _==="function"?_:this.onDialogClick).call(this,a))-1)+'"',r+=`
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
                    `,r+='data-stx-on-input="'+(this._handlers.push((a)=>(typeof v==="function"?v:this.onInput).call(this,a))-1)+'"',r+=`
                    `,r+='data-stx-on-compositionstart="'+(this._handlers.push((a)=>(typeof q==="function"?q:this.onComposeStart).call(this,a))-1)+'"',r+=`
                    `,r+='data-stx-on-compositionend="'+(this._handlers.push((a)=>(typeof E==="function"?E:this.onComposeEnd).call(this,a))-1)+'"',r+=`
                    `,r+='data-stx-on-keydown="'+(this._handlers.push((a)=>(typeof I==="function"?I:this.onKeydown).call(this,a))-1)+'"',r+=`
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
                      `,r+='data-stx-on-click="'+(this._handlers.push((a)=>(typeof A==="function"?A:this.toggleStem).call(this,a))-1)+'"',r+=`
                    >Stemming</button>
                  `;if(this.query)r+=`
                    <button type="button" class="shq-clear" `,r+='data-stx-on-click="'+(this._handlers.push((a)=>(typeof C==="function"?C:this.clearQuery).call(this,a))-1)+'"',r+=` aria-label="Clear search">&times;</button>
                  `;if(r+='<button type="button" class="shq-esc" ',r+='data-stx-on-click="'+(this._handlers.push((a)=>(typeof x==="function"?x:this.close).call(this,a))-1)+'"',r+=` aria-label="Close search">ESC</button>
                </div>

                `,!this.query&&this.recentList().length>0){r+=`
                  <div class="shq-chips" role="group" aria-label="Recent searches">
                    <span class="shq-chips-label">Recent:</span>
                    `;for(let a of B(this.recentList()))r+=`
                      <button type="button" class="shq-chip" data-suggestion="`,r+=g(a),r+='" ',r+='data-stx-on-click="'+(this._handlers.push((p)=>(typeof L==="function"?L:this.pickSuggestion).call(this,p))-1)+'"',r+=">",r+=g(a),r+=`</button>
                    `;r+='<button type="button" class="shq-history-clear" ',r+='data-stx-on-click="'+(this._handlers.push((a)=>(typeof h==="function"?h:this.clearHistory).call(this,a))-1)+'"',r+=`>Clear</button>
                  </div>
                `}if(!this.query&&this.suggestionList().length>0){r+=`
                  <div class="shq-chips" role="group" aria-label="Suggested searches">
                    <span class="shq-chips-label">Try:</span>
                    `;for(let a of B(this.suggestionList()))r+=`
                      <button type="button" class="shq-chip" data-suggestion="`,r+=g(a),r+='" ',r+='data-stx-on-click="'+(this._handlers.push((p)=>(typeof L==="function"?L:this.pickSuggestion).call(this,p))-1)+'"',r+=">",r+=g(a),r+=`</button>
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
                      `;for(let a of B(this.rows())){if(r+=`
                        <a
                          id="`,r+=g(a.id),r+=`"
                          role="option"
                          tabindex="-1"
                          aria-selected="`,r+=g(a.active?"true":"false"),r+=`"
                          class="`,r+=g(a.active?"shq-item shq-item-active":"shq-item"),r+=`"
                          data-idx="`,r+=g(a.idx),r+=`"
                          `,r+='data-stx-bind-0="'+(this._bindings.push([0,"href",a.href])-1)+'"',r+=`
                          `,r+='data-stx-on-click="'+(this._handlers.push((p)=>(typeof w==="function"?w:this.onSelectItem).call(this,p))-1)+'"',r+=`
                          `,r+='data-stx-on-mouseenter="'+(this._handlers.push((p)=>(typeof R==="function"?R:this.onHoverItem).call(this,p))-1)+'"',r+=`
                        >
                          <span class="shq-item-main">
                            <span class="shq-item-title">`,r+=F(a.titleHtml),r+=`</span>
                            `,a.subtitleHtml)r+=`
                              <span class="shq-item-sub">`,r+=F(a.subtitleHtml),r+=`</span>
                            `;if(r+=`</span>
                          <span class="shq-item-meta">
                            `,a.live)r+=`
                              <span class="shq-badge shq-badge-live">Live</span>
                            `;for(let p of B(a.badges))r+=`
                              <span class="shq-badge shq-badge-kind">`,r+=g(p),r+=`</span>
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
          `}return r}finally{this._scopeRenderDepth--}}}J(ie,{tag:"searchhq-search",template:`@if(!this.hideTrigger)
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
                  data-stx-on-click="13"
                  data-stx-on-mouseenter="14"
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
}`,shadowMode:"open",progressive:!0,properties:{endpoint:{type:"string",default:"",reflect:!0},collection:{type:"string",default:"documents",reflect:!0},apiKey:{type:"string",default:"",reflect:!0},protocol:{type:"string",default:"auto",reflect:!0},placeholder:{type:"string",default:"Search...",reflect:!0},buttonLabel:{type:"string",default:"Search",reflect:!0},ariaLabel:{type:"string",default:"Search site",reflect:!0},shortcut:{type:"string",default:"k",reflect:!0},theme:{type:"string",default:"auto",reflect:!0},stem:{type:"string",default:"en",reflect:!0},typos:{type:"number",default:1,reflect:!0},queryBy:{type:"string",default:"title,subtitle",reflect:!0},titleField:{type:"string",default:"title",reflect:!0},subtitleField:{type:"string",default:"subtitle",reflect:!0},urlField:{type:"string",default:"url",reflect:!0},categoryField:{type:"string",default:"category",reflect:!0},items:{type:"string",default:"",reflect:!0},suggestions:{type:"string",default:"",reflect:!0},fallbackHref:{type:"string",default:"",reflect:!0},hideBranding:{type:"boolean",default:!1,reflect:!0},noHistory:{type:"boolean",default:!1,reflect:!0},hideTrigger:{type:"boolean",default:!1,reflect:!0},opened:{type:"boolean",default:!1,attribute:!1,reflect:!1},query:{type:"string",default:"",attribute:!1,reflect:!1},activeIdx:{type:"number",default:0,attribute:!1,reflect:!1},results:{type:"array",default:[],attribute:!1,reflect:!1},pending:{type:"boolean",default:!1,attribute:!1,reflect:!1},tookMs:{type:"number",default:-1,attribute:!1,reflect:!1},totalFound:{type:"number",default:0,attribute:!1,reflect:!1},notice:{type:"string",default:"",attribute:!1,reflect:!1},stemEnabled:{type:"boolean",default:!0,attribute:!1,reflect:!1},recent:{type:"array",default:[],attribute:!1,reflect:!1}},eventTypes:["cancel","click","compositionend","compositionstart","input","keydown","mouseenter"],bindings:[{id:0,name:"href",expression:"row.href"}]});var ct=ie;class ae extends K{suggestionList(...e){return this._callScopeMethod("suggestionList",e)}rows(...e){return this._callScopeMethod("rows",e)}count(...e){return this._callScopeMethod("count",e)}activeId(...e){return this._callScopeMethod("activeId",e)}onConnect(...e){return this._callScopeMethod("onConnect",e)}onDisconnect(...e){return this._callScopeMethod("onDisconnect",e)}runSearch(...e){return this._callScopeMethod("runSearch",e)}clearQuery(...e){return this._callScopeMethod("clearQuery",e)}onInput(...e){return this._callScopeMethod("onInput",e)}onComposeStart(...e){return this._callScopeMethod("onComposeStart",e)}onComposeEnd(...e){return this._callScopeMethod("onComposeEnd",e)}onKeydown(...e){return this._callScopeMethod("onKeydown",e)}pickSuggestion(...e){return this._callScopeMethod("pickSuggestion",e)}canToggleStem(...e){return this._callScopeMethod("canToggleStem",e)}toggleStem(...e){return this._callScopeMethod("toggleStem",e)}onSelectItem(...e){return this._callScopeMethod("onSelectItem",e)}render(e){this._scopeRenderDepth=(this._scopeRenderDepth||0)+1;try{let t=function(){return Y(this.suggestions)},s=function(){return se(this)},o=function(){return oe(this)},i=function(){return this.results.length>0?`shq-option-${this.activeIdx}`:""},d=function(){this.stemEnabled=String(this.stem||"en").toLowerCase()!=="none",le.set(this,ne(this))},l=function(){le.get(this)?.(),H(this)},u=function(c){X(this,c,{idleItems:0})},h=function(){this.runSearch("")},b=function(c){if(!c.isComposing)this.runSearch(c.target.value)},f=function(){ee(this)},m=function(c){te(this),this.runSearch(c.target.value)},y=function(c){if(Z(c))return;if(c.key==="Escape")this.clearQuery();else if(c.key==="ArrowDown"||c.key==="ArrowUp")c.preventDefault(),re(this,c.key==="ArrowDown"?1:-1);else if(c.key==="Enter")j(this,this.activeIdx,c)},x=function(c){let M=c.target.closest("[data-suggestion]")?.getAttribute("data-suggestion");if(M)this.runSearch(M)},k=function(){return this.endpoint!==""&&O(this.endpoint,this.protocol)==="demo"},_=function(){if(this.stemEnabled=!this.stemEnabled,this.query.trim())this.runSearch(this.query)},v=function(c){j(this,N(c),c)},{escape:q,raw:E,values:C,entries:L,valueAt:S}=e,{endpoint:A,collection:T,apiKey:w,protocol:R,placeholder:I,theme:g,stem:F,typos:B,queryBy:Re,titleField:Ie,subtitleField:De,urlField:He,categoryField:Fe,items:Be,suggestions:Ke,label:$e,hideBranding:Oe,query:Pe,results:Ne,pending:je,tookMs:ze,totalFound:Ue,notice:Qe,stemEnabled:We,activeIdx:Je}=this._props(),le=new WeakMap;this._scopeMethods={suggestionList:t,rows:s,count:o,activeId:i,onConnect:d,onDisconnect:l,runSearch:u,clearQuery:h,onInput:b,onComposeStart:f,onComposeEnd:m,onKeydown:y,pickSuggestion:x,canToggleStem:k,toggleStem:_,onSelectItem:v},this._handlers=[],this._bindings=[];let n="";if(n+=`<div class="shq-box">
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
                aria-label="`,n+=q(this.label),n+=`"
                aria-autocomplete="list"
                aria-controls="shq-results"
                aria-expanded="`,n+=q(this.results.length>0?"true":"false"),n+=`"
                aria-activedescendant="`,n+=q(this.activeId()),n+=`"
                value="`,n+=q(this.query),n+=`"
                placeholder="`,n+=q(this.placeholder),n+=`"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                `,n+='data-stx-on-input="'+(this._handlers.push((c)=>(typeof b==="function"?b:this.onInput).call(this,c))-1)+'"',n+=`
                `,n+='data-stx-on-compositionstart="'+(this._handlers.push((c)=>(typeof f==="function"?f:this.onComposeStart).call(this,c))-1)+'"',n+=`
                `,n+='data-stx-on-compositionend="'+(this._handlers.push((c)=>(typeof m==="function"?m:this.onComposeEnd).call(this,c))-1)+'"',n+=`
                `,n+='data-stx-on-keydown="'+(this._handlers.push((c)=>(typeof y==="function"?y:this.onKeydown).call(this,c))-1)+'"',n+=`
              >
              `,this.query)n+=`
                <button type="button" class="shq-clear" `,n+='data-stx-on-click="'+(this._handlers.push((c)=>(typeof h==="function"?h:this.clearQuery).call(this,c))-1)+'"',n+=` aria-label="Clear search">&times;</button>
              `;if(this.tookMs>=0)n+=`
                <span class="shq-metric">`,n+=q(this.tookMs),n+=` ms</span>
              `;if(this.canToggleStem())n+=`
                <button
                  type="button"
                  class="`,n+=q(this.stemEnabled?"shq-stem shq-stem-on":"shq-stem"),n+=`"
                  aria-pressed="`,n+=q(this.stemEnabled?"true":"false"),n+=`"
                  `,n+='data-stx-on-click="'+(this._handlers.push((c)=>(typeof _==="function"?_:this.toggleStem).call(this,c))-1)+'"',n+=`
                >Stemming</button>
              `;if(n+=`</div>

            `,this.suggestionList().length>0){n+=`
              <div class="shq-chips" role="group" aria-label="Suggested searches">
                `;for(let c of C(this.suggestionList()))n+=`
                  <button type="button" class="shq-chip" data-suggestion="`,n+=q(c),n+='" ',n+='data-stx-on-click="'+(this._handlers.push((M)=>(typeof x==="function"?x:this.pickSuggestion).call(this,M))-1)+'"',n+=">",n+=q(c),n+=`</button>
                `;n+=`</div>
            `}if(n+='<p class="shq-sr" role="status">',n+=q(this.count()),n+=`</p>

            `,this.notice)n+=`
              <p class="shq-notice" role="alert">`,n+=q(this.notice),n+=`</p>
            `;if(this.query.trim()&&this.results.length===0&&!this.pending&&!this.notice)n+=`
              <p class="shq-empty">No matches for "`,n+=q(this.query),n+=`".</p>
            `;if(this.results.length>0){n+=`
              <div id="shq-results" class="shq-results" role="listbox" aria-label="Results">
                `;for(let c of C(this.rows())){if(n+=`
                  <a
                    id="`,n+=q(c.id),n+=`"
                    role="option"
                    tabindex="-1"
                    aria-selected="`,n+=q(c.active?"true":"false"),n+=`"
                    class="`,n+=q(c.active?"shq-row shq-row-active":"shq-row"),n+=`"
                    data-idx="`,n+=q(c.idx),n+=`"
                    `,n+='data-stx-bind-0="'+(this._bindings.push([0,"href",c.href])-1)+'"',n+=`
                    `,n+='data-stx-on-click="'+(this._handlers.push((M)=>(typeof v==="function"?v:this.onSelectItem).call(this,M))-1)+'"',n+=`
                  >
                    <span class="shq-row-main">
                      <span class="shq-row-title">`,n+=E(c.titleHtml),n+=`</span>
                      `,c.subtitleHtml)n+=`
                        <span class="shq-row-sub">`,n+=E(c.subtitleHtml),n+=`</span>
                      `;n+=`</span>
                    <span class="shq-row-meta">
                      `;for(let M of C(c.badges))n+=`
                        <span class="shq-badge shq-badge-kind">`,n+=q(M),n+=`</span>
                      `;if(c.category)n+=`
                        <span class="shq-badge">`,n+=q(c.category),n+=`</span>
                      `;n+=`</span>
                  </a>
                `}n+=`</div>
            `}if(!this.hideBranding)n+=`
              <div class="shq-foot">
                <span aria-hidden="true">`,n+=q(this.count()),n+=`</span>
                <a href="https://searchhq.org/features/web-component" target="_top">Powered by <strong>SearchHQ</strong></a>
              </div>
            `;return n+="</div>",n}finally{this._scopeRenderDepth--}}}J(ae,{tag:"searchhq-search-box",template:`<div class="shq-box">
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
            data-stx-on-click="7"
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
.shq-foot strong { color: var(--shq-fg); }`,shadowMode:"open",progressive:!0,properties:{endpoint:{type:"string",default:"",reflect:!0},collection:{type:"string",default:"documents",reflect:!0},apiKey:{type:"string",default:"",reflect:!0},protocol:{type:"string",default:"auto",reflect:!0},placeholder:{type:"string",default:"Search...",reflect:!0},theme:{type:"string",default:"auto",reflect:!0},stem:{type:"string",default:"en",reflect:!0},typos:{type:"number",default:1,reflect:!0},queryBy:{type:"string",default:"title,subtitle",reflect:!0},titleField:{type:"string",default:"title",reflect:!0},subtitleField:{type:"string",default:"subtitle",reflect:!0},urlField:{type:"string",default:"url",reflect:!0},categoryField:{type:"string",default:"category",reflect:!0},items:{type:"string",default:"",reflect:!0},suggestions:{type:"string",default:"",reflect:!0},label:{type:"string",default:"Search",reflect:!0},hideBranding:{type:"boolean",default:!1,reflect:!0},query:{type:"string",default:"",attribute:!1,reflect:!1},results:{type:"array",default:[],attribute:!1,reflect:!1},pending:{type:"boolean",default:!1,attribute:!1,reflect:!1},tookMs:{type:"number",default:-1,attribute:!1,reflect:!1},totalFound:{type:"number",default:0,attribute:!1,reflect:!1},notice:{type:"string",default:"",attribute:!1,reflect:!1},stemEnabled:{type:"boolean",default:!0,attribute:!1,reflect:!1},activeIdx:{type:"number",default:0,attribute:!1,reflect:!1}},eventTypes:["click","compositionend","compositionstart","input","keydown"],bindings:[{id:0,name:"href",expression:"row.href"}]});var ht=ae;export{ae as SearchBox,ht as SearchBoxElement,ie as SearchPalette,ct as SearchPaletteElement};
