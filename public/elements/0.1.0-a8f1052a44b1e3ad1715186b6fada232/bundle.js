var Be=globalThis.HTMLElement||class{},$e=(e)=>String(e??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#039;"),te=(e,t)=>{let s=t.trim().split(".");if(s[0]==="this")s.shift();if(!s.length)return e;let o=s.shift(),n=e._values&&Object.prototype.hasOwnProperty.call(e._values,o)?e._values[o]:e[o];for(let c of s)n=n?.[c];return typeof n==="function"?n.call(e):n},De=(e,t,s)=>{if(e===null)return t==="boolean"?!1:s;if(t==="boolean")return e!=="false"&&e!=="0";if(t==="number")return Number(e);if(t==="object"||t==="array")try{return JSON.parse(e)}catch{return s}return e},Et=(e,t)=>{if(e==null||e===!1)return null;if(t==="boolean")return"";if(t==="object"||t==="array")return JSON.stringify(e);return String(e)},At=(e,t)=>{if(e==null||t!=="object"&&t!=="array")return e;if(typeof structuredClone==="function")return structuredClone(e);return JSON.parse(JSON.stringify(e))},ke=(e)=>At(e.default??{string:"",number:0,boolean:!1,object:{},array:[]}[e.type],e.type);class W extends Be{static definition={};static get observedAttributes(){return this.definition.observedAttributes||[]}constructor(){super();this._values=Object.create(null),this._reflecting=!1,this._connected=!1,this._hasConnected=!1,this._initializing=!1,this._updatePending=!1,this._listeners=new Map,this._scopeStates=[],this._scopeDerived=[],this._scopeEffects=[],this._scopeSubscriptions=[],this._scopeMounts=[],this._scopeDestroys=[],this._scopeConnectionDestroys=[],this._scopeMountCleanups=[];let e=this.constructor.definition;for(let[t,s]of Object.entries(e.properties||{}))this._values[t]=ke(s);if(e.shadowMode&&this.attachShadow&&!this.shadowRoot)this._closedRoot=this.attachShadow({mode:e.shadowMode})}get updateComplete(){return this._updateComplete||Promise.resolve()}get renderRoot(){return this._closedRoot||this.shadowRoot||this}connectedCallback(){if(this._connected)return;this._connected=!0,this._initializing=!0;let e=this.constructor.definition;for(let[n,c]of Object.entries(e.properties||{})){let a=c.attribute===!1?null:c.attribute||n.replace(/[A-Z]/g,(d)=>"-"+d.toLowerCase());if(a&&this.hasAttribute?.(a))this._values[n]=De(this.getAttribute(a),c.type,ke(c))}for(let n of Object.keys(e.properties||{}))this._upgradeProperty(n);this._initializing=!1;let s=[...this.renderRoot.childNodes||[]].some((n)=>n.nodeType!==3||n.textContent.trim()),o=!this._hasConnected;if(!(o&&e.progressive&&s))this._render();else{if(typeof this.render==="function")this.render(Se);this._upgradeDeclarativeEvents()}if(this._bindEvents(),o)this._hasConnected=!0,this.setAttribute?.("hydrated",""),this.dispatchEvent?.(new CustomEvent("stx:hydrated",{bubbles:!0,composed:!0}));this._runScopeMounts();try{this.onConnect?.()}catch(n){console.error("[stx] onConnect failed",n)}}disconnectedCallback(){this._connected=!1;try{this.onDisconnect?.()}catch(e){console.error("[stx] onDisconnect failed",e)}finally{this._disposeScopeEffects();for(let e of this._scopeSubscriptions.splice(0))try{e?.()}catch(t){console.error("[stx] scope subscription cleanup failed",t)}for(let e of[...this._scopeDestroys.splice(0),...this._scopeConnectionDestroys.splice(0),...this._scopeMountCleanups.splice(0)])try{e()}catch(t){console.error("[stx] scope cleanup failed",t)}for(let[e,t]of this._listeners)if(typeof t==="function")this.renderRoot.removeEventListener(e,t);else this.renderRoot.removeEventListener(e,t.listener,t.capture);this._listeners.clear()}}attributeChangedCallback(e,t,s){if(t===s||this._reflecting)return;let o=this.constructor.definition,n=o.attributeToProperty?.[e];if(!n)return;let c=o.properties[n],a=De(s,c.type,ke(c));if(!Object.is(this._values[n],a))this._values[n]=a,this.requestUpdate()}_props(){return this._values}requestUpdate(){if(!this._connected||this._initializing||this._updatePending)return this.updateComplete;return this._updatePending=!0,this._updateComplete=new Promise((e)=>{queueMicrotask(()=>{if(this._updatePending=!1,this._connected)this._render();e()})}),this._updateComplete}emit(e,t,s={}){return this.dispatchEvent(new CustomEvent(e,{detail:t,bubbles:!0,composed:!0,...s}))}_disposeScopeEffects(){for(let e of this._scopeEffects.splice(0))try{e()}catch(t){console.error("[stx] effect cleanup failed",t)}}_runScopeMounts(){for(let e of this._scopeMounts)try{let t=e();if(typeof t==="function")this._scopeMountCleanups.push(t)}catch(t){console.error("[stx] onMount failed",t)}}_emitScope(e,...t){return this.emit(e,t.length===1?t[0]:t,{cancelable:!0})}_callScopeMethod(e,t){if(!this._scopeRenderDepth&&(!this._scopeMethods||this._updatePending))this.render(Se);return this._scopeMethods[e].apply(this,t)}_upgradeProperty(e){if(!Object.prototype.hasOwnProperty.call(this,e))return;let t=this[e];delete this[e],this[e]=t}_upgradeDeclarativeEvents(){for(let e of this.renderRoot.querySelectorAll?.("*")||[]){let t=e.getAttributeNames?.()||[...e.attributes||[]].filter(Boolean).map((s)=>s.name);for(let s of t){if(!s?.startsWith("@"))continue;let[o,...n]=s.slice(1).split(".");if(e.setAttribute("data-stx-on-"+o,e.getAttribute(s)),n.length)e.setAttribute("data-stx-mod-"+o,n.join(" "));e.removeAttribute(s)}}}_bindEvents(){let e=new Set(["focus","blur","mouseenter","mouseleave","scroll","load","error"]);for(let t of this.constructor.definition.eventTypes||[]){if(this._listeners.has(t))continue;let s=e.has(t),o=(n)=>{let c="[data-stx-on-"+t+"]",a=n.target?.closest?.(c);if(!a||!this.renderRoot.contains(a))return;let d=(a.getAttribute("data-stx-mod-"+t)||"").split(" ");if(d.includes("self")&&a!==n.target)return;if(d.includes("prevent"))n.preventDefault();if(d.includes("stop"))n.stopPropagation();let p=a.getAttribute("data-stx-on-"+t);if(this._handlers?.[p])this._handlers[p](n);else if(typeof this[p]==="function")this[p](n)};this.renderRoot.addEventListener(t,o,s),this._listeners.set(t,{listener:o,capture:s})}}_render(){let e=this.constructor.definition,t=this.renderRoot,s=t.activeElement||(t.contains?.(globalThis.document?.activeElement)?globalThis.document.activeElement:null),o=s?.getAttribute?.("data-key")?"data-key":s?.id?"id":"name",n=s?.getAttribute?.(o),c=o==="name"&&s?.type==="radio"?s.value:null,a=s?.selectionStart,d=s?.selectionEnd,p=Number.isInteger(a)&&Number.isInteger(d)?[a,d,s.selectionDirection]:null,m=typeof this.render==="function"?this.render(Se):e.template.replace(new RegExp("\\{!!\\s*([\\w$.]+)\\s*!!\\}","g"),(y,f)=>String(te(this,f)??"")).replace(new RegExp("\\{\\{\\s*([\\w$.]+)\\s*\\}\\}","g"),(y,f)=>$e(te(this,f)));if(e.shadowMode&&e.styles)m="<style>"+e.styles+"</style>"+m;if(t.innerHTML=m,this._applyBindings(),this._bindEvents(),n){let y=globalThis.CSS?.escape?globalThis.CSS.escape(n):n.replace(/["\\]/g,"$&"),f="["+o+'="'+y+'"]',x=c===null?t.querySelector(f):[...t.querySelectorAll(f)].find((v)=>v.type==="radio"&&v.value===c);if(x?.focus?.(),p&&Number.isInteger(x?.selectionStart)&&Number.isInteger(x?.selectionEnd)&&typeof x?.setSelectionRange==="function")x.setSelectionRange(p[0],p[1],p[2]||"none")}this.dispatchEvent?.(new CustomEvent("stx:updated",{bubbles:!1}))}_applyBindingValue(e,t,s){if(t==="class")e.className=s||"";else if(t==="style"&&s!==null&&typeof s==="object")Object.assign(e.style,s);else if(typeof s==="boolean"){if(e.toggleAttribute(t,s),t in e)e[t]=s}else if(s==null||s===!1)e.removeAttribute(t);else e.setAttribute(t,String(s))}_applyBindings(){if(Array.isArray(this._bindings)){for(let e=0;e<this._bindings.length;e++){let[t,s,o]=this._bindings[e],n=this.renderRoot.querySelector("[data-stx-bind-"+t+'="'+e+'"]');if(!n)continue;this._applyBindingValue(n,s,o)}return}for(let e of this.constructor.definition.bindings||[]){let t=this.renderRoot.querySelector("[data-stx-bind-"+e.id+"]");if(!t)continue;this._applyBindingValue(t,e.name,te(this,e.expression))}}}var Se={escape:$e,raw:(e)=>String(e??""),values:(e)=>e==null?[]:e[Symbol.iterator]?e:Object.values(e),entries:(e)=>e==null?[]:Array.isArray(e)?e.entries():Object.entries(e),valueAt:te};function se(e,t){let s=t.properties||{},o={},n=[];for(let[a,d]of Object.entries(s)){let p=d.attribute===!1?null:d.attribute||a.replace(/[A-Z]/g,(m)=>"-"+m.toLowerCase());if(p)o[p]=a,n.push(p);if(a in Be.prototype){if(!p)throw TypeError('STX prop "'+a+'" overlaps the native DOM API and needs an attribute binding');continue}Object.defineProperty(e.prototype,a,{configurable:!0,enumerable:!0,get(){return this._values[a]},set(m){let y=this._values[a];if(Object.is(y,m))return;if(this._values[a]=m,d.reflect&&p&&!this._reflecting){let f=Et(m,d.type);if(this._reflecting=!0,f===null)this.removeAttribute(p);else this.setAttribute(p,f);this._reflecting=!1}this.requestUpdate(),this.dispatchEvent?.(new CustomEvent(a+"-changed",{detail:{value:m,oldValue:y},bubbles:!0,composed:!0}))}})}e.definition={...t,attributeToProperty:o,observedAttributes:n};let c=globalThis.customElements||globalThis.window?.customElements;if(c&&!c.get(t.tag))c.define(t.tag,e);return e}class Ee extends Error{status;constructor(e,t){super(e);this.status=t}}function Tt(e){if(Array.isArray(e))return e.filter(_).map(Oe);if(typeof e!=="string")return[];let t=e.trim();if(!t)return[];try{let s=t.startsWith("%5B")||t.startsWith("%7B")?decodeURIComponent(t):t,o=JSON.parse(s);return Array.isArray(o)?o.filter(_).map(Oe):[]}catch{return[]}}function N(e){if(Array.isArray(e))return e.map((t)=>String(t).trim()).filter(Boolean);if(typeof e!=="string")return[];return e.split(",").map((t)=>t.trim()).filter(Boolean)}function _(e){return Boolean(e)&&typeof e==="object"&&!Array.isArray(e)}function Oe(e,t){return{id:String(e.id??`local-${t}`),title:String(e.title??e.name??""),subtitle:e.subtitle?String(e.subtitle):e.description?String(e.description):void 0,category:e.category?String(e.category):void 0,href:e.href?String(e.href):e.url?String(e.url):void 0,keywords:e.keywords?String(e.keywords):void 0,badges:Array.isArray(e.badges)?e.badges.map(String):void 0,source:"local"}}function Lt(e,t,s=8){let o=t.trim().toLowerCase();if(!o)return e.slice(0,s);let n=o.split(/\s+/).filter(Boolean),c=[];for(let a of e){let d=a.title.toLowerCase(),p=`${d} ${a.subtitle??""} ${a.category??""} ${a.keywords??""}`.toLowerCase();if(!n.every((y)=>p.includes(y)))continue;let m=1;if(d===o)m+=20;else if(d.startsWith(o))m+=12;else if(d.includes(o))m+=6;else if(n.every((y)=>d.includes(y)))m+=4;else if(n.some((y)=>d.includes(y)))m+=2;else if(n.every((y)=>a.subtitle?.toLowerCase().includes(y)))m+=1;c.push({item:a,score:m})}return c.sort((a,d)=>d.score-a.score),c.slice(0,s).map((a)=>a.item)}function J(e,t){let s=String(t||"auto").toLowerCase();if(s==="native"||s==="typesense"||s==="meilisearch"||s==="demo")return s;if(e.includes("/api/demo/search"))return"demo";if(e.includes("/indexes/"))return"meilisearch";if(e.includes("/collections/")&&e.includes("/documents/search"))return"typesense";return"native"}function Ae(e){let t=e?.trim();if(!t)return!1;let s=globalThis.location?.href??"https://site.invalid/";try{let o=new URL(t,s);if(o.protocol!=="http:"&&o.protocol!=="https:")return!1;return/^https?:\/\//i.test(t)||o.origin===new URL(s).origin}catch{return!1}}function j(e){return e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function Ke(e,t){let s=String(t||"").split(/\s+/).filter((o)=>o.length>=2).slice(0,5).sort((o,n)=>n.length-o.length).map((o)=>o.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));if(!s.length)return j(String(e||""));return String(e||"").split(new RegExp(`(${s.join("|")})`,"gi")).map((o,n)=>n%2?`<mark class="shq-mark">${j(o)}</mark>`:j(o)).join("")}var oe="",we="";function Pe(e){let[t="",...s]=e.split(oe);return j(t)+s.map((o)=>{let[n="",c=""]=o.split(we);return`<mark class="shq-mark">${j(n)}</mark>${j(c)}`}).join("")}function ne(e){try{let t=globalThis.localStorage?.getItem(e);if(!t)return[];let s=JSON.parse(t);return Array.isArray(s)?s.filter((o)=>typeof o==="string"&&o.trim().length>0).slice(0,4):[]}catch{return[]}}function We(e,t){let s=t.trim();if(s.length<2)return ne(e);let o=ne(e).filter((c)=>c.toLowerCase()!==s.toLowerCase()),n=[s,...o].slice(0,4);try{globalThis.localStorage?.setItem(e,JSON.stringify(n))}catch{}return n}function Je(e){try{globalThis.localStorage?.removeItem(e)}catch{}}function Rt(e){let t=String(e||"auto").toLowerCase();if(t==="dark"||t==="light")return t;let s=globalThis.document;if(s?.documentElement){if(s.documentElement.classList.contains("dark"))return"dark";if(s.documentElement.getAttribute("data-theme")==="dark")return"dark";if(s.documentElement.classList.contains("light")||s.documentElement.getAttribute("data-theme")==="light")return"light";if(typeof globalThis.getComputedStyle==="function"){let o=globalThis.getComputedStyle(s.documentElement).colorScheme?.trim().toLowerCase();if(o==="light")return"light";if(o==="dark")return"dark"}}if(typeof globalThis.matchMedia==="function"&&globalThis.matchMedia("(prefers-color-scheme: dark)").matches)return"dark";return"light"}function Me(e,t,s){return[t,...s].find((o)=>{let n=e[o];return typeof n==="string"&&n.trim()!==""})??""}function re(e,t,s){return String(e[Me(e,t,s)]??"").trim()}function je(e,t){let s=_(e.highlight)?e.highlight[t]:void 0,o=_(s)?s.value:_(e._formatted)?e._formatted[t]:void 0;return typeof o==="string"&&o.includes(oe)?o.trim():void 0}var Ft={native:(e)=>`/v1/collections/${e}/search`,typesense:(e)=>`/collections/${e}/documents/search`,meilisearch:(e)=>`/indexes/${e}/search`},Ht=/\/(?:v1\/collections\/[^/]+\/search|collections\/[^/]+\/documents\/search|indexes\/[^/]+\/search)$/;function _e(e,t,s){let o=e.trim().replace(/\/+$/,"");return Ht.test(o)?o:`${o}${Ft[t](encodeURIComponent(s))}`}function It(e){return/^-?\d+(?:\.\d+)?$/.test(e)&&String(Number(e))===e?e:`"${e.replace(/["\\]/g,"\\$&")}"`}function Dt(e,t="",s=[]){let o=t.trim(),n=({field:c,value:a})=>e==="typesense"?`${c}:=\`${a}\``:`${c} = ${It(a)}`;return[...o?[o]:[],...Ve(s).map((c)=>s.filter((a)=>a.field===c).map(n).join(e==="typesense"?" || ":" OR "))]}var Ve=(e)=>[...new Set(e.map(({field:t})=>t))],Ne=(e,t)=>e.length>1?e.map((s)=>`(${s})`).join(t):e[0];function Bt(e){let t=(o,n)=>({field:String(o??""),values:(Array.isArray(n)?n:[]).filter(_).map((c)=>({value:String(c.value??""),count:Number(c.count)||0})).filter((c)=>c.value&&c.count>0)});return(_(e.facetDistribution)?Object.entries(e.facetDistribution).map(([o,n])=>t(o,Object.entries(_(n)?n:{}).map(([c,a])=>({value:c,count:a})))):Array.isArray(e.facet_counts)?e.facet_counts.filter(_).map((o)=>t(o.field_name,o.counts)).map((o)=>({...o,values:o.values.filter(({value:n})=>!n.includes("`"))})):(Array.isArray(e.facets)?e.facets:[]).filter(_).map((o)=>t(o.column,o.values))).filter((o)=>o.field).map((o)=>({...o,values:o.values.sort((n,c)=>c.count-n.count)}))}async function $t(e){let t=e.chosen??[],s=Ve(t).filter((a)=>e.facets?.includes(a)),[o,...n]=await Promise.all([Ue(e),...s.map((a)=>Ue({...e,limit:0,facets:[a],chosen:t.filter((d)=>d.field!==a)}))]),c=o.facets.map((a)=>{let d=n[s.indexOf(a.field)]?.facets.find(({field:m})=>m===a.field);if(!d)return a;let p=a.values.filter(({value:m})=>!d.values.some((y)=>y.value===m)&&t.some((y)=>y.field===a.field&&y.value===m));return{...a,values:[...d.values,...p]}});return{...o,facets:c}}async function Ue(e){let t=e.endpoint.trim().replace(/\/+$/,"");if(!t)return{hits:[],found:0,tookMs:0,facets:[]};if(!t.startsWith("/")&&!/^https?:\/\//i.test(t))throw Error("SearchHQ endpoint must be a relative path or HTTP(S) URL.");let s=J(t,e.protocol),o=(e.collection||"documents").trim(),n=e.limit??6,c=e.titleField||"title",a=e.subtitleField||"subtitle",d=e.urlField||"url",p=e.categoryField||"category",m=e.queryBy||[c,e.subtitleField].filter(Boolean).join(","),y=s==="demo"?[]:Dt(s,e.filter,e.chosen),f=e.facets??[],x=performance.now(),v=t,C={Accept:"application/json"},w={method:"GET",headers:C,signal:e.signal};if(s==="demo"){let M=new URLSearchParams({q:e.query,stem:e.stem||"en",typos:String(e.typos??1)});v=`${t}${t.includes("?")?"&":"?"}${M.toString()}`}else if(s==="typesense"){let M=new URLSearchParams({q:e.query,query_by:m,per_page:String(n),num_typos:String(e.typos??1),highlight_full_fields:m,highlight_start_tag:oe,highlight_end_tag:we,...y.length?{filter_by:Ne(y," && ")}:{},...f.length?{facet_by:f.join(",")}:{}});if(v=`${_e(t,s,o)}?${M.toString()}`,e.apiKey)C["X-TYPESENSE-API-KEY"]=e.apiKey}else if(s==="meilisearch"){if(v=_e(t,s,o),w.method="POST",C["Content-Type"]="application/json",e.apiKey)C.Authorization=`Bearer ${e.apiKey}`;w.body=JSON.stringify({q:e.query,limit:n,attributesToHighlight:[c,a,...N(e.queryBy)],highlightPreTag:oe,highlightPostTag:we,...y.length?{filter:y}:{},...f.length?{facets:f}:{}})}else{if(v=_e(t,s,o),w.method="POST",C["Content-Type"]="application/json",e.apiKey)C.Authorization=`Bearer ${e.apiKey}`;w.body=JSON.stringify({q:e.query,limit:n,typos:e.typos??1,...y.length?{filter:Ne(y," AND ")}:{},...f.length?{facets:f.join(",")}:{}})}let E=await fetch(v,w),S=await E.json().catch(()=>null);if(!E.ok){let M=S?.error?.message||S?.message||`Search request failed (${E.status})`;throw new Ee(String(M),E.status)}let D=Math.max(0.1,Number((performance.now()-x).toFixed(1))),k=_(S?.data)?S.data:_(S)?S:{};if(!Array.isArray(k.hits))throw Error("The endpoint did not answer with search results.");let L=k.hits,b=Number(k.found??k.estimatedTotalHits??L.length),I=Number(k.took_ms??k.search_time_ms??k.processingTimeMs??D);return{hits:L.slice(0,n).map((M,Q)=>{let T=_(M)?M:{},R=_(T.document)?T.document:T,B=Me(R,c,["title","name","heading","id"]),O=Me(R,a,["subtitle","description","excerpt","body","city"]),P=re(R,B,[])||`Result #${Q+1}`,u=re(R,O,[]),G=re(R,d,["url","href","path","permalink"]),F=re(R,p,["category","type","section","group"]);return{id:String(T.id??R.id??`live-${Q}`),title:P,subtitle:u||void 0,href:G||void 0,category:F||void 0,source:"live",titleMarks:je(T,B),subtitleMarks:je(T,O)}}),found:b,tookMs:I,facets:Bt(k)}}var ze=new WeakMap;function H(e){let t=ze.get(e);if(!t)t={composing:!1},ze.set(e,t);return t}var Ot={search:"Search",clear:"Clear search",close:"Close search",suggested:"Suggested searches",try:"Try:",recentSearches:"Recent searches",recent:"Recent:",clearRecent:"Clear",narrowBy:"Narrow by %s",resultList:"Results",oneResult:"1 result",results:"%s results",noResults:'No matches for "%s"',noResultsHelp:"Try a shorter or a different word.",seeAll:"See all results",error:"Search is not working right now. Try again in a moment.",hints:"↑↓ navigate · ↵ open · esc close"};function K(e,t,s=""){let o=H(e),n=String(e.labels||"");if(o.labelsRaw!==n){o.labelsRaw=n,o.labels=void 0;try{let a=n?JSON.parse(n):void 0;o.labels=a&&typeof a==="object"?a:void 0}catch{console.error("[searchhq] `labels` is not valid JSON, so the English words are shown.")}}let c=o.labels?.[t];return(typeof c==="string"?c:Ot[t]).replace("%s",()=>s)}var Kt=80,Pt=8,jt=6;function Qe(e){let t=Math.floor(Number(e.limit));return t>=1?Math.min(t,100):jt}var Ye=(e,t)=>`${e}${e.includes("?")?"&":"?"}q=${encodeURIComponent(t)}`;function Nt(e,t){if(e===void 0)return`No usable answer from "${t.endpoint}". Check \`endpoint\` and \`protocol\`, and that the server lets this site's origin ask.`;if(e===401)return'The key was not accepted. Check `api-key`: a search-only key starts with searchhq_pk_. A scoped key needs protocol="typesense".';if(e===403)return`This key may not search "${t.collection}".`;if(e===404)return`There is no collection "${t.collection}", or it has no field that \`query-by\`, \`title-field\` or \`subtitle-field\` names. Check those, \`endpoint\` and \`protocol\`.`;if(e===429)return"Too many searches a second for the plan.";if(e<500)return"Check `query-by`, `filter` and `facets`: they must name fields of the collection, and `filter` is written as `protocol` writes filters.";return"The search engine could not answer. Try again in a moment."}function Ge(e){let t=H(e),s=String(e.items||"");if(t.itemsRaw!==s||!t.items)t.itemsRaw=s,t.items=Tt(s);return t.items}function Ce(e,t,s,o=!1){return e.dispatchEvent(new CustomEvent(t,{detail:s,bubbles:!0,composed:!0,cancelable:o}))}function U(e){let t=H(e);t.request?.abort(),t.request=void 0,t.held=void 0,clearTimeout(t.timer)}var Ut="https://searchhq.org/api/widget-searches",zt=2000;function Qt(e,t){let s=String(e.apiKey||"");if(!e.analytics||!s.startsWith("searchhq_"))return;fetch(Ut,{method:"POST",keepalive:!0,credentials:"omit",headers:{"Content-Type":"text/plain"},body:JSON.stringify({key:s,collection:e.collection,...t})}).catch(()=>{})}function Xe(e,t){let s=H(e);clearTimeout(s.reporting);let o=s.unreported;if(s.unreported=void 0,o||t)Qt(e,{query:e.query.trim(),...o,...t&&{opened:{id:t.id,title:t.title}}})}function ie(e,t,{idleItems:s,fallbackHref:o}){U(e);let n=H(e),c=t.trim(),a=String(e.endpoint||"").trim(),d=c?e.chosen:[],p=d.length?[]:c?Lt(Ge(e),c,Qe(e)):Ge(e).slice(0,s);if(clearTimeout(n.reporting),c!==n.counted)n.counted=n.unreported=void 0;if(e.pending=Boolean(c&&a),n.stale=e.pending&&!p.length&&e.results.length>0,e.query=t,e.activeIdx=0,e.notice="",!n.stale)e.results=p,e.totalFound=p.length,e.tookMs=-1;if(!c)e.chosen=[],e.facetCounts=[];if(!e.pending)return;let m=new AbortController;n.request=m;let y=(f)=>{if(n.request!==m)return;let x=()=>{n.request=void 0,e.pending=!1,n.stale=!1,f()};if(n.composing)n.held=x;else x()};n.timer=setTimeout(async()=>{try{let f=await $t({endpoint:a,collection:e.collection,apiKey:e.apiKey,protocol:e.protocol,query:c,limit:Qe(e),stem:e.stemEnabled?e.stem||"en":"none",typos:Number(e.typos??1),queryBy:e.queryBy,titleField:e.titleField,subtitleField:e.subtitleField,urlField:e.urlField,categoryField:e.categoryField,filter:e.filter,facets:N(e.facets),chosen:d,signal:m.signal});y(()=>{let x=o?Ye(o,c):void 0;if(e.results=[...p,...f.hits.map((v)=>({...v,href:v.href||x}))],e.tookMs=f.tookMs,e.totalFound=f.found+p.length,e.facetCounts=f.facets,n.counted!==c)n.counted=c,n.unreported={query:c,found:f.found};if(n.unreported)n.reporting=setTimeout(Xe,zt,e);Ce(e,"searchhq:results",{query:c,hits:f.hits,found:f.found,tookMs:f.tookMs,facets:f.facets,chosen:d})})}catch(f){y(()=>{let x=f instanceof Ee?f.status:void 0,v=f instanceof Error?f.message:String(f);e.results=p,e.totalFound=p.length,e.notice=K(e,"error"),console.error(`[searchhq] Search failed${x?` (${x})`:""}: ${v}
${Nt(x,e)}`),Ce(e,"searchhq:error",{message:v,status:x,query:c})})}},Kt)}function ae(e){return e.isComposing||e.keyCode===229}function le(e){H(e).composing=!0}function ce(e){let t=H(e);t.composing=!1,t.held?.(),t.held=void 0}var Te=(e)=>e.results;function he(e){return Te(e).map((t,s)=>({idx:s,id:`shq-option-${s}`,active:s===e.activeIdx,href:Ae(t.href)?t.href:null,titleHtml:t.titleMarks?Pe(t.titleMarks):Ke(t.title,e.query),subtitleHtml:t.subtitleMarks?Pe(t.subtitleMarks):t.subtitle?Ke(t.subtitle,e.query):"",category:t.category??"",badges:t.badges??[]}))}function ue(e){let t=e.chosen;return e.facetCounts.map(({field:s,values:o})=>{let n=t.filter((a)=>a.field===s).map((a)=>a.value),c=[...n.map((a)=>({value:a,count:o.find((d)=>d.value===a)?.count??0})),...o.filter((a)=>!n.includes(a.value))].slice(0,Math.max(Pt,n.length));return{field:s,label:s.replace(/[_.]+/g," "),chips:c.map((a)=>({...a,key:`${s}:${a.value}`,field:s,on:n.includes(a.value),class:n.includes(a.value)?"shq-chip shq-chip-on":"shq-chip"}))}}).filter((s)=>s.chips.length>0)}function de(e,t){let s=t.target?.closest?.("[data-facet]"),o=s?.getAttribute("data-facet"),n=s?.getAttribute("data-value");if(!o||n===null||n===void 0)return!1;let c=e.chosen,a=c.filter((d)=>d.field!==o||d.value!==n);return e.chosen=a.length<c.length?a:[...c,{field:o,value:n}],!0}function pe(e,t){let s=Te(e).length;if(s)e.activeIdx=(e.activeIdx+t+s)%s}function V(e){let t=e.target?.closest?.("[data-idx]");return Number(t?.getAttribute("data-idx")??-1)}function Y(e,t,s){let o=Te(e)[t];if(!o)return!1;if(o.source!=="local")Xe(e,o);let n=Ce(e,"searchhq:select",{item:o,query:e.query,source:o.source??"live"},!0);if(s instanceof MouseEvent&&(s.metaKey||s.ctrlKey||s.shiftKey)){if(!n)s.preventDefault();return!1}if(s.preventDefault(),n&&Ae(o.href))globalThis.location.assign(o.href);return!0}function X(e){if(e.pending||e.notice||!e.query.trim())return"";return e.totalFound===1?K(e,"oneResult"):K(e,"results",e.totalFound.toLocaleString())}function fe(e){return!e.pending&&!e.notice&&e.totalFound>e.results.length?Le(e):""}function Le(e){let t=e.query.trim();return t&&Ae(e.resultsHref)?Ye(e.resultsHref.trim(),t):""}var ge=(e)=>!H(e).stale,Gt=150;function be(e){let t=H(e),s,o=()=>{let n=e.notice||X(e);if(n===t.said)return;t.said=n,clearTimeout(s),s=setTimeout(()=>{let c=e.shadowRoot?.querySelector(".shq-sr");if(c)c.textContent=n},Gt)};return e.addEventListener("stx:updated",o),()=>{e.removeEventListener("stx:updated",o),clearTimeout(s)}}function me(e){let t=()=>{let n=Rt(e.theme);if(e.getAttribute("data-resolved-theme")!==n)e.setAttribute("data-resolved-theme",n)};t(),e.addEventListener("stx:updated",t);let s=new MutationObserver(t);s.observe(document.documentElement,{attributes:!0,attributeFilter:["class","data-theme"]});let o=matchMedia("(prefers-color-scheme: dark)");return o.addEventListener("change",t),()=>{e.removeEventListener("stx:updated",t),s.disconnect(),o.removeEventListener("change",t)}}var Ze=new WeakMap;function ye(e){let t=Ze.get(e);if(!t)t={caret:0},Ze.set(e,t);return t}var z=(e,t)=>e.shadowRoot?.querySelector(t)??null;function Z(e,t){ye(e).caret=t}function Wt(e){let t=ye(e),s=document.activeElement;if(t.caret=0,t.chip=void 0,!t.watched)t.watched=!0,e.shadowRoot?.addEventListener("focusin",(o)=>{t.chip=o.target.getAttribute("data-key")??void 0});t.opener=s instanceof HTMLElement&&s!==document.body&&s!==e?s:void 0,t.unlock??=Vt(e)}function et(e){let t=ye(e);t.unlock?.(),t.unlock=void 0,e.updateComplete.then(()=>{if(e.isConnected)(t.opener?.isConnected?t.opener:z(e,".shq-trigger"))?.focus();t.opener=void 0})}function Jt(e){let t=z(e,"#shq-dialog");if(!t||!e.opened)return;let s=ye(e),o=s.chip?z(e,`[data-key="${CSS.escape(s.chip)}"]`):null;if(!t.open)t.showModal();if(o)o.focus();else{let n=z(e,"#shq-input");n?.focus(),n?.setSelectionRange(s.caret,s.caret)}z(e,".shq-item-active")?.scrollIntoView({block:"nearest"})}function Vt(e){let{documentElement:t,body:s}=document,o={root:t.style.overflow,body:s.style.overflow,padding:s.style.paddingRight},n=Math.max(0,globalThis.innerWidth-t.clientWidth),c=Number.parseFloat(getComputedStyle(s).paddingRight)||0;if(t.style.overflow="hidden",s.style.overflow="hidden",n)s.style.paddingRight=`${c+n}px`;let a=(d)=>{let p=z(e,".shq-body");if(p&&d.composedPath().includes(p)&&p.scrollHeight>p.clientHeight){if(!(d instanceof WheelEvent))return;if(!(d.deltaY<0?p.scrollTop<=0:p.scrollTop+p.clientHeight>=p.scrollHeight-1))return}d.preventDefault()};return globalThis.addEventListener("wheel",a,{passive:!1}),globalThis.addEventListener("touchmove",a,{passive:!1}),e.setAttribute("data-open","true"),()=>{globalThis.removeEventListener("wheel",a),globalThis.removeEventListener("touchmove",a),t.style.overflow=o.root,s.style.overflow=o.body,s.style.paddingRight=o.padding,e.removeAttribute("data-open")}}function tt(e){let t=String(e.shortcut??"").trim().toLowerCase();return t==="none"?"":t}function Yt(e){let t=tt(e);if(!t||t==="/")return t;return/mac|iphone|ipad/i.test(navigator.platform)?`⌘${t.toUpperCase()}`:`Ctrl ${t.toUpperCase()}`}function Xt(e,t){let s=tt(e);if(!s)return!1;if(s!=="/")return(t.metaKey||t.ctrlKey)&&!t.altKey&&t.key.toLowerCase()===s;let o=t.composedPath()[0];return!(o instanceof HTMLElement&&(o.isContentEditable||o.matches("input, textarea, select")))&&t.key==="/"&&!t.metaKey&&!t.ctrlKey&&!t.altKey}class qe extends W{suggestionList(...e){return this._callScopeMethod("suggestionList",e)}recentList(...e){return this._callScopeMethod("recentList",e)}text(...e){return this._callScopeMethod("text",e)}facetGroups(...e){return this._callScopeMethod("facetGroups",e)}rows(...e){return this._callScopeMethod("rows",e)}count(...e){return this._callScopeMethod("count",e)}seeAll(...e){return this._callScopeMethod("seeAll",e)}activeId(...e){return this._callScopeMethod("activeId",e)}shortcutBadge(...e){return this._callScopeMethod("shortcutBadge",e)}recentKey(...e){return this._callScopeMethod("recentKey",e)}clearHistory(...e){return this._callScopeMethod("clearHistory",e)}onConnect(...e){return this._callScopeMethod("onConnect",e)}onDisconnect(...e){return this._callScopeMethod("onDisconnect",e)}runSearch(...e){return this._callScopeMethod("runSearch",e)}open(...e){return this._callScopeMethod("open",e)}close(...e){return this._callScopeMethod("close",e)}onDialogCancel(...e){return this._callScopeMethod("onDialogCancel",e)}onDialogClick(...e){return this._callScopeMethod("onDialogClick",e)}onInput(...e){return this._callScopeMethod("onInput",e)}onComposeStart(...e){return this._callScopeMethod("onComposeStart",e)}onComposeEnd(...e){return this._callScopeMethod("onComposeEnd",e)}clearQuery(...e){return this._callScopeMethod("clearQuery",e)}pickSuggestion(...e){return this._callScopeMethod("pickSuggestion",e)}pickFacet(...e){return this._callScopeMethod("pickFacet",e)}canToggleStem(...e){return this._callScopeMethod("canToggleStem",e)}toggleStem(...e){return this._callScopeMethod("toggleStem",e)}choose(...e){return this._callScopeMethod("choose",e)}onSelectItem(...e){return this._callScopeMethod("onSelectItem",e)}onHoverItem(...e){return this._callScopeMethod("onHoverItem",e)}onKeydown(...e){return this._callScopeMethod("onKeydown",e)}render(e){this._scopeRenderDepth=(this._scopeRenderDepth||0)+1;try{let t=function(){return N(this.suggestions)},s=function(){return this.recent},o=function(l,g=""){return K(this,l,g)},n=function(){return ue(this)},c=function(){return he(this)},a=function(){return X(this)},d=function(){return fe(this)},p=function(){return this.results.length>0?`shq-option-${this.activeIdx}`:""},m=function(){return Yt(this)},y=function(){return`searchhq:recent:${this.collection||"default"}`},f=function(){Je(this.recentKey()),this.recent=[]},x=function(){this.stemEnabled=String(this.stem||"en").toLowerCase()!=="none";let l=me(this),g=be(this),ee=()=>Jt(this),He=(Ie)=>{if(!Xt(this,Ie))return;if(Ie.preventDefault(),this.opened)this.close();else this.open()};this.addEventListener("stx:updated",ee),globalThis.addEventListener("keydown",He),Fe.set(this,()=>{l(),g(),this.removeEventListener("stx:updated",ee),globalThis.removeEventListener("keydown",He)})},v=function(){Fe.get(this)?.(),U(this),this.opened=!1,et(this)},C=function(l){ie(this,l,{idleItems:8,fallbackHref:this.fallbackHref})},w=function(){if(this.opened)return;this.recent=this.noHistory?[]:ne(this.recentKey()),this.runSearch(""),Wt(this),this.opened=!0,this.emit("searchhq:open",{endpoint:this.endpoint,collection:this.collection})},E=function(){if(!this.opened)return;U(this),this.pending=!1,this.opened=!1,et(this),this.emit("searchhq:close",{})},S=function(l){l.preventDefault(),this.close()},D=function(l){if(l.target.id==="shq-dialog")this.close()},k=function(l){let g=l.target;if(l.isComposing)return;Z(this,g.selectionStart??g.value.length),this.runSearch(g.value)},L=function(){le(this)},b=function(l){let g=l.target;ce(this),Z(this,g.selectionStart??g.value.length),this.runSearch(g.value)},I=function(){Z(this,0),this.runSearch("")},A=function(l){let g=l.target.closest("[data-suggestion]")?.getAttribute("data-suggestion");if(!g)return;Z(this,g.length),this.runSearch(g)},M=function(l){if(de(this,l))this.runSearch(this.query)},Q=function(){return this.endpoint!==""&&J(this.endpoint,this.protocol)==="demo"},T=function(){if(this.stemEnabled=!this.stemEnabled,this.query.trim())this.runSearch(this.query)},R=function(l,g){if(!ge(this)||!this.results[l])return;if(!this.noHistory&&this.query.trim().length>=2)We(this.recentKey(),this.query);if(Y(this,l,g))this.close()},B=function(l){this.choose(V(l),l)},O=function(l){let g=V(l);if(g>=0&&g!==this.activeIdx)this.activeIdx=g},P=function(l){if(ae(l))return;if(l.key==="Escape")l.preventDefault(),this.close();else if(l.key==="ArrowDown"||l.key==="ArrowUp"){l.preventDefault();let g=l.target;Z(this,g.selectionStart??g.value.length),pe(this,l.key==="ArrowDown"?1:-1)}else if(l.key==="Enter")this.choose(this.activeIdx,l)},{escape:u,raw:G,values:F,entries:st,valueAt:rt}=e,{endpoint:ot,collection:nt,apiKey:it,protocol:at,placeholder:lt,buttonLabel:ct,ariaLabel:ht,shortcut:ut,theme:dt,stem:pt,typos:ft,queryBy:gt,titleField:bt,subtitleField:mt,urlField:yt,categoryField:qt,filter:xt,facets:vt,limit:kt,resultsHref:St,items:_t,suggestions:wt,fallbackHref:Mt,hideBranding:Ct,showTiming:ve,analytics:i,labels:h,noHistory:q,hideTrigger:Re,opened:ts,query:ss,activeIdx:rs,results:os,pending:ns,tookMs:is,totalFound:as,notice:ls,facetCounts:cs,chosen:hs,stemEnabled:us,recent:ds}=this._props(),Fe=new WeakMap;this._scopeMethods={suggestionList:t,recentList:s,text:o,facetGroups:n,rows:c,count:a,seeAll:d,activeId:p,shortcutBadge:m,recentKey:y,clearHistory:f,onConnect:x,onDisconnect:v,runSearch:C,open:w,close:E,onDialogCancel:S,onDialogClick:D,onInput:k,onComposeStart:L,onComposeEnd:b,clearQuery:I,pickSuggestion:A,pickFacet:M,canToggleStem:Q,toggleStem:T,choose:R,onSelectItem:B,onHoverItem:O,onKeydown:P},this._handlers=[],this._bindings=[];let r="";if(!this.hideTrigger){if(r+=`
            <button
              type="button"
              class="shq-trigger"
              `,r+='data-stx-on-click="'+(this._handlers.push((l)=>(typeof w==="function"?w:this.open).call(this,l))-1)+'"',r+=`
              aria-label="`,r+=u(this.ariaLabel||this.text("search")),r+=`"
              aria-haspopup="dialog"
              aria-expanded="`,r+=u(this.opened?"true":"false"),r+=`"
            >
      
              <svg class="shq-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.8" />
                <path d="M13.2 13.2L16.5 16.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              </svg>
              <span class="shq-trigger-label">`,r+=u(this.buttonLabel||this.text("search")),r+=`</span>
              `,this.shortcutBadge())r+=`
                <kbd class="shq-kbd">`,r+=u(this.shortcutBadge()),r+=`</kbd>
              `;r+=`</button>
          `}if(this.opened){if(r+=`
            <dialog
              id="shq-dialog"
              class="shq-dialog"
              aria-label="`,r+=u(this.ariaLabel||this.text("search")),r+=`"
              `,r+='data-stx-on-cancel="'+(this._handlers.push((l)=>(typeof S==="function"?S:this.onDialogCancel).call(this,l))-1)+'"',r+=`
              `,r+='data-stx-on-click="'+(this._handlers.push((l)=>(typeof D==="function"?D:this.onDialogClick).call(this,l))-1)+'"',r+=`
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
                    aria-label="`,r+=u(this.ariaLabel||this.text("search")),r+=`"
                    aria-autocomplete="list"
                    aria-controls="shq-results"
                    aria-expanded="`,r+=u(this.results.length>0?"true":"false"),r+=`"
                    aria-activedescendant="`,r+=u(this.activeId()),r+=`"
                    value="`,r+=u(this.query),r+=`"
                    placeholder="`,r+=u(this.placeholder),r+=`"
                    autocomplete="off"
                    autocapitalize="off"
                    spellcheck="false"
                    `,r+='data-stx-on-input="'+(this._handlers.push((l)=>(typeof k==="function"?k:this.onInput).call(this,l))-1)+'"',r+=`
                    `,r+='data-stx-on-compositionstart="'+(this._handlers.push((l)=>(typeof L==="function"?L:this.onComposeStart).call(this,l))-1)+'"',r+=`
                    `,r+='data-stx-on-compositionend="'+(this._handlers.push((l)=>(typeof b==="function"?b:this.onComposeEnd).call(this,l))-1)+'"',r+=`
                    `,r+='data-stx-on-keydown="'+(this._handlers.push((l)=>(typeof P==="function"?P:this.onKeydown).call(this,l))-1)+'"',r+=`
                  >
                  `,this.pending)r+=`
                    <span class="shq-spinner" aria-hidden="true"></span>
                  `;if(this.showTiming&&this.tookMs>=0&&!this.pending)r+=`
                    <span class="shq-metric">`,r+=u(this.tookMs),r+=` ms</span>
                  `;if(this.canToggleStem())r+=`
                    <button
                      type="button"
                      class="`,r+=u(this.stemEnabled?"shq-stem shq-stem-on":"shq-stem"),r+=`"
                      aria-pressed="`,r+=u(this.stemEnabled?"true":"false"),r+=`"
                      `,r+='data-stx-on-click="'+(this._handlers.push((l)=>(typeof T==="function"?T:this.toggleStem).call(this,l))-1)+'"',r+=`
                    >Stemming</button>
                  `;if(this.query)r+=`
                    <button type="button" class="shq-clear" `,r+='data-stx-on-click="'+(this._handlers.push((l)=>(typeof I==="function"?I:this.clearQuery).call(this,l))-1)+'"',r+=' aria-label="',r+=u(this.text("clear")),r+=`">&times;</button>
                  `;if(r+='<button type="button" class="shq-esc" ',r+='data-stx-on-click="'+(this._handlers.push((l)=>(typeof E==="function"?E:this.close).call(this,l))-1)+'"',r+=' aria-label="',r+=u(this.text("close")),r+=`">ESC</button>
                </div>

                `,!this.query&&this.recentList().length>0){r+=`
                  <div class="shq-chips" role="group" aria-label="`,r+=u(this.text("recentSearches")),r+=`">
                    <span class="shq-chips-label">`,r+=u(this.text("recent")),r+=`</span>
                    `;for(let l of F(this.recentList()))r+=`
                      <button type="button" class="shq-chip" data-suggestion="`,r+=u(l),r+='" ',r+='data-stx-on-click="'+(this._handlers.push((g)=>(typeof A==="function"?A:this.pickSuggestion).call(this,g))-1)+'"',r+=">",r+=u(l),r+=`</button>
                    `;r+='<button type="button" class="shq-history-clear" ',r+='data-stx-on-click="'+(this._handlers.push((l)=>(typeof f==="function"?f:this.clearHistory).call(this,l))-1)+'"',r+=">",r+=u(this.text("clearRecent")),r+=`</button>
                  </div>
                `}if(!this.query&&this.suggestionList().length>0){r+=`
                  <div class="shq-chips" role="group" aria-label="`,r+=u(this.text("suggested")),r+=`">
                    <span class="shq-chips-label">`,r+=u(this.text("try")),r+=`</span>
                    `;for(let l of F(this.suggestionList()))r+=`
                      <button type="button" class="shq-chip" data-suggestion="`,r+=u(l),r+='" ',r+='data-stx-on-click="'+(this._handlers.push((g)=>(typeof A==="function"?A:this.pickSuggestion).call(this,g))-1)+'"',r+=">",r+=u(l),r+=`</button>
                    `;r+=`</div>
                `}for(let l of F(this.facetGroups())){r+=`
                  <div class="shq-chips" role="group" aria-label="`,r+=u(this.text("narrowBy",l.label)),r+=`">
                    <span class="shq-chips-label">`,r+=u(l.label),r+=`:</span>
                    `;for(let g of F(l.chips))r+=`
                      <button
                        type="button"
                        class="`,r+=u(g.class),r+=`"
                        data-key="`,r+=u(g.key),r+=`"
                        data-facet="`,r+=u(g.field),r+=`"
                        data-value="`,r+=u(g.value),r+=`"
                        aria-pressed="`,r+=u(g.on?"true":"false"),r+=`"
                        `,r+='data-stx-on-click="'+(this._handlers.push((ee)=>(typeof M==="function"?M:this.pickFacet).call(this,ee))-1)+'"',r+=`
                      >`,r+=u(g.value),r+=' <span class="shq-chip-count">',r+=u(g.count),r+=`</span></button>
                    `;r+=`</div>
                `}if(r+=`<p class="shq-sr" role="status"></p>

                <div class="shq-body">
                  `,this.notice)r+=`
                    <p class="shq-notice">`,r+=u(this.notice),r+=`</p>
                  `;if(this.query.trim()&&this.results.length===0&&!this.pending&&!this.notice)r+=`
                    <div class="shq-empty">
                      <p class="shq-empty-title">`,r+=u(this.text("noResults",this.query)),r+=`</p>
                      <p class="shq-empty-sub">`,r+=u(this.text("noResultsHelp")),r+=`</p>
                    </div>
                  `;if(this.results.length>0){r+=`
                    <div id="shq-results" class="shq-list" role="listbox" aria-label="`,r+=u(this.text("resultList")),r+=`">
                      `;for(let l of F(this.rows())){if(r+=`
                        <a
                          id="`,r+=u(l.id),r+=`"
                          role="option"
                          tabindex="-1"
                          aria-selected="`,r+=u(l.active?"true":"false"),r+=`"
                          class="`,r+=u(l.active?"shq-item shq-item-active":"shq-item"),r+=`"
                          data-idx="`,r+=u(l.idx),r+=`"
                          `,r+='data-stx-bind-0="'+(this._bindings.push([0,"href",l.href])-1)+'"',r+=`
                          `,r+='data-stx-on-click="'+(this._handlers.push((g)=>(typeof B==="function"?B:this.onSelectItem).call(this,g))-1)+'"',r+=`
                          `,r+='data-stx-on-mouseenter="'+(this._handlers.push((g)=>(typeof O==="function"?O:this.onHoverItem).call(this,g))-1)+'"',r+=`
                        >
                          <span class="shq-item-main">
                            <span class="shq-item-title">`,r+=G(l.titleHtml),r+=`</span>
                            `,l.subtitleHtml)r+=`
                              <span class="shq-item-sub">`,r+=G(l.subtitleHtml),r+=`</span>
                            `;r+=`</span>
                          <span class="shq-item-meta">
                            `;for(let g of F(l.badges))r+=`
                              <span class="shq-badge shq-badge-kind">`,r+=u(g),r+=`</span>
                            `;if(l.category)r+=`
                              <span class="shq-badge">`,r+=u(l.category),r+=`</span>
                            `;r+=`</span>
                        </a>
                      `}r+=`</div>
                  `}if(this.seeAll())r+=`
                    <a class="shq-more" href="`,r+=u(this.seeAll()),r+='">',r+=u(this.text("seeAll")),r+=`</a>
                  `;if(r+=`</div>

                <div class="shq-foot">
                  <span class="shq-hints" aria-hidden="true">`,r+=u(this.text("hints")),r+=`</span>
                  `,!this.hideBranding)r+=`
                    <a class="shq-brand" href="https://searchhq.org/features/web-component" target="_top">Powered by <strong>SearchHQ</strong></a>
                  `;r+=`</div>
              </div>
            </dialog>
          `}return r}finally{this._scopeRenderDepth--}}}se(qe,{tag:"searchhq-search",template:`@if(!this.hideTrigger)
    <button
      type="button"
      class="shq-trigger"
      data-stx-on-click="0"
      aria-label="{{ this.ariaLabel || this.text('search') }}"
      aria-haspopup="dialog"
      aria-expanded="{{ this.opened ? 'true' : 'false' }}"
    >
      {{-- Drawn here because an icon font or stylesheet cannot reach into a shadow DOM. --}}
      <svg class="shq-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.8" />
        <path d="M13.2 13.2L16.5 16.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
      </svg>
      <span class="shq-trigger-label">{{ this.buttonLabel || this.text('search') }}</span>
      @if(this.shortcutBadge())
        <kbd class="shq-kbd">{{ this.shortcutBadge() }}</kbd>
      @endif
    </button>
  @endif

  @if(this.opened)
    <dialog
      id="shq-dialog"
      class="shq-dialog"
      aria-label="{{ this.ariaLabel || this.text('search') }}"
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
            aria-label="{{ this.ariaLabel || this.text('search') }}"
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
          @if(this.showTiming && this.tookMs >= 0 && !this.pending)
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
            <button type="button" class="shq-clear" data-stx-on-click="8" aria-label="{{ this.text('clear') }}">&times;</button>
          @endif
          <button type="button" class="shq-esc" data-stx-on-click="9" aria-label="{{ this.text('close') }}">ESC</button>
        </div>

        @if(!this.query && this.recentList().length > 0)
          <div class="shq-chips" role="group" aria-label="{{ this.text('recentSearches') }}">
            <span class="shq-chips-label">{{ this.text('recent') }}</span>
            @foreach(this.recentList() as term)
              <button type="button" class="shq-chip" data-suggestion="{{ term }}" data-stx-on-click="10">{{ term }}</button>
            @endforeach
            <button type="button" class="shq-history-clear" data-stx-on-click="11">{{ this.text('clearRecent') }}</button>
          </div>
        @endif

        @if(!this.query && this.suggestionList().length > 0)
          <div class="shq-chips" role="group" aria-label="{{ this.text('suggested') }}">
            <span class="shq-chips-label">{{ this.text('try') }}</span>
            @foreach(this.suggestionList() as term)
              <button type="button" class="shq-chip" data-suggestion="{{ term }}" data-stx-on-click="12">{{ term }}</button>
            @endforeach
          </div>
        @endif

        @foreach(this.facetGroups() as group)
          <div class="shq-chips" role="group" aria-label="{{ this.text('narrowBy', group.label) }}">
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

        {{-- Filled in after each redraw (followUpdates): text that arrives with its region is often not read out. --}}
        <p class="shq-sr" role="status"></p>

        <div class="shq-body">
          @if(this.notice)
            <p class="shq-notice">{{ this.notice }}</p>
          @endif

          @if(this.query.trim() && this.results.length === 0 && !this.pending && !this.notice)
            <div class="shq-empty">
              <p class="shq-empty-title">{{ this.text('noResults', this.query) }}</p>
              <p class="shq-empty-sub">{{ this.text('noResultsHelp') }}</p>
            </div>
          @endif

          @if(this.results.length > 0)
            <div id="shq-results" class="shq-list" role="listbox" aria-label="{{ this.text('resultList') }}">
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

          @if(this.seeAll())
            <a class="shq-more" href="{{ this.seeAll() }}">{{ this.text('seeAll') }}</a>
          @endif
        </div>

        <div class="shq-foot">
          <span class="shq-hints" aria-hidden="true">{{ this.text('hints') }}</span>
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
  --shq-soft: #696971;
  --shq-line: #e5e5e3;
  --shq-line-strong: #8a8a86;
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
  --shq-line-strong: #6b6b75;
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
.shq-more {
  display: block;
  padding: 10px 16px;
  font: 500 12.5px/1.35 var(--shq-font-sans);
  color: var(--shq-accent);
  text-decoration: none;
}
.shq-more:hover { text-decoration: underline; }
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
}`,shadowMode:"open",progressive:!0,properties:{endpoint:{type:"string",default:"",reflect:!0},collection:{type:"string",default:"documents",reflect:!0},apiKey:{type:"string",default:"",reflect:!0},protocol:{type:"string",default:"auto",reflect:!0},placeholder:{type:"string",default:"Search...",reflect:!0},buttonLabel:{type:"string",default:"Search",reflect:!0},ariaLabel:{type:"string",default:"Search site",reflect:!0},shortcut:{type:"string",default:"k",reflect:!0},theme:{type:"string",default:"auto",reflect:!0},stem:{type:"string",default:"en",reflect:!0},typos:{type:"number",default:1,reflect:!0},queryBy:{type:"string",default:"",reflect:!0},titleField:{type:"string",default:"",reflect:!0},subtitleField:{type:"string",default:"",reflect:!0},urlField:{type:"string",default:"url",reflect:!0},categoryField:{type:"string",default:"category",reflect:!0},filter:{type:"string",default:"",reflect:!0},facets:{type:"string",default:"",reflect:!0},limit:{type:"number",default:6,reflect:!0},resultsHref:{type:"string",default:"",reflect:!0},items:{type:"string",default:"",reflect:!0},suggestions:{type:"string",default:"",reflect:!0},fallbackHref:{type:"string",default:"",reflect:!0},hideBranding:{type:"boolean",default:!1,reflect:!0},showTiming:{type:"boolean",default:!1,reflect:!0},analytics:{type:"boolean",default:!1,reflect:!0},labels:{type:"string",default:"",reflect:!0},noHistory:{type:"boolean",default:!1,reflect:!0},hideTrigger:{type:"boolean",default:!1,reflect:!0},opened:{type:"boolean",default:!1,attribute:!1,reflect:!1},query:{type:"string",default:"",attribute:!1,reflect:!1},activeIdx:{type:"number",default:0,attribute:!1,reflect:!1},results:{type:"array",default:[],attribute:!1,reflect:!1},pending:{type:"boolean",default:!1,attribute:!1,reflect:!1},tookMs:{type:"number",default:-1,attribute:!1,reflect:!1},totalFound:{type:"number",default:0,attribute:!1,reflect:!1},notice:{type:"string",default:"",attribute:!1,reflect:!1},facetCounts:{type:"array",default:[],attribute:!1,reflect:!1},chosen:{type:"array",default:[],attribute:!1,reflect:!1},stemEnabled:{type:"boolean",default:!0,attribute:!1,reflect:!1},recent:{type:"array",default:[],attribute:!1,reflect:!1}},eventTypes:["cancel","click","compositionend","compositionstart","input","keydown","mouseenter"],bindings:[{id:0,name:"href",expression:"row.href"}]});var Zt=qe;class xe extends W{suggestionList(...e){return this._callScopeMethod("suggestionList",e)}text(...e){return this._callScopeMethod("text",e)}facetGroups(...e){return this._callScopeMethod("facetGroups",e)}rows(...e){return this._callScopeMethod("rows",e)}count(...e){return this._callScopeMethod("count",e)}seeAll(...e){return this._callScopeMethod("seeAll",e)}activeId(...e){return this._callScopeMethod("activeId",e)}onConnect(...e){return this._callScopeMethod("onConnect",e)}onDisconnect(...e){return this._callScopeMethod("onDisconnect",e)}runSearch(...e){return this._callScopeMethod("runSearch",e)}clearQuery(...e){return this._callScopeMethod("clearQuery",e)}onInput(...e){return this._callScopeMethod("onInput",e)}onComposeStart(...e){return this._callScopeMethod("onComposeStart",e)}onComposeEnd(...e){return this._callScopeMethod("onComposeEnd",e)}onKeydown(...e){return this._callScopeMethod("onKeydown",e)}pickSuggestion(...e){return this._callScopeMethod("pickSuggestion",e)}pickFacet(...e){return this._callScopeMethod("pickFacet",e)}canToggleStem(...e){return this._callScopeMethod("canToggleStem",e)}toggleStem(...e){return this._callScopeMethod("toggleStem",e)}onSelectItem(...e){return this._callScopeMethod("onSelectItem",e)}render(e){this._scopeRenderDepth=(this._scopeRenderDepth||0)+1;try{let t=function(){return N(this.suggestions)},s=function(h,q=""){return K(this,h,q)},o=function(){return ue(this)},n=function(){return he(this)},c=function(){return X(this)},a=function(){return fe(this)},d=function(){return this.results.length>0?`shq-option-${this.activeIdx}`:""},p=function(){this.stemEnabled=String(this.stem||"en").toLowerCase()!=="none";let h=me(this),q=be(this);ve.set(this,()=>{h(),q()})},m=function(){ve.get(this)?.(),U(this)},y=function(h){ie(this,h,{idleItems:0})},f=function(){this.runSearch("")},x=function(h){if(!h.isComposing)this.runSearch(h.target.value)},v=function(){le(this)},C=function(h){ce(this),this.runSearch(h.target.value)},w=function(h){if(ae(h))return;if(h.key==="Escape")this.clearQuery();else if(h.key==="ArrowDown"||h.key==="ArrowUp")h.preventDefault(),pe(this,h.key==="ArrowDown"?1:-1);else if(h.key==="Enter"){let q=Le(this);if(ge(this)&&this.results.length>0)Y(this,this.activeIdx,h);else if(q)globalThis.location.assign(q)}},E=function(h){let q=h.target.closest("[data-suggestion]")?.getAttribute("data-suggestion");if(q)this.runSearch(q)},S=function(h){if(de(this,h))this.runSearch(this.query)},D=function(){return this.endpoint!==""&&J(this.endpoint,this.protocol)==="demo"},k=function(){if(this.stemEnabled=!this.stemEnabled,this.query.trim())this.runSearch(this.query)},L=function(h){Y(this,V(h),h)},{escape:b,raw:I,values:A,entries:M,valueAt:Q}=e,{endpoint:T,collection:R,apiKey:B,protocol:O,placeholder:P,theme:u,stem:G,typos:F,queryBy:st,titleField:rt,subtitleField:ot,urlField:nt,categoryField:it,filter:at,facets:lt,limit:ct,resultsHref:ht,items:ut,suggestions:dt,label:pt,hideBranding:ft,showTiming:gt,analytics:bt,labels:mt,query:yt,results:qt,pending:xt,tookMs:vt,totalFound:kt,notice:St,facetCounts:_t,chosen:wt,stemEnabled:Mt,activeIdx:Ct}=this._props(),ve=new WeakMap;this._scopeMethods={suggestionList:t,text:s,facetGroups:o,rows:n,count:c,seeAll:a,activeId:d,onConnect:p,onDisconnect:m,runSearch:y,clearQuery:f,onInput:x,onComposeStart:v,onComposeEnd:C,onKeydown:w,pickSuggestion:E,pickFacet:S,canToggleStem:D,toggleStem:k,onSelectItem:L},this._handlers=[],this._bindings=[];let i="";if(i+=`<div class="shq-box">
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
                aria-label="`,i+=b(this.label),i+=`"
                aria-autocomplete="list"
                aria-controls="shq-results"
                aria-expanded="`,i+=b(this.results.length>0?"true":"false"),i+=`"
                aria-activedescendant="`,i+=b(this.activeId()),i+=`"
                value="`,i+=b(this.query),i+=`"
                placeholder="`,i+=b(this.placeholder),i+=`"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                `,i+='data-stx-on-input="'+(this._handlers.push((h)=>(typeof x==="function"?x:this.onInput).call(this,h))-1)+'"',i+=`
                `,i+='data-stx-on-compositionstart="'+(this._handlers.push((h)=>(typeof v==="function"?v:this.onComposeStart).call(this,h))-1)+'"',i+=`
                `,i+='data-stx-on-compositionend="'+(this._handlers.push((h)=>(typeof C==="function"?C:this.onComposeEnd).call(this,h))-1)+'"',i+=`
                `,i+='data-stx-on-keydown="'+(this._handlers.push((h)=>(typeof w==="function"?w:this.onKeydown).call(this,h))-1)+'"',i+=`
              >
              `,this.query)i+=`
                <button type="button" class="shq-clear" `,i+='data-stx-on-click="'+(this._handlers.push((h)=>(typeof f==="function"?f:this.clearQuery).call(this,h))-1)+'"',i+=' aria-label="',i+=b(this.text("clear")),i+=`">&times;</button>
              `;if(this.showTiming&&this.tookMs>=0)i+=`
                <span class="shq-metric">`,i+=b(this.tookMs),i+=` ms</span>
              `;if(this.canToggleStem())i+=`
                <button
                  type="button"
                  class="`,i+=b(this.stemEnabled?"shq-stem shq-stem-on":"shq-stem"),i+=`"
                  aria-pressed="`,i+=b(this.stemEnabled?"true":"false"),i+=`"
                  `,i+='data-stx-on-click="'+(this._handlers.push((h)=>(typeof k==="function"?k:this.toggleStem).call(this,h))-1)+'"',i+=`
                >Stemming</button>
              `;if(i+=`</div>

            `,this.suggestionList().length>0){i+=`
              <div class="shq-chips" role="group" aria-label="`,i+=b(this.text("suggested")),i+=`">
                `;for(let h of A(this.suggestionList()))i+=`
                  <button type="button" class="shq-chip" data-suggestion="`,i+=b(h),i+='" ',i+='data-stx-on-click="'+(this._handlers.push((q)=>(typeof E==="function"?E:this.pickSuggestion).call(this,q))-1)+'"',i+=">",i+=b(h),i+=`</button>
                `;i+=`</div>
            `}for(let h of A(this.facetGroups())){i+=`
              <div class="shq-chips" role="group" aria-label="`,i+=b(this.text("narrowBy",h.label)),i+=`">
                <span class="shq-chips-label">`,i+=b(h.label),i+=`:</span>
                `;for(let q of A(h.chips))i+=`
                  <button
                    type="button"
                    class="`,i+=b(q.class),i+=`"
                    data-key="`,i+=b(q.key),i+=`"
                    data-facet="`,i+=b(q.field),i+=`"
                    data-value="`,i+=b(q.value),i+=`"
                    aria-pressed="`,i+=b(q.on?"true":"false"),i+=`"
                    `,i+='data-stx-on-click="'+(this._handlers.push((Re)=>(typeof S==="function"?S:this.pickFacet).call(this,Re))-1)+'"',i+=`
                  >`,i+=b(q.value),i+=' <span class="shq-chip-count">',i+=b(q.count),i+=`</span></button>
                `;i+=`</div>
            `}if(i+=`<p class="shq-sr" role="status"></p>

            `,this.notice)i+=`
              <p class="shq-notice">`,i+=b(this.notice),i+=`</p>
            `;if(this.query.trim()&&this.results.length===0&&!this.pending&&!this.notice)i+=`
              <p class="shq-empty">`,i+=b(this.text("noResults",this.query)),i+=`</p>
            `;if(this.results.length>0){i+=`
              <div id="shq-results" class="shq-results" role="listbox" aria-label="`,i+=b(this.text("resultList")),i+=`">
                `;for(let h of A(this.rows())){if(i+=`
                  <a
                    id="`,i+=b(h.id),i+=`"
                    role="option"
                    tabindex="-1"
                    aria-selected="`,i+=b(h.active?"true":"false"),i+=`"
                    class="`,i+=b(h.active?"shq-row shq-row-active":"shq-row"),i+=`"
                    data-idx="`,i+=b(h.idx),i+=`"
                    `,i+='data-stx-bind-0="'+(this._bindings.push([0,"href",h.href])-1)+'"',i+=`
                    `,i+='data-stx-on-click="'+(this._handlers.push((q)=>(typeof L==="function"?L:this.onSelectItem).call(this,q))-1)+'"',i+=`
                  >
                    <span class="shq-row-main">
                      <span class="shq-row-title">`,i+=I(h.titleHtml),i+=`</span>
                      `,h.subtitleHtml)i+=`
                        <span class="shq-row-sub">`,i+=I(h.subtitleHtml),i+=`</span>
                      `;i+=`</span>
                    <span class="shq-row-meta">
                      `;for(let q of A(h.badges))i+=`
                        <span class="shq-badge shq-badge-kind">`,i+=b(q),i+=`</span>
                      `;if(h.category)i+=`
                        <span class="shq-badge">`,i+=b(h.category),i+=`</span>
                      `;i+=`</span>
                  </a>
                `}i+=`</div>
            `}if(this.seeAll())i+=`
              <a class="shq-more" href="`,i+=b(this.seeAll()),i+='">',i+=b(this.text("seeAll")),i+=`</a>
            `;if(!this.hideBranding)i+=`
              <div class="shq-foot">
                <span aria-hidden="true">`,i+=b(this.count()),i+=`</span>
                <a href="https://searchhq.org/features/web-component" target="_top">Powered by <strong>SearchHQ</strong></a>
              </div>
            `;return i+="</div>",i}finally{this._scopeRenderDepth--}}}se(xe,{tag:"searchhq-search-box",template:`<div class="shq-box">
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
        <button type="button" class="shq-clear" data-stx-on-click="4" aria-label="{{ this.text('clear') }}">&times;</button>
      @endif
      @if(this.showTiming && this.tookMs >= 0)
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
      <div class="shq-chips" role="group" aria-label="{{ this.text('suggested') }}">
        @foreach(this.suggestionList() as term)
          <button type="button" class="shq-chip" data-suggestion="{{ term }}" data-stx-on-click="6">{{ term }}</button>
        @endforeach
      </div>
    @endif

    @foreach(this.facetGroups() as group)
      <div class="shq-chips" role="group" aria-label="{{ this.text('narrowBy', group.label) }}">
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

    {{-- Filled in after each redraw (followUpdates): text that arrives with its region is often not read out. --}}
    <p class="shq-sr" role="status"></p>

    @if(this.notice)
      <p class="shq-notice">{{ this.notice }}</p>
    @endif

    @if(this.query.trim() && this.results.length === 0 && !this.pending && !this.notice)
      <p class="shq-empty">{{ this.text('noResults', this.query) }}</p>
    @endif

    @if(this.results.length > 0)
      <div id="shq-results" class="shq-results" role="listbox" aria-label="{{ this.text('resultList') }}">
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

    @if(this.seeAll())
      <a class="shq-more" href="{{ this.seeAll() }}">{{ this.text('seeAll') }}</a>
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
  --shq-soft: #696971;
  --shq-line: #e5e5e3;
  --shq-line-strong: #8a8a86;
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
  --shq-line-strong: #6b6b75;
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
.shq-more {
  display: block;
  padding: 10px 16px;
  font: 500 12.5px/1.35 var(--shq-font-sans);
  color: var(--shq-accent);
  text-decoration: none;
}
.shq-more:hover { text-decoration: underline; }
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
.shq-foot strong { color: var(--shq-fg); }`,shadowMode:"open",progressive:!0,properties:{endpoint:{type:"string",default:"",reflect:!0},collection:{type:"string",default:"documents",reflect:!0},apiKey:{type:"string",default:"",reflect:!0},protocol:{type:"string",default:"auto",reflect:!0},placeholder:{type:"string",default:"Search...",reflect:!0},theme:{type:"string",default:"auto",reflect:!0},stem:{type:"string",default:"en",reflect:!0},typos:{type:"number",default:1,reflect:!0},queryBy:{type:"string",default:"",reflect:!0},titleField:{type:"string",default:"",reflect:!0},subtitleField:{type:"string",default:"",reflect:!0},urlField:{type:"string",default:"url",reflect:!0},categoryField:{type:"string",default:"category",reflect:!0},filter:{type:"string",default:"",reflect:!0},facets:{type:"string",default:"",reflect:!0},limit:{type:"number",default:6,reflect:!0},resultsHref:{type:"string",default:"",reflect:!0},items:{type:"string",default:"",reflect:!0},suggestions:{type:"string",default:"",reflect:!0},label:{type:"string",default:"Search",reflect:!0},hideBranding:{type:"boolean",default:!1,reflect:!0},showTiming:{type:"boolean",default:!1,reflect:!0},analytics:{type:"boolean",default:!1,reflect:!0},labels:{type:"string",default:"",reflect:!0},query:{type:"string",default:"",attribute:!1,reflect:!1},results:{type:"array",default:[],attribute:!1,reflect:!1},pending:{type:"boolean",default:!1,attribute:!1,reflect:!1},tookMs:{type:"number",default:-1,attribute:!1,reflect:!1},totalFound:{type:"number",default:0,attribute:!1,reflect:!1},notice:{type:"string",default:"",attribute:!1,reflect:!1},facetCounts:{type:"array",default:[],attribute:!1,reflect:!1},chosen:{type:"array",default:[],attribute:!1,reflect:!1},stemEnabled:{type:"boolean",default:!0,attribute:!1,reflect:!1},activeIdx:{type:"number",default:0,attribute:!1,reflect:!1}},eventTypes:["click","compositionend","compositionstart","input","keydown"],bindings:[{id:0,name:"href",expression:"row.href"}]});var es=xe;export{xe as SearchBox,es as SearchBoxElement,qe as SearchPalette,Zt as SearchPaletteElement};
