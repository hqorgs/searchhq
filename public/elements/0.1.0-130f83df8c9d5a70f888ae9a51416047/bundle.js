var gt=globalThis.HTMLElement||class{},bt=(t)=>String(t??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#039;"),tt=(t,e)=>{let i=e.trim().split(".");if(i[0]==="this")i.shift();if(!i.length)return t;let l=i.shift(),a=t._values&&Object.prototype.hasOwnProperty.call(t._values,l)?t._values[l]:t[l];for(let u of i)a=a?.[u];return typeof a==="function"?a.call(t):a},ft=(t,e,i)=>{if(t===null)return e==="boolean"?!1:i;if(e==="boolean")return t!=="false"&&t!=="0";if(e==="number")return Number(t);if(e==="object"||e==="array")try{return JSON.parse(t)}catch{return i}return t},Bt=(t,e)=>{if(t==null||t===!1)return null;if(e==="boolean")return"";if(e==="object"||e==="array")return JSON.stringify(t);return String(t)},Dt=(t,e)=>{if(t==null||e!=="object"&&e!=="array")return t;if(typeof structuredClone==="function")return structuredClone(t);return JSON.parse(JSON.stringify(t))},dt=(t)=>Dt(t.default??{string:"",number:0,boolean:!1,object:{},array:[]}[t.type],t.type);class J extends gt{static definition={};static get observedAttributes(){return this.definition.observedAttributes||[]}constructor(){super();this._values=Object.create(null),this._reflecting=!1,this._connected=!1,this._hasConnected=!1,this._initializing=!1,this._updatePending=!1,this._listeners=new Map,this._scopeStates=[],this._scopeDerived=[],this._scopeEffects=[],this._scopeSubscriptions=[],this._scopeMounts=[],this._scopeDestroys=[],this._scopeConnectionDestroys=[],this._scopeMountCleanups=[];let t=this.constructor.definition;for(let[e,i]of Object.entries(t.properties||{}))this._values[e]=dt(i);if(t.shadowMode&&this.attachShadow&&!this.shadowRoot)this._closedRoot=this.attachShadow({mode:t.shadowMode})}get updateComplete(){return this._updateComplete||Promise.resolve()}get renderRoot(){return this._closedRoot||this.shadowRoot||this}connectedCallback(){if(this._connected)return;this._connected=!0,this._initializing=!0;let t=this.constructor.definition;for(let[a,u]of Object.entries(t.properties||{})){let c=u.attribute===!1?null:u.attribute||a.replace(/[A-Z]/g,(p)=>"-"+p.toLowerCase());if(c&&this.hasAttribute?.(c))this._values[a]=ft(this.getAttribute(c),u.type,dt(u))}for(let a of Object.keys(t.properties||{}))this._upgradeProperty(a);this._initializing=!1;let i=[...this.renderRoot.childNodes||[]].some((a)=>a.nodeType!==3||a.textContent.trim()),l=!this._hasConnected;if(!(l&&t.progressive&&i))this._render();else{if(typeof this.render==="function")this.render(ut);this._upgradeDeclarativeEvents()}if(this._bindEvents(),l)this._hasConnected=!0,this.setAttribute?.("hydrated",""),this.dispatchEvent?.(new CustomEvent("stx:hydrated",{bubbles:!0,composed:!0}));this._runScopeMounts();try{this.onConnect?.()}catch(a){console.error("[stx] onConnect failed",a)}}disconnectedCallback(){this._connected=!1;try{this.onDisconnect?.()}catch(t){console.error("[stx] onDisconnect failed",t)}finally{this._disposeScopeEffects();for(let t of this._scopeSubscriptions.splice(0))try{t?.()}catch(e){console.error("[stx] scope subscription cleanup failed",e)}for(let t of[...this._scopeDestroys.splice(0),...this._scopeConnectionDestroys.splice(0),...this._scopeMountCleanups.splice(0)])try{t()}catch(e){console.error("[stx] scope cleanup failed",e)}for(let[t,e]of this._listeners)if(typeof e==="function")this.renderRoot.removeEventListener(t,e);else this.renderRoot.removeEventListener(t,e.listener,e.capture);this._listeners.clear()}}attributeChangedCallback(t,e,i){if(e===i||this._reflecting)return;let l=this.constructor.definition,a=l.attributeToProperty?.[t];if(!a)return;let u=l.properties[a],c=ft(i,u.type,dt(u));if(!Object.is(this._values[a],c))this._values[a]=c,this.requestUpdate()}_props(){return this._values}requestUpdate(){if(!this._connected||this._initializing||this._updatePending)return this.updateComplete;return this._updatePending=!0,this._updateComplete=new Promise((t)=>{queueMicrotask(()=>{if(this._updatePending=!1,this._connected)this._render();t()})}),this._updateComplete}emit(t,e,i={}){return this.dispatchEvent(new CustomEvent(t,{detail:e,bubbles:!0,composed:!0,...i}))}_disposeScopeEffects(){for(let t of this._scopeEffects.splice(0))try{t()}catch(e){console.error("[stx] effect cleanup failed",e)}}_runScopeMounts(){for(let t of this._scopeMounts)try{let e=t();if(typeof e==="function")this._scopeMountCleanups.push(e)}catch(e){console.error("[stx] onMount failed",e)}}_emitScope(t,...e){return this.emit(t,e.length===1?e[0]:e,{cancelable:!0})}_callScopeMethod(t,e){if(!this._scopeRenderDepth&&(!this._scopeMethods||this._updatePending))this.render(ut);return this._scopeMethods[t].apply(this,e)}_upgradeProperty(t){if(!Object.prototype.hasOwnProperty.call(this,t))return;let e=this[t];delete this[t],this[t]=e}_upgradeDeclarativeEvents(){for(let t of this.renderRoot.querySelectorAll?.("*")||[]){let e=t.getAttributeNames?.()||[...t.attributes||[]].filter(Boolean).map((i)=>i.name);for(let i of e){if(!i?.startsWith("@"))continue;let[l,...a]=i.slice(1).split(".");if(t.setAttribute("data-stx-on-"+l,t.getAttribute(i)),a.length)t.setAttribute("data-stx-mod-"+l,a.join(" "));t.removeAttribute(i)}}}_bindEvents(){let t=new Set(["focus","blur","mouseenter","mouseleave","scroll","load","error"]);for(let e of this.constructor.definition.eventTypes||[]){if(this._listeners.has(e))continue;let i=t.has(e),l=(a)=>{let u="[data-stx-on-"+e+"]",c=a.target?.closest?.(u);if(!c||!this.renderRoot.contains(c))return;let p=(c.getAttribute("data-stx-mod-"+e)||"").split(" ");if(p.includes("self")&&c!==a.target)return;if(p.includes("prevent"))a.preventDefault();if(p.includes("stop"))a.stopPropagation();let b=c.getAttribute("data-stx-on-"+e);if(this._handlers?.[b])this._handlers[b](a);else if(typeof this[b]==="function")this[b](a)};this.renderRoot.addEventListener(e,l,i),this._listeners.set(e,{listener:l,capture:i})}}_render(){let t=this.constructor.definition,e=this.renderRoot,i=e.activeElement||(e.contains?.(globalThis.document?.activeElement)?globalThis.document.activeElement:null),l=i?.getAttribute?.("data-key")?"data-key":i?.id?"id":"name",a=i?.getAttribute?.(l),u=l==="name"&&i?.type==="radio"?i.value:null,c=i?.selectionStart,p=i?.selectionEnd,b=Number.isInteger(c)&&Number.isInteger(p)?[c,p,i.selectionDirection]:null,y=typeof this.render==="function"?this.render(ut):t.template.replace(new RegExp("\\{!!\\s*([\\w$.]+)\\s*!!\\}","g"),(_,v)=>String(tt(this,v)??"")).replace(new RegExp("\\{\\{\\s*([\\w$.]+)\\s*\\}\\}","g"),(_,v)=>bt(tt(this,v)));if(t.shadowMode&&t.styles)y="<style>"+t.styles+"</style>"+y;if(e.innerHTML=y,this._applyBindings(),this._bindEvents(),a){let _=globalThis.CSS?.escape?globalThis.CSS.escape(a):a.replace(/["\\]/g,"$&"),v="["+l+'="'+_+'"]',M=u===null?e.querySelector(v):[...e.querySelectorAll(v)].find((T)=>T.type==="radio"&&T.value===u);if(M?.focus?.(),b&&Number.isInteger(M?.selectionStart)&&Number.isInteger(M?.selectionEnd)&&typeof M?.setSelectionRange==="function")M.setSelectionRange(b[0],b[1],b[2]||"none")}this.dispatchEvent?.(new CustomEvent("stx:updated",{bubbles:!1}))}_applyBindingValue(t,e,i){if(e==="class")t.className=i||"";else if(e==="style"&&i!==null&&typeof i==="object")Object.assign(t.style,i);else if(typeof i==="boolean"){if(t.toggleAttribute(e,i),e in t)t[e]=i}else if(i==null||i===!1)t.removeAttribute(e);else t.setAttribute(e,String(i))}_applyBindings(){if(Array.isArray(this._bindings)){for(let t=0;t<this._bindings.length;t++){let[e,i,l]=this._bindings[t],a=this.renderRoot.querySelector("[data-stx-bind-"+e+'="'+t+'"]');if(!a)continue;this._applyBindingValue(a,i,l)}return}for(let t of this.constructor.definition.bindings||[]){let e=this.renderRoot.querySelector("[data-stx-bind-"+t.id+"]");if(!e)continue;this._applyBindingValue(e,t.name,tt(this,t.expression))}}}var ut={escape:bt,raw:(t)=>String(t??""),values:(t)=>t==null?[]:t[Symbol.iterator]?t:Object.values(t),entries:(t)=>t==null?[]:Array.isArray(t)?t.entries():Object.entries(t),valueAt:tt};function et(t,e){let i=e.properties||{},l={},a=[];for(let[c,p]of Object.entries(i)){let b=p.attribute===!1?null:p.attribute||c.replace(/[A-Z]/g,(y)=>"-"+y.toLowerCase());if(b)l[b]=c,a.push(b);if(c in gt.prototype){if(!b)throw TypeError('STX prop "'+c+'" overlaps the native DOM API and needs an attribute binding');continue}Object.defineProperty(t.prototype,c,{configurable:!0,enumerable:!0,get(){return this._values[c]},set(y){let _=this._values[c];if(Object.is(_,y))return;if(this._values[c]=y,p.reflect&&b&&!this._reflecting){let v=Bt(y,p.type);if(this._reflecting=!0,v===null)this.removeAttribute(b);else this.setAttribute(b,v);this._reflecting=!1}this.requestUpdate(),this.dispatchEvent?.(new CustomEvent(c+"-changed",{detail:{value:y,oldValue:_},bubbles:!0,composed:!0}))}})}t.definition={...e,attributeToProperty:l,observedAttributes:a};let u=globalThis.customElements||globalThis.window?.customElements;if(u&&!u.get(e.tag))u.define(e.tag,t);return t}function rt(t){if(Array.isArray(t))return t.filter(P).map(mt);if(typeof t!=="string")return[];let e=t.trim();if(!e)return[];try{let i=e.startsWith("%5B")||e.startsWith("%7B")?decodeURIComponent(e):e,l=JSON.parse(i);return Array.isArray(l)?l.filter(P).map(mt):[]}catch{return[]}}function ot(t){if(Array.isArray(t))return t.map((e)=>String(e).trim()).filter(Boolean);if(typeof t!=="string")return[];return t.split(",").map((e)=>e.trim()).filter(Boolean)}function P(t){return Boolean(t)&&typeof t==="object"&&!Array.isArray(t)}function mt(t,e){return{id:String(t.id??`local-${e}`),title:String(t.title??t.name??""),subtitle:t.subtitle?String(t.subtitle):t.description?String(t.description):void 0,category:t.category?String(t.category):void 0,href:t.href?String(t.href):t.url?String(t.url):void 0,keywords:t.keywords?String(t.keywords):void 0,badges:Array.isArray(t.badges)?t.badges.map(String):void 0,source:"local"}}function G(t,e,i=8){let l=e.trim().toLowerCase();if(!l)return t.slice(0,i);let a=l.split(/\s+/).filter(Boolean),u=[];for(let c of t){let p=c.title.toLowerCase(),b=`${p} ${c.subtitle??""} ${c.category??""} ${c.keywords??""}`.toLowerCase();if(!a.every((_)=>b.includes(_)))continue;let y=1;if(p===l)y+=20;else if(p.startsWith(l))y+=12;else if(p.includes(l))y+=6;u.push({item:c,score:y})}return u.sort((c,p)=>p.score-c.score),u.slice(0,i).map((c)=>c.item)}function V(t,e){let i=String(e||"auto").toLowerCase();if(i==="native"||i==="typesense"||i==="meilisearch"||i==="demo")return i;if(t.includes("/api/demo/search"))return"demo";if(t.includes("/indexes/"))return"meilisearch";if(t.includes("/collections/")&&t.includes("/documents/search"))return"typesense";return"native"}function Y(t){if(!t)return!1;let e=t.trim();if(!e)return!1;if(e.startsWith("/")&&!e.startsWith("//"))return!0;if(e.startsWith("#"))return!0;return/^https?:\/\//i.test(e)}function Ot(t){return t.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function nt(t,e){let i=Ot(String(t||"")),l=String(e||"").trim().split(/\s+/).map((c)=>c.trim()).filter((c)=>c.length>=2).slice(0,5);if(!l.length)return i;let a=l.sort((c,p)=>p.length-c.length).map((c)=>c.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")),u=new RegExp(`(${a.join("|")})`,"gi");return i.replace(u,'<mark class="shq-mark">$1</mark>')}function it(t){try{let e=globalThis.localStorage?.getItem(t);if(!e)return[];let i=JSON.parse(e);return Array.isArray(i)?i.filter((l)=>typeof l==="string"&&l.trim().length>0).slice(0,4):[]}catch{return[]}}function yt(t,e){let i=e.trim();if(i.length<2)return it(t);let l=it(t).filter((u)=>u.toLowerCase()!==i.toLowerCase()),a=[i,...l].slice(0,4);try{globalThis.localStorage?.setItem(t,JSON.stringify(a))}catch{}return a}function qt(t){try{globalThis.localStorage?.removeItem(t)}catch{}}function at(t){let e=String(t||"auto").toLowerCase();if(e==="dark"||e==="light")return e;let i=globalThis.document;if(i?.documentElement){if(i.documentElement.classList.contains("dark"))return"dark";if(i.documentElement.getAttribute("data-theme")==="dark")return"dark";if(i.documentElement.classList.contains("light")||i.documentElement.getAttribute("data-theme")==="light")return"light";if(typeof globalThis.getComputedStyle==="function"){let l=globalThis.getComputedStyle(i.documentElement).colorScheme?.trim().toLowerCase();if(l==="light")return"light";if(l==="dark")return"dark"}}if(typeof globalThis.matchMedia==="function"&&globalThis.matchMedia("(prefers-color-scheme: dark)").matches)return"dark";return"light"}function st(t,e,i){for(let l of[e,...i]){let a=t[l];if(typeof a==="string"&&a.trim())return a.trim()}return""}async function lt(t){let e=t.endpoint.trim().replace(/\/+$/,"");if(!e)return{hits:[],found:0,tookMs:0};if(!e.startsWith("/")&&!/^https?:\/\//i.test(e))throw Error("SearchHQ endpoint must be a relative path or HTTP(S) URL.");let i=V(e,t.protocol),l=(t.collection||"documents").trim(),a=t.limit??6,u=t.titleField||"title",c=t.subtitleField||"subtitle",p=t.urlField||"url",b=t.categoryField||"category",y=performance.now(),_=e,v={Accept:"application/json"},M={method:"GET",headers:v,signal:t.signal};if(i==="demo"){let E=new URLSearchParams({q:t.query,stem:t.stem||"en",typos:String(t.typos??1)});_=`${e}${e.includes("?")?"&":"?"}${E.toString()}`}else if(i==="typesense"){let E=new URLSearchParams({q:t.query,query_by:t.queryBy||`${u},${c}`,per_page:String(a)});if(_=`${e}/collections/${encodeURIComponent(l)}/documents/search?${E.toString()}`,t.apiKey)v["X-TYPESENSE-API-KEY"]=t.apiKey}else if(i==="meilisearch"){if(_=`${e}/indexes/${encodeURIComponent(l)}/search`,M.method="POST",v["Content-Type"]="application/json",t.apiKey)v.Authorization=`Bearer ${t.apiKey}`;M.body=JSON.stringify({q:t.query,limit:a})}else{if(_=`${e}/v1/collections/${encodeURIComponent(l)}/search`,M.method="POST",v["Content-Type"]="application/json",t.apiKey)v.Authorization=`Bearer ${t.apiKey}`;M.body=JSON.stringify({q:t.query,limit:a,typos:t.typos??1})}let T=await fetch(_,M),C=await T.json().catch(()=>({}));if(!T.ok){let E=C?.error?.message||C?.message||`Search request failed (${T.status})`;throw Error(String(E))}let x=Math.max(0.1,Number((performance.now()-y).toFixed(1))),L=P(C?.data)?C.data:P(C)?C:{},B=Array.isArray(L.hits)?L.hits:[],H=Number(L.found??L.estimatedTotalHits??B.length),O=Number(L.took_ms??L.search_time_ms??L.processingTimeMs??x);return{hits:B.slice(0,a).map((E,Q)=>{let I=P(E)?E:{},R=P(I.document)?I.document:I,D=Array.isArray(I.match_kinds)?I.match_kinds.map(String):[],K=st(R,u,["title","name","heading","id"])||`Result #${Q+1}`,N=st(R,c,["subtitle","description","excerpt","body","city"]),q=st(R,p,["url","href","path","permalink"]),U=st(R,b,["category","type","section","group"])||"Live hit";return{id:String(I.id??R.id??`live-${Q}`),title:K,subtitle:N||void 0,href:q||void 0,category:U,badges:D.length?D:void 0,source:"live"}}),found:H,tookMs:O}}class ct extends J{getLocalItems(...t){return this._callScopeMethod("getLocalItems",t)}suggestionList(...t){return this._callScopeMethod("suggestionList",t)}shortcutBadge(...t){return this._callScopeMethod("shortcutBadge",t)}syncTheme(...t){return this._callScopeMethod("syncTheme",t)}highlight(...t){return this._callScopeMethod("highlight",t)}recentKey(...t){return this._callScopeMethod("recentKey",t)}clearHistory(...t){return this._callScopeMethod("clearHistory",t)}syncDialog(...t){return this._callScopeMethod("syncDialog",t)}onConnect(...t){return this._callScopeMethod("onConnect",t)}lockBodyScroll(...t){return this._callScopeMethod("lockBodyScroll",t)}unlockBodyScroll(...t){return this._callScopeMethod("unlockBodyScroll",t)}onDisconnect(...t){return this._callScopeMethod("onDisconnect",t)}open(...t){return this._callScopeMethod("open",t)}close(...t){return this._callScopeMethod("close",t)}onDialogCancel(...t){return this._callScopeMethod("onDialogCancel",t)}onDialogClick(...t){return this._callScopeMethod("onDialogClick",t)}refreshLocalResults(...t){return this._callScopeMethod("refreshLocalResults",t)}runRemoteSearch(...t){return this._callScopeMethod("runRemoteSearch",t)}onInput(...t){return this._callScopeMethod("onInput",t)}clearQuery(...t){return this._callScopeMethod("clearQuery",t)}pickSuggestion(...t){return this._callScopeMethod("pickSuggestion",t)}canToggleStem(...t){return this._callScopeMethod("canToggleStem",t)}toggleStem(...t){return this._callScopeMethod("toggleStem",t)}selectIndex(...t){return this._callScopeMethod("selectIndex",t)}onSelectItem(...t){return this._callScopeMethod("onSelectItem",t)}onHoverItem(...t){return this._callScopeMethod("onHoverItem",t)}onKeydown(...t){return this._callScopeMethod("onKeydown",t)}render(t){this._scopeRenderDepth=(this._scopeRenderDepth||0)+1;try{let e=function(){let r=String(this.items||"");if(this._itemsRaw!==r||!this._localItems)this._itemsRaw=r,this._localItems=rt(r);return this._localItems},i=function(){return ot(this.suggestions)},l=function(){let r=String(this.shortcut||"").trim();if(!r)return"";if(r==="/")return"/";return`⌘${r.toUpperCase()}`},a=function(){let r=at(this.theme);this.setAttribute("data-resolved-theme",r)},u=function(r){return nt(r,this.query)},c=function(){return`searchhq:recent:${this.collection||"default"}`},p=function(){qt(this.recentKey()),this.recent=[]},b=function(){let r=this.shadowRoot?.querySelector("#shq-dialog");if(!r)return;if(this.opened){if(!r.open&&typeof r.showModal==="function")r.showModal();let n=this.shadowRoot?.querySelector("#shq-input");if(n){n.focus();let g=n.value.length,m=typeof this._caret==="number"?Math.min(this._caret,g):g;if(typeof n.setSelectionRange==="function")n.setSelectionRange(m,m)}this.shadowRoot?.querySelector(".shq-item-active")?.scrollIntoView?.({block:"nearest"})}else if(r.open&&typeof r.close==="function")r.close()},y=function(){this.stemEnabled=String(this.stem||"en").toLowerCase()!=="none",this.syncTheme(),this.refreshLocalResults(""),this._onUpdated=()=>{this.syncTheme(),this.syncDialog()},this.addEventListener("stx:updated",this._onUpdated),this._onGlobalKey=(n)=>{let h=String(this.shortcut||"").trim().toLowerCase();if(!h)return;if(h==="/"){let g=n.target,m=g?.tagName?.toLowerCase();if(m==="input"||m==="textarea"||g?.isContentEditable)return;if(n.key==="/"&&!n.metaKey&&!n.ctrlKey&&!n.altKey)n.preventDefault(),this.open();return}if((n.metaKey||n.ctrlKey)&&n.key.toLowerCase()===h)if(n.preventDefault(),this.opened)this.close();else this.open()},globalThis.addEventListener?.("keydown",this._onGlobalKey);let r=globalThis.document?.documentElement;if(r&&typeof globalThis.MutationObserver==="function")this._themeObserver=new globalThis.MutationObserver(()=>this.syncTheme()),this._themeObserver.observe(r,{attributes:!0,attributeFilter:["class","data-theme"]});if(typeof globalThis.matchMedia==="function")this._mediaQuery=globalThis.matchMedia("(prefers-color-scheme: dark)"),this._onMediaChange=()=>this.syncTheme(),this._mediaQuery.addEventListener?.("change",this._onMediaChange)},_=function(){if(this._scrollLocked)return;let r=globalThis.document,n=r?.documentElement,h=r?.body;if(!n||!h)return;this._prevHtmlOverflow=n.style.overflow,this._prevBodyOverflow=h.style.overflow,this._prevBodyPaddingRight=h.style.paddingRight;let g=Math.max(0,(globalThis.innerWidth||0)-n.clientWidth);if(n.style.overflow="hidden",h.style.overflow="hidden",g>0){let m=typeof globalThis.getComputedStyle==="function"?Number.parseFloat(globalThis.getComputedStyle(h).paddingRight||"0")||0:0;h.style.paddingRight=`${m+g}px`}this._onScrollBlock=(m)=>{let w=this.shadowRoot?.querySelector(".shq-body"),Z=typeof m.composedPath==="function"?m.composedPath():[];if(w&&Z.includes(w)&&w.scrollHeight>w.clientHeight)if(m.type==="wheel"){let W=m.deltaY,Rt=w.scrollTop<=0&&W<0,Ft=w.scrollTop+w.clientHeight>=w.scrollHeight-1&&W>0;if(!Rt&&!Ft)return}else return;m.preventDefault()},globalThis.addEventListener?.("wheel",this._onScrollBlock,{passive:!1}),globalThis.addEventListener?.("touchmove",this._onScrollBlock,{passive:!1}),this.setAttribute("data-open","true"),this._scrollLocked=!0},v=function(){if(!this._scrollLocked)return;if(this._onScrollBlock)globalThis.removeEventListener?.("wheel",this._onScrollBlock),globalThis.removeEventListener?.("touchmove",this._onScrollBlock),this._onScrollBlock=void 0;let r=globalThis.document,n=r?.documentElement,h=r?.body;if(n)n.style.overflow=this._prevHtmlOverflow??"";if(h)h.style.overflow=this._prevBodyOverflow??"",h.style.paddingRight=this._prevBodyPaddingRight??"";this.removeAttribute("data-open"),this._scrollLocked=!1},M=function(){if(this.unlockBodyScroll(),this._onUpdated)this.removeEventListener("stx:updated",this._onUpdated);if(this._onGlobalKey)globalThis.removeEventListener?.("keydown",this._onGlobalKey);if(this._themeObserver?.disconnect(),this._mediaQuery&&this._onMediaChange)this._mediaQuery.removeEventListener?.("change",this._onMediaChange);if(this._abort?.abort(),this._debounce)clearTimeout(this._debounce)},T=function(){this._caret=0,this.query="",this.activeIdx=0,this.tookMs=-1,this.notice="",this.pending=!1,this.recent=it(this.recentKey()),this.refreshLocalResults(""),this.lockBodyScroll(),this.opened=!0,this.emit("searchhq:open",{endpoint:this.endpoint,collection:this.collection})},C=function(){if(this._abort?.abort(),this._debounce)clearTimeout(this._debounce);this.pending=!1,this.opened=!1,this.unlockBodyScroll(),this.emit("searchhq:close",{})},x=function(r){r.preventDefault(),this.close()},L=function(r){let n=this.shadowRoot?.querySelector("#shq-dialog");if(r.target===n)this.close()},B=function(r){let n=G(this.getLocalItems(),r,r.trim()?6:8);return this.results=n,this.totalFound=n.length,n},H=function(r){let n=String(this.endpoint||"").trim(),h=r.trim();if(this._abort?.abort(),this._debounce)clearTimeout(this._debounce);if(!n||!h){this.pending=!1,this.tookMs=-1,this.notice="";return}this.pending=!0,this._debounce=setTimeout(async()=>{let g=new AbortController;this._abort=g;try{let m=await lt({endpoint:n,collection:this.collection,apiKey:this.apiKey,protocol:this.protocol,query:h,limit:6,stem:this.stemEnabled?this.stem||"en":"none",typos:Number(this.typos??1),queryBy:this.queryBy,titleField:this.titleField,subtitleField:this.subtitleField,urlField:this.urlField,categoryField:this.categoryField,signal:g.signal});if(this._abort!==g)return;let w=G(this.getLocalItems(),h,5),Z=[...w,...m.hits.map((W)=>({...W,href:W.href||(this.fallbackHref?`${this.fallbackHref}${this.fallbackHref.includes("?")?"&":"?"}q=${encodeURIComponent(h)}`:void 0)}))];if(this.results=Z,this.tookMs=m.tookMs,this.totalFound=m.found+w.length,this.notice="",this.activeIdx>=Z.length)this.activeIdx=0;this.emit("searchhq:results",{query:h,hits:m.hits,found:m.found,tookMs:m.tookMs})}catch(m){if(this._abort!==g||m instanceof Error&&m.name==="AbortError")return;let w=m instanceof Error?m.message:"Search request failed.";this.notice=w,this.emit("searchhq:error",{message:w,query:h})}finally{if(this._abort===g)this.pending=!1}},65)},O=function(r){let n=r.target,h=n.value;this._caret=n.selectionStart??h.length,this.query=h,this.activeIdx=0,this.refreshLocalResults(h),this.runRemoteSearch(h)},j=function(){this._caret=0,this.query="",this.activeIdx=0,this.tookMs=-1,this.notice="",this.refreshLocalResults(""),this._abort?.abort()},E=function(r){let g=r.target?.closest?.("[data-suggestion]")?.getAttribute("data-suggestion")||"";if(!g)return;this._caret=g.length,this.query=g,this.activeIdx=0,this.refreshLocalResults(g),this.runRemoteSearch(g)},Q=function(){let r=String(this.endpoint||"");return r!==""&&V(r,this.protocol)==="demo"},I=function(){if(this.stemEnabled=!this.stemEnabled,this.query.trim())this.runRemoteSearch(this.query)},R=function(r){let h=(Array.isArray(this.results)?this.results:[])[r];if(!h)return;if(this.query.trim().length>=2)this.recent=yt(this.recentKey(),this.query);let g={item:h,query:this.query,source:h.source||"local"},m=new CustomEvent("searchhq:select",{detail:g,bubbles:!0,composed:!0,cancelable:!0}),w=this.dispatchEvent(m);if(this.close(),w&&Y(h.href)&&globalThis.location)globalThis.location.assign(h.href)},D=function(r){let h=r.target?.closest?.("[data-idx]"),g=Number(h?.getAttribute("data-idx")??-1);if(g>=0)this.selectIndex(g)},K=function(r){let h=r.target?.closest?.("[data-idx]"),g=Number(h?.getAttribute("data-idx")??-1);if(g>=0&&g!==this.activeIdx)this.activeIdx=g},N=function(r){let n=Array.isArray(this.results)?this.results:[];if(r.key==="Escape"){r.preventDefault(),this.close();return}if(r.key==="ArrowDown"&&n.length>0){r.preventDefault(),this.activeIdx=(this.activeIdx+1)%n.length;return}if(r.key==="ArrowUp"&&n.length>0){r.preventDefault(),this.activeIdx=(this.activeIdx-1+n.length)%n.length;return}if(r.key==="Enter"&&n.length>0)r.preventDefault(),this.selectIndex(this.activeIdx)},{escape:q,raw:U,values:X,entries:pt,valueAt:vt}=t,{endpoint:xt,collection:_t,apiKey:kt,protocol:St,placeholder:wt,buttonLabel:Mt,ariaLabel:Et,shortcut:Tt,theme:Ct,stem:Lt,typos:It,queryBy:o,titleField:d,subtitleField:f,urlField:k,categoryField:A,items:F,suggestions:S,fallbackHref:z,hideBranding:At,hideTrigger:Pt,opened:Ht,query:$t,activeIdx:jt,results:Qt,pending:Ut,tookMs:zt,totalFound:Wt,notice:Jt,stemEnabled:Gt,recent:Vt}=this._props();this._scopeMethods={getLocalItems:e,suggestionList:i,shortcutBadge:l,syncTheme:a,highlight:u,recentKey:c,clearHistory:p,syncDialog:b,onConnect:y,lockBodyScroll:_,unlockBodyScroll:v,onDisconnect:M,open:T,close:C,onDialogCancel:x,onDialogClick:L,refreshLocalResults:B,runRemoteSearch:H,onInput:O,clearQuery:j,pickSuggestion:E,canToggleStem:Q,toggleStem:I,selectIndex:R,onSelectItem:D,onHoverItem:K,onKeydown:N},this._handlers=[];let s="";if(!this.hideTrigger){if(s+=`
            <button
              type="button"
              class="shq-trigger"
              `,s+='data-stx-on-click="'+(this._handlers.push((r)=>(typeof T==="function"?T:this.open).call(this,r))-1)+'"',s+=`
              aria-label="`,s+=q(this.ariaLabel||"Search site"),s+=`"
              aria-haspopup="dialog"
              aria-expanded="`,s+=q(this.opened?"true":"false"),s+=`"
            >
              <svg class="shq-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.7" />
                <path d="M13.2 13.2L16.5 16.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
              </svg>
              <span class="shq-trigger-label">`,s+=q(this.buttonLabel||"Search"),s+=`</span>
              `,this.shortcutBadge())s+=`
                <kbd class="shq-kbd">`,s+=q(this.shortcutBadge()),s+=`</kbd>
              `;s+=`</button>
          `}if(this.opened){if(s+=`
            <dialog
              id="shq-dialog"
              class="shq-dialog"
              aria-label="`,s+=q(this.ariaLabel||"Search"),s+=`"
              `,s+='data-stx-on-cancel="'+(this._handlers.push((r)=>(typeof x==="function"?x:this.onDialogCancel).call(this,r))-1)+'"',s+=`
              `,s+='data-stx-on-click="'+(this._handlers.push((r)=>(typeof L==="function"?L:this.onDialogClick).call(this,r))-1)+'"',s+=`
            >
              <div class="shq-panel">
                <div class="shq-head">
                  <svg class="shq-head-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.8" />
                    <path d="M13.2 13.2L16.5 16.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
                  </svg>
                  <input
                    id="shq-input"
                    type="search"
                    class="shq-input"
                    value="`,s+=q(this.query),s+=`"
                    placeholder="`,s+=q(this.placeholder),s+=`"
                    autocomplete="off"
                    spellcheck="false"
                    `,s+='data-stx-on-input="'+(this._handlers.push((r)=>(typeof O==="function"?O:this.onInput).call(this,r))-1)+'"',s+=`
                    `,s+='data-stx-on-keydown="'+(this._handlers.push((r)=>(typeof N==="function"?N:this.onKeydown).call(this,r))-1)+'"',s+=`
                  >
                  `,this.pending)s+=`
                    <span class="shq-spinner" aria-hidden="true"></span>
                  `;if(this.tookMs>=0&&!this.pending)s+=`
                    <span class="shq-metric">`,s+=q(this.tookMs),s+=` ms</span>
                  `;if(this.canToggleStem())s+=`
                    <button
                      type="button"
                      class="`,s+=q(this.stemEnabled?"shq-stem shq-stem-on":"shq-stem"),s+=`"
                      `,s+='data-stx-on-click="'+(this._handlers.push((r)=>(typeof I==="function"?I:this.toggleStem).call(this,r))-1)+'"',s+=`
                      title="Toggle Porter2 word stemming"
                    >Stem: `,s+=q(this.stemEnabled?"ON":"OFF"),s+=`</button>
                  `;if(this.query)s+=`
                    <button type="button" class="shq-clear" `,s+='data-stx-on-click="'+(this._handlers.push((r)=>(typeof j==="function"?j:this.clearQuery).call(this,r))-1)+'"',s+=` aria-label="Clear query">&times;</button>
                  `;if(s+='<button type="button" class="shq-esc" ',s+='data-stx-on-click="'+(this._handlers.push((r)=>(typeof C==="function"?C:this.close).call(this,r))-1)+'"',s+=`>ESC</button>
                </div>

                `,!this.query&&this.recent.length>0){s+=`
                  <div class="shq-chips" aria-label="Recent searches">
                    <span class="shq-chips-label">Recent:</span>
                    `;for(let r of X(this.recent))s+=`
                      <button type="button" class="shq-chip" data-suggestion="`,s+=q(r),s+='" ',s+='data-stx-on-click="'+(this._handlers.push((n)=>(typeof E==="function"?E:this.pickSuggestion).call(this,n))-1)+'"',s+=">",s+=q(r),s+=`</button>
                    `;s+='<button type="button" class="shq-history-clear" ',s+='data-stx-on-click="'+(this._handlers.push((r)=>(typeof p==="function"?p:this.clearHistory).call(this,r))-1)+'"',s+=`>Clear</button>
                  </div>
                `}if(!this.query&&this.suggestionList().length>0){s+=`
                  <div class="shq-chips" aria-label="Try sample queries">
                    <span class="shq-chips-label">Try:</span>
                    `;for(let r of X(this.suggestionList()))s+=`
                      <button type="button" class="shq-chip" data-suggestion="`,s+=q(r),s+='" ',s+='data-stx-on-click="'+(this._handlers.push((n)=>(typeof E==="function"?E:this.pickSuggestion).call(this,n))-1)+'"',s+=">",s+=q(r),s+=`</button>
                    `;s+=`</div>
                `}if(s+=`<div class="shq-body" role="listbox" aria-live="polite">
                  `,this.notice)s+=`
                    <p class="shq-notice">`,s+=q(this.notice),s+=`</p>
                  `;if(this.results.length===0&&!this.pending)s+=`
                    <div class="shq-empty">
                      <p class="shq-empty-title">No matching results</p>
                      <p class="shq-empty-sub">Try a shorter prefix, a typo, or a different keyword.</p>
                    </div>
                  `;if(this.results.length>0){s+=`
                    <ul class="shq-list">
                      `;for(let[r,n]of pt(this.results)){if(s+=`
                        <li role="option" aria-selected="`,s+=q(r===this.activeIdx?"true":"false"),s+=`">
                          <button
                            type="button"
                            data-idx="`,s+=q(r),s+=`"
                            class="`,s+=q(r===this.activeIdx?"shq-item shq-item-active":"shq-item"),s+=`"
                            `,s+='data-stx-on-click="'+(this._handlers.push((h)=>(typeof D==="function"?D:this.onSelectItem).call(this,h))-1)+'"',s+=`
                            `,s+='data-stx-on-mouseenter="'+(this._handlers.push((h)=>(typeof K==="function"?K:this.onHoverItem).call(this,h))-1)+'"',s+=`
                          >
                            <div class="shq-item-main">
                              <span class="shq-item-title">`,s+=U(this.highlight(n.title)),s+=`</span>
                              `,n.subtitle)s+=`
                                <span class="shq-item-sub">`,s+=U(this.highlight(n.subtitle)),s+=`</span>
                              `;if(s+=`</div>
                            <div class="shq-item-meta">
                              `,n.source==="live")s+=`
                                <span class="shq-badge shq-badge-live">Live</span>
                              `;if(n.badges&&n.badges.length>0){s+=`
                                `;for(let h of X(n.badges))s+=`
                                  <span class="shq-badge shq-badge-kind">`,s+=q(h),s+=`</span>
                                `}if(n.category)s+=`
                                <span class="shq-badge">`,s+=q(n.category),s+=`</span>
                              `;s+=`</div>
                          </button>
                        </li>
                      `}s+=`</ul>
                  `}if(s+=`</div>

                <div class="shq-foot">
                  <span class="shq-hints">&uarr;&darr; navigate &middot; &crarr; open &middot; esc close</span>
                  `,!this.hideBranding)s+=`
                    <a class="shq-brand" href="https://searchhq.org/features/web-component" target="_top">Powered by <strong>SearchHQ</strong></a>
                  `;s+=`</div>
              </div>
            </dialog>
          `}return s}finally{this._scopeRenderDepth--}}}et(ct,{tag:"searchhq-search",template:`@if(!this.hideTrigger)
    <button
      type="button"
      class="shq-trigger"
      data-stx-on-click="0"
      aria-label="{{ this.ariaLabel || 'Search site' }}"
      aria-haspopup="dialog"
      aria-expanded="{{ this.opened ? 'true' : 'false' }}"
    >
      <svg class="shq-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.7" />
        <path d="M13.2 13.2L16.5 16.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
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
            type="search"
            class="shq-input"
            value="{{ this.query }}"
            placeholder="{{ this.placeholder }}"
            autocomplete="off"
            spellcheck="false"
            data-stx-on-input="3"
            data-stx-on-keydown="4"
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
              data-stx-on-click="5"
              title="Toggle Porter2 word stemming"
            >Stem: {{ this.stemEnabled ? 'ON' : 'OFF' }}</button>
          @endif
          @if(this.query)
            <button type="button" class="shq-clear" data-stx-on-click="6" aria-label="Clear query">&times;</button>
          @endif
          <button type="button" class="shq-esc" data-stx-on-click="7">ESC</button>
        </div>

        @if(!this.query && this.recent.length > 0)
          <div class="shq-chips" aria-label="Recent searches">
            <span class="shq-chips-label">Recent:</span>
            @foreach(this.recent as term)
              <button type="button" class="shq-chip" data-suggestion="{{ term }}" data-stx-on-click="8">{{ term }}</button>
            @endforeach
            <button type="button" class="shq-history-clear" data-stx-on-click="9">Clear</button>
          </div>
        @endif

        @if(!this.query && this.suggestionList().length > 0)
          <div class="shq-chips" aria-label="Try sample queries">
            <span class="shq-chips-label">Try:</span>
            @foreach(this.suggestionList() as term)
              <button type="button" class="shq-chip" data-suggestion="{{ term }}" data-stx-on-click="10">{{ term }}</button>
            @endforeach
          </div>
        @endif

        <div class="shq-body" role="listbox" aria-live="polite">
          @if(this.notice)
            <p class="shq-notice">{{ this.notice }}</p>
          @endif

          @if(this.results.length === 0 && !this.pending)
            <div class="shq-empty">
              <p class="shq-empty-title">No matching results</p>
              <p class="shq-empty-sub">Try a shorter prefix, a typo, or a different keyword.</p>
            </div>
          @endif

          @if(this.results.length > 0)
            <ul class="shq-list">
              @foreach(this.results as idx => item)
                <li role="option" aria-selected="{{ idx === this.activeIdx ? 'true' : 'false' }}">
                  <button
                    type="button"
                    data-idx="{{ idx }}"
                    class="{{ idx === this.activeIdx ? 'shq-item shq-item-active' : 'shq-item' }}"
                    data-stx-on-click="11"
                    data-stx-on-mouseenter="12"
                  >
                    <div class="shq-item-main">
                      <span class="shq-item-title">{!! this.highlight(item.title) !!}</span>
                      @if(item.subtitle)
                        <span class="shq-item-sub">{!! this.highlight(item.subtitle) !!}</span>
                      @endif
                    </div>
                    <div class="shq-item-meta">
                      @if(item.source === 'live')
                        <span class="shq-badge shq-badge-live">Live</span>
                      @endif
                      @if(item.badges && item.badges.length > 0)
                        @foreach(item.badges as kind)
                          <span class="shq-badge shq-badge-kind">{{ kind }}</span>
                        @endforeach
                      @endif
                      @if(item.category)
                        <span class="shq-badge">{{ item.category }}</span>
                      @endif
                    </div>
                  </button>
                </li>
              @endforeach
            </ul>
          @endif
        </div>

        <div class="shq-foot">
          <span class="shq-hints">&uarr;&darr; navigate &middot; &crarr; open &middot; esc close</span>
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
  --shq-soft: #71717a;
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
  font: 400 14px/1.4 var(--shq-font-sans);
  outline: none;
}
.shq-input::placeholder { color: var(--shq-soft); }
.shq-input::-webkit-search-cancel-button { -webkit-appearance: none; appearance: none; }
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
  list-style: none;
  margin: 0;
  padding: 0;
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
}`,shadowMode:"open",progressive:!0,properties:{endpoint:{type:"string",default:"",reflect:!0},collection:{type:"string",default:"documents",reflect:!0},apiKey:{type:"string",default:"",reflect:!0},protocol:{type:"string",default:"auto",reflect:!0},placeholder:{type:"string",default:"Search docs, features, or live index...",reflect:!0},buttonLabel:{type:"string",default:"Search",reflect:!0},ariaLabel:{type:"string",default:"Search site",reflect:!0},shortcut:{type:"string",default:"k",reflect:!0},theme:{type:"string",default:"auto",reflect:!0},stem:{type:"string",default:"en",reflect:!0},typos:{type:"number",default:1,reflect:!0},queryBy:{type:"string",default:"title,subtitle",reflect:!0},titleField:{type:"string",default:"title",reflect:!0},subtitleField:{type:"string",default:"subtitle",reflect:!0},urlField:{type:"string",default:"url",reflect:!0},categoryField:{type:"string",default:"category",reflect:!0},items:{type:"string",default:"",reflect:!0},suggestions:{type:"string",default:"",reflect:!0},fallbackHref:{type:"string",default:"",reflect:!0},hideBranding:{type:"boolean",default:!1,reflect:!0},hideTrigger:{type:"boolean",default:!1,reflect:!0},opened:{type:"boolean",default:!1,attribute:!1,reflect:!1},query:{type:"string",default:"",attribute:!1,reflect:!1},activeIdx:{type:"number",default:0,attribute:!1,reflect:!1},results:{type:"array",default:[],attribute:!1,reflect:!1},pending:{type:"boolean",default:!1,attribute:!1,reflect:!1},tookMs:{type:"number",default:-1,attribute:!1,reflect:!1},totalFound:{type:"number",default:0,attribute:!1,reflect:!1},notice:{type:"string",default:"",attribute:!1,reflect:!1},stemEnabled:{type:"boolean",default:!0,attribute:!1,reflect:!1},recent:{type:"array",default:[],attribute:!1,reflect:!1}},eventTypes:["cancel","click","input","keydown","mouseenter"],bindings:[]});var Kt=ct;class ht extends J{getLocalItems(...t){return this._callScopeMethod("getLocalItems",t)}suggestionList(...t){return this._callScopeMethod("suggestionList",t)}syncTheme(...t){return this._callScopeMethod("syncTheme",t)}onConnect(...t){return this._callScopeMethod("onConnect",t)}onDisconnect(...t){return this._callScopeMethod("onDisconnect",t)}runSearch(...t){return this._callScopeMethod("runSearch",t)}highlight(...t){return this._callScopeMethod("highlight",t)}clearQuery(...t){return this._callScopeMethod("clearQuery",t)}onInput(...t){return this._callScopeMethod("onInput",t)}onKeydown(...t){return this._callScopeMethod("onKeydown",t)}pickSuggestion(...t){return this._callScopeMethod("pickSuggestion",t)}canToggleStem(...t){return this._callScopeMethod("canToggleStem",t)}toggleStem(...t){return this._callScopeMethod("toggleStem",t)}onSelectItem(...t){return this._callScopeMethod("onSelectItem",t)}render(t){this._scopeRenderDepth=(this._scopeRenderDepth||0)+1;try{let e=function(){let d=String(this.items||"");if(this._itemsRaw!==d||!this._localItems)this._itemsRaw=d,this._localItems=rt(d);return this._localItems},i=function(){return ot(this.suggestions)},l=function(){this.setAttribute("data-resolved-theme",at(this.theme))},a=function(){this.stemEnabled=String(this.stem||"en").toLowerCase()!=="none",this.syncTheme(),this._onUpdated=()=>this.syncTheme(),this.addEventListener("stx:updated",this._onUpdated);let d=globalThis.document?.documentElement;if(d&&typeof globalThis.MutationObserver==="function")this._themeObserver=new globalThis.MutationObserver(()=>this.syncTheme()),this._themeObserver.observe(d,{attributes:!0,attributeFilter:["class","data-theme"]});if(typeof globalThis.matchMedia==="function")this._mediaQuery=globalThis.matchMedia("(prefers-color-scheme: dark)"),this._onMediaChange=()=>this.syncTheme(),this._mediaQuery.addEventListener?.("change",this._onMediaChange)},u=function(){if(this._onUpdated)this.removeEventListener("stx:updated",this._onUpdated);if(this._themeObserver?.disconnect(),this._mediaQuery&&this._onMediaChange)this._mediaQuery.removeEventListener?.("change",this._onMediaChange);if(this._abort?.abort(),this._debounce)clearTimeout(this._debounce)},c=function(d){let f=d.trim();if(this._abort?.abort(),this._debounce)clearTimeout(this._debounce);if(!f){this.results=[],this.tookMs=-1,this.totalFound=0,this.notice="",this.pending=!1;return}let k=G(this.getLocalItems(),f,6);this.results=k,this.totalFound=k.length;let A=String(this.endpoint||"").trim();if(!A)return;this.pending=!0,this._debounce=setTimeout(async()=>{let F=new AbortController;this._abort=F;try{let S=await lt({endpoint:A,collection:this.collection,apiKey:this.apiKey,protocol:this.protocol,query:f,limit:6,stem:this.stemEnabled?this.stem||"en":"none",typos:Number(this.typos??1),queryBy:this.queryBy,titleField:this.titleField,subtitleField:this.subtitleField,urlField:this.urlField,categoryField:this.categoryField,signal:F.signal});if(this._abort!==F)return;this.results=[...k,...S.hits],this.tookMs=S.tookMs,this.totalFound=S.found+k.length,this.notice="",this.emit("searchhq:results",{query:f,hits:S.hits,found:S.found,tookMs:S.tookMs})}catch(S){if(this._abort!==F||S instanceof Error&&S.name==="AbortError")return;let z=S instanceof Error?S.message:"Search request failed.";this.notice=z,this.emit("searchhq:error",{message:z,query:f})}finally{if(this._abort===F)this.pending=!1}},60)},p=function(d){return nt(d,this.query)},b=function(){this.query="",this.activeIdx=0,this.runSearch("")},y=function(d){let f=d.target.value;this.query=f,this.activeIdx=0,this.runSearch(f)},_=function(d){let f=Array.isArray(this.results)?this.results:[];if(d.key==="Escape"){this.clearQuery();return}if(d.key==="ArrowDown"&&f.length>0){d.preventDefault(),this.activeIdx=(this.activeIdx+1)%f.length;return}if(d.key==="ArrowUp"&&f.length>0){d.preventDefault(),this.activeIdx=(this.activeIdx-1+f.length)%f.length;return}if(d.key==="Enter"&&f.length>0){d.preventDefault();let k=f[this.activeIdx];if(!k)return;let A=new CustomEvent("searchhq:select",{detail:{item:k,query:this.query,source:k.source||"live"},bubbles:!0,composed:!0,cancelable:!0});if(this.dispatchEvent(A)&&Y(k.href)&&globalThis.location)globalThis.location.assign(k.href)}},v=function(d){let A=d.target?.closest?.("[data-suggestion]")?.getAttribute("data-suggestion")||"";if(!A)return;this.query=A,this.runSearch(A)},M=function(){let d=String(this.endpoint||"");return d!==""&&V(d,this.protocol)==="demo"},T=function(){if(this.stemEnabled=!this.stemEnabled,this.query.trim())this.runSearch(this.query)},C=function(d){let k=d.target?.closest?.("[data-idx]"),A=Number(k?.getAttribute("data-idx")??-1),S=(Array.isArray(this.results)?this.results:[])[A];if(!S)return;let z=new CustomEvent("searchhq:select",{detail:{item:S,query:this.query,source:S.source||"live"},bubbles:!0,composed:!0,cancelable:!0});if(this.dispatchEvent(z)&&Y(S.href)&&globalThis.location)globalThis.location.assign(S.href)},{escape:x,raw:L,values:B,entries:H,valueAt:O}=t,{endpoint:j,collection:E,apiKey:Q,protocol:I,placeholder:R,theme:D,stem:K,typos:N,queryBy:q,titleField:U,subtitleField:X,urlField:pt,categoryField:vt,items:xt,suggestions:_t,hideBranding:kt,query:St,results:wt,pending:Mt,tookMs:Et,totalFound:Tt,notice:Ct,stemEnabled:Lt,activeIdx:It}=this._props();this._scopeMethods={getLocalItems:e,suggestionList:i,syncTheme:l,onConnect:a,onDisconnect:u,runSearch:c,highlight:p,clearQuery:b,onInput:y,onKeydown:_,pickSuggestion:v,canToggleStem:M,toggleStem:T,onSelectItem:C},this._handlers=[];let o="";if(o+=`<div class="shq-box">
            <div class="shq-bar">
              <svg class="shq-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.8" />
                <path d="M13.2 13.2L16.5 16.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              </svg>
              <input
                id="shq-box-input"
                type="search"
                class="shq-input"
                value="`,o+=x(this.query),o+=`"
                placeholder="`,o+=x(this.placeholder),o+=`"
                autocomplete="off"
                spellcheck="false"
                `,o+='data-stx-on-input="'+(this._handlers.push((d)=>(typeof y==="function"?y:this.onInput).call(this,d))-1)+'"',o+=`
                `,o+='data-stx-on-keydown="'+(this._handlers.push((d)=>(typeof _==="function"?_:this.onKeydown).call(this,d))-1)+'"',o+=`
              >
              `,this.query)o+=`
                <button type="button" class="shq-clear" `,o+='data-stx-on-click="'+(this._handlers.push((d)=>(typeof b==="function"?b:this.clearQuery).call(this,d))-1)+'"',o+=` aria-label="Clear query">&times;</button>
              `;if(this.tookMs>=0)o+=`
                <span class="shq-metric">`,o+=x(this.tookMs),o+=` ms</span>
              `;if(this.canToggleStem())o+=`
                <button
                  type="button"
                  class="`,o+=x(this.stemEnabled?"shq-stem shq-stem-on":"shq-stem"),o+=`"
                  `,o+='data-stx-on-click="'+(this._handlers.push((d)=>(typeof T==="function"?T:this.toggleStem).call(this,d))-1)+'"',o+=`
                >Stem: `,o+=x(this.stemEnabled?"ON":"OFF"),o+=`</button>
              `;if(o+=`</div>

            `,this.suggestionList().length>0){o+=`
              <div class="shq-chips">
                `;for(let d of B(this.suggestionList()))o+=`
                  <button type="button" class="shq-chip" data-suggestion="`,o+=x(d),o+='" ',o+='data-stx-on-click="'+(this._handlers.push((f)=>(typeof v==="function"?v:this.pickSuggestion).call(this,f))-1)+'"',o+=">",o+=x(d),o+=`</button>
                `;o+=`</div>
            `}if(this.notice)o+=`
              <p class="shq-notice">`,o+=x(this.notice),o+=`</p>
            `;if(this.query&&this.results.length===0&&!this.pending)o+=`
              <p class="shq-empty">No matches for "`,o+=x(this.query),o+=`".</p>
            `;if(this.results.length>0){o+=`
              <ul class="shq-results" role="listbox">
                `;for(let[d,f]of H(this.results)){if(o+=`
                  <li role="option" aria-selected="`,o+=x(d===this.activeIdx?"true":"false"),o+=`">
                    <button type="button" class="`,o+=x(d===this.activeIdx?"shq-row shq-row-active":"shq-row"),o+='" data-idx="',o+=x(d),o+='" ',o+='data-stx-on-click="'+(this._handlers.push((k)=>(typeof C==="function"?C:this.onSelectItem).call(this,k))-1)+'"',o+=`>
                      <div class="shq-row-main">
                        <span class="shq-row-title">`,o+=L(this.highlight(f.title)),o+=`</span>
                        `,f.subtitle)o+=`
                          <span class="shq-row-sub">`,o+=L(this.highlight(f.subtitle)),o+=`</span>
                        `;if(o+=`</div>
                      <div class="shq-row-meta">
                        `,f.badges&&f.badges.length>0){o+=`
                          `;for(let k of B(f.badges))o+=`
                            <span class="shq-badge shq-badge-kind">`,o+=x(k),o+=`</span>
                          `}if(f.category)o+=`
                          <span class="shq-badge">`,o+=x(f.category),o+=`</span>
                        `;o+=`</div>
                    </button>
                  </li>
                `}o+=`</ul>
            `}if(!this.hideBranding)o+=`
              <div class="shq-foot">
                <span>`,o+=x(this.totalFound>0?`${this.totalFound} hit${this.totalFound===1?"":"s"}`:"Ready"),o+=`</span>
                <a href="https://searchhq.org/features/web-component" target="_top">Powered by <strong>SearchHQ</strong></a>
              </div>
            `;return o+="</div>",o}finally{this._scopeRenderDepth--}}}et(ht,{tag:"searchhq-search-box",template:`<div class="shq-box">
    <div class="shq-bar">
      <svg class="shq-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.8" />
        <path d="M13.2 13.2L16.5 16.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
      </svg>
      <input
        id="shq-box-input"
        type="search"
        class="shq-input"
        value="{{ this.query }}"
        placeholder="{{ this.placeholder }}"
        autocomplete="off"
        spellcheck="false"
        data-stx-on-input="0"
        data-stx-on-keydown="1"
      >
      @if(this.query)
        <button type="button" class="shq-clear" data-stx-on-click="2" aria-label="Clear query">&times;</button>
      @endif
      @if(this.tookMs >= 0)
        <span class="shq-metric">{{ this.tookMs }} ms</span>
      @endif
      @if(this.canToggleStem())
        <button
          type="button"
          class="{{ this.stemEnabled ? 'shq-stem shq-stem-on' : 'shq-stem' }}"
          data-stx-on-click="3"
        >Stem: {{ this.stemEnabled ? 'ON' : 'OFF' }}</button>
      @endif
    </div>

    @if(this.suggestionList().length > 0)
      <div class="shq-chips">
        @foreach(this.suggestionList() as term)
          <button type="button" class="shq-chip" data-suggestion="{{ term }}" data-stx-on-click="4">{{ term }}</button>
        @endforeach
      </div>
    @endif

    @if(this.notice)
      <p class="shq-notice">{{ this.notice }}</p>
    @endif

    @if(this.query && this.results.length === 0 && !this.pending)
      <p class="shq-empty">No matches for "{{ this.query }}".</p>
    @endif

    @if(this.results.length > 0)
      <ul class="shq-results" role="listbox">
        @foreach(this.results as idx => item)
          <li role="option" aria-selected="{{ idx === this.activeIdx ? 'true' : 'false' }}">
            <button type="button" class="{{ idx === this.activeIdx ? 'shq-row shq-row-active' : 'shq-row' }}" data-idx="{{ idx }}" data-stx-on-click="5">
              <div class="shq-row-main">
                <span class="shq-row-title">{!! this.highlight(item.title) !!}</span>
                @if(item.subtitle)
                  <span class="shq-row-sub">{!! this.highlight(item.subtitle) !!}</span>
                @endif
              </div>
              <div class="shq-row-meta">
                @if(item.badges && item.badges.length > 0)
                  @foreach(item.badges as kind)
                    <span class="shq-badge shq-badge-kind">{{ kind }}</span>
                  @endforeach
                @endif
                @if(item.category)
                  <span class="shq-badge">{{ item.category }}</span>
                @endif
              </div>
            </button>
          </li>
        @endforeach
      </ul>
    @endif

    @if(!this.hideBranding)
      <div class="shq-foot">
        <span>{{ this.totalFound > 0 ? \`\${this.totalFound} hit\${this.totalFound === 1 ? '' : 's'}\` : 'Ready' }}</span>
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
  --shq-soft: #71717a;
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
  font: 400 14px/1.4 var(--shq-font-sans);
  outline: none;
}
.shq-input::placeholder { color: var(--shq-soft); }
.shq-input::-webkit-search-cancel-button { -webkit-appearance: none; appearance: none; }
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
  list-style: none;
  margin: 0;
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
.shq-foot strong { color: var(--shq-fg); }`,shadowMode:"open",progressive:!0,properties:{endpoint:{type:"string",default:"",reflect:!0},collection:{type:"string",default:"documents",reflect:!0},apiKey:{type:"string",default:"",reflect:!0},protocol:{type:"string",default:"auto",reflect:!0},placeholder:{type:"string",default:"Search with zig-search...",reflect:!0},theme:{type:"string",default:"auto",reflect:!0},stem:{type:"string",default:"en",reflect:!0},typos:{type:"number",default:1,reflect:!0},queryBy:{type:"string",default:"title,subtitle",reflect:!0},titleField:{type:"string",default:"title",reflect:!0},subtitleField:{type:"string",default:"subtitle",reflect:!0},urlField:{type:"string",default:"url",reflect:!0},categoryField:{type:"string",default:"category",reflect:!0},items:{type:"string",default:"",reflect:!0},suggestions:{type:"string",default:"hopeman c,connections,raft quorum,typesnse",reflect:!0},hideBranding:{type:"boolean",default:!1,reflect:!0},query:{type:"string",default:"",attribute:!1,reflect:!1},results:{type:"array",default:[],attribute:!1,reflect:!1},pending:{type:"boolean",default:!1,attribute:!1,reflect:!1},tookMs:{type:"number",default:-1,attribute:!1,reflect:!1},totalFound:{type:"number",default:0,attribute:!1,reflect:!1},notice:{type:"string",default:"",attribute:!1,reflect:!1},stemEnabled:{type:"boolean",default:!0,attribute:!1,reflect:!1},activeIdx:{type:"number",default:0,attribute:!1,reflect:!1}},eventTypes:["click","input","keydown"],bindings:[]});var Nt=ht;export{ht as SearchBox,Nt as SearchBoxElement,ct as SearchPalette,Kt as SearchPaletteElement};
