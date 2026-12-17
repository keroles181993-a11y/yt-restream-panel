"use strict";var ytSource=require("./lib/ytsource");var tgNotify=require("./lib/notify");var tgCfg=require("./lib/notifycfg");var fbApi=require("./lib/fbapi");async function ytResolveSourceUrl(u){if(!ytSource.isYouTubeUrl(u))return u;let r=await ytSource.resolve(u);if(!r.ok){let e=new Error(r.error);e.code=r.code;throw e}return r.url}var B=(e,t)=>()=>{try{return t||e((t={exports:{}}).exports,t),t.exports}catch(n){throw t=0,n}};var Ie=B((ql,On)=>{var Xi=require("node:fs"),Cn=require("node:path");function Zi(e){for(let t of e)try{if(Xi.existsSync(t))return t}catch{}return e[0]}var Qi=Zi([Cn.join(__dirname,"..","public"),Cn.join(__dirname,"public")]);On.exports={PUBLIC:Qi}});var me=B((Vl,zn)=>{"use strict";var _=require("node:fs"),M=require("node:path"),Z=require("node:crypto"),se=process.env.DATA_DIR||M.join(__dirname,"..","data"),ye=M.join(se,"state.json"),at=ye+".bak",X=null,eo=0;function jn(){return{sources:[],destinations:[],auth:null,lastBroadcast:null}}function Nn(e){return!e||typeof e!="object"?jn():(Array.isArray(e.sources)||(e.sources=[]),Array.isArray(e.destinations)||(e.destinations=[]),Array.isArray(e.users)||(e.users=[]),Array.isArray(e.ticker)||(e.ticker=[]),Array.isArray(e.history)||(e.history=[]),Array.isArray(e.schedules)||(e.schedules=[]),e)}function I(){if(X)return X;for(let e of[ye,at])try{let t=JSON.parse(_.readFileSync(e,"utf8"));return X=Nn(t),e===at&&console.log("[store] \u0627\u0644\u0645\u0644\u0641 \u0627\u0644\u0623\u0633\u0627\u0633\u064A \u0643\u0627\u0646 \u062A\u0627\u0644\u0641\u060C \u0627\u0634\u062A\u063A\u0644\u062A \u0639\u0644\u0649 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629"),X}catch(t){if(t&&t.code==="ENOENT")continue;console.log("[store] \u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u0642\u0631\u0627 "+M.basename(e)+": "+(t&&t.message?t.message:t))}return X=jn(),X}function C(){_.mkdirSync(se,{recursive:!0});let e=JSON.stringify(X,null,2),t=ye+".tmp",n=null;try{n=_.openSync(t,"w",384),_.writeFileSync(n,e),_.fsyncSync(n)}finally{if(n!==null)try{_.closeSync(n)}catch{}}try{if(_.existsSync(ye)){let r=_.readFileSync(ye);r.length&&r.length<8*1024*1024&&_.writeFileSync(at,r)}}catch{}_.renameSync(t,ye),eo=Date.now()}function Ae(){return M.join(se,"backups")}function Dn(e){try{_.mkdirSync(Ae(),{recursive:!0});let t=new Date().toISOString().replace(/[:.]/g,"-"),n=M.join(Ae(),"state-"+t+".json");_.writeFileSync(n,JSON.stringify(I(),null,2),{mode:384});let r=_.readdirSync(Ae()).filter(i=>i.endsWith(".json")).sort();for(let i of r.slice(0,Math.max(0,r.length-7)))try{_.unlinkSync(M.join(Ae(),i))}catch{}return n}catch(t){return console.log("[store] \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0641\u0634\u0644\u062A ("+(e||"")+"): "+(t&&t.message?t.message:t)),null}}function to(){try{return _.readdirSync(Ae()).filter(e=>e.endsWith(".json")).sort().reverse().map(e=>{let t=_.statSync(M.join(Ae(),e));return{name:e,bytes:t.size,at:t.mtime.toISOString()}})}catch{return[]}}function no(){return JSON.stringify(I(),null,2)}function ro(e){let t;try{t=JSON.parse(String(e||""))}catch{throw new Error("\u0627\u0644\u0645\u0644\u0641 \u0645\u0634 JSON \u0635\u062D\u064A\u062D")}if(!t||typeof t!="object"||!Array.isArray(t.sources))throw new Error("\u0627\u0644\u0645\u0644\u0641 \u062F\u0647 \u0645\u0634 \u0646\u0633\u062E\u0629 \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0644\u0648\u062D\u0629");return Dn("before-restore"),X=Nn(t),C(),{sources:X.sources.length,destinations:(X.destinations||[]).length,users:(X.users||[]).length,ticker:(X.ticker||[]).length}}function io(e){let n=Number((e||{}).keepDays||7),r={preview:0,thumbs:0,logs:0,temp:0,other:0,ticker:0},i=Date.now()-n*24*60*60*1e3,a=fe(),l=a.logoFile?M.basename(a.logoFile):"",d=a.videoThumb?M.basename(a.videoThumb):"";function u(f){try{return _.statSync(f).mtimeMs<i}catch{return!1}}try{let f=M.join(se,"preview");if(_.existsSync(f)){let s=_.readdirSync(f).map(o=>M.join(f,o)).sort((o,p)=>{let b=_.statSync(o).mtimeMs;return _.statSync(p).mtimeMs-b});for(let o of s.slice(12))try{_.unlinkSync(o),r.preview+=1}catch{}}}catch{}try{let f=M.join(se,"thumbs");if(_.existsSync(f))for(let s of _.readdirSync(f)){if(s===d)continue;let o=M.join(f,s);if(u(o))try{_.unlinkSync(o),r.thumbs+=1}catch{}}}catch{}try{let f=M.join(se,"ticker");if(_.existsSync(f)){let s=_.readdirSync(f).filter(p=>!/^check-/.test(p)).map(p=>{let b=M.join(f,p),h=0;try{h=_.statSync(b).mtimeMs}catch{}return{full:b,d:p,mtime:h}}).sort((p,b)=>b.mtime-p.mtime),o=Date.now()-1440*60*1e3;for(let p of s.slice(6))if(!(p.mtime>o))try{_.rmSync(p.full,{recursive:!0,force:!0}),r.ticker=(r.ticker||0)+1}catch{}}}catch{}try{for(let f of _.readdirSync(se)){let s=M.join(se,f);if(_.statSync(s).isFile()&&!(f===M.basename(ye)||f===M.basename(at))&&!(f===l||f===d)){if(/^logo-/.test(f)&&f!==l){try{_.unlinkSync(s),r.other+=1}catch{}continue}if(/\.(tmp|part\.jpg)$/.test(f)){try{_.unlinkSync(s),r.temp+=1}catch{}continue}if(f==="preview-source.jpg"&&u(s)){try{_.unlinkSync(s),r.other+=1}catch{}continue}if(/\.log$/.test(f)&&u(s))try{_.unlinkSync(s),r.logs+=1}catch{}}}}catch{}return r}function oo(){return I().sources}function Un(e){return I().sources.find(t=>t.id===e)||null}function ao(e,t){let n={id:Z.randomUUID(),name:String(e||"").trim(),url:String(t||"").trim(),createdAt:new Date().toISOString()};return I().sources.push(n),C(),n}function so(e,t,n){let r=Un(e);return r?(t&&(r.name=String(t).trim()),n&&(r.url=String(n).trim()),C(),r):null}function lo(e){let t=I(),n=t.sources.length;t.sources=t.sources.filter(r=>r.id!==e),t.sources.length!==n&&C()}var Lt={youtube:"rtmps://a.rtmp.youtube.com:443/live2/",facebook:"rtmps://live-api-s.facebook.com:443/rtmp/"};function Ln(e){let t=String(e||"");return t?t.length<=4?"\u2022\u2022\u2022\u2022":"\u2022\u2022\u2022\u2022"+t.slice(-4):""}function co(){return(I().destinations||[]).map(e=>({id:e.id,name:e.name,platform:e.platform,serverUrl:e.serverUrl,keyMasked:Ln(e.key),hasKey:!!e.key,pageId:e.pageId||null,tokenMasked:e.token?Ln(e.token):null,hasToken:!!e.token,enabled:e.enabled!==!1,createdAt:e.createdAt}))}function po(e,t){let r=(I().destinations||[]).find(i=>i.id===e);return r?(r.enabled=!!t,C(),{id:r.id,enabled:r.enabled}):null}function uo(e,t){let r=(I().destinations||[]).find(a=>a.id===e);if(!r)return null;let i=String(t||"").trim();if(!i)throw new Error("\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B \u0645\u0637\u0644\u0648\u0628");if(i.length>300)throw new Error("\u0627\u0644\u0645\u0641\u062A\u0627\u062D \u0637\u0648\u064A\u0644\u060C \u0627\u062A\u0623\u0643\u062F \u0625\u0646\u0643 \u0644\u0632\u0642\u062A \u0627\u0644\u0645\u0641\u062A\u0627\u062D \u0628\u0633");return r.key=i,C(),{id:r.id,keyMasked:Ln(r.key),hasKey:!0}}function fo(e){let t=I().destinations||[],n=[];for(let r of t){if(!r||!r.key)continue;let i=e&&r.id===e;!i&&r.enabled===!1||n.push({id:r.id,name:r.name,platform:r.platform,serverUrl:r.serverUrl,key:r.key,primary:!!i})}return n}function mo(e){return(I().destinations||[]).find(t=>t.id===e)||null}function fbToken(e,t){let r=(I().destinations||[]).find(a=>a.id===e);if(!r)return null;let i=String(t||"").trim();if(!i)throw new Error("توكن الصفحة مطلوب");r.token=i,C();return{id:r.id,tokenMasked:Ln(r.token),hasToken:!0}}function go({name:e,platform:t,serverUrl:n,key:r,pageId:pg,token:tk}){let i=I();Array.isArray(i.destinations)||(i.destinations=[]);let a=String(e||"").trim(),l=t==="fb_api"?"fb_api":t==="facebook"?"facebook":"youtube";if(!a)throw new Error("اسم الوجهة مطلوب");if(l==="fb_api"){let g={id:Z.randomUUID(),name:a,platform:"fb_api",serverUrl:"",key:"",pageId:String(pg||"").trim(),token:String(tk||"").trim(),enabled:!0,createdAt:new Date().toISOString()};if(!g.pageId)throw new Error("رقم الصفحة مطلوب");if(!g.token)throw new Error("توكن الصفحة مطلوب");return i.destinations.push(g),C(),{id:g.id,name:g.name,platform:g.platform}}let d=String(n||"").trim()||Lt[l];if(!/^rtmps?:\/\//i.test(d))throw new Error("عنوان السيرفر لازم يبدأ بـ rtmp:// أو rtmps://");d.endsWith("/")||(d+="/");let u=String(r||"").trim();let f={id:Z.randomUUID(),name:a,platform:l,serverUrl:d,key:u,enabled:!0,createdAt:new Date().toISOString()};return i.destinations.push(f),C(),{id:f.id,name:f.name,platform:f.platform}}function ho(e){let t=I();t.destinations=(t.destinations||[]).filter(n=>n.id!==e),C()}function bo(){let e=I(),t=e.settings||{};t.streamKey&&(Array.isArray(e.destinations)||(e.destinations=[]),e.destinations.length||e.destinations.push({id:Z.randomUUID(),name:"\u064A\u0648\u062A\u064A\u0648\u0628",platform:"youtube",serverUrl:Lt.youtube,key:t.streamKey,createdAt:new Date().toISOString()}),e.settings.streamKey="",C())}var vo={channelName:"",streamKey:"",googleClientId:"",googleClientSecret:"",logoPosition:"off",logoSize:"medium",tickerMode:"off",tickerDirection:"ltr",logoFile:"",videoTitle:"",videoDescription:"",videoThumb:"",videoThumbType:"",fallbackEnabled:!0,fallbackImage:""};function Ut(){return M.join(se,"thumbs")}function yo({title:e,description:t}={}){let n={};return e!==void 0&&(n.videoTitle=String(e||"").slice(0,100)),t!==void 0&&(n.videoDescription=String(t||"").slice(0,5e3)),st(n)}function xo(e,t){let n=/png/i.test(t||"")?"image/png":/webp/i.test(t||"")?"image/webp":"image/jpeg",r=n==="image/png"?"png":n==="image/webp"?"webp":"jpg";_.mkdirSync(Ut(),{recursive:!0});let i="video-thumb."+r;return _.writeFileSync(M.join(Ut(),i),e),st({videoThumb:i,videoThumbType:n}),i}function wo(){return st({videoThumb:"",videoThumbType:""})}function ko(e){let t=I();return t.tickerSkipped=Array.isArray(e)?e.slice(0,50):[],C(),t.tickerSkipped}function So(e){let t=I(),n=String(e||"").slice(0,400);return String(t.tickerError&&t.tickerError.text?t.tickerError.text:"")===n?t.tickerError||null:(t.tickerError=n?{text:n,at:new Date().toISOString()}:null,C(),t.tickerError)}function $o(){let e=I();return e.tickerError&&e.tickerError.text?e.tickerError:null}function To(){let e=I(),t=new Set((Array.isArray(e.ticker)?e.ticker:[]).map(n=>n.text));return(Array.isArray(e.tickerSkipped)?e.tickerSkipped:[]).filter(n=>n&&t.has(n.text))}function _o(){let e=fe();if(!e.videoThumb)return null;let t=M.join(Ut(),e.videoThumb);try{return{path:t,type:e.videoThumbType||"image/jpeg",data:_.readFileSync(t)}}catch{return null}}function fe(){let e=I();return Object.assign({},vo,e.settings||{})}function st(e){let t=I();return t.settings=Object.assign(fe(),e||{}),C(),t.settings}function Pn(e,t){return Z.scryptSync(String(e),t,32).toString("hex")}function Io(){return(I().users||[]).map(e=>({id:e.id,name:e.name,role:e.role,createdAt:e.createdAt}))}function Ao(e,t,n){let r=I();Array.isArray(r.users)||(r.users=[]);let i=String(e||"").trim(),a=String(t||"");if(i.length<2)throw new Error("\u0627\u0644\u0627\u0633\u0645 \u0642\u0635\u064A\u0631");if(a.length<6)throw new Error("\u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631 \u0644\u0627\u0632\u0645 \u0666 \u062D\u0631\u0648\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644");if(r.users.some(u=>u.name.toLowerCase()===i.toLowerCase()))throw new Error("\u0627\u0644\u0627\u0633\u0645 \u062F\u0647 \u0645\u0633\u062A\u062E\u062F\u0645 \u0628\u0627\u0644\u0641\u0639\u0644");let l=Z.randomBytes(16).toString("hex"),d={id:Z.randomUUID(),name:i,role:n==="broadcast"?"broadcast":"full",salt:l,hash:Pn(a,l),createdAt:new Date().toISOString()};return r.users.push(d),C(),{id:d.id,name:d.name,role:d.role}}function Mo(e){let t=I();t.users=(t.users||[]).filter(n=>n.id!==e),C()}function Eo(e,t){let n=I(),r=String(e||"").trim().toLowerCase(),i=(n.users||[]).find(d=>d.name.toLowerCase()===r);if(!i)return null;let a=Buffer.from(Pn(t,i.salt),"hex"),l=Buffer.from(i.hash,"hex");return a.length!==l.length||!Z.timingSafeEqual(a,l)?null:{id:i.id,name:i.name,role:i.role}}function Rn(){let e=I();return Array.isArray(e.ticker)||(e.ticker=[]),e.ticker}function Co(e){let t=String(e||"").trim();if(!t)throw new Error("\u0627\u0643\u062A\u0628 \u0627\u0644\u062E\u0628\u0631 \u0627\u0644\u0623\u0648\u0644");if(t.length>160)throw new Error("\u0627\u0644\u062E\u0628\u0631 \u0637\u0648\u064A\u0644\u060C \u062E\u0644\u064A\u0647 \u0623\u0642\u0644 \u0645\u0646 \u0661\u0666\u0660 \u062D\u0631\u0641");let n=I();Array.isArray(n.ticker)||(n.ticker=[]);let r={id:Z.randomUUID(),text:t,createdAt:new Date().toISOString()};return n.ticker.push(r),C(),r}function Oo(e,t){let n=String(t||"").trim();if(!n)throw new Error("\u0627\u0643\u062A\u0628 \u0627\u0644\u062E\u0628\u0631 \u0627\u0644\u0623\u0648\u0644");if(n.length>160)throw new Error("\u0627\u0644\u062E\u0628\u0631 \u0637\u0648\u064A\u0644\u060C \u062E\u0644\u064A\u0647 \u0623\u0642\u0644 \u0645\u0646 \u0661\u0666\u0660 \u062D\u0631\u0641");let r=Rn().find(i=>i.id===e);return r?(r.text=n,C(),r):null}function jo(e){let t=I();t.ticker=(t.ticker||[]).filter(n=>n.id!==e),C()}function No(e,t){let n=t==="image/png"?".png":t==="image/webp"?".webp":".jpg",r="logo-"+Z.createHash("sha1").update(e).digest("hex").slice(0,10)+n,i=process.env.DATA_DIR||M.join(__dirname,"..","data");_.mkdirSync(i,{recursive:!0}),_.writeFileSync(M.join(i,r),e);let a=I(),l=a.settings&&a.settings.logoFile||"";if(a.settings=Object.assign(fe(),{logoFile:r}),C(),l&&l!==r)try{_.unlinkSync(M.join(i,M.basename(l)))}catch{}return r}function Do(e,t){let n=t==="image/png"?".png":t==="image/webp"?".webp":".jpg",r="fallback-"+Z.createHash("sha1").update(e).digest("hex").slice(0,10)+n,i=process.env.DATA_DIR||M.join(__dirname,"..","data");_.mkdirSync(i,{recursive:!0}),_.writeFileSync(M.join(i,r),e);let a=I(),l=a.settings&&a.settings.fallbackImage||"";if(a.settings=Object.assign(fe(),{fallbackImage:r}),C(),l&&l!==r)try{_.unlinkSync(M.join(i,M.basename(l)))}catch{}return r}function Uo(){let e=I(),t=e.settings&&e.settings.fallbackImage||"";if(e.settings=Object.assign(fe(),{fallbackImage:""}),C(),t){let n=process.env.DATA_DIR||M.join(__dirname,"..","data");try{_.unlinkSync(M.join(n,M.basename(t)))}catch{}}}function Lo(){let e=I(),t=e.settings&&e.settings.logoFile||"";if(e.settings=Object.assign(fe(),{logoFile:""}),C(),t){let n=process.env.DATA_DIR||M.join(__dirname,"..","data");try{_.unlinkSync(M.join(n,M.basename(t)))}catch{}}}function Po(){return I().activeBroadcast||null}function Ro(e){let t=I();t.activeBroadcast=e,C()}function zo(){let e=I();e.activeBroadcast&&(e.activeBroadcast=null,C())}function Bo(){let e=I();return e.auth&&e.auth.refreshToken?e.auth:process.env.GOOGLE_REFRESH_TOKEN?{refreshToken:process.env.GOOGLE_REFRESH_TOKEN,channelTitle:e.auth&&e.auth.channelTitle,fromEnv:!0}:null}function Fo(e){let t=I();t.auth=e,C()}function Ho(){return I().lastBroadcast||null}function Wo(e){let t=I();t.lastBroadcast=e,C()}function Go(e){let t=I();Array.isArray(t.history)||(t.history=[]);let n=Object.assign({id:Z.randomUUID()},e||{});return t.history.unshift(n),t.history.length>60&&(t.history.length=60),C(),n}function Ko(e){let t=I();return(Array.isArray(t.history)?t.history:[]).slice(0,Number(e||25))}function qo(){let e=I();e.history=[],C()}function Vo(){let e=I();return Array.isArray(e.schedules)?e.schedules:[]}function Jo(e){let t=I();Array.isArray(t.schedules)||(t.schedules=[]);let n={id:Z.randomUUID(),startAt:new Date(e.startAt).toISOString(),endAt:e.endAt?new Date(e.endAt).toISOString():null,sourceId:String(e.sourceId||""),destinationId:String(e.destinationId||""),title:String(e.title||"").slice(0,100),privacy:e.privacy==="unlisted"?"unlisted":"public",createdAt:new Date().toISOString(),firedAt:null,status:"pending"};return t.schedules.push(n),C(),n}function Yo(e,t){let r=(I().schedules||[]).find(i=>i.id===e);return r?(Object.assign(r,t||{}),C(),r):null}function Xo(e){let t=I();t.schedules=(t.schedules||[]).filter(n=>n.id!==e),C()}zn.exports={snapshotBackup:Dn,listBackups:to,exportState:no,importState:ro,pruneFiles:io,addBroadcastRecord:Go,listBroadcastRecords:Ko,clearBroadcastRecords:qo,listSchedules:Vo,addSchedule:Jo,updateSchedule:Yo,deleteSchedule:Xo,listSources:oo,getSource:Un,addSource:ao,updateSource:so,deleteSource:lo,getSettings:fe,setSettings:st,listTickerItems:Rn,addTickerItem:Co,updateTickerItem:Oo,deleteTickerItem:jo,saveLogo:No,clearLogo:Lo,saveFallbackImage:Do,clearFallbackImage:Uo,saveVideoMeta:yo,saveVideoThumb:xo,clearVideoThumb:wo,getVideoThumb:_o,setTickerSkipped:ko,getTickerSkipped:To,setTickerError:So,getTickerError:$o,getActiveBroadcast:Po,setActiveBroadcast:Ro,clearActiveBroadcast:zo,listDestinations:co,setDestinationEnabled:po,setDestinationKey:uo,setDestinationToken:fbToken,streamTargets:fo,getDestination:mo,addDestination:go,deleteDestination:ho,migrateDestinations:bo,DEFAULT_SERVERS:Lt,listUsers:Io,addUser:Ao,deleteUser:Mo,verifyUser:Eo,getAuth:Bo,setAuth:Fo,getLastBroadcast:Ho,setLastBroadcast:Wo}});var Rt=B((Jl,Wn)=>{"use strict";var Bn=me(),Zo="https://accounts.google.com/o/oauth2/v2/auth",Fn="https://oauth2.googleapis.com/token",Qo="https://www.googleapis.com/youtube/v3",ea="https://www.googleapis.com/upload/youtube/v3",ta=["https://www.googleapis.com/auth/youtube","https://www.googleapis.com/auth/youtube.force-ssl","https://www.googleapis.com/auth/userinfo.email"],ze={token:null,exp:0};function Pt(){let e=Bn.getSettings(),t=String(e.googleClientId||process.env.GOOGLE_CLIENT_ID||"").trim(),n=String(e.googleClientSecret||process.env.GOOGLE_CLIENT_SECRET||"").trim();if(!t||!n)throw new Error("\u0645\u062D\u062A\u0627\u062C \u062A\u062D\u0637 Google client id \u0648 secret \u0641\u064A \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A");return{id:t,secret:n}}function na(e,t){let{id:n}=Pt(),r=new URL(Zo);return r.searchParams.set("client_id",n),r.searchParams.set("redirect_uri",e),r.searchParams.set("response_type","code"),r.searchParams.set("scope",ta.join(" ")),r.searchParams.set("access_type","offline"),r.searchParams.set("prompt","consent"),r.searchParams.set("include_granted_scopes","true"),r.searchParams.set("state",t),r.toString()}async function Hn(e,t){let n=await fetch(e,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams(t)}),r=await n.text(),i;try{i=JSON.parse(r)}catch{i={raw:r}}if(!n.ok){let a=new Error(i.error_description||i.error||"HTTP "+n.status);throw a.status=n.status,a.body=i,a}return i}async function ra(e,t){let{id:n,secret:r}=Pt();return Hn(Fn,{code:e,client_id:n,client_secret:r,redirect_uri:t,grant_type:"authorization_code"})}async function lt(){if(ze.token&&Date.now()<ze.exp-6e4)return ze.token;let e=Bn.getAuth();if(!e||!e.refreshToken)throw new Error('\u0645\u062D\u062A\u0627\u062C \u062A\u0639\u0645\u0644 \u0625\u0630\u0646 \u062C\u0648\u062C\u0644 \u0627\u0644\u0623\u0648\u0644 \u0645\u0646 \u0632\u0631\u0627\u0631 "\u0627\u0631\u0628\u0637 \u0642\u0646\u0627\u0629 \u064A\u0648\u062A\u064A\u0648\u0628"');let{id:t,secret:n}=Pt(),r=await Hn(Fn,{client_id:t,client_secret:n,refresh_token:e.refreshToken,grant_type:"refresh_token"});return ze={token:r.access_token,exp:Date.now()+(Number(r.expires_in)||3600)*1e3},ze.token}async function ie(e,{method:t="GET",query:n,body:r}={}){let i=await lt(),a=new URL(Qo+e);for(let[f,s]of Object.entries(n||{}))a.searchParams.set(f,String(s));let l=await fetch(a,{method:t,headers:Object.assign({authorization:"Bearer "+i},r?{"content-type":"application/json"}:{}),body:r?JSON.stringify(r):void 0}),d=await l.text(),u;try{u=JSON.parse(d)}catch{u={raw:d}}if(!l.ok){let f=u&&u.error&&u.error.message?u.error.message:"HTTP "+l.status,s=new Error(f);throw s.status=l.status,s.body=u,s}return u}async function ia(){let t=((await ie("/channels",{query:{part:"snippet",mine:"true"}})).items||[])[0];return t&&t.snippet?t.snippet.title:null}async function oa({title:e,description:t,privacy:n,startAt:r}){let i=String(e||"\u0628\u062B \u0645\u0628\u0627\u0634\u0631").slice(0,100),a=await ie("/liveStreams",{method:"POST",query:{part:"id,snippet,cdn,status"},body:{snippet:{title:i},cdn:{ingestionType:"rtmp",resolution:"variable",frameRate:"variable"}}}),l=await ie("/liveBroadcasts",{method:"POST",query:{part:"id,snippet,status,contentDetails"},body:{snippet:{title:i,description:String(t||""),scheduledStartTime:(r||new Date).toISOString()},status:{privacyStatus:n==="unlisted"?"unlisted":"public",selfDeclaredMadeForKids:!1},contentDetails:{enableAutoStart:!0,enableAutoStop:!1,enableDvr:!0,recordFromStart:!0,monitorStream:{enableMonitorStream:!1}}}});await ie("/liveBroadcasts/bind",{method:"POST",query:{part:"id,contentDetails",id:l.id,streamId:a.id}});let d=a.cdn&&a.cdn.ingestionInfo||{};return{broadcastId:l.id,streamId:a.id,rtmpUrl:d.ingestionAddress,streamKey:d.streamName,watchUrl:"https://www.youtube.com/watch?v="+l.id}}async function aa(e,t,n){let r=await lt(),i=new URL(ea+"/thumbnails/set");i.searchParams.set("videoId",e),i.searchParams.set("uploadType","media");let a=await fetch(i,{method:"POST",headers:{authorization:"Bearer "+r,"content-type":n||"image/jpeg","content-length":String(t.length)},body:t}),l=await a.text(),d;try{d=JSON.parse(l)}catch{d={raw:l}}if(!a.ok){let u=d&&d.error&&d.error.message?d.error.message:"HTTP "+a.status,f=new Error(u);throw f.status=a.status,f.body=d,f}return d}async function sa(){let t=((await ie("/channels",{query:{part:"snippet,status",mine:"true"}})).items||[])[0]||{},n=t.status||{};return{id:t.id||null,title:(t.snippet||{}).title||null,longUploadsStatus:n.longUploadsStatus||null,privacyStatus:n.privacyStatus||null}}async function la(){let e=await lt(),n=await(await fetch("https://oauth2.googleapis.com/tokeninfo?access_token="+encodeURIComponent(e))).json().catch(()=>({}));return String(n.scope||"").split(/\s+/).filter(Boolean)}async function ca(e,{title:t,description:n}={}){let i=((await ie("/videos",{query:{part:"snippet",id:e}})).items||[])[0];if(!i)throw new Error("\u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F \u0639\u0644\u0649 \u0627\u0644\u0642\u0646\u0627\u0629");let a=i.snippet||{},l={id:e,snippet:{title:String(t!=null&&t!==""?t:a.title||"\u0628\u062B \u0645\u0628\u0627\u0634\u0631").slice(0,100),description:String(n??(a.description||"")).slice(0,5e3),categoryId:a.categoryId||"22"}};return ie("/videos",{method:"PUT",query:{part:"snippet"},body:l})}async function da(e,t){return ie("/liveBroadcasts/transition",{method:"POST",query:{part:"status",id:e,broadcastStatus:t}})}async function pa(e){let n=((await ie("/liveStreams",{query:{part:"status",id:e}})).items||[])[0];return n&&n.status?n.status.streamStatus:"unknown"}Wn.exports={authUrl:na,exchangeCode:ra,accessToken:lt,api:ie,getChannel:ia,createLive:oa,channelStatus:sa,grantedScopes:la,updateVideo:ca,setThumbnail:aa,transition:da,streamStatus:pa}});var Bt=B((Yl,Vn)=>{"use strict";var Kn="Africa/Cairo",ua=new Intl.DateTimeFormat("en-US",{timeZone:Kn,hour12:!1,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"});function zt(e){let t={};for(let n of ua.formatToParts(new Date(e)))n.type!=="literal"&&(t[n.type]=Number(n.value));return t}function Gn(e){let t=zt(e);return Date.UTC(t.year,t.month-1,t.day,t.hour%24,t.minute,t.second)-e}function fa(e,t,n,r,i){let a=Date.UTC(e,t-1,n,r,i,0),l=a-Gn(a);return l=a-Gn(l),new Date(l)}function ma(e){return String(e).replace(/[٠-٩]/g,t=>String("\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669".indexOf(t))).replace(/[۰-۹]/g,t=>String("\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9".indexOf(t)))}function ga(e){let t=ma(String(e||"").trim());if(!t)return{value:null,error:null};let n=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})[ T](\d{1,2}):(\d{2})$/.exec(t);if(n||(n=/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})[ T](\d{1,2}):(\d{2})$/.exec(t),n&&(n=[n[0],n[3],n[2],n[1],n[4],n[5]])),!n)return{value:null,error:"\u0648\u0642\u062A \u0627\u0644\u0646\u0647\u0627\u064A\u0629 \u0645\u0634 \u0645\u0641\u0647\u0648\u0645. \u0627\u0643\u062A\u0628\u0647 \u0643\u062F\u0647: 2026-12-15 21:30"};let r=Number(n[1]),i=Number(n[2]),a=Number(n[3]),l=Number(n[4]),d=Number(n[5]);if(i<1||i>12||a<1||a>31||l>23||d>59)return{value:null,error:"\u0648\u0642\u062A \u0627\u0644\u0646\u0647\u0627\u064A\u0629 \u0641\u064A\u0647 \u0631\u0642\u0645 \u063A\u0644\u0637. \u0627\u0643\u062A\u0628\u0647 \u0643\u062F\u0647: 2026-12-15 21:30"};let u=fa(r,i,a,l,d),f=zt(u.getTime());return f.year!==r||f.month!==i||f.day!==a||f.hour%24!==l||f.minute!==d?{value:null,error:"\u0627\u0644\u062A\u0627\u0631\u064A\u062E \u062F\u0647 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0627\u0644\u062A\u0642\u0648\u064A\u0645. \u0631\u0627\u062C\u0639 \u0627\u0644\u064A\u0648\u0645 \u0648\u0627\u0644\u0634\u0647\u0631."}:{value:u,error:null}}function qn(e){let t=zt(e instanceof Date?e.getTime():Number(e));return String(t.hour%24).padStart(2,"0")+":"+String(t.minute).padStart(2,"0")}function ha(){return qn(Date.now())}Vn.exports={parseCairoDateTime:ga,fmtHHMM:qn,nowHHMM:ha,TZ:Kn}});var Be=B((Xl,Jn)=>{"use strict";var Ft=require("node:fs"),ba=require("node:path"),Me=null;function va(){if(Me)return Me;let e=[];process.env.FFMPEG_PATH&&e.push(process.env.FFMPEG_PATH),e.push(ba.join(__dirname,"..","ffmpeg"));try{let t=require("ffmpeg-static");typeof t=="string"&&t&&e.push(t)}catch{}for(let t of e)try{if(t&&Ft.existsSync(t))return Ft.accessSync(t,Ft.constants.X_OK),Me=t,Me}catch{}return Me="ffmpeg",Me}Jn.exports={resolveFfmpeg:va}});var Vt=B((Zl,sr)=>{"use strict";var le=require("node:fs"),{PUBLIC:Ht}=Ie(),G=require("node:path"),Qn=require("node:crypto"),{spawnSync:er}=require("node:child_process"),{resolveFfmpeg:tr}=Be(),ge=31,ya=60,Ee=3,xa=18,oe=ge-Ee*2,nr=16,ct=38,Wt=26,dt=ct+Wt*2,rr=45,ir=10,wa=11,Gt="0xCBCCCB",Yn="0x81713F",Kt="DejaVu Sans",qt=G.join(Ht,"fonts"),ka=G.join(Ht,"ticker-cap.png"),Sa=G.join(Ht,"ticker-cap-right.png"),Xn=3e3,Zn=120,Fe="rgb24";function or(){return process.env.DATA_DIR||G.join(__dirname,"..","data")}function He(e){let t=er(tr(),e,{encoding:"utf8",maxBuffer:16777216});if(t.status!==0){let n=String(t.stderr||"").split(`
`).slice(-6).join(" | ");throw new Error("ffmpeg \u0641\u0634\u0644: "+n)}return t}function $a(e){let t=er(tr(),["-hide_banner","-nostdin","-i",e,"-vf","negate,bbox=min_val=16","-frames:v","1","-f","null","-"],{encoding:"utf8"}),n=String(t.stderr||"").match(/x1:(\d+)\s+x2:(\d+)\s+y1:(\d+)\s+y2:(\d+)/);if(!n)return null;let r=Number(n[1]),i=Number(n[2]),a=Number(n[3]),l=Number(n[4]);return!(i>=r)||!(l>=a)?null:{w:i-r+1,h:l-a+1,x:r,y:a}}function Ta(e,t,n){let r=String(e).replace(/\\/g,"\\\\").replace(/\{/g,"(").replace(/\}/g,")").replace(/\r?\n/g," ");return`[Script Info]
ScriptType: v4.00+
PlayResX: ${n}
PlayResY: ${t}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: T,${Kt},${nr},&H00000000,&H00000000,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,0:00:10.00,T,,0,0,0,,{\\an7\\pos(0,0)}${r}
`}function ar(e,t,n){let r=G.join(t,`item-${n}.ass`),i=G.join(t,`item-${n}-raw.png`),a=G.join(t,`item-${n}.png`);le.writeFileSync(r,Ta(e,Zn,Xn)),He(["-y","-hide_banner","-loglevel","error","-f","lavfi","-i",`color=c=white:s=${Xn}x${Zn}:d=1`,"-vf",`ass=${r}:fontsdir=${qt}`,"-frames:v","1",i]);let l=$a(i);if(!l||l.w<4||l.h<4)throw new Error("\u0627\u0644\u0646\u0635 \xAB"+String(e).slice(0,20)+"\xBB \u0645\u0637\u0644\u0639\u0634 \u0635\u0648\u0631\u0629");return He(["-y","-hide_banner","-loglevel","error","-i",i,"-vf",`crop=${l.w}:${l.h}:${l.x}:${l.y},lutrgb=r='val*203/255':g='val*204/255':b='val*203/255',pad=iw:${oe}:0:((${oe}-ih)/2):color=${Gt},format=${Fe},scale=iw:${oe}:flags=neighbor`,"-frames:v","1",a]),{path:a,w:l.w}}function _a(e,t){let n=G.join(t,"sep.png");return He(["-y","-hide_banner","-loglevel","error","-f","lavfi","-i",`color=c=${Gt}:s=${dt}x${oe}:d=1`,"-i",e,"-filter_complex",`[0:v]format=rgba[cv];[1:v]format=rgba,scale=${ct}:${oe}:force_original_aspect_ratio=decrease,pad=${ct}:${oe}:(ow-iw)/2:(oh-ih)/2:color=black@0[lg];[cv][lg]overlay=${Wt}:0:format=auto,format=rgba,scale=${dt}:${oe}:flags=neighbor[out]`,"-map","[out]","-frames:v","1",n]),n}function Ia(e,t){let n=G.join(t,"bar.png"),r=[`drawbox=x=0:y=0:w=${e}:h=${ge}:color=${Gt}:t=fill`,`drawbox=x=0:y=0:w=${e}:h=${Ee}:color=${Yn}:t=fill`,`drawbox=x=0:y=${ge-Ee}:w=${e}:h=${Ee}:color=${Yn}:t=fill`];return He(["-y","-hide_banner","-loglevel","error","-f","lavfi","-i",`color=c=black:s=${e}x${ge}:d=1,format=${Fe}`,"-vf",r.join(",")+`,format=${Fe},scale=${e}:${ge}:flags=neighbor`,"-frames:v","1",n]),n}function Aa(e,t){let n=["-y","-hide_banner","-loglevel","error"];for(let a of e)n.push("-loop","1","-i",a);let i=e.map((a,l)=>`[${l}:v]scale=iw:${oe}:flags=neighbor,format=${Fe},setsar=1[v${l}]`).join(";")+";"+e.map((a,l)=>`[v${l}]`).join("")+`hstack=inputs=${e.length},format=${Fe}[out]`;n.push("-filter_complex",i,"-map","[out]","-frames:v","1",t),He(n)}function Ma(e){return Qn.createHash("sha1").update(e.join("")).digest("hex").slice(0,12)}function Ea({items:e,mode:t,direction:n,logoPath:r,barW:i}){let a=(e||[]).map(y=>String(y||"").trim()).filter(Boolean);if(!a.length)return null;let l="none";try{let y=le.statSync(r);l=`${y.size}-${y.mtimeMs}`}catch{}let d=`${Kt}-${nr}`;try{let y=le.statSync(G.join(qt,"DejaVuSans-Bold.ttf"));d+=`-${y.size}`}catch{}let u=Ma([String(wa),t,n||"ltr",String(i),l,d,...a]),f=G.join(or(),"ticker",u),s=G.join(f,"meta.json");if(le.existsSync(s))try{let y=JSON.parse(le.readFileSync(s,"utf8"));try{me().setTickerSkipped(y.skipped||[])}catch{}return y}catch{}le.mkdirSync(f,{recursive:!0});let o=Ia(i,f),p=_a(r,f),b=[],h=[];a.forEach((y,k)=>{try{let A=ar(y,f,k);b.push({text:y,path:A.path,w:A.w})}catch(A){h.push({text:y,reason:String(A&&A.message?A.message:A)})}});try{me().setTickerSkipped(h)}catch{}if(!b.length)return null;let v={key:u,mode:t,barW:i,barH:ge,bandH:oe,rule:Ee,speed:rr,fixedSeconds:ir,barPath:o,sepPath:p,capPath:ka,capRPath:Sa,capW:xa,capH:ge,items:b,skipped:h,pitch:0,loop:0,stripPath:null,stripW:0};if(t==="scroll"){let y=n==="rtl"?b:b.slice().reverse(),k=b.reduce((R,Y)=>R+Y.w+dt,0),A=Math.max(1,Math.ceil(i/k)),T=k*A,S=A*2,j=[];for(let R=0;R<S;R++)for(let Y of y)j.push(Y.path),j.push(p);let E=G.join(f,"strip.png");Aa(j,E),v.pitch=k,v.loop=T,v.stripPath=E,v.stripW=T*2}return le.writeFileSync(s,JSON.stringify(v,null,2)),v}function Ca(e){let t=String(e||"").trim();if(!t)return{ok:!1,error:"\u0627\u0644\u062E\u0628\u0631 \u0641\u0627\u0636\u064A"};let n=G.join(or(),"ticker","check-"+Qn.randomBytes(4).toString("hex"));try{return le.mkdirSync(n,{recursive:!0}),ar(t,n,0),{ok:!0}}catch(r){return{ok:!1,error:String(r&&r.message?r.message:r)}}finally{try{le.rmSync(n,{recursive:!0,force:!0})}catch{}}}sr.exports={validateItem:Ca,build:Ea,BAR_H:ge,BAR_MARGIN:ya,BAND_H:oe,RULE:Ee,SEP_W:ct,SEP_GAP:Wt,SEP_SLOT:dt,SPEED:rr,FIXED_SECONDS:ir,FONT_NAME:Kt,FONT_DIR:qt}});var ft=B((Ql,ur)=>{"use strict";var Oa=require("node:fs"),{PUBLIC:lr}=Ie(),We=require("node:path"),Ce=Vt(),he=854,Oe=480,ja=9,pt=We.join(lr,"emblem.webp"),Na=We.join(lr,"logo-mark.png"),ut={small:70,medium:115,large:160};function cr(){return process.env.DATA_DIR||We.join(__dirname,"..","data")}function dr(e){let t=e&&e.logoFile?String(e.logoFile):"";if(t){let n=We.join(cr(),We.basename(t));try{if(Oa.statSync(n).size>0)return n}catch{}}return pt}function pr(e,t){let n=ut[t]||ut.medium,r=Math.round(he*.022),i=e==="right";return{w:n,h:null,x:i?he-n-r:r,y:r,position:i?"right":"left"}}function Da(e,t){return[`[${t}:v]format=rgba,scale=${e.w}:-1,split=2[lg][lgs]`,"[lgs]colorchannelmixer=rr=0:rg=0:rb=0:gr=0:gg=0:gb=0:br=0:bg=0:bb=0:aa=0.55,gblur=sigma=4:planes=4[shadow]",`[base][shadow]overlay=x=${e.x+2}:y=${e.y+3}:format=auto[ws]`,`[ws][lg]overlay=x=${e.x}:y=${e.y}:format=auto[b1]`]}function Ua(e,t){let n=e&&e.logoPosition,r=n==="left"||n==="right"?n:"off",i=e&&e.tickerMode,a=i==="scroll"||i==="fixed"?i:"off",l=e&&e.tickerDirection==="rtl"?"rtl":"ltr",d=(t||[]).map(j=>String(j&&j.text?j.text:j||"").trim()).filter(Boolean),u=e&&ut[e.logoSize]?e.logoSize:"medium",f=r==="off"?null:pr(r,u),s=dr(e),o=he-Ce.BAR_MARGIN*2,p=null,b=null,h=!1;if(a!=="off"&&d.length){try{p=Ce.build({items:d,mode:a,direction:l,logoPath:pt,barW:o})}catch(j){if(b=j.message,p=null,a==="scroll")try{p=Ce.build({items:d,mode:"fixed",direction:l,logoPath:pt,barW:o}),h=!0}catch(E){b=b+" | "+E.message}}try{me().setTickerError(h||!p?b:"")}catch{}}if(!f&&!p)return null;let v=[`[0:v]scale=${he}:${Oe}:force_original_aspect_ratio=decrease,pad=${he}:${Oe}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=30[base]`],y=[],k=1,A="base";f&&(v.push(...Da(f,k)),y.push({path:s}),k+=1,A="b1");let T=0;if(p){let j=k++;if(y.push({path:p.barPath}),T=Oe-p.barH-ja,v.push(`[${j}:v]format=rgba[bar]`),p.mode==="scroll"){let z=k++;y.push({path:p.stripPath}),v.push(`[${z}:v]format=rgba[strip]`);let U=l==="rtl"?`${p.barW}-${p.loop}-mod(t*${p.speed},${p.loop})`:`-${p.loop}+mod(t*${p.speed},${p.loop})`;v.push(`[bar][strip]overlay=x='${U}':y=${p.rule}:format=auto[barTxt]`)}else{let z=p.items.length*p.fixedSeconds,U="bar";p.items.forEach((ue,V)=>{let Nt=k++;y.push({path:ue.path});let tt=Math.max(0,Math.round((p.barW-ue.w)/2)),nt=V*p.fixedSeconds,rt=(V+1)*p.fixedSeconds;v.push(`[${Nt}:v]format=rgba[fi${V}]`),v.push(`[${U}][fi${V}]overlay=x=${tt}:y=${p.rule}:format=auto:enable='between(mod(t,${z}),${nt},${rt})'[f${V}]`),U=`f${V}`}),v.push(`[${U}]null[barTxt]`)}let E=k++,R=k++;y.push({path:p.capPath}),y.push({path:p.capRPath});let Y=Ce.BAR_MARGIN+o-p.capW;v.push(`[${A}][barTxt]overlay=x=${Ce.BAR_MARGIN}:y=${T}:format=auto[vbar]`),v.push(`[${E}:v]format=rgba,scale=${p.capW}:${p.capH}:flags=lanczos[capL]`),v.push(`[${R}:v]format=rgba,scale=${p.capW}:${p.capH}:flags=lanczos[capR]`),v.push(`[vbar][capL]overlay=x=${Ce.BAR_MARGIN}:y=${T}:format=auto[vcap1]`),v.push(`[vcap1][capR]overlay=x=${Y}:y=${T}:format=auto,format=yuv420p[vout]`),A="vout"}else v.push(`[${A}]format=yuv420p[vout]`);let S=[];if(b&&h?S.push("\u0627\u0644\u0634\u0631\u064A\u0637 \u0627\u062A\u0631\u0633\u0645 \u062B\u0627\u0628\u062A \u0645\u0624\u0642\u062A\u064B\u0627 ("+b+")"):b&&S.push("\u0627\u0644\u0634\u0631\u064A\u0637 \u0645\u0634 \u062C\u0627\u0647\u0632 ("+b+")"),f&&S.push("\u0644\u0648\u062C\u0648 "+(f.position==="right"?"\u064A\u0645\u064A\u0646":"\u0634\u0645\u0627\u0644")+" "+({small:"\u0635\u063A\u064A\u0631",medium:"\u0648\u0633\u0637",large:"\u0643\u0628\u064A\u0631"}[u]||"\u0648\u0633\u0637")+" "+f.w+"px"),p){let j=l==="rtl"?"\u0645\u0646 \u0627\u0644\u064A\u0645\u064A\u0646 \u0644\u0644\u0634\u0645\u0627\u0644":"\u0645\u0646 \u0627\u0644\u0634\u0645\u0627\u0644 \u0644\u0644\u064A\u0645\u064A\u0646";S.push("\u0634\u0631\u064A\u0637 "+(p.mode==="scroll"?"\u0645\u0627\u0634\u064A "+j:"\u062B\u0627\u0628\u062A")+" \xB7 "+p.items.length+" \u062E\u0628\u0631")}return{geo:f,ticker:p,tickerError:b,tickerFallback:h,barY:T,inputs:y,filter:v.join(";"),width:he,height:Oe,describe:S.join(" + ")+" \xB7 \u062A\u0631\u0645\u064A\u0632 "+he+"\xD7"+Oe}}function La(e,t){let n=e&&e.tickerMode;return{mode:n==="scroll"||n==="fixed"?n:"off",direction:e&&e.tickerDirection==="rtl"?"rtl":"ltr",items:(t||[]).length}}ur.exports={prepare:Ua,tickerState:La,geometry:pr,logoPathFor:dr,dataDir:cr,DEFAULT_LOGO:pt,SEP_LOGO:Na,LOGO_WIDTHS:ut,W:he,H:Oe}});var Zt=B((ec,br)=>{"use strict";var Q=require("node:fs"),{PUBLIC:Pa}=Ie(),xe=require("node:path"),Ra=require("node:crypto"),{spawn:za,spawnSync:Ba}=require("node:child_process"),Fa=ft(),{resolveFfmpeg:fr}=Be(),mt=854,gt=480,mr=xe.join(Pa,"preview-sample.jpg"),Ha=12;function Yt(){return process.env.DATA_DIR||xe.join(__dirname,"..","data")}function Xt(){return xe.join(Yt(),"preview-source.jpg")}function gr(){try{return Q.statSync(Xt()).size>2e3}catch{return!1}}function hr(){return gr()?{path:Xt(),live:!0}:{path:mr,live:!1}}function Wa(e,t){let n=[t.path];try{n.push(String(Q.statSync(t.path).mtimeMs))}catch{}if(!e)n.push("plain");else{n.push(e.describe);for(let r of e.inputs)n.push(r.path)}return Ra.createHash("sha1").update(n.join("|")).digest("hex").slice(0,12)}function Ga(e,t){try{let n=Q.readdirSync(e).filter(r=>r.endsWith(".png")).map(r=>({f:r,t:Q.statSync(xe.join(e,r)).mtimeMs})).sort((r,i)=>i.t-r.t);for(let r of n.slice(t))try{Q.unlinkSync(xe.join(e,r.f))}catch{}}catch{}}function Ka(e,t,n){let r=n&&n.sourcePath?{path:n.sourcePath,live:!1}:hr(),i=null,a=null;try{i=Fa.prepare(e,t)}catch(p){a=p.message}let l=Wa(i,r),d=xe.join(Yt(),"preview"),u=xe.join(d,l+".png"),f={path:u,live:r.live,describe:i?i.describe:"\u0645\u0641\u064A\u0634 \u0644\u0648\u062C\u0648 \u0648\u0644\u0627 \u0634\u0631\u064A\u0637",error:a};if(Q.existsSync(u))return f;Q.mkdirSync(d,{recursive:!0});let s=["-y","-hide_banner","-nostdin","-loglevel","error","-i",r.path];if(i){for(let p of i.inputs)s.push("-loop","1","-framerate","30","-i",p.path);s.push("-filter_complex",i.filter,"-map","[vout]")}else s.push("-vf",`scale=${mt}:${gt}:force_original_aspect_ratio=decrease,pad=${mt}:${gt}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p`);s.push("-frames:v","1","-update","1",u);let o=Ba(fr(),s,{encoding:"utf8",timeout:3e4});if(o.status!==0||!Q.existsSync(u)){let p=String(o.stderr||"").split(`
`).filter(Boolean).slice(-3).join(" | ");throw new Error("\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u0631\u0633\u0645 \u0635\u0648\u0631\u0629 \u0627\u0644\u0634\u0627\u0634\u0629: "+(p||"ffmpeg \u0648\u0642\u0641"))}return Ga(d,Ha),f}var Jt=!1;function qa(e){if(!e||Jt)return;Jt=!0;let t=Xt(),n=t+".part.jpg",r=["-y","-hide_banner","-nostdin","-loglevel","error","-ss","3","-i",String(e),"-frames:v","1","-vf",`scale=${mt}:${gt}:force_original_aspect_ratio=decrease,pad=${mt}:${gt}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1`,"-q:v","4",n],i=!1,a=null,l=()=>{i||(i=!0,clearTimeout(d),Jt=!1)},d=setTimeout(()=>{try{a&&a.kill("SIGKILL")}catch{}l()},45e3);try{Q.mkdirSync(Yt(),{recursive:!0}),a=za(fr(),r,{stdio:"ignore"})}catch{l();return}a.on("error",l),a.on("exit",u=>{if(l(),u===0)try{Q.statSync(n).size>2e3&&Q.renameSync(n,t)}catch{}try{Q.unlinkSync(n)}catch{}})}br.exports={get:Ka,captureSource:qa,hasLiveFrame:gr,sourceFrame:hr,SAMPLE:mr}});var Qt=B((tc,vr)=>{"use strict";var Va=[{code:"key_rejected",re:/Server error: (Bad Request|Unauthorized|Forbidden)|Invalid stream key|stream key|Immediate exit requested by the application/i,msg:"\u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0631\u0641\u0636 \u0627\u0644\u0645\u0641\u062A\u0627\u062D. \u0627\u062A\u0623\u0643\u062F \u0625\u0646 \u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B \u0635\u062D \u0648\u0625\u0646 \u0627\u0644\u0628\u062B \u0645\u0641\u0639\u0651\u0644 \u0639\u0644\u0649 \u0627\u0644\u0645\u0646\u0635\u0629."},{code:"conn_refused",re:/Connection refused|Connection reset by peer|Broken pipe|Connection to .* failed/i,msg:"\u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0631\u0641\u0636 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0623\u0648 \u0642\u0637\u0639 \u0627\u0644\u0627\u062A\u0635\u0627\u0644. \u0631\u0627\u062C\u0639 \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0645\u0641\u062A\u0627\u062D \u0648\u0627\u0644\u0625\u0646\u062A\u0631\u0646\u062A."},{code:"dns",re:/Could not resolve host|Name or service not known|Temporary failure in name resolution|Network is unreachable/i,msg:"\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u0648\u0635\u0644 \u0644\u0644\u0633\u064A\u0631\u0641\u0631: \u0627\u0633\u0645 \u0627\u0644\u062F\u0648\u0645\u064A\u0646 \u0645\u0634 \u0628\u064A\u062A\u062D\u0644 \u0623\u0648 \u0627\u0644\u0625\u0646\u062A\u0631\u0646\u062A \u0648\u0627\u0642\u0641."},{code:"timeout",re:/Operation timed out|timed out|Timeout/i,msg:"\u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0623\u062E\u062F \u0648\u0642\u062A \u0632\u064A\u0627\u062F\u0629 \u0648\u0642\u0637\u0639. \u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A \u0623\u0648 \u0631\u0627\u062C\u0639 \u0633\u0631\u0639\u0629 \u0627\u0644\u0625\u0646\u062A\u0631\u0646\u062A."},{code:"source_open",re:/Error opening input|Invalid data found when processing input|Protocol not found|Server returned 4\d\d|HTTP error 4\d\d|404 Not Found|403 Forbidden/i,msg:"\u0627\u0644\u0645\u0635\u062F\u0631 \u0645\u0634 \u0631\u0627\u0636\u064A \u064A\u0641\u062A\u062D: \u0627\u0644\u0631\u0627\u0628\u0637 \u063A\u0644\u0637\u060C \u0623\u0648 \u0645\u0634 \u0628\u062B\u060C \u0623\u0648 \u0627\u0644\u0645\u0646\u0635\u0629 \u0631\u0627\u0641\u0636\u0629 \u0627\u0644\u0648\u0635\u0648\u0644."},{code:"source_eof",re:/End of file|EOF/i,msg:"\u0627\u0644\u0645\u0635\u062F\u0631 \u062E\u0644\u0635 \u0623\u0648 \u0642\u0641\u0644 \u0627\u0644\u0627\u062A\u0635\u0627\u0644."},{code:"disk",re:/No space left on device/i,msg:"\u0645\u0633\u0627\u062D\u0629 \u0627\u0644\u062A\u062E\u0632\u064A\u0646 \u0639\u0644\u0649 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u062E\u0644\u0635\u062A."},{code:"permission",re:/Permission denied/i,msg:"\u0645\u0641\u064A\u0634 \u0635\u0644\u0627\u062D\u064A\u0629 \u0644\u0644\u0648\u0635\u0648\u0644 \u0644\u0644\u0645\u0644\u0641 \u0627\u0644\u0645\u0637\u0644\u0648\u0628."},{code:"muxer",re:/incompatible with output codec|error writing header|Could not write header|All tee outputs failed|Could not write header/i,msg:"\u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0645\u0634 \u0642\u0627\u062F\u0631 \u064A\u0633\u062A\u0642\u0628\u0644 \u0627\u0644\u0635\u0648\u0631\u0629 \u0628\u0635\u064A\u063A\u062A\u0647\u0627 \u0627\u0644\u062D\u0627\u0644\u064A\u0629. \u0647\u0646\u0639\u064A\u062F \u0627\u0644\u062A\u0631\u0645\u064A\u0632 \u062A\u0644\u0642\u0627\u0626\u064A\u064B\u0627."},{code:"encoder",re:/Error while opening encoder|Cannot load libx264|Unknown encoder/i,msg:"\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u0634\u063A\u0651\u0644 \u0627\u0644\u0645\u0634\u0641\u0651\u0631. \u0647\u062C\u0631\u0628 \u0623\u0646\u0642\u0644 \u0627\u0644\u0635\u0648\u0631\u0629 \u0645\u0646 \u063A\u064A\u0631 \u062A\u0631\u0645\u064A\u0632."}];function Ja(e){let t=String(e||"");for(let n of Va)if(n.re.test(t))return{code:n.code,message:n.msg};return{code:"unknown",message:"ffmpeg \u0648\u0642\u0641 \u0628\u0633\u0628\u0628 \u062E\u0637\u0623 \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641. \u0634\u0648\u0641 \u0622\u062E\u0631 \u0633\u0637\u0648\u0631 \u0627\u0644\u0633\u062C\u0644."}}function Ya(e,t){let n=Number(t||3);return String(e||"").split(`
`).map(r=>r.trim()).filter(r=>r&&!/^\s*(frame=|size=|video:|audio:|Press \[q\])/.test(r)).slice(-n).join(" | ")}vr.exports={explain:Ja,tail:Ya}});var nn=B((nc,yr)=>{"use strict";var ae="********",Xa=[[/(\b(?:password|passcode|passwd|pwd|secret|client_secret|token|access_token|refresh_token|api_?key|stream_?key|streamkey|session|authorization|cookie)\b["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;&}]+)/gi,"$1"+ae],[/(\b(?:bearer|basic)\s+)[A-Za-z0-9._\-+/=]{6,}/gi,"$1"+ae],[/(\b(?:rtmp|rtmps|rtsp|srt|http|https):\/\/[^\s:/@]+):([^\s@/]+)@/gi,"$1:"+ae+"@"],[/(\b(?:rtmp|rtmps):\/\/[^\s/]+\/[^\s/]+\/)([A-Za-z0-9._\-]{6,})(?=[\s"'&]|$)/gi,"$1"+ae],[/(\bsignature=)[^&\s]+/gi,"$1"+ae],[/\bAIza[0-9A-Za-z_\-]{35}\b/g,ae],[/\bya29\.[0-9A-Za-z_\-]{20,}\b/g,ae]];function tn(e){if(typeof e!="string"||!e)return e;let t=e;for(let[n,r]of Xa)t=t.replace(n,r);return t}function en(e,t){let n=typeof t=="number"?t:0;if(n>6)return ae;if(typeof e=="string")return tn(e);if(Array.isArray(e))return e.map(r=>en(r,n+1));if(e&&typeof e=="object"){let r={};for(let i of Object.keys(e))/password|passcode|secret|token|streamkey|stream_key|apikey|api_key/i.test(i)?r[i]=ae:r[i]=en(e[i],n+1);return r}return e}function Za(e,t){let n=Number(t||400),r=typeof e=="string"?e:String(e??"");return r=tn(r).replace(/[\r\n]+/g," ").trim(),r.length>n&&(r=r.slice(0,n)+"\u2026"),r}yr.exports={MASK:ae,line:Za,redact:tn,redactDeep:en}});var rn=B((rc,wr)=>{"use strict";var{spawn:Qa}=require("node:child_process"),{resolveFfmpeg:es}=Be(),xr=Qt(),ts=/Stream #\d+:\d+(?:\[[^\]]*\])?(?:\([^)]*\))?: Video: ([^,\s]+)[^,]*(?:, ([^,]*?))?[,\s]+(\d{2,5})x(\d{2,5})[^,]*?(?:, ([0-9.]+) fps)?/,ns=/Stream #\d+:\d+(?:\[[^\]]*\])?(?:\([^)]*\))?: Audio: ([^,\s]+)[^,]*(?:, (\d+) Hz)?(?:, (mono|stereo|\d+ channels))?/;function ht(e){let t={video:null,audio:null};for(let n of String(e||"").split(`
`))if(n.includes("Stream #")){if(!t.video){let r=ts.exec(n);if(r){t.video={codec:r[1],width:Number(r[3])||null,height:Number(r[4])||null,fps:r[5]?Number(r[5]):null};continue}}if(!t.audio){let r=ns.exec(n);r&&(t.audio={codec:r[1],sampleRate:r[2]?Number(r[2]):null,channels:r[3]||null})}}return t}function rs(e,t){let n=t||{},r=Number(n.timeoutMs||25e3),i=Number(n.readSeconds||5);return new Promise(a=>{let l=["-hide_banner","-nostdin","-loglevel","info","-progress","pipe:1","-rw_timeout","15000000","-i",String(e),"-t",String(i),"-map","0:v:0?","-map","0:a:0?","-f","null","-"],d="",u="",f=0,s=0,o=!1,p=null,b=v=>{if(o)return;o=!0,clearTimeout(h);try{p&&p.kill("SIGKILL")}catch{}let y=ht(d);a(Object.assign({video:y.video,audio:y.audio,frames:f,seconds:s},v))},h=setTimeout(()=>{let v=ht(d),y=xr.explain(d);b({ok:!1,code:v.video?"timeout":y.code,reason:v.video?"\u0627\u0644\u0645\u0635\u062F\u0631 \u0641\u062A\u062D \u0628\u0633 \u0645\u0641\u064A\u0634 \u0635\u0648\u0631\u0629 \u0643\u0641\u0627\u064A\u0629 \u062E\u0644\u0627\u0644 "+Math.round(r/1e3)+" \u062B\u0627\u0646\u064A\u0629":y.message})},r);try{p=Qa(es(),l,{stdio:["ignore","pipe","pipe"]})}catch(v){b({ok:!1,code:"spawn",reason:"\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u0634\u063A\u0651\u0644 ffmpeg: "+v.message});return}p.stdout.on("data",v=>{u+=v.toString();let y=u.split(`
`);u=y.pop()||"";for(let k of y){let A=k.indexOf("=");if(A<0)continue;let T=k.slice(0,A).trim(),S=k.slice(A+1).trim();T==="frame"&&(f=Math.max(f,Number(S)||0)),T==="out_time_us"&&(s=Math.max(s,(Number(S)||0)/1e6)),T==="out_time_ms"&&(s=Math.max(s,(Number(S)||0)/1e6))}}),p.stderr.on("data",v=>{d+=v.toString()}),p.on("error",v=>b({ok:!1,code:"spawn",reason:"\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u0634\u063A\u0651\u0644 ffmpeg: "+v.message})),p.on("close",v=>{let y=ht(d);if(v===0&&y.video&&(f>0||s>.5)){b({ok:!0,frames:f,seconds:s});return}if(y.video&&f>0){b({ok:!0,frames:f,seconds:s});return}let k=xr.explain(d);b({ok:!1,code:k.code,reason:y.video?"\u0627\u0644\u0645\u0635\u062F\u0631 \u0641\u064A\u0647 \u0635\u0648\u0631\u0629 \u0628\u0633 \u0645\u0641\u064A\u0634 \u0641\u0631\u064A\u0645\u0627\u062A \u0648\u0635\u0644\u062A":k.message})})})}wr.exports={testSource:rs,parseStreams:ht}});var un=B((oc,Fr)=>{"use strict";var{spawn:is,execFileSync:os}=require("node:child_process"),{PUBLIC:as}=Ie(),je=require("node:path"),Ke=Rt(),P=me(),{fmtHHMM:ss}=Bt(),{resolveFfmpeg:ls}=Be(),Ir=ft(),cs=Zt(),Ar=Qt(),J=nn(),ds=rn(),kr=400,Sr=Number(process.env.STREAM_CONNECT_TIMEOUT_MS||3e4),$r=Number(process.env.STREAM_STALL_TIMEOUT_MS||3e4);function ps(e){try{let t=os(e,["-version"],{encoding:"utf8",timeout:5e3});return String(t).split(`
`)[0].trim()}catch(t){return"\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u0634\u063A\u0651\u0644\u0647: "+J.line(t.message,120)}}var ic=process.env.YT_RTMP_BASE||"rtmps://a.rtmp.youtube.com:443/live2",c={status:"idle",title:null,mode:null,sourceName:null,destinationName:null,broadcastId:null,streamId:null,watchUrl:null,startedAt:null,endAt:null,endedAt:null,error:null,errorCode:null,reason:null,overlay:null,legs:[],progress:null,fallback:null,stats:{disconnects:0,attempts:0,connectMs:null,bytesOut:0,fallbacks:0},log:[]},K=null,an=null,ne=null,re=null,we=null,ce=null,Ne=!1,sn=new Set,q=!1,De=!1,H=null,Ue=!1,yt=[],bt="",Mr=0,ln=!1,vt={};function us(e){let t=J.redact(String(e));for(let n of yt)n&&n.length>=4&&(t=t.split(n).join("********"));return t}function $(e){let t=us(String(e)).replace(/\s+$/,"");if(!t)return;let n=new Date().toISOString().slice(11,19);for(let r of t.split(`
`))r.trim()&&c.log.push(n+" "+r);c.log.length>kr&&c.log.splice(0,c.log.length-kr)}function ms(){return{status:c.status,title:c.title,mode:c.mode,sourceName:c.sourceName,destinationName:c.destinationName,broadcastId:c.broadcastId,streamId:c.streamId,watchUrl:c.watchUrl,startedAt:c.startedAt?c.startedAt.toISOString():null,endAt:c.endAt?c.endAt.toISOString():null,endedAt:c.endedAt?c.endedAt.toISOString():null,error:c.error,errorCode:c.errorCode,reason:c.reason,overlay:c.overlay,legs:c.legs.map(e=>({id:e.id,name:e.name,platform:e.platform,status:e.status,error:e.error,since:e.since||null,bytes:e.bytes||0})),progress:c.progress?Object.assign({},c.progress):null,fallback:c.fallback?Object.assign({},c.fallback):null,stats:Object.assign({},c.stats,{uptimeSec:c.startedAt&&xt()?Math.round((Date.now()-c.startedAt.getTime())/1e3):0}),log:c.log.slice(-80)}}function xt(){return c.status==="starting"||c.status==="connecting"||c.status==="live"||c.status==="reconnecting"||c.status==="stopping"}function Er(e){return new Promise(t=>setTimeout(t,e))}function pn(){for(let e of[an,ne,re,we,ce])e&&clearTimeout(e);an=null,ne=null,re=null,we=null,ce=null}function Cr(e){let t=String(e||"");return t.trim()?/\s/.test(t)?"\u0627\u0644\u0645\u0641\u062A\u0627\u062D \u0641\u064A\u0647 \u0645\u0633\u0627\u0641\u0627\u062A \u0623\u0648 \u0633\u0637\u0648\u0631 \u2014 \u0627\u0644\u0632\u0642 \u0627\u0644\u0645\u0641\u062A\u0627\u062D \u0644\u0648\u062D\u062F\u0647":t.length>300?"\u0627\u0644\u0645\u0641\u062A\u0627\u062D \u0637\u0648\u064A\u0644 \u062C\u062F\u064B\u0627\u060C \u0634\u0643\u0644\u0647 \u0631\u0627\u0628\u0637 \u0645\u0634 \u0645\u0641\u062A\u0627\u062D":/^rtmps?:\/\//i.test(t)||/^https?:\/\//i.test(t)?"\u0627\u0644\u0644\u064A \u0645\u062D\u0641\u0648\u0638 \u0631\u0627\u0628\u0637 \u0633\u064A\u0631\u0641\u0631 \u0645\u0634 \u0645\u0641\u062A\u0627\u062D \u0628\u062B":t.length<8?"\u0627\u0644\u0645\u0641\u062A\u0627\u062D \u0642\u0635\u064A\u0631 \u062C\u062F\u064B\u0627\u060C \u0634\u0643\u0644\u0647 \u0646\u0627\u0642\u0635":null:"\u0645\u0641\u064A\u0634 \u0645\u0641\u062A\u0627\u062D \u0628\u062B"}function Le(e){let t=Cr(e&&e.key);if(t)return t;let n=String(e&&e.serverUrl||"").trim();return n?/^rtmps?:\/\//i.test(n)?null:"\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0644\u0627\u0632\u0645 \u064A\u0628\u062F\u0623 \u0628\u0640 rtmp:// \u0623\u0648 rtmps://":"\u0645\u0641\u064A\u0634 \u0639\u0646\u0648\u0627\u0646 \u0633\u064A\u0631\u0641\u0631"}function wt(e){return e.length===1?["-f","flv",e[0].target]:["-f","tee",e.map(t=>"[f=flv:onfail=ignore]"+t.target).join("|")]}var Or="http,https,tcp,tls,rtmp,rtmps,rtsp,srt,udp,rtp",gs="file",Ge=null;try{Ge=require("./fallback-embed")}catch{Ge=null}var on=je.join(as,"fallback-default.jpg");function jr(){let e="";try{e=String(P.getSettings().fallbackImage||"")}catch{e=""}if(e){let t=je.join(process.env.DATA_DIR||je.join(__dirname,"..","data"),je.basename(e));try{if(fs.statSync(t).size>1e3)return t}catch{}}try{if(fs.statSync(on).size>1e3)return on}catch{}if(Ge&&Ge.base64){let t=process.env.DATA_DIR||je.join(__dirname,"..","data"),n=je.join(t,"fallback-default.jpg");try{if(fs.mkdirSync(t,{recursive:!0}),!fs.existsSync(n)||fs.statSync(n).size<1e3){let r=n+".tmp";fs.writeFileSync(r,Buffer.from(Ge.base64,"base64")),fs.renameSync(r,n)}return n}catch{}}return on}function kt(e){return P.getSettings().fallbackEnabled===!1?{ok:!1,why:"\u0634\u0627\u0634\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631 \u0645\u0642\u0641\u0648\u0644\u0629 \u0645\u0646 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A"}:!e||!e.targets||!e.targets.length?{ok:!1,why:"\u0645\u0641\u064A\u0634 \u0648\u062C\u0647\u0627\u062A \u0645\u0641\u062A\u0648\u062D\u0629 \u062A\u0634\u064A\u0644 \u0634\u0627\u0634\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631"}:{ok:!0}}function hs(e,t){return["-hide_banner","-nostdin","-loglevel","info","-progress","pipe:1","-stats_period","2","-protocol_whitelist","file","-loop","1","-framerate","30","-i",t,"-f","lavfi","-re","-i","anullsrc=channel_layout=stereo:sample_rate=44100","-filter_complex","[0:v]scale=854:480:force_original_aspect_ratio=decrease,pad=854:480:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=30,format=yuv420p[vout]","-map","[vout]","-map","1:a","-c:v","libx264","-preset","veryfast","-profile:v","main","-b:v","1000k","-maxrate","1200k","-bufsize","2000k","-g","60","-keyint_min","60","-sc_threshold","0","-pix_fmt","yuv420p","-c:a","aac","-b:a","96k","-ar","44100"].concat(wt(e))}function Nr(e,t){return["-hide_banner","-nostdin","-loglevel","info","-progress","pipe:1","-stats_period","2","-rw_timeout","15000000","-protocol_whitelist",Or,"-re","-i",e,"-c","copy","-map","0:v:0?","-map","0:a:0?"].concat(wt(t))}function bs(e,t){return["-hide_banner","-nostdin","-loglevel","info","-progress","pipe:1","-stats_period","2","-rw_timeout","15000000","-protocol_whitelist",Or,"-re","-i",e,"-map","0:v:0?","-map","0:a:0?","-c:v","libx264","-preset","veryfast","-profile:v","main","-b:v","1500k","-maxrate","1800k","-bufsize","3000k","-g","60","-keyint_min","60","-sc_threshold","0","-pix_fmt","yuv420p","-c:a","aac","-b:a","96k","-ar","44100"].concat(wt(t))}function Dr(e,t,n){let r=["-hide_banner","-nostdin","-loglevel","info","-progress","pipe:1","-stats_period","2","-rw_timeout","15000000","-re","-i",e];for(let i of n.inputs)r.push("-protocol_whitelist",gs,"-loop","1","-framerate","30","-i",i.path);return r.push("-filter_complex",n.filter,"-map","[vout]","-map","0:a:0?","-c:v","libx264","-preset","veryfast","-profile:v","main","-b:v","1000k","-maxrate","1200k","-bufsize","2000k","-g","60","-keyint_min","60","-sc_threshold","0","-pix_fmt","yuv420p","-c:a","aac","-b:a","96k","-ar","44100","-shortest"),r.concat(wt(t))}function Pe(e){return{id:e.id,name:e.name,platform:e.platform,key:e.key,serverUrl:e.serverUrl,target:String(e.serverUrl||"").replace(/\/+$/,"")+"/"+e.key}}function vs(e,t){let n=/Slave muxer #(\d+) failed: ([^,]+), continuing with (\d+)\/(\d+) slaves/g,r;for(;(r=n.exec(String(e)))!==null;){let i=Number(r[1]),a=c.legs[i];if(!a||a.status==="error")continue;let l=String(r[2]||"").trim(),d=Ar.explain(l);a.status="error",a.error=d.code==="unknown"?l:d.message,a.since=new Date().toISOString(),$("\u0627\u0644\u0648\u062C\u0647\u0629 \xAB"+a.name+"\xBB \u0648\u0642\u0639\u062A: "+a.error+" \u2014 \u0627\u0644\u0628\u0627\u0642\u064A \u0645\u0643\u0645\u0644"),c.legs.filter(f=>f.status!=="error").length||($("\u0643\u0644 \u0627\u0644\u0648\u062C\u0647\u0627\u062A \u0648\u0642\u0639\u062A\u060C \u0647\u0642\u0641\u0644 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u062F\u064A"),c.errorCode="all_legs_failed",c.error="\u0643\u0644 \u0648\u062C\u0647\u0627\u062A \u0627\u0644\u0628\u062B \u0648\u0642\u0639\u062A: "+a.error,Ve("all legs failed"))}}function cn(){Mr=Date.now(),re&&clearTimeout(re),re=setTimeout(()=>{(c.status==="live"||c.status==="connecting")&&($("\u0645\u0641\u064A\u0634 \u0628\u064A\u0627\u0646\u0627\u062A \u0628\u062A\u0648\u0635\u0644 \u0645\u0646 "+Math.round($r/1e3)+" \u062B\u0627\u0646\u064A\u0629 \u2014 \u0647\u0639\u062A\u0628\u0631\u0647\u0627 \u0627\u0646\u0642\u0637\u0627\u0639"),c.stats.disconnects+=1,qe("stalled"))},$r)}function ys(e){let t=Number(e.frame||0),n=Number(e.out_time_us||0)/1e6,r=Number(e.total_size||0);if(!n&&!r&&!t)return;if(c.progress={frames:t,fps:Number(e.fps||0),bitrateKbps:Math.round(Number(String(e.bitrate||"0").replace(/[^0-9.]/g,""))||0),sizeBytes:r,outTimeSec:Math.round(n*10)/10,dropFrames:Number(e.drop_frames||0),speed:String(e.speed||"").trim(),updatedAt:new Date().toISOString()},r>0&&(c.stats.bytesOut=r),n>.2&&t>0){for(let a of c.legs)(a.status==="connecting"||a.status==="reconnecting")&&(a.status="live",a.since=new Date().toISOString());if(c.fallback&&ln){c.status!=="fallback"&&(c.status="fallback"),c.stats.attempts=0,cn();return}c.fallback&&!ln&&($("\u0631\u062C\u0639\u062A \u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u0623\u0635\u0644\u064A\u0629 \u2014 \u0634\u0627\u0634\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631 \u0627\u062A\u0642\u0641\u0644\u062A"),c.fallback=null),(c.status==="connecting"||c.status==="reconnecting")&&(c.status="live",c.stats.attempts=0,c.error=null,c.errorCode=null,c.stats.connectMs==null&&H&&H.startedAt&&(c.stats.connectMs=Date.now()-H.startedAt),$("\u0627\u0644\u0648\u062C\u0647\u0627\u062A \u0628\u062A\u0633\u062A\u0642\u0628\u0644 \u0628\u064A\u0627\u0646\u0627\u062A \u0641\u0639\u0644\u064A\u0629 ("+Math.round(n)+" \u062B\u0627\u0646\u064A\u0629 \u0645\u0646 \u0627\u0644\u0635\u0648\u0631\u0629"+(r?"\u060C "+Math.round(r/1024)+" \u0643\u064A\u0644\u0648 \u0628\u0627\u064A\u062A":"")+"). \u0627\u0644\u0628\u062B \u0645\u0628\u0627\u0634\u0631 \u062F\u0644\u0648\u0642\u062A\u064A.")),tgNotify.streamStarted(c),cn()}}function xs(e){bt+=e.toString();let t=bt.split(`
`);bt=t.pop()||"";for(let n of t){let r=n.indexOf("=");if(r<0)continue;let i=n.slice(0,r).trim(),a=n.slice(r+1).trim();i==="progress"?(ys(vt),vt={}):vt[i]=a}}function Tr(e,t){return e?Promise.race([new Promise(n=>e.once("close",()=>n(!0))),new Promise(n=>setTimeout(()=>n(!1),t))]):Promise.resolve(!0)}async function Ve(e){let t=K,n=Array.from(sn);if(!n.length){t&&(K=null);return}$("\u0628\u0642\u0641\u0644 ffmpeg ("+(e||"\u0625\u064A\u0642\u0627\u0641")+")");for(let a of n)try{a.kill("SIGTERM")}catch{}let r=await Promise.all(n.map(a=>Tr(a,6e3))),i=n.filter((a,l)=>!r[l]);if(i.length){$("ffmpeg \u0645\u0631\u062F\u0634 \u0639\u0644\u0649 \u0627\u0644\u0625\u0634\u0627\u0631\u0629\u060C \u0628\u0642\u062A\u0644\u0647 \u0628\u0627\u0644\u0642\u0648\u0629");for(let a of i)try{a.kill("SIGKILL")}catch{}await Promise.all(i.map(a=>Tr(a,3e3)))}t&&K===t&&(K=null)}function be(e){let t=e.fallback?hs(e.targets,jr()):e.plan?Dr(e.sourceUrl,e.targets,e.plan):e.transcode?bs(e.sourceUrl,e.targets):Nr(e.sourceUrl,e.targets),n=e.targets.map(l=>l.key).filter(Boolean);yt=n;let r=t.join(" ");for(let l of n)r=r.split(l).join("********");$("ffmpeg "+r);let i=ls();e.versionLogged||($("ffmpeg: "+i+" ("+ps(i)+")"),e.versionLogged=!0),ln=!!e.fallback,c.legs=e.targets.map(l=>({id:l.id,name:l.name,platform:l.platform,status:"connecting",error:null,since:null})),c.status=e.fallback?"fallback":"connecting",e.startedAt=Date.now(),Mr=Date.now(),bt="",vt={},K=is(i,t,{stdio:["ignore","pipe","pipe"]});let a=K;sn.add(a),a.once("close",()=>{sn.delete(a)});try{cs.captureSource(e.sourceUrl)}catch{}a.stdout.on("data",xs),a.stderr.on("data",l=>{let d=l.toString();$(d),vs(d,e.targets)}),a.on("error",l=>{$("\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u0634\u063A\u0644 ffmpeg: "+J.line(l.message,200)),K===a&&(K=null),qe("spawn")}),a.once("close",(l,d)=>{K===a&&(K=null),ne&&(clearTimeout(ne),ne=null),$("ffmpeg \u0648\u0642\u0641 (code="+l+", signal="+d+")"),ws(l,d,e)}),ne&&clearTimeout(ne),ne=setTimeout(()=>{c.status==="connecting"&&($("ffmpeg \u0634\u063A\u0627\u0644 \u0628\u0633 \u0627\u0644\u0648\u062C\u0647\u0627\u062A \u0645\u0628\u0639\u062A\u062A\u0634 \u0628\u064A\u0627\u0646\u0627\u062A \u062E\u0644\u0627\u0644 "+Math.round(Sr/1e3)+" \u062B\u0627\u0646\u064A\u0629"),c.stats.disconnects+=1,qe("connect-timeout"))},Sr),cn()}function ws(e,t,n){if(Ne||q||c.status==="stopping")return;if(e===0){ve("ended","\u062E\u0644\u0635 \u0627\u0644\u0645\u0635\u062F\u0631 \u0623\u0648 ffmpeg \u0623\u0646\u0647\u0649 \u0627\u0644\u0628\u062B \u0628\u0634\u0643\u0644 \u0637\u0628\u064A\u0639\u064A");return}let r=c.log.slice(-12).join(`
`),i=Ar.explain(r);if(c.errorCode=i.code,n&&!n.plan&&!n.transcode&&!Ue&&n.targets.length>1&&(i.code==="muxer"||/incompatible with output codec|error writing header|Could not write header|All tee outputs failed/i.test(r))){Ue=!0,n.transcode=!0,$("\u0627\u0644\u0646\u0642\u0644 \u0627\u0644\u0645\u0628\u0627\u0634\u0631 \u0645\u0634 \u0645\u0627\u0634\u064A \u0645\u0639 \u0623\u0643\u062A\u0631 \u0645\u0646 \u0648\u062C\u0647\u0629\u060C \u0647\u0639\u064A\u062F \u0627\u0644\u062A\u0631\u0645\u064A\u0632 \u062A\u0631\u0645\u064A\u0632 \u062E\u0641\u064A\u0641 \u0645\u0631\u0629 \u0648\u0627\u062D\u062F\u0629."),c.status="reconnecting";for(let a of c.legs)a.status="connecting";setTimeout(()=>{c.status==="reconnecting"&&be(n)},1200);return}if(n&&n.plan&&!Ue&&i.code==="encoder"){Ue=!0,$("\u0627\u0644\u062A\u0631\u0645\u064A\u0632 \u0648\u0642\u0641. \u0647\u062C\u0631\u0628 \u0623\u0646\u0642\u0644 \u0627\u0644\u0635\u0648\u0631\u0629 \u0632\u064A \u0645\u0627 \u0647\u064A \u0645\u0646 \u063A\u064A\u0631 \u0644\u0648\u062C\u0648."),c.overlay=null,c.status="reconnecting",setTimeout(()=>{c.status==="reconnecting"&&ytResolveSourceUrl(n.sourceUrl).then(u=>be({sourceUrl:u,targets:n.targets,plan:null,versionLogged:!0})).catch(k=>$("المصدر مش جاهز: "+k.message))},1500);return}qe("exit-"+e,i)}function qe(e,t){if(Ne||q||c.status==="stopping")return;we&&(clearTimeout(we),we=null),ne&&(clearTimeout(ne),ne=null),re&&(clearTimeout(re),re=null);let n=P.getSettings(),r=Number(n.reconnectMax==null?3:n.reconnectMax),i=Number(n.reconnectIntervalSec==null?10:n.reconnectIntervalSec),a=t&&t.message?t.message:c.error||"\u0627\u0646\u0642\u0637\u0639 \u0627\u0644\u0627\u062A\u0635\u0627\u0644";Ve("\u0627\u0646\u0642\u0637\u0627\u0639").then(()=>{if(q||c.status==="stopping")return;let l=c.legs.some(u=>u.status==="live"||(u.bytes||0)>0);if(!c.fallback&&l){let u=kt(H);if(u.ok){Ur(H,a);return}$("\u0645\u0634 \u0647\u0642\u062F\u0631 \u0623\u0634\u063A\u0651\u0644 \u0634\u0627\u0634\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631: "+u.why)}if(!c.legs.filter(u=>u.status==="live").length)for(let u of c.legs)u.status!=="error"&&(u.status="reconnecting");if(c.stats.attempts>=r||!H){c.error=a,ve("error",a);return}c.stats.attempts+=1,c.status="reconnecting",c.reason="\u0645\u062D\u0627\u0648\u0644\u0629 \u0625\u0639\u0627\u062F\u0629 \u0627\u062A\u0635\u0627\u0644 "+c.stats.attempts+" \u0645\u0646 "+r,$(c.reason+" \u0628\u0639\u062F "+i+" \u062B\u0627\u0646\u064A\u0629 \u2014 \u0627\u0644\u0633\u0628\u0628: "+a);for(let u of c.legs)u.status!=="error"&&(u.status="reconnecting");we=setTimeout(()=>{if(we=null,!(q||c.status==="stopping")){if(!H){ve("error",a);return}$("\u0628\u0639\u064A\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0639\u0644\u0649: "+H.targets.map(u=>u.name).join(" + ")),be(H)}},Math.max(2,i)*1e3)})}function Ur(e,t){let n=kt(e);return n.ok?c.fallback?!1:(c.fallback={since:new Date().toISOString(),probes:0,reason:t||null},c.stats.fallbacks+=1,c.status="fallback",c.error=null,c.errorCode=null,$("\u0627\u0644\u0645\u0635\u062F\u0631 \u0642\u0637\u0639 \u2014 \u0628\u0634\u063A\u0651\u0644 \u0634\u0627\u0634\u0629 \xAB\u0633\u0646\u0639\u0648\u062F \u0642\u0631\u064A\u0628\u0627\u064B\xBB \u0639\u0644\u0649 \u0627\u0644\u0648\u062C\u0647\u0627\u062A\u060C \u0648\u0628\u062C\u0631\u0628 \u0627\u0644\u0645\u0635\u062F\u0631 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629"),be(Object.assign({},e,{fallback:!0})),Lr(),!0):($("\u0634\u0627\u0634\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631 \u0645\u0634 \u0645\u062A\u0627\u062D\u0629: "+n.why),!1)}function Lr(){ce&&clearTimeout(ce);let e=P.getSettings(),t=Math.max(5,Number(e.reconnectIntervalSec==null?10:e.reconnectIntervalSec));ce=setTimeout(ks,t*1e3)}async function ks(){if(ce=null,!c.fallback||q||c.status==="stopping")return;let e=H;if(!e||!e.sourceUrl){ve("error","\u0645\u0641\u064A\u0634 \u0645\u0635\u062F\u0631 \u0623\u0631\u062C\u0639 \u0644\u0647");return}c.fallback.probes+=1;let t={ok:!1};try{t=await ds.testSource(e.sourceUrl,{readSeconds:2,timeoutMs:12e3})}catch(i){t={ok:!1,reason:i&&i.message}}if(q||c.status==="stopping"||!c.fallback)return;if(t.ok){$("\u0627\u0644\u0645\u0635\u062F\u0631 \u0631\u062C\u0639 ("+Math.round(t.seconds||0)+" \u062B\u0627\u0646\u064A\u0629 \u0635\u0648\u0631\u0629) \u2014 \u0628\u0631\u062C\u0639 \u0644\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u0623\u0635\u0644\u064A\u0629"),Ss();return}let n=P.getSettings(),r=Number(n.reconnectMax==null?3:n.reconnectMax);if(c.stats.attempts>=r){c.error="\u0627\u0644\u0645\u0635\u062F\u0631 \u0645\u0634 \u0631\u062C\u0639 \u0628\u0639\u062F "+c.stats.attempts+" \u0645\u062D\u0627\u0648\u0644\u0629: "+(t.reason||"\u0645\u0641\u064A\u0634 \u0627\u0633\u062A\u062C\u0627\u0628\u0629"),ve("error",c.error);return}c.stats.attempts+=1,$("\u0627\u0644\u0645\u0635\u062F\u0631 \u0644\u0633\u0647 \u0645\u0634 \u0631\u0627\u0636\u064A \u064A\u0631\u062F ("+(t.reason||"\u0645\u0641\u064A\u0634 \u0627\u0633\u062A\u062C\u0627\u0628\u0629")+") \u2014 \u0645\u062D\u0627\u0648\u0644\u0629 "+c.stats.attempts+" \u0645\u0646 "+r),Lr()}function Ss(){ce&&(clearTimeout(ce),ce=null);let e=H;if(!e){ve("error","\u0645\u0641\u064A\u0634 \u0645\u0635\u062F\u0631 \u0623\u0631\u062C\u0639 \u0644\u0647");return}re&&(clearTimeout(re),re=null),c.fallback&&(c.fallback.leaving=!0),Ne=!0,Ve("\u0631\u062C\u0648\u0639 \u0627\u0644\u0645\u0635\u062F\u0631").then(()=>{if(q||c.status==="stopping"){Ne=!1;return}$("\u0628\u0631\u062C\u0639 \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u0627\u0644\u0645\u0635\u062F\u0631 \u0627\u0644\u0623\u0635\u0644\u064A");let t=Object.assign({},e,{fallback:!1});H=t,be(t),Ne=!1}).catch(()=>{Ne=!1})}async function Pr(){if(c.broadcastId)try{await Ke.transition(c.broadcastId,"complete"),$("\u0627\u062A\u0642\u0641\u0644 \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u064A\u0648\u062A\u064A\u0648\u0628")}catch(e){$("\u0642\u0641\u0644 \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u064A\u0648\u062A\u064A\u0648\u0628 \u0645\u0631\u062C\u0651\u0639\u0634 \u0646\u062C\u0627\u062D: "+J.line(e.message,200))}}function _r(e){try{P.setActiveBroadcast(Object.assign({title:c.title,startedAt:c.startedAt?c.startedAt.toISOString():new Date().toISOString(),endAt:c.endAt?c.endAt.toISOString():null},e||{}))}catch(t){$("\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u062D\u0641\u0638 \u062D\u0627\u0644\u0629 \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u0627\u0644\u062F\u064A\u0633\u0643: "+J.line(t.message,200))}}function Rr(e,t){let n=c.startedAt?c.startedAt.getTime():0;return{startedAt:c.startedAt?c.startedAt.toISOString():new Date().toISOString(),endedAt:new Date().toISOString(),durationSec:n?Math.max(0,Math.round((Date.now()-n)/1e3)):0,title:c.title||null,mode:c.mode||null,sourceName:c.sourceName||null,destinations:c.legs.map(r=>r.name),legs:c.legs.map(r=>({name:r.name,status:r.status,error:r.error||null})),watchUrl:c.watchUrl||null,result:e,reason:t||null,stats:{disconnects:c.stats.disconnects,attempts:c.stats.attempts,connectMs:c.stats.connectMs,bytesOut:c.stats.bytesOut}}}async function ve(e,t){if(c.fb){let fb=c.fb;c.fb=null;try{let fr=await fbApi.endLive(fb.videoId,fb.token);fr.ok?$("فيسبوك: الفيديو المباشر اتقفل"):$("فيسبوك: مش قادر أقفل الفيديو — "+fr.error)}catch(err){$("فيسبوك: مش قادر أقفل الفيديو")}}pn(),q=!0,await Ve(e==="error"?"\u062E\u0637\u0623":"\u0646\u0647\u0627\u064A\u0629 \u0627\u0644\u0628\u062B"),(c.mode==="full"||c.broadcastId)&&await Pr();for(let n of c.legs)(n.status==="live"||n.status==="connecting"||n.status==="reconnecting")&&(n.status=e==="error"?"error":"stopped",e==="error"&&!n.error&&(n.error=t||null));try{P.addBroadcastRecord(Rr(e,t))}catch{}try{P.clearActiveBroadcast()}catch{}yt=[],c.endedAt=new Date,c.reason=t||null,c.error=e==="error"?t||"\u062E\u0637\u0623 \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641":null,e==="error"?(c.status="error",$("\u0627\u0644\u0628\u062B \u0648\u0642\u0641 \u0628\u062E\u0637\u0623: "+(t||""))):(c.status="idle",c.startedAt=null,c.endAt=null,c.broadcastId=null,c.streamId=null,$(e==="ended"?"\u0627\u0644\u0628\u062B \u062E\u0644\u0635: "+(t||""):"\u0627\u0644\u0628\u062B \u0648\u0642\u0641: "+(t||""))),c.progress=null,c.fallback=null,q=!1,De=!1,tgNotify.streamEnded(c,e,t)}async function dn(e){if(c.fb){let fb=c.fb;c.fb=null;try{let fr=await fbApi.endLive(fb.videoId,fb.token);fr.ok?$("فيسبوك: الفيديو المباشر اتقفل"):$("فيسبوك: مش قادر أقفل الفيديو — "+fr.error)}catch(err){$("فيسبوك: مش قادر أقفل الفيديو")}}if(xt()){c.status="stopping",q=!0,$("\u0628\u0648\u0642\u0641: "+(e||"\u0637\u0644\u0628 \u0627\u0644\u0625\u064A\u0642\u0627\u0641")),pn(),await Ve("\u0625\u064A\u0642\u0627\u0641 \u064A\u062F\u0648\u064A"),(c.mode==="full"||c.broadcastId)&&await Pr();for(let t of c.legs)t.status!=="error"&&(t.status="stopped");try{P.addBroadcastRecord(Rr("stopped",e||"\u0625\u064A\u0642\u0627\u0641 \u064A\u062F\u0648\u064A"))}catch{}try{P.clearActiveBroadcast()}catch{}yt=[],c.status="idle",c.startedAt=null,c.endAt=null,c.broadcastId=null,c.streamId=null,c.progress=null,c.fallback=null,c.error=null,c.errorCode=null,c.reason=e||null,c.stats={disconnects:0,attempts:0,connectMs:null,bytesOut:0,fallbacks:0},De=!1,q=!1,$("\u0627\u0644\u0628\u062B \u0648\u0642\u0641"),tgNotify.streamEnded(c,"stopped",e||null)}}async function $s({mode:e,destination:t,source:n,title:r,description:i,privacy:a,endAt:l,thumbnail:d}){if(De||xt())throw new Error("\u0641\u064A \u0628\u062B \u0634\u063A\u0627\u0644 \u0628\u0627\u0644\u0641\u0639\u0644\u060C \u0627\u0642\u0641\u0644\u0647 \u0627\u0644\u0623\u0648\u0644");let u=P.getActiveBroadcast();if(u&&u.startedAt){$("\u0644\u0642\u064A\u062A \u0633\u062C\u0644 \u0628\u062B \u0642\u062F\u064A\u0645 \u0645\u0646 \u063A\u064A\u0631 \u0639\u0645\u0644\u064A\u0629 \u0634\u063A\u0627\u0644\u0629\u060C \u0647\u0642\u0641\u0644\u0647 \u0642\u0628\u0644 \u0645\u0627 \u0623\u0628\u062F\u0623");try{P.clearActiveBroadcast()}catch{}}c.fb=null;let f;if(t&&t.platform==="fb_api"){let fr=await fbApi.createLive(t.pageId,t.token,{title:r,description:i});if(!fr.ok)throw new Error(fr.error);c.fb={videoId:fr.videoId,token:t.token,pageId:t.pageId},$(fr.watchUrl?"فيسبوك: الفيديو اتعمل — "+fr.watchUrl:"فيسبوك: الفيديو اتعمل"),f=[{id:t.id,name:t.name,platform:"facebook",serverUrl:fr.serverUrl,key:fr.key,primary:!0}].concat(P.streamTargets(null).filter(h=>h.id!==t.id))}else f=P.streamTargets(t&&t.id?t.id:null);if(!f.length)throw new Error("\u0645\u0641\u064A\u0634 \u0648\u062C\u0647\u0629 \u0644\u064A\u0647\u0627 \u0645\u0641\u062A\u0627\u062D \u0628\u062B. \u062D\u0637 \u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B \u0644\u0644\u0648\u062C\u0647\u0629 \u0627\u0644\u0623\u0648\u0644 \u0645\u0646 \u0635\u0641\u062D\u0629 \u0627\u0644\u0642\u0646\u0648\u0627\u062A.");let s=f.filter(h=>Le(h));if(s.length===f.length)throw new Error("\u0643\u0644 \u0627\u0644\u0648\u062C\u0647\u0627\u062A \u0641\u064A\u0647\u0627 \u0645\u0634\u0643\u0644\u0629: "+s.map(h=>h.name+": "+Le(h)).join(" \u2014 "));De=!0,q=!1,Ue=!1,c.status="starting",c.error=null,c.errorCode=null,c.reason=null,c.log=[],c.progress=null,c.stats={disconnects:0,attempts:0,connectMs:null,bytesOut:0,fallbacks:0},c.fallback=null,c.endedAt=null;let o=null;try{o=Ir.prepare(P.getSettings(),P.listTickerItems())}catch(h){$("\u0627\u0644\u0644\u0648\u062C\u0648 \u0645\u0634 \u062C\u0627\u0647\u0632\u060C \u0647\u0646\u0642\u0644 \u0627\u0644\u0635\u0648\u0631\u0629 \u0632\u064A \u0645\u0627 \u0647\u064A: "+J.line(h.message,200))}c.overlay=o?o.describe:null,$(o?"\u0639\u0644\u0649 \u0627\u0644\u0628\u062B: "+o.describe:"\u0645\u0641\u064A\u0634 \u0644\u0648\u062C\u0648 \u0639\u0644\u0649 \u0627\u0644\u0628\u062B\u060C \u0627\u0644\u0635\u0648\u0631\u0629 \u0647\u062A\u062A\u0646\u0642\u0644 \u0632\u064A \u0645\u0627 \u0647\u064A \u0645\u0646 \u063A\u064A\u0631 \u062A\u0631\u0645\u064A\u0632");let p=f.filter(h=>!Le(h));for(let h of f){let v=Le(h);v&&$("\u0627\u0644\u0648\u062C\u0647\u0629 \xAB"+h.name+"\xBB \u0645\u0634 \u0647\u062A\u0627\u062E\u062F \u0627\u0644\u0628\u062B: "+v)}let b=p.filter(h=>!h.primary);c.mode=e||"full",c.title=r,c.sourceName=n.name,c.destinationName=p.map(h=>h.name).join(" + "),c.broadcastId=null,c.streamId=null,c.watchUrl=null,c.startedAt=new Date,c.endAt=l||null;try{if(e==="direct"){$("\u0627\u0644\u0648\u0636\u0639: \u062F\u0641\u0639 \u0645\u0628\u0627\u0634\u0631 \u0644\u0648\u062C\u0647\u0629 \xAB"+t.name+"\xBB (\u0645\u0646 \u063A\u064A\u0631 YouTube API)"),$("\u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u0645\u0635\u063A\u0631\u0629 \u0628\u064A\u062A\u0638\u0628\u0637\u0648\u0627 \u0645\u0646 \u0627\u0644\u0645\u0646\u0635\u0629 \u0646\u0641\u0633\u0647\u0627 \u0641\u064A \u0627\u0644\u0648\u0636\u0639 \u062F\u0647.");let h={sourceUrl:await ytResolveSourceUrl(n.url),targets:p.map(Pe),plan:o};H=h,be(h),_r({mode:"direct",destinationName:c.destinationName,platform:t.platform,rtmpUrl:t.serverUrl,streamKey:t.key,sourceUrl:n.url,sourceName:n.name,sourceId:n.id||null,title:c.title,targets:p.map(Pe).map(v=>({id:v.id,name:v.name,platform:v.platform,serverUrl:v.serverUrl,key:v.key})),broadcastId:null,streamId:null,watchUrl:null})}else{$("\u0628\u062C\u0647\u0632 \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u064A\u0648\u062A\u064A\u0648\u0628...");let h=await Ke.createLive({title:r,description:i,privacy:a,startAt:new Date});if(c.broadcastId=h.broadcastId,c.streamId=h.streamId,c.watchUrl=h.watchUrl,P.setLastBroadcast({broadcastId:h.broadcastId,watchUrl:h.watchUrl,title:r,at:new Date().toISOString()}),$("\u0627\u0644\u0628\u062B \u0627\u062A\u0639\u0645\u0644: "+h.watchUrl),d&&d.data&&d.data.length)try{await Ke.setThumbnail(h.broadcastId,d.data,d.type),$("\u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u0645\u0635\u063A\u0631\u0629 \u0627\u062A\u0631\u0641\u0639\u062A")}catch(k){$("\u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u0645\u0635\u063A\u0631\u0629 \u0641\u0634\u0644\u062A: "+J.line(k.message,200)),k.body&&$("\u0631\u062F \u064A\u0648\u062A\u064A\u0648\u0628: "+J.line(JSON.stringify(k.body),400))}let v=Pe({id:t.id,name:t.name||"\u064A\u0648\u062A\u064A\u0648\u0628",platform:"youtube",serverUrl:h.rtmpUrl,key:h.streamKey}),y={sourceUrl:await ytResolveSourceUrl(n.url),targets:[v].concat(b.map(Pe)),plan:o};H=y,be(y),_r({mode:"full",destinationName:c.destinationName,platform:"youtube",rtmpUrl:h.rtmpUrl,streamKey:h.streamKey,sourceUrl:n.url,sourceName:n.name,sourceId:n.id||null,title:c.title,targets:y.targets.map(k=>({id:k.id,name:k.name,platform:k.platform,serverUrl:k.serverUrl,key:k.key})),broadcastId:h.broadcastId,streamId:h.streamId,watchUrl:h.watchUrl}),zr(h.streamId,h.broadcastId)}De=!1,Br()}catch(h){De=!1,c.errorCode="start_failed",c.error=J.line(h.message,300),$("\u062E\u0637\u0623 \u0641\u064A \u0627\u0644\u0628\u062F\u0621: "+c.error),await ve("error",c.error)}}async function zr(e,t){let n=!1;for(let r=0;r<12;r++){if(await Er(5e3),c.status==="idle"||c.status==="error"||c.status==="stopping")return;try{let i=await Ke.streamStatus(e);if(i==="active"){n=!0,$("\u064A\u0648\u062A\u064A\u0648\u0628 \u0628\u064A\u0633\u062A\u0642\u0628\u0644 \u0627\u0644\u0635\u0648\u0631\u0629");try{await Ke.transition(t,"live"),$("\u0627\u0644\u0628\u062B \u0627\u062A\u0641\u062A\u062D \u0639\u0644\u0649 \u064A\u0648\u062A\u064A\u0648\u0628")}catch(a){$("\u062A\u062D\u0648\u064A\u0644 \u0627\u0644\u0628\u062B \u0644\u0640 live \u0645\u0631\u062C\u0651\u0639\u0634 \u0646\u062C\u0627\u062D (\u0628\u064A\u0628\u062F\u0623 \u0644\u0648\u062D\u062F\u0647 \u0639\u0627\u062F\u0629): "+J.line(a.message,200))}return}(i==="inactive"||i==="error")&&$("\u062D\u0627\u0644\u0629 \u0627\u0644\u0627\u0633\u062A\u0642\u0628\u0627\u0644 \u0639\u0646\u062F \u064A\u0648\u062A\u064A\u0648\u0628: "+i)}catch(i){$("\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u0633\u0623\u0644 \u064A\u0648\u062A\u064A\u0648\u0628 \u0639\u0646 \u062D\u0627\u0644\u0629 \u0627\u0644\u0628\u062B: "+J.line(i.message,200))}}if(!n){let r=c.legs.find(a=>a.platform==="youtube");r&&r.status!=="error"&&(r.status="error",r.error="\u064A\u0648\u062A\u064A\u0648\u0628 \u0645\u0634 \u0645\u0633\u062A\u0644\u0645 \u0627\u0644\u0628\u062B (\u0627\u0644\u0645\u0641\u062A\u0627\u062D \u0623\u0648 \u0627\u0644\u0628\u062B \u0646\u0641\u0633\u0647 \u0645\u0634 \u0645\u0641\u062A\u0648\u062D)",r.since=new Date().toISOString()),$("\u064A\u0648\u062A\u064A\u0648\u0628 \u0645\u0627 \u0623\u0643\u0651\u062F\u0634 \u0627\u0633\u062A\u0642\u0628\u0627\u0644 \u0627\u0644\u0628\u062B. \u0631\u0627\u062C\u0639 \u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B \u0648\u062D\u0627\u0644\u0629 \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u064A\u0648\u062A\u064A\u0648\u0628."),c.legs.filter(a=>a.status!=="error").length||(c.errorCode="youtube_not_receiving",c.error="\u064A\u0648\u062A\u064A\u0648\u0628 \u0645\u0634 \u0628\u064A\u0633\u062A\u0642\u0628\u0644 \u0627\u0644\u0628\u062B. \u0631\u0627\u062C\u0639 \u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B \u0648\u0627\u0641\u062A\u062D \u0627\u0644\u0628\u062B \u0645\u0646 \u064A\u0648\u062A\u064A\u0648\u0628 \u0627\u0633\u062A\u0648\u062F\u064A\u0648.",qe("youtube",{code:"youtube_not_receiving",message:c.error}))}}async function Ts(){let e=null;try{e=P.getActiveBroadcast()}catch{e=null}if(!e||!e.sourceUrl)return;let t=Array.isArray(e.targets)&&e.targets.length?e.targets.map(a=>Pe(a)):e.rtmpUrl&&e.streamKey?[Pe({id:e.destinationId||"legacy",name:e.destinationName||"\u0627\u0644\u0648\u062C\u0647\u0629",platform:e.platform,serverUrl:e.rtmpUrl,key:e.streamKey})]:[];if(t=t.filter(a=>!Le(a)),!t.length){$("\u0633\u062C\u0644 \u0627\u0644\u0628\u062B \u0627\u0644\u0642\u062F\u064A\u0645 \u0645\u0641\u064A\u0647\u0648\u0634 \u0648\u062C\u0647\u0629 \u0635\u0627\u0644\u062D\u0629\u060C \u0645\u0634 \u0647\u0633\u062A\u0643\u0645\u0644\u0647");try{P.clearActiveBroadcast()}catch{}return}let n=e.endAt?new Date(e.endAt).getTime():0;if(e.endAt&&n<=Date.now()){$("\u0648\u0642\u062A \u0646\u0647\u0627\u064A\u0629 \u0627\u0644\u0628\u062B \u0627\u0644\u0644\u064A \u0643\u0627\u0646 \u0634\u063A\u0627\u0644 \u0639\u062F\u0651\u0649\u060C \u0645\u0634 \u0647\u0633\u062A\u0643\u0645\u0644\u0647");try{P.clearActiveBroadcast()}catch{}try{P.addBroadcastRecord({startedAt:e.startedAt||new Date().toISOString(),endedAt:new Date().toISOString(),durationSec:0,title:e.title||null,mode:e.mode||null,sourceName:e.sourceName||null,destinations:t.map(a=>a.name),result:"expired",reason:"\u0648\u0642\u062A \u0627\u0644\u0646\u0647\u0627\u064A\u0629 \u0639\u062F\u0651\u0649 \u0648\u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0643\u0627\u0646 \u0645\u0642\u0641\u0648\u0644"})}catch{}return}let r=null;try{r=Ir.prepare(P.getSettings(),P.listTickerItems())}catch(a){$("\u0627\u0644\u0644\u0648\u062C\u0648 \u0645\u0634 \u062C\u0627\u0647\u0632: "+J.line(a.message,200))}let i=Number(process.env.RESUME_DELAY_MS||8e3);$("\u0644\u0642\u064A\u062A \u0628\u062B \u0643\u0627\u0646 \u0634\u063A\u0627\u0644 \u0642\u0628\u0644 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u062A\u0634\u063A\u064A\u0644. \u0647\u0633\u062A\u0643\u0645\u0644\u0647 \u0639\u0644\u0649 "+t.length+" \u0648\u062C\u0647\u0629 \u0628\u0639\u062F "+Math.round(i/1e3)+" \u062B\u0627\u0646\u064A\u0629..."),c.status="starting",c.mode=e.mode||"direct",c.title=e.title||null,c.sourceName=e.sourceName||null,c.destinationName=t.map(a=>a.name).join(" + "),c.broadcastId=e.broadcastId||null,c.streamId=e.streamId||null,c.watchUrl=e.watchUrl||null,c.startedAt=e.startedAt?new Date(e.startedAt):new Date,c.endAt=e.endAt?new Date(e.endAt):null,c.error=null,c.errorCode=null,c.stats={disconnects:0,attempts:0,connectMs:null,bytesOut:0},q=!1,Ue=!1,c.overlay=r?r.describe:null,await Er(i);try{let a={sourceUrl:await ytResolveSourceUrl(e.sourceUrl),targets:t,plan:r};H=a,be(a),$("\u0628\u0633\u062A\u0643\u0645\u0644 \u0627\u0644\u0628\u062B \u0639\u0644\u0649: "+t.map(l=>l.name).join(" + ")),e.streamId&&e.mode==="full"&&zr(e.streamId,e.broadcastId),Br()}catch(a){c.errorCode="resume_failed",c.error=J.line(a.message,300),await ve("error",c.error)}}function _s(){if(q=!0,pn(),K){try{K.kill("SIGTERM")}catch{}setTimeout(()=>{try{K&&K.kill("SIGKILL")}catch{}},1500)}}function Br(){if(!c.endAt)return;let e=c.endAt.getTime()-Date.now();e>0?(an=setTimeout(()=>{dn("\u0648\u0635\u0644 \u0648\u0642\u062A \u0627\u0644\u0646\u0647\u0627\u064A\u0629")},e),$("\u0647\u064A\u0648\u0642\u0641 \u0644\u0648\u062D\u062F\u0647 \u0627\u0644\u0633\u0627\u0639\u0629 "+ss(c.endAt)+" \u0628\u062A\u0648\u0642\u064A\u062A \u0627\u0644\u0642\u0627\u0647\u0631\u0629")):($("\u0648\u0642\u062A \u0627\u0644\u0646\u0647\u0627\u064A\u0629 \u0639\u062F\u0651\u0649\u060C \u0647\u0648\u0642\u0641 \u062D\u0627\u0644\u064B\u0627"),dn("\u0648\u0642\u062A \u0627\u0644\u0646\u0647\u0627\u064A\u0629 \u0639\u062F\u0651\u0649"))}Fr.exports={start:$s,stop:dn,snapshot:ms,busy:xt,resumeOnBoot:Ts,pauseForRestart:_s,encodeArgs:Dr,copyArgs:Nr,keyProblem:Cr,destinationProblem:Le,fallbackImage:jr,fallbackPossible:kt}});var Jr=B((ac,Vr)=>{"use strict";var fn=require("crypto"),St=60*1e3,mn=60*St,Hr=24*mn;function Is(e){let t=e||{},n=Number(t.max||5),r=Number(t.windowMs||10*St),i=Number(t.blockMs||15*St),a=Number(t.maxKeys||2e4),l=new Map;function d(u){if(!(l.size<a)){for(let[f,s]of l)(s.blockedUntil>0?s.blockedUntil:s.first+r)<=u&&l.delete(f);for(;l.size>=a;){let f=l.keys().next();if(f.done)break;l.delete(f.value)}}}return{attempt(u,f){let s=typeof f=="number"?f:Date.now(),o=l.get(u);if(o&&o.blockedUntil>0){if(s<o.blockedUntil)return{allowed:!1,remaining:0,retryAfterMs:o.blockedUntil-s};l.delete(u),o=void 0}return o&&s-o.first>=r&&(l.delete(u),o=void 0),o||(d(s),o={first:s,count:0,blockedUntil:0},l.set(u,o)),o.count+=1,o.count>n?(o.blockedUntil=s+i,{allowed:!1,remaining:0,retryAfterMs:i}):{allowed:!0,remaining:n-o.count,retryAfterMs:0}},peek(u,f){let s=typeof f=="number"?f:Date.now(),o=l.get(u);return o?o.blockedUntil>0?s<o.blockedUntil?{blocked:!0,remaining:0,retryAfterMs:o.blockedUntil-s}:{blocked:!1,remaining:n,retryAfterMs:0}:s-o.first>=r?{blocked:!1,remaining:n,retryAfterMs:0}:{blocked:!1,remaining:Math.max(0,n-o.count),retryAfterMs:0}:{blocked:!1,remaining:n,retryAfterMs:0}},reset(u){l.delete(u)},resetAll(){l.clear()},size(){return l.size}}}function Wr(e,t){return!e||!t?"":fn.createHmac("sha256",String(e)).update("csrf:"+String(t)).digest("base64url")}function Gr(e,t){if(typeof e!="string"||typeof t!="string")return!1;let n=Buffer.from(e),r=Buffer.from(t);return n.length!==r.length||n.length===0?!1:fn.timingSafeEqual(n,r)}function As(e,t,n){let r=Wr(e,t);return r?Gr(r,n):!1}function Ms(e,t){let n=t||{},r=Array.isArray(n.allowedOrigins)?n.allowedOrigins:[],i=e&&e.headers||{},a=String(i.host||"").toLowerCase();if(String(i["sec-fetch-site"]||"").toLowerCase()==="cross-site")return{ok:!1,missing:!1,reason:"cross-site request"};function d(f){let s;try{s=new URL(f)}catch{return{ok:!1,missing:!1,reason:"malformed origin"}}let o=s.origin.toLowerCase();for(let p of r)if(String(p).toLowerCase().replace(/\/$/,"")===o)return{ok:!0,missing:!1};return a&&s.host.toLowerCase()===a?{ok:!0,missing:!1}:{ok:!1,missing:!1,reason:"origin "+o+" does not match host "+a}}let u=i.origin;return u?String(u)==="null"?{ok:!1,missing:!1,reason:"opaque origin"}:d(String(u)):i.referer?d(String(i.referer)):{ok:!1,missing:!0,reason:"no Origin or Referer"}}function Kr(e,t,n){let r=n||{},i=[String(e)+"="+String(t)];return i.push("Path="+(r.path||"/")),r.domain&&i.push("Domain="+r.domain),typeof r.maxAgeSeconds=="number"&&i.push("Max-Age="+Math.max(0,Math.floor(r.maxAgeSeconds))),r.expires&&i.push("Expires="+new Date(r.expires).toUTCString()),r.httpOnly!==!1&&i.push("HttpOnly"),r.secure&&i.push("Secure"),i.push("SameSite="+(r.sameSite||"Lax")),i.join("; ")}function Es(e,t){return Kr(e,"",Object.assign({},t||{},{maxAgeSeconds:0}))}function Cs(e,t){let n=String(t&&t.COOKIE_SECURE||"").trim().toLowerCase();if(["1","true","on","yes"].includes(n))return!0;if(["0","false","off","no"].includes(n))return!1;let r=e&&e.headers||{},i=String(r["x-forwarded-proto"]||"").split(",")[0].trim().toLowerCase();return i==="https"?!0:i==="http"?!1:!!(e&&e.socket&&e.socket.encrypted)}function Os(e){let t=e||{},n=Number(t.absoluteTtlMs||7*Hr),r=Number(t.idleTtlMs||24*mn);return{absoluteTtlMs:n,idleTtlMs:r}}function qr(e,t){if(!e)return 0;let n=Number(e.iat||0),r=Number(e.seen||n),i=n?n+t.absoluteTtlMs:0,a=r?r+t.idleTtlMs:0;return i?a?Math.min(i,a):i:a}function js(e,t,n){if(!e||!(e.sid||e.id))return!1;let r=typeof n=="number"?n:Date.now(),i=qr(e,t);return!(!i||r>=i)}function Ns(){return fn.randomBytes(32).toString("base64url")}Vr.exports={DAY:Hr,HOUR:mn,MINUTE:St,checkRequestOrigin:Ms,clearCookie:Es,createRateLimiter:Is,csrfToken:Wr,newSessionId:Ns,requestIsSecure:Cs,serializeCookie:Kr,sessionExpiresAt:qr,sessionIsValid:js,sessionPolicy:Os,timingSafeEqualStrings:Gr,verifyCsrf:As}});var Qr=B((sc,Zr)=>{"use strict";var ee=me(),Yr=un(),Ds=Number(process.env.SCHEDULE_CHECK_MS||2e4),Us=600*1e3,Re=null,gn=!1;function Xr(e,t,n){let r=!!(e.googleClientId&&e.googleClientSecret),i=Array.isArray(n)?n.length>0:!1;return r&&t&&i?"full":i?"direct":r?"oauth-needed":"none"}async function hn(){if(!gn){gn=!0;try{let e=Date.now();for(let t of ee.listSchedules()){if(t.status!=="pending")continue;let n=new Date(t.startAt).getTime();if(!n||n>e)continue;if(e-n>Us){ee.updateSchedule(t.id,{status:"missed",note:"\u0641\u0627\u062A \u0645\u0648\u0639\u062F\u0647 \u0648\u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0643\u0627\u0646 \u0645\u0634\u063A\u0648\u0644"});continue}if(Yr.busy()){ee.updateSchedule(t.id,{status:"skipped",note:"\u0643\u0627\u0646 \u0641\u064A\u0647 \u0628\u062B \u0634\u063A\u0627\u0644 \u0641\u064A \u0646\u0641\u0633 \u0627\u0644\u0648\u0642\u062A"});continue}let r=ee.getSource(t.sourceId),i=ee.getDestination(t.destinationId);if(!r||!i){ee.updateSchedule(t.id,{status:"skipped",note:"\u0627\u0644\u0645\u0635\u062F\u0631 \u0623\u0648 \u0627\u0644\u0648\u062C\u0647\u0629 \u0627\u062A\u0645\u0633\u062D\u0648\u0627"});continue}let a=ee.getSettings(),l=Xr(a,ee.getAuth(),ee.listDestinations()),d=i.platform==="youtube"&&l==="full";try{await Yr.start({mode:d?"full":"direct",destination:i,source:r,title:t.title||a.videoTitle||"\u0628\u062B \u0645\u0628\u0627\u0634\u0631",description:a.videoDescription||"",privacy:t.privacy==="unlisted"?"unlisted":"public",endAt:t.endAt?new Date(t.endAt):null,thumbnail:ee.getVideoThumb()}),ee.updateSchedule(t.id,{status:"started",firedAt:new Date().toISOString()})}catch(u){ee.updateSchedule(t.id,{status:"failed",note:String(u&&u.message?u.message:u).slice(0,200)})}}}finally{gn=!1}}}function Ls(){Re||(Re=setInterval(()=>{hn().catch(()=>{})},Ds),Re.unref(),setTimeout(()=>{hn().catch(()=>{})},5e3).unref())}function Ps(){Re&&clearInterval(Re),Re=null}Zr.exports={start:Ls,stop:Ps,tick:hn,modeFor:Xr}});var oi=B((lc,ii)=>{"use strict";var Rs=require("dns"),bn=require("net"),ti=new Set(["http:","https:","rtmp:","rtmps:","rtsp:","rtsps:","srt:","udp:"]),ni=new Set(["file:","concat:","pipe:","data:","crypto:","subfile:","cache:","async:","fd:","gopher:","tcp:","unix:","sftp:","smb:","ftp:","ftps:","bluray:","dvd:","lavfi:","movie:"]);function ei(e){let t=e.split(".").map(Number);return(t[0]<<24>>>0)+(t[1]<<16)+(t[2]<<8)+t[3]}function zs(e,t,n){let r=n===0?0:4294967295<<32-n>>>0;return(ei(e)&r)===(ei(t)&r)}var Bs=[["0.0.0.0",8],["10.0.0.0",8],["100.64.0.0",10],["127.0.0.0",8],["169.254.0.0",16],["172.16.0.0",12],["192.0.0.0",24],["192.0.2.0",24],["192.88.99.0",24],["192.168.0.0",16],["198.18.0.0",15],["198.51.100.0",24],["203.0.113.0",24],["224.0.0.0",4],["240.0.0.0",4]];function yn(e){for(let[t,n]of Bs)if(zs(e,t,n))return!0;return!1}function ri(e){let t=String(e).toLowerCase().split("%")[0];if(t==="::1"||t==="::"||t.startsWith("fe80")||t.startsWith("fc")||t.startsWith("fd")||t.startsWith("ff"))return!0;let n=t.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);return n?yn(n[1]):!1}function vn(e){return bn.isIPv4(e)?yn(e):bn.isIPv6(e)?ri(e):!1}function Fs(e){return String(e||"").replace(/^\[/,"").replace(/\]$/,"")}function Hs(e){let t=String(e||"").toLowerCase().replace(/\.$/,"");return!!(t==="localhost"||t.endsWith(".localhost")||t==="metadata"||t==="metadata.google.internal"||t.endsWith(".internal")||t.endsWith(".local"))}async function Ws(e,t){let n=t||{},r=String(e??"").trim();if(!r)return{ok:!1,code:"empty",reason:"\u0631\u0627\u0628\u0637 \u0627\u0644\u0645\u0635\u062F\u0631 \u0641\u0627\u0636\u064A"};if(r.length>4096)return{ok:!1,code:"too_long",reason:"\u0627\u0644\u0631\u0627\u0628\u0637 \u0637\u0648\u064A\u0644 \u062C\u062F\u064B\u0627"};if(/[\u0000-\u001f\u007f]/.test(r))return{ok:!1,code:"control_chars",reason:"\u0627\u0644\u0631\u0627\u0628\u0637 \u0641\u064A\u0647 \u062D\u0631\u0648\u0641 \u062A\u062D\u0643\u0645"};if(r.startsWith("-"))return{ok:!1,code:"option_injection",reason:"\u0627\u0644\u0631\u0627\u0628\u0637 \u0645\u064A\u0646\u0641\u0639\u0634 \u064A\u0628\u062F\u0623 \u0628\u0634\u0631\u0637\u0629"};if(!/^[a-zA-Z][a-zA-Z0-9+.\-]*:/.test(r))return{ok:!1,code:"no_scheme",reason:"\u0627\u0644\u0645\u0635\u062F\u0631 \u0644\u0627\u0632\u0645 \u064A\u0628\u0642\u0649 \u0631\u0627\u0628\u0637 \u0643\u0627\u0645\u0644 \u0628\u064A\u0628\u062F\u0623 \u0628\u0640 https:// \u0623\u0648 rtmp://"};let i;try{i=new URL(r)}catch{return{ok:!1,code:"malformed",reason:"\u0627\u0644\u0631\u0627\u0628\u0637 \u0645\u0634 \u0635\u062D\u064A\u062D"}}let a=i.protocol.toLowerCase();if(ni.has(a))return{ok:!1,code:"blocked_protocol",reason:"\u0627\u0644\u0628\u0631\u0648\u062A\u0648\u0643\u0648\u0644 "+a+" \u0645\u0645\u0646\u0648\u0639 \u0643\u0645\u0635\u062F\u0631 \u0628\u062B"};if(!ti.has(a))return{ok:!1,code:"unsupported_protocol",reason:"\u0627\u0644\u0628\u0631\u0648\u062A\u0648\u0643\u0648\u0644 "+a+" \u0645\u0634 \u0645\u062F\u0639\u0648\u0645 \u0643\u0645\u0635\u062F\u0631 \u0628\u062B"};let l=Fs(i.hostname);if(!l)return{ok:!1,code:"no_host",reason:"\u0627\u0644\u0631\u0627\u0628\u0637 \u0645\u0641\u064A\u0647\u0648\u0634 \u0627\u0633\u0645 \u0633\u064A\u0631\u0641\u0631"};if((n.allowedHosts?(Array.isArray(n.allowedHosts)?n.allowedHosts:String(n.allowedHosts).split(",")).map(u=>String(u).trim().toLowerCase()).filter(Boolean):[]).includes(l.toLowerCase()))return{ok:!0,url:i.toString(),host:l};if(!n.allowPrivate){if(Hs(l))return{ok:!1,code:"local_host",reason:"\u0623\u0633\u0645\u0627\u0621 \u0627\u0644\u0633\u064A\u0631\u0641\u0631\u0627\u062A \u0627\u0644\u0645\u062D\u0644\u064A\u0629 \u0648\u0627\u0644\u062F\u0627\u062E\u0644\u064A\u0629 \u0645\u0645\u0646\u0648\u0639\u0629 \u0643\u0645\u0635\u062F\u0631"};if(bn.isIP(l)){if(vn(l))return{ok:!1,code:"private_ip",reason:"\u0639\u0646\u0627\u0648\u064A\u0646 \u0627\u0644\u0634\u0628\u0643\u0629 \u0627\u0644\u062F\u0627\u062E\u0644\u064A\u0629 \u0645\u0645\u0646\u0648\u0639\u0629 \u0643\u0645\u0635\u062F\u0631"}}else{let u=[];try{u=await Rs.promises.lookup(l,{all:!0,verbatim:!0})}catch{return{ok:!1,code:"dns_failed",reason:"\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u0644\u0627\u0642\u064A \u0627\u0644\u0633\u064A\u0631\u0641\u0631 "+l}}if(!u.length)return{ok:!1,code:"dns_failed",reason:"\u0627\u0644\u0633\u064A\u0631\u0641\u0631 "+l+" \u0645\u0634 \u0628\u064A\u0631\u062C\u0639 \u0623\u064A \u0639\u0646\u0648\u0627\u0646"};for(let f of u)if(vn(f.address))return{ok:!1,code:"private_ip",reason:"\u0627\u0644\u0633\u064A\u0631\u0641\u0631 "+l+" \u0628\u064A\u0634\u0627\u0648\u0631 \u0639\u0644\u0649 \u0639\u0646\u0648\u0627\u0646 \u062F\u0627\u062E\u0644\u064A"}}}return{ok:!0,url:i.toString(),host:l}}ii.exports={ALLOWED_PROTOCOLS:ti,BLOCKED_PROTOCOLS:ni,isPrivateAddress:vn,isPrivateIPv4:yn,isPrivateIPv6:ri,validateSourceUrl:Ws}});var li=B((cc,si)=>{"use strict";function Gs(e){let t=2;for(;t+9<e.length;){if(e[t]!==255){t+=1;continue}let n=e[t+1],r=e.readUInt16BE(t+2);if(n>=192&&n<=207&&n!==196&&n!==200&&n!==204)return{height:e.readUInt16BE(t+5),width:e.readUInt16BE(t+7)};if(r<2)break;t+=2+r}return{width:0,height:0}}function ai(e){if(!Buffer.isBuffer(e)||e.length<12)return null;if(e[0]===137&&e[1]===80&&e[2]===78&&e[3]===71&&e[4]===13&&e[5]===10&&e[6]===26&&e[7]===10)return{type:"image/png",ext:".png",width:e.readUInt32BE(16),height:e.readUInt32BE(20)};if(e[0]===255&&e[1]===216&&e[2]===255){let n=Gs(e);return{type:"image/jpeg",ext:".jpg",width:n.width,height:n.height}}let t=e.slice(0,6).toString("latin1");return t==="GIF87a"||t==="GIF89a"?{type:"image/gif",ext:".gif",width:e.readUInt16LE(6),height:e.readUInt16LE(8)}:e.slice(0,4).toString("latin1")==="RIFF"&&e.slice(8,12).toString("latin1")==="WEBP"?{type:"image/webp",ext:".webp",width:0,height:0}:e[0]===66&&e[1]===77?{type:"image/bmp",ext:".bmp",width:e.readInt32LE(18),height:Math.abs(e.readInt32LE(22))}:null}function Ks(e){let t=e.slice(0,512).toString("utf8").trimStart().toLowerCase();return t.startsWith("<svg")||t.startsWith("<?xml")||t.startsWith("<!doctype")||t.startsWith("<html")}function qs(e,t){let n=t||{},r=Number(n.maxBytes||8388608),i=n.allowedTypes||["image/png","image/jpeg","image/webp"];if(!Buffer.isBuffer(e)||e.length===0)return{ok:!1,reason:"\u0627\u0644\u0645\u0644\u0641 \u0641\u0627\u0636\u064A"};if(e.length>r)return{ok:!1,reason:"\u0627\u0644\u0635\u0648\u0631\u0629 \u0623\u0643\u0628\u0631 \u0645\u0646 "+Math.round(r/(1024*1024))+" \u0645\u064A\u062C\u0627"};if(Ks(e))return{ok:!1,reason:"\u0645\u0644\u0641\u0627\u062A SVG \u0648HTML \u0645\u0634 \u0628\u062A\u062A\u0642\u0628\u0644 \u0643\u0635\u0648\u0631\u0629"};let a=ai(e);return a?i.includes(a.type)?a.width>8192||a.height>8192?{ok:!1,reason:"\u0623\u0628\u0639\u0627\u062F \u0627\u0644\u0635\u0648\u0631\u0629 \u0623\u0643\u0628\u0631 \u0645\u0646 8192 \u0628\u0643\u0633\u0644"}:{ok:!0,type:a.type,ext:a.ext,width:a.width,height:a.height}:{ok:!1,reason:"\u0646\u0648\u0639 \u0627\u0644\u0635\u0648\u0631\u0629 "+a.type+" \u0645\u0634 \u0645\u0642\u0628\u0648\u0644 \u0647\u0646\u0627"}:{ok:!1,reason:"\u0645\u062D\u062A\u0648\u0649 \u0627\u0644\u0645\u0644\u0641 \u0645\u0634 \u0635\u0648\u0631\u0629 \u0645\u0639\u0631\u0648\u0641\u0629 (PNG \u0623\u0648 JPG \u0623\u0648 WebP)"}}si.exports={LIMIT_BYTES:8388608,MAX_DIMENSION:8192,sniff:ai,validateImage:qs}});var vi=B((dc,bi)=>{"use strict";function m(e){return String(e??"").replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t])}var fi={idle:"\u0645\u062A\u0648\u0642\u0641",starting:"\u0628\u064A\u062A\u062D\u0636\u0651\u0631",connecting:"\u0628\u064A\u0648\u0635\u0644 \u0644\u0644\u0648\u062C\u0647\u0627\u062A",live:"\u0645\u0628\u0627\u0634\u0631",fallback:"\u0634\u0627\u0634\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631",reconnecting:"\u0628\u064A\u0639\u064A\u062F \u0627\u0644\u0627\u062A\u0635\u0627\u0644",stopping:"\u0628\u064A\u0648\u0642\u0641",error:"\u062E\u0637\u0623"},mi={idle:"grey",starting:"amber",connecting:"amber",live:"green",fallback:"amber",reconnecting:"amber",stopping:"amber",error:"red"},gi={connecting:"\u062C\u0627\u0631\u064A \u0627\u0644\u0627\u062A\u0635\u0627\u0644",live:"\u0645\u062A\u0635\u0644",reconnecting:"\u0628\u064A\u0639\u064A\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629",error:"\u062E\u0637\u0623",stopped:"\u0645\u062A\u0648\u0642\u0641"};function hi(e){return e==="error"?"bad":e==="stopped"?"idle":e==="reconnecting"?"warn":"good"}var ci={live:'<circle cx="12" cy="12" r="2.4"/><path d="M7.6 7.6a6.2 6.2 0 0 0 0 8.8M16.4 7.6a6.2 6.2 0 0 1 0 8.8M4.7 4.7a10.3 10.3 0 0 0 0 14.6M19.3 4.7a10.3 10.3 0 0 1 0 14.6"/>',sources:'<path d="M8.5 6.5h11M8.5 12h11M8.5 17.5h11"/><circle cx="4.2" cy="6.5" r="1.1"/><circle cx="4.2" cy="12" r="1.1"/><circle cx="4.2" cy="17.5" r="1.1"/>',clock:'<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.1 2"/>',copy:'<rect x="9" y="9" width="11" height="11" rx="2.6"/><path d="M6.6 15H5.4A1.4 1.4 0 0 1 4 13.6V5.4A1.4 1.4 0 0 1 5.4 4h8.2A1.4 1.4 0 0 1 15 5.4v1.2"/>',check:'<circle cx="12" cy="12" r="9"/><path d="M8.2 12.4l2.6 2.6 5-5.4"/>',alert:'<circle cx="12" cy="12" r="9"/><path d="M12 7.6v5.6M12 16.4v.1"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11.2v5M12 8v.1"/>',church:'<path d="M12 3.2v4M10 5.2h4M4.8 20.8v-6.6L12 9.6l7.2 4.6v6.6z"/><path d="M9.8 20.8v-3.6h4.4v3.6"/>',plus:'<path d="M12 5.5v13M5.5 12h13"/>',edit:'<path d="M15.6 4.6l3.8 3.8L9.2 18.6l-4.4.6.6-4.4z"/>',trash:'<path d="M4.8 7h14.4M9.4 7V4.8h5.2V7M6.6 7l.9 12.2h9l.9-12.2"/>',stop:'<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',play:'<rect x="3" y="5.5" width="18" height="13" rx="4"/><path d="M10.2 9.4l5 2.6-5 2.6z"/>',calendar:'<rect x="4" y="5.6" width="16" height="14.4" rx="2.4"/><path d="M4 10h16M8.4 3.6v4M15.6 3.6v4"/>',key:'<circle cx="8.6" cy="12" r="3.6"/><path d="M12.2 12h8M17.6 12v3M20 12v2.4"/>',settings:'<path d="M4 7h9M17.6 7H20M4 17h2.4M11 17h9"/><circle cx="15" cy="7" r="2.3"/><circle cx="7" cy="17" r="2.3"/>',users:'<circle cx="9" cy="8.4" r="3.4"/><path d="M3.4 19.2c0-3.1 2.5-5.2 5.6-5.2s5.6 2.1 5.6 5.2"/><path d="M16.2 5.6a3 3 0 0 1 0 5.8M17.6 19.2c0-2.4-.8-4-2.2-5"/>',link:'<path d="M10.4 13.6a3.6 3.6 0 0 0 5.1 0l2.6-2.6a3.6 3.6 0 0 0-5.1-5.1l-1.2 1.2"/><path d="M13.6 10.4a3.6 3.6 0 0 0-5.1 0l-2.6 2.6a3.6 3.6 0 0 0 5.1 5.1l1.2-1.2"/>',shield:'<path d="M12 3.4l7.2 2.8v5.3c0 4.2-2.9 7.4-7.2 9.1-4.3-1.7-7.2-4.9-7.2-9.1V6.2z"/><path d="M9.2 12.2l2 2 3.6-4"/>',external:'<path d="M14.2 4.8h5v5M19.2 4.8l-7.4 7.4"/><path d="M18.4 14v4.2a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 18.2V7.4a1.8 1.8 0 0 1 1.8-1.8H10"/>',warn:'<path d="M12 4.2l8.4 15H3.6z"/><path d="M12 10v4.2M12 17v.1"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.8.5-1.2 1-1.2 2M12 17v.1"/>',download:'<path d="M12 4.6v10.2M8.2 11l3.8 3.8L15.8 11"/><path d="M4.6 18.4h14.8"/>',chart:'<path d="M4.5 19.5h15"/><rect x="6" y="11" width="3.2" height="6" rx="1"/><rect x="11" y="7" width="3.2" height="10" rx="1"/><rect x="16" y="13.5" width="3.2" height="3.5" rx="1"/>',youtube:'<rect x="2.6" y="5.6" width="18.8" height="12.8" rx="4"/><path d="M10.4 9.4l5 2.6-5 2.6z"/>',chevron:'<path d="M8.6 10.2l3.4 3.4 3.4-3.4"/>',home:'<path d="M4.4 11.2L12 4.6l7.6 6.6"/><path d="M6.4 10.4V19a1 1 0 0 0 1 1h3.4v-4.6h2.4V20h3.4a1 1 0 0 0 1-1v-8.6"/>',bell:'<path d="M12 4.2a5.4 5.4 0 0 1 5.4 5.4c0 4.2 1.6 5.6 1.6 5.6H5s1.6-1.4 1.6-5.6A5.4 5.4 0 0 1 12 4.2z"/><path d="M10.1 18.3a2 2 0 0 0 3.8 0"/>',menu:'<path d="M4.5 7.5h15M4.5 12h15M4.5 16.5h15"/>',pause:'<rect x="7" y="5.5" width="3.6" height="13" rx="1.3"/><rect x="13.4" y="5.5" width="3.6" height="13" rx="1.3"/>',facebook:'<path d="M15.2 8.6h2.1V5.6h-2.3c-2.2 0-3.6 1.4-3.6 3.7v1.9H9v3h2.4v6.2h3v-6.2h2.2l.4-3h-2.6V9.7c0-.8.3-1.1.8-1.1z"/>'};function g(e,t){let n=ci[e]||ci.info;return`<svg class="${t||"ico"}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${n}</svg>`}function Je(e){return String(e).padStart(2,"0")}function Vs(e){let t=Math.floor((Date.now()-new Date(e).getTime())/1e3);return t<0&&(t=0),Je(Math.floor(t/3600))+":"+Je(Math.floor(t%3600/60))+":"+Je(t%60)}function Js(e){let t=new Date(e);return Je(t.getHours())+":"+Je(t.getMinutes())}var Ys=`
*{box-sizing:border-box}
html,body{margin:0;padding:0}
:root{
  --navy:#0d2b4e;--navy-2:#12395f;--navy-3:#0a2340;
  --blue:#1f6fe0;--blue-dark:#1554b3;--blue-bg:#e7f1ff;
  --bg:#eef2f9;--panel:#fff;--line:#e3e8f2;--line-2:#eef1f7;
  --ink:#12233a;--ink-2:#3d5170;--muted:#7386a3;
  --green:#12874a;--green-bg:#e8f8ee;--green-line:#bfe9cf;
  --red:#d92d20;--red-bg:#fdecea;--red-line:#f6c9c4;
  --amber:#a15c00;--amber-bg:#fff3e2;--amber-line:#ffe0b2;
  --lav-bg:#efeaff;--lav:#7c5cff;
  --shadow:0 2px 10px rgba(16,40,80,.07),0 1px 3px rgba(16,40,80,.05);
  --radius:16px;
}
body{font-family:'Cairo','Noto Kufi Arabic','Segoe UI',Tahoma,Arial,sans-serif;background:var(--bg);color:var(--ink);line-height:1.6;-webkit-text-size-adjust:100%}
a{color:var(--blue)}
.ico{width:18px;height:18px;flex:0 0 18px}

/* ===== \u0627\u0644\u0647\u064A\u0643\u0644: \u0633\u0627\u064A\u062F\u0628\u0627\u0631 \u064A\u0645\u064A\u0646 + \u0645\u0633\u0627\u062D\u0629 \u0627\u0644\u0645\u062D\u062A\u0648\u0649 ===== */
.shell{display:flex;align-items:flex-start;min-height:100vh}
.side{width:252px;flex:0 0 252px;background:linear-gradient(180deg,var(--navy-2) 0%,var(--navy) 45%,var(--navy-3) 100%);color:#fff;position:sticky;top:0;height:100vh;display:flex;flex-direction:column;padding:16px 12px 12px;z-index:60;overflow-y:auto}
.brand{display:flex;flex-direction:column;align-items:center;gap:2px;padding:2px 6px 12px;text-decoration:none;color:inherit}
.brand img{height:56px;width:auto;display:block;filter:drop-shadow(0 3px 8px rgba(0,0,0,.25))}
.brand-name{font-weight:800;font-size:19px;line-height:1.2;letter-spacing:.2px}
.brand-tag{font-size:10.5px;opacity:.72;text-align:center;line-height:1.35}
.side-nav{display:flex;flex-direction:column;gap:4px;margin-top:6px}
.nav-item{display:flex;align-items:center;gap:10px;padding:11px 13px;border-radius:11px;color:#dbe6f5;text-decoration:none;font-size:14px;font-weight:600;white-space:nowrap;transition:background .15s ease}
.nav-item .ico{width:19px;height:19px;flex:0 0 19px;opacity:.92}
.nav-item:hover{background:rgba(255,255,255,.09);color:#fff}
.nav-item.active{background:var(--blue);color:#fff;box-shadow:0 6px 16px rgba(31,111,224,.45)}
.nav-sep{height:1px;background:rgba(255,255,255,.13);margin:10px 6px}
.side-foot{margin-top:auto;padding-top:14px}
.side-card{background:linear-gradient(180deg,rgba(255,255,255,.10),rgba(255,255,255,.03));border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:12px 10px;text-align:center}
.side-card img{max-height:66px;width:auto;max-width:100%;object-fit:contain;display:block;margin:0 auto 6px;opacity:.95}
.side-card b{display:block;font-size:12.5px;font-weight:700}
.side-card span{display:block;font-size:10.5px;opacity:.7;margin-top:2px;line-height:1.35}

.workspace{flex:1;min-width:0;display:flex;flex-direction:column}
.topbar{position:sticky;top:0;z-index:40;background:#fff;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 18px;height:64px}
.topbar-side{display:flex;align-items:center;gap:10px;min-width:0}
.acct{display:flex;align-items:center;gap:9px;background:#f4f7fc;border:1px solid var(--line);border-radius:999px;padding:6px 12px 6px 8px;min-width:0;max-width:46vw}
.acct-av{width:30px;height:30px;border-radius:50%;background:var(--navy);display:flex;align-items:center;justify-content:center;flex:0 0 30px;overflow:hidden}
.acct-av img{width:100%;height:100%;object-fit:cover}
.acct-name{font-size:13px;font-weight:700;color:var(--ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.acct .ico{width:15px;height:15px;flex:0 0 15px;color:var(--muted)}
.bell{position:relative}
.bell summary{list-style:none;cursor:pointer;width:38px;height:38px;border-radius:50%;background:#f4f7fc;border:1px solid var(--line);display:flex;align-items:center;justify-content:center;color:var(--ink-2);position:relative}
.bell summary::-webkit-details-marker{display:none}
.bell-badge{position:absolute;top:-4px;right:-2px;min-width:18px;height:18px;border-radius:999px;background:var(--red);color:#fff;font-size:10.5px;font-weight:700;display:flex;align-items:center;justify-content:center;padding:0 4px}
.bell-panel{position:absolute;top:calc(100% + 8px);right:0;left:auto;width:min(320px,86vw);max-height:min(70vh,420px);overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:0 14px 34px rgba(16,40,80,.18);padding:10px;z-index:70}
.bell-panel h4{margin:2px 4px 8px;font-size:12.5px;color:var(--muted);font-weight:700}
.bell-row{display:flex;gap:8px;align-items:flex-start;padding:8px;border-radius:10px;font-size:12.5px;line-height:1.5;color:var(--ink-2)}
.bell-row+.bell-row{border-top:1px solid var(--line-2)}
.bell-row .ico{width:15px;height:15px;flex:0 0 15px;margin-top:2px}
.bell-row.bad .ico{color:var(--red)}
.bell-row.warn .ico{color:#c47f00}
.bell-row.ok .ico{color:var(--green)}
.bell-empty{font-size:12.5px;color:var(--muted);padding:8px 6px}
.hamburger{display:none;width:38px;height:38px;border-radius:11px;background:#f4f7fc;border:1px solid var(--line);align-items:center;justify-content:center;color:var(--ink-2);cursor:pointer;padding:0}
.scrim{display:none;position:fixed;inset:0;background:rgba(9,22,40,.45);z-index:55}

.tabbar{display:flex;gap:8px;padding:12px 18px 0;overflow-x:auto;scrollbar-width:none}
.tabbar::-webkit-scrollbar{display:none}
.tab{display:inline-flex;align-items:center;gap:7px;white-space:nowrap;text-decoration:none;font-size:13px;font-weight:700;color:var(--ink-2);background:#fff;border:1px solid var(--line);border-radius:999px;padding:9px 15px;box-shadow:0 1px 2px rgba(16,40,80,.04)}
.tab .ico{width:16px;height:16px;flex:0 0 16px}
.tab:hover{border-color:#c9d6ea}
.tab.active{background:var(--blue);border-color:var(--blue);color:#fff;box-shadow:0 6px 14px rgba(31,111,224,.35)}
.main{flex:1;min-width:0;padding:16px 18px 26px;max-width:1360px;width:100%}
.section{scroll-margin-top:120px}

/* ===== \u0643\u0631\u0648\u062A ===== */
.card{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow);padding:14px 16px;margin-bottom:14px;overflow:hidden}
.card-head{display:flex;align-items:center;gap:10px;margin:-14px -16px 14px;padding:11px 16px;background:linear-gradient(180deg,var(--navy-2),var(--navy));color:#fff;border-radius:var(--radius) var(--radius) 0 0}
.card-head .head-ico{width:28px;height:28px;flex:0 0 28px;border-radius:9px;background:rgba(255,255,255,.16);color:#fff;display:flex;align-items:center;justify-content:center}
.card-head .head-ico .ico{width:16px;height:16px;flex:0 0 16px}
.card-head h2{font-size:14.5px;margin:0;color:#fff;line-height:1.35;font-weight:700}
.card-sub{font-size:12px;color:rgba(255,255,255,.75);margin:1px 0 0;line-height:1.45}
.card>h2{font-size:15px;margin:0 0 12px;display:flex;align-items:center;gap:8px;color:var(--ink)}
.card>h2 .ico{color:var(--blue)}
.card-head h2 .ico{color:#fff}

/* ===== \u0643\u0631\u0648\u062A \u0627\u0644\u0623\u0631\u0642\u0627\u0645 ===== */
.statrow{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:14px}
.statcard{border-radius:var(--radius);padding:15px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:98px;border:1px solid rgba(16,40,80,.05);box-shadow:var(--shadow)}
.statcard .sc-num{font-size:30px;font-weight:800;line-height:1.1;letter-spacing:.3px;font-variant-numeric:tabular-nums}
.statcard .sc-lbl{font-size:12.5px;font-weight:600;color:var(--ink-2);opacity:.85;margin-top:2px}
.statcard .sc-ico{width:48px;height:48px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;flex:0 0 48px;box-shadow:0 6px 14px rgba(16,40,80,.16)}
.statcard .sc-ico .ico{width:24px;height:24px;flex:0 0 24px}
.statcard.lav{background:linear-gradient(135deg,#f2edff,#e8e0ff)}
.statcard.lav .sc-ico{background:var(--lav)}
.statcard.blu{background:linear-gradient(135deg,#eaf3ff,#dbeaff)}
.statcard.blu .sc-ico{background:#1877f2}
.statcard.grn{background:linear-gradient(135deg,#e9f9ef,#dcf5e6)}
.statcard.grn .sc-ico{background:#16a34a}
.statcard.amb{background:linear-gradient(135deg,#fff4e5,#ffe9cc)}
.statcard.amb .sc-ico{background:#f59e0b}
.statcard.red{background:linear-gradient(135deg,#fdecea,#fbdcd8)}
.statcard.red .sc-ico{background:var(--red)}

/* ===== \u0635\u0641\u0648\u0641 \u0627\u0644\u0635\u0641\u062D\u0629 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629 ===== */
.homerow{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px;margin-bottom:14px}
.homerow.two{grid-template-columns:340px 1fr}
.homerow>*{min-width:0}
.hero{position:relative;border-radius:var(--radius);overflow:hidden;background:radial-gradient(120% 120% at 85% 10%,#1c4f8f 0%,#0d2b4e 55%,#081c33 100%);color:#fff;padding:26px 24px;min-height:212px;display:flex;flex-direction:column;justify-content:center;gap:8px;box-shadow:var(--shadow)}
.hero:after{content:'';position:absolute;inset:0;background:radial-gradient(60% 80% at 15% 90%,rgba(31,111,224,.5),transparent 70%);pointer-events:none}
.hero img.hero-mark{position:absolute;left:18px;bottom:6px;height:170px;width:auto;opacity:.16;pointer-events:none}
.hero-t{font-size:26px;font-weight:800;line-height:1.35;position:relative;z-index:1}
.hero-d{font-size:14px;opacity:.86;position:relative;z-index:1;margin:0}
.hero .btn{margin-top:12px;align-self:flex-start;position:relative;z-index:1;background:#fff;color:var(--navy);box-shadow:0 8px 20px rgba(0,0,0,.25)}
.hero .btn:hover{background:#eef4ff}

.activity{display:flex;flex-direction:column;gap:2px}
.act-row{display:flex;align-items:center;gap:9px;padding:9px 2px;border-bottom:1px solid var(--line-2);font-size:13px}
.act-row:last-child{border-bottom:0}
.act-dot{width:9px;height:9px;border-radius:50%;flex:0 0 9px;background:#98a2b3}
.act-dot.green{background:#16a34a}.act-dot.blue{background:#1877f2}.act-dot.amber{background:#f59e0b}.act-dot.red{background:var(--red)}.act-dot.lav{background:var(--lav)}
.act-txt{flex:1 1 auto;min-width:0;color:var(--ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.act-time{font-size:11.5px;color:var(--muted);white-space:nowrap}
.morelink{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;font-weight:700;color:var(--blue);text-decoration:none;margin-top:10px}

.chrow{display:flex;align-items:center;gap:10px;padding:10px 2px;border-bottom:1px solid var(--line-2)}
.chrow:last-child{border-bottom:0}
.chrow .ci{width:38px;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center;flex:0 0 38px;background:#f4f7fc;color:var(--ink-2)}
.chrow .ci.yt{color:#ff0000}.chrow .ci.fb{color:#1877f2}
.chrow .cb{flex:1 1 auto;min-width:0}
.chrow .cn{font-size:13.5px;font-weight:700;color:var(--ink);overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.35}
.chrow .cs{font-size:11.5px;color:var(--muted)}
.urow{display:flex;align-items:center;gap:10px;padding:10px 2px;border-bottom:1px solid var(--line-2)}
.urow:last-of-type{border-bottom:0}
.uav{width:38px;height:38px;border-radius:50%;flex:0 0 38px;background:var(--navy);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px}
.uinfo{flex:1 1 auto;min-width:0}
.uname{font-size:13.5px;font-weight:700;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.usub{font-size:11.5px;color:var(--muted)}
#home-users{align-self:start}
.badge{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:700;border-radius:999px;padding:4px 10px;white-space:nowrap;flex:0 0 auto}
.badge.ok{background:var(--green-bg);color:var(--green)}
.badge.off{background:#f2f4f7;color:#667085}
.badge.warn{background:var(--amber-bg);color:var(--amber)}
.badge.live{background:var(--red);color:#fff}

.livecard{display:flex;flex-direction:column;gap:0}
.lc-thumb{position:relative;border-radius:12px;overflow:hidden;background:linear-gradient(135deg,#16324f,#0b1f36);aspect-ratio:16/9;display:flex;align-items:center;justify-content:center}
.lc-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.lc-thumb .lc-ph{color:#fff;opacity:.5;font-size:12.5px;font-weight:600}
.lc-badge{position:absolute;top:8px;right:8px;background:var(--red);color:#fff;font-size:11px;font-weight:700;border-radius:999px;padding:3px 10px;display:inline-flex;align-items:center;gap:5px}
.lc-title{font-size:15px;font-weight:800;margin:10px 0 2px;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lc-meta{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--muted)}
.lc-actions{display:flex;gap:8px;margin-top:12px}
.lc-actions .btn{flex:1 1 0}

.readiness{display:flex;flex-direction:column;gap:8px}
.rd-row{display:flex;align-items:center;gap:9px;font-size:13px;color:var(--ink-2);padding:7px 0;border-bottom:1px solid var(--line-2)}
.rd-row:last-child{border-bottom:0}
.rd-row .ico{width:17px;height:17px;flex:0 0 17px}
.rd-row.good .ico{color:var(--green)}
.rd-row.warn .ico{color:#c47f00}
.rd-row.bad .ico{color:var(--red)}
.rd-row span{flex:1 1 auto;min-width:0}

/* ===== \u0639\u0646\u0627\u0635\u0631 \u0645\u0634\u062A\u0631\u0643\u0629 ===== */
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:12px}
.stat{background:#fff;border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow);padding:13px 14px;min-width:0;display:flex;flex-direction:column;gap:8px;justify-content:space-between}
.stat-head{font-size:12.5px;color:var(--muted);display:flex;align-items:center;gap:6px;margin:0;white-space:nowrap}
.stat-head .ico{width:15px;height:15px;flex:0 0 15px}
.stat-value{font-size:26px;font-weight:800;font-variant-numeric:tabular-nums;direction:ltr;text-align:right;letter-spacing:.5px;line-height:1.1}
.stat-mid{display:flex;align-items:center;gap:8px;min-width:0}
.stat-note{font-size:11.5px;color:var(--muted);margin:0;line-height:1.4}
.statrow .stat{min-height:108px}
.pill{display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:700;padding:6px 12px;border-radius:999px;background:#eef0f3;color:#475467}
.pill.green{background:var(--green-bg);color:var(--green)}
.pill.amber{background:var(--amber-bg);color:var(--amber)}
.pill.red{background:var(--red-bg);color:#a72a1e}
.pill.blue{background:var(--blue-bg);color:#0b4fc0}
.dot{width:8px;height:8px;border-radius:50%;background:currentColor;display:inline-block;flex:0 0 8px}
.dot.red{background:#e5484d}
.dot.grey{background:#98a2b3}
.banner{display:flex;gap:10px;align-items:flex-start;border-radius:14px;padding:12px 14px;font-size:14px;font-weight:600;margin-bottom:14px;border:1px solid}
.banner .ico{width:20px;height:20px;flex:0 0 20px;margin-top:1px}
.banner b{display:block;font-weight:700}
.banner span{display:block;font-weight:400;font-size:13px;opacity:.9}
.banner.ok{background:var(--green-bg);border-color:var(--green-line);color:#0b5c31}
.banner.err{background:var(--red-bg);border-color:var(--red-line);color:#8f2318}
.banner.info{background:var(--blue-bg);border-color:#cddcff;color:#0b3f9e}
.banner.warn{background:var(--amber-bg);border-color:var(--amber-line);color:#7a5000}
.urlrow{display:flex;align-items:center;gap:8px;min-width:0;justify-content:flex-start}
.url{color:var(--blue);text-decoration:none;font-size:13px;direction:ltr;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:0 1 auto;min-width:0}
.url.none{color:var(--muted);direction:rtl;text-align:right}
.iconbtn{background:#f4f7fc;border:1px solid var(--line);border-radius:10px;width:34px;height:34px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:0 0 34px;color:#475467;padding:0}
.iconbtn:hover{background:#e8eef7}
.iconbtn.ok{color:var(--green);border-color:var(--green-line);background:var(--green-bg)}
.iconbtn-sm{width:28px;height:28px;flex:0 0 28px;border-radius:8px}
.iconbtn-sm .ico{width:15px;height:15px;flex:0 0 15px}
.src-line{display:flex;align-items:center;gap:6px;min-width:0;justify-content:flex-start}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:12px;padding:12px 18px;font-weight:700;font-size:15px;cursor:pointer;font-family:inherit;text-decoration:none;line-height:1.3}
.btn-primary{background:var(--blue);color:#fff;box-shadow:0 6px 16px rgba(31,111,224,.3)}
.btn-primary:hover{background:var(--blue-dark)}
.btn-primary:disabled{background:#b6c6e6;box-shadow:none;cursor:not-allowed}
.btn-danger{background:var(--red);color:#fff}
.btn-ghost{background:#f4f7fc;color:#344054;border:1px solid var(--line)}
.btn-ghost:hover{background:#e9eef5}
.btn-soft{background:var(--blue-bg);color:#0b4fc0;border:1px solid #cddcff}
.btn-block{width:100%}
.btn-sm{padding:8px 13px;font-size:13px;border-radius:10px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.field{min-width:0}
.field>label{display:block;font-size:13px;font-weight:600;color:#344054;margin-bottom:5px}
.field>label .opt{font-weight:400;color:var(--muted);font-size:12px}
.field input[type=text],.field input[type=password],.field select,.field textarea{width:100%;padding:11px 12px;border:1px solid #d3dbe8;border-radius:11px;font:inherit;font-size:15px;background:#fff;color:var(--ink)}
.field input:focus,.field select:focus,.field textarea:focus{outline:2px solid rgba(31,111,224,.22);border-color:var(--blue)}
.field textarea{min-height:76px;resize:vertical}
.hint{font-size:12px;color:var(--muted);margin:5px 0 0;line-height:1.5}
.hint b{font-weight:600;color:#475467}
.hint code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;background:#f2f4f7;border:1px solid var(--line);border-radius:6px;padding:1px 5px;direction:ltr;display:inline-block}
.pickrow{display:flex;align-items:center;gap:8px;margin-top:8px}
.pickrow input[type=datetime-local]{flex:0 0 auto;width:172px;min-width:0;padding:9px 10px;border:1px solid #d3dbe8;border-radius:11px;font:inherit;font-size:13px;background:#fff;color:inherit}
.saved-thumb{display:flex;gap:10px;align-items:center;margin-bottom:10px;padding:8px;border:1px solid #e3e8f2;border-radius:12px;background:#fafbfe}
.saved-thumb img{width:110px;height:62px;object-fit:cover;border-radius:8px;border:1px solid #dde5f1}
.saved-thumb b{font-size:13px}
.vrow{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.file-hidden{position:absolute;width:1px;height:1px;padding:0;margin:0;opacity:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.file-label{display:flex;align-items:center;justify-content:center;gap:8px;background:#f4f7fc;border:1px dashed #c3cbd8;color:#344054;border-radius:11px;padding:12px;font-weight:600;font-size:14px;cursor:pointer}
.file-label:hover{background:#e9eef5}
.file-name{font-size:12px;color:var(--muted);margin:6px 0 0}
.src{display:flex;align-items:flex-start;gap:10px;padding:11px 0;border-bottom:1px solid var(--line-2)}
.src:last-of-type{border-bottom:0}
.src-ico{width:40px;height:40px;border-radius:12px;background:var(--blue-bg);color:var(--blue);display:flex;align-items:center;justify-content:center;flex:0 0 40px}
.src-body{min-width:0;flex:1 1 auto}
.dest-actions{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;flex-wrap:wrap}
.switchline{display:flex;align-items:center;gap:7px;font-size:13px;font-weight:600;color:var(--ink-2);cursor:pointer;user-select:none;white-space:nowrap}
.switchline input{width:18px;height:18px;accent-color:var(--blue);margin:0}
.switchline.off{color:#98a2b3}
.legs{display:flex;flex-direction:column;gap:6px;margin:10px 0 0}
.leg{display:flex;align-items:center;gap:8px;font-size:13.5px;border:1px solid var(--line);border-radius:11px;padding:9px 12px;background:#fff}
.leg b{font-weight:700}
.leg span{color:#475467}
.leg.good{border-color:#b7e4c7;background:#f2fbf5}
.leg.bad{border-color:#f3b4b4;background:#fdf2f2}
.leg.bad span{color:#b42318;font-weight:600}
.leg.idle{background:#f7f8fa}
.leg.warn{border-color:var(--amber-line);background:#fffaf0}
.leg.warn span{color:#7a5000;font-weight:600}
.progbar{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11.5px;color:#475467}
.progbar b{color:var(--ink-2)}
.hist{width:100%;border-collapse:collapse;font-size:12.5px}
.hist th,.hist td{text-align:right;padding:7px 8px;border-bottom:1px solid var(--line);white-space:nowrap}
.hist th{color:#667085;font-weight:700;font-size:11.5px}
.hist td.wrap{white-space:normal}
.scrollx{overflow-x:auto}
.src-name{font-weight:700;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.src-url{font-size:12px;color:var(--muted);direction:ltr;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:52ch}
.src-actions{display:flex;gap:6px;flex:0 0 auto;margin-inline-start:6px}
.src>form{flex:0 0 auto}
.kv{margin-top:4px;font-size:12px;color:var(--muted);display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center}
.kv b{font-weight:600;color:var(--ink-2)}
.kv .mono{direction:ltr;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
details.edit{margin-top:8px}
details.edit summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--blue);font-weight:700}
details.edit summary::-webkit-details-marker{display:none}
details.edit .editbox{margin-top:10px;background:#f8fafc;border:1px solid var(--line);border-radius:12px;padding:12px}
.danger{color:#a72a1e!important}
.empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;padding:22px 14px;border:1px dashed #d3dae5;border-radius:14px;background:#fbfcfe}
.empty .empty-ico{width:44px;height:44px;border-radius:13px;background:#eef4ff;color:var(--blue);display:flex;align-items:center;justify-content:center;margin-bottom:2px}
.empty .empty-t{font-size:14px;font-weight:700;color:var(--ink-2)}
.empty .empty-d{font-size:12.5px;color:var(--muted);max-width:44ch;line-height:1.6}
.empty .btn{margin-top:8px}
pre.log{background:#0b1f36;color:#cbd5e1;border-radius:12px;padding:12px;font-size:11.5px;line-height:1.55;max-height:260px;overflow:auto;direction:ltr;text-align:left;white-space:pre-wrap;word-break:break-all;margin:0}
.log-empty{color:var(--muted);font-size:13px;margin:0}
.chip{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:#475467;background:#f5f7fa;border:1px solid var(--line);border-radius:999px;padding:5px 10px}
.chip .ico{width:14px;height:14px;flex:0 0 14px}
.chip.warn{background:var(--amber-bg);border-color:var(--amber-line);color:#7a5000}
.chip.ok{background:var(--green-bg);border-color:var(--green-line);color:#0b5c31}
.chip.blue{background:var(--blue-bg);border-color:#cddcff;color:#0b4fc0}
.chanline{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:13px;color:#475467}
.tokline{margin-top:8px}
.tokline summary{list-style:none;cursor:pointer;font-size:12.5px;color:var(--blue);font-weight:700;display:inline-flex;align-items:center;gap:6px}
.tokline summary::-webkit-details-marker{display:none}
.tokline input{width:100%;margin-top:8px;padding:10px;border:1px solid #d3dbe8;border-radius:10px;font-size:12px;direction:ltr;background:#fff;color:var(--ink)}
#stopbox{display:flex;justify-content:flex-start}
#stopbox form{width:auto!important}
.moderow{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.radios{display:flex;gap:8px;flex-wrap:wrap;margin-top:4px}
.radio{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:12px;padding:10px 13px;font-size:14px;font-weight:600;background:#fff;cursor:pointer;flex:1 1 108px;min-width:0;color:var(--ink-2)}
.radio input{accent-color:var(--blue);width:17px;height:17px;margin:0;flex:0 0 17px}
.radio:has(input:checked){border-color:var(--blue);background:var(--blue-bg);color:var(--blue-dark)}
.shotwrap{margin:12px 0 2px}
.shotbox{position:relative;max-width:460px}
.shot{width:100%;max-width:460px;height:auto;display:block;border-radius:12px;border:1px solid var(--line);background:#0b0f14;transition:opacity .15s ease}
.shotwrap .hint{margin-top:8px;max-width:460px}
.shotbusy{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:none;align-items:center;gap:7px;padding:7px 14px;border-radius:999px;background:rgba(11,15,20,.84);color:#fff;font-size:13px;font-weight:600;white-space:nowrap;pointer-events:none}
.shotbox.is-busy .shot{opacity:.5}
.shotbox.is-busy .shotbusy{display:flex}
.shotbusy i{width:7px;height:7px;border-radius:50%;background:#fff;opacity:.85;animation:shotpulse 1s ease-in-out infinite}
@keyframes shotpulse{0%,100%{opacity:.25}50%{opacity:.95}}
[hidden]{display:none!important}
.src.just{background:var(--blue-bg);transition:background .2s}
.okline{color:#067647;font-weight:600}
.errline{color:#b42318;font-weight:600}
.ovtoast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:80;max-width:calc(100% - 24px);padding:11px 16px;border-radius:12px;background:#7a1d1d;color:#fff;font-size:14px;font-weight:600;box-shadow:0 10px 26px rgba(0,0,0,.28);display:none}
.ovtoast.show{display:block}
.tick-edit{display:flex;align-items:center;gap:6px;flex:1 1 auto;min-width:0}
.tick-edit input[type=text]{width:100%;padding:9px 11px;border:1px solid #d3dbe8;border-radius:10px;font:inherit;font-size:14px;background:#fff;color:var(--ink);min-width:0}
.tick-edit input[type=text]:focus{outline:2px solid rgba(31,111,224,.22);border-color:var(--blue)}
.clearrow{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.clearrow form,.src form{width:auto;flex:0 0 auto}
.authbox{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:space-between}
.subcard{margin-top:12px;border:1px solid var(--line);border-radius:14px;padding:13px;background:#f8fafd}
.subcard h3{font-size:13.5px;margin:0 0 4px;display:flex;align-items:center;gap:8px;color:var(--ink-2)}
.subcard h3 .ico{width:16px;height:16px;flex:0 0 16px;color:var(--blue)}
.copybox{display:flex;gap:8px;align-items:center;margin-top:8px}
.copybox input{flex:1;min-width:0;padding:10px;border:1px solid #d3dbe8;border-radius:10px;font-size:12px;direction:ltr;background:#fff;color:var(--ink)}
.foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:11.5px;color:var(--muted);padding:10px 4px 18px;border-top:1px solid var(--line);margin-top:6px}
.foot .foot-tag{color:var(--blue);font-weight:700}
.login-wrap{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px;background:radial-gradient(120% 100% at 80% 0%,#dbe7fb 0%,var(--bg) 60%)}
.login-card{width:100%;max-width:420px}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}
.cards3{display:grid;grid-template-columns:1fr 1fr 2fr;gap:12px;margin-bottom:14px}

@media (max-width:1100px){
  .statrow{grid-template-columns:1fr 1fr}
  .homerow,.homerow.two{grid-template-columns:1fr 1fr}
  .homerow.two .hero{grid-column:1 / -1;order:-1}
}
@media (max-width:900px){
  .side{position:fixed;top:0;bottom:0;right:0;width:272px;height:100vh;transform:translateX(100%);transition:transform .22s ease;box-shadow:-8px 0 30px rgba(9,22,40,.28)}
  body.side-open .side{transform:none}
  body.side-open .scrim{display:block}
  .hamburger{display:inline-flex}
  .main{padding:12px 12px 24px}
  .topbar{height:58px;padding:0 12px}
  .tabbar{padding:10px 12px 0}
  .statrow,.homerow,.homerow.two,.tiles{grid-template-columns:1fr 1fr}
  .homerow.two .hero{grid-column:1 / -1;order:-1}
  .grid2{grid-template-columns:1fr}
  .steps{grid-template-columns:1fr}
  .cards3{grid-template-columns:1fr}
  .acct-name{max-width:30vw}
  .hero-t{font-size:21px}
  .statcard{min-height:88px;padding:12px}
  .statcard .sc-num{font-size:24px}
  .statcard .sc-ico{width:40px;height:40px;flex:0 0 40px}
  .statcard .sc-ico .ico{width:20px;height:20px;flex:0 0 20px}
  #stopbox form{width:100%!important}
  /* \u0644\u0648\u062D\u0629 \u0627\u0644\u062A\u0646\u0628\u064A\u0647\u0627\u062A \u0639\u0644\u0649 \u0627\u0644\u0645\u0648\u0628\u0627\u064A\u0644: \u0628\u062A\u0641\u062A\u062D \u062C\u0648\u0647 \u0627\u0644\u0634\u0627\u0634\u0629 \u062A\u062D\u062A \u0627\u0644\u062C\u0631\u0633\u060C \u0645\u0634 \u0628\u062A\u062A\u0642\u0637\u0639 \u0648\u0644\u0627 \u0628\u062A\u062E\u0631\u062C \u0628\u0631\u0647 */
  .bell-panel{position:fixed;top:64px;right:10px;left:10px;width:auto;max-width:none;max-height:calc(100vh - 84px);overflow-y:auto;overscroll-behavior:contain;z-index:120}
  .bell-panel h4{position:sticky;top:0;background:#fff;padding:4px 4px 8px;margin:0 0 6px;z-index:1}
}
@media (max-width:520px){
  .homerow,.homerow.two,.tiles{grid-template-columns:1fr}
  .statrow{grid-template-columns:1fr 1fr;gap:10px}
  .statcard{padding:11px 12px;min-height:80px}
  .statcard .sc-num{font-size:21px}
  .statcard .sc-lbl{font-size:11px}
  .statcard .sc-ico{width:34px;height:34px;flex:0 0 34px}
  .statcard .sc-ico .ico{width:17px;height:17px;flex:0 0 17px}
  .statrow .stat{min-height:0}
}
`,xn=[{key:"live",href:"/",icon:"home",label:"الرئيسية"},{key:"sources",href:"/#sources",icon:"sources",label:"مصادر البث"},{key:"channels",href:"/channels",icon:"youtube",label:"قنوات الإرسال"},{key:"overlay",href:"/overlay",icon:"church",label:"غرفة التحكم"},{key:"schedule",href:"/#schedule-card",icon:"calendar",label:"جدولة البث"},{key:"log",href:"/#log-card",icon:"clock",label:"سجل البث"},{key:"users",href:"/settings#users",icon:"users",label:"المستخدمون"},{key:"stats",href:"/stats",icon:"chart",label:"الإحصائيات"},{key:"settings",href:"/settings",icon:"settings",label:"الإعدادات"}],Xs=["live","sources","channels","overlay","schedule","stats","settings"];
var zzResetScript = "(function(){var b=document.getElementById('start-reset');if(!b)return;b.addEventListener('click',function(){if(!confirm('تمسح كل اللي مكتوب في الفورم؟ المصادر والقنوات والإعدادات مش هتتمسح.'))return;var f=document.getElementById('start-form');if(!f)return;f.reset();['title','description'].forEach(function(id){var el=document.getElementById(id);if(el)el.value='';});['end_at_text','end_at_pick'].forEach(function(id){var el=document.getElementById(id);if(el)el.value='';});var fn=document.getElementById('file-name');if(fn)fn.textContent='مفيش صورة مختارة';var c=document.querySelector('input[name=clear_thumb]');if(c)c.checked=false;var n=document.getElementById('start-reset-note');if(n){n.hidden=false;setTimeout(function(){n.hidden=true;},5000);}});})();";
var zzCss = `
/* ===== إضافات لوحة الرئيسية (معاينة) ===== */
.statcard .sc-num.ph{opacity:.40;letter-spacing:3px}
.statcard .sc-note{font-size:11px;font-weight:600;color:var(--muted);margin-top:3px;line-height:1.35}
.chart-wrap{padding:2px 0 0}
.chart-wrap svg{width:100%;height:auto;display:block;overflow:visible}
.chart-legend{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--muted);margin-top:6px;border-top:1px solid var(--line-2);padding-top:8px}
.chart-legend .chart-total{font-weight:800;color:var(--ink);font-size:15px;font-variant-numeric:tabular-nums}
.chart-empty{font-size:11.5px;color:var(--muted);text-align:center;padding:6px 0 0}
.hero.hero-lg{min-height:226px;padding:30px 26px}
.hero.hero-lg .hero-t{font-size:30px;letter-spacing:.2px}
.hero.hero-lg .hero-d{font-size:15px}
.hero .btn.btn-primary{background:var(--blue);color:#fff;box-shadow:0 10px 24px rgba(31,111,224,.45)}
.hero .btn.btn-primary:hover{background:var(--blue-dark)}
.phead{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:0 0 14px}
.phead-t{display:flex;align-items:center;gap:10px}
.phead-t .ico{width:22px;height:22px;flex:0 0 22px;color:var(--blue)}
.phead-t h1{margin:0;font-size:19px;font-weight:800}
.phead-t p{margin:1px 0 0;font-size:12px;color:var(--muted)}
@media (max-width:900px){
  .hero.hero-lg{min-height:auto;padding:22px 18px}
  .hero.hero-lg .hero-t{font-size:23px}
  .chart-legend{font-size:11px}
}
`;
function zzKpi(cls, ic, num, lbl, note, ph) {
  return '<div class="statcard ' + cls + '">' +
    '<div><div class="sc-num' + (ph ? ' ph' : '') + '">' + m(num) + '</div>' +
    '<div class="sc-lbl">' + m(lbl) + '</div>' +
    (note ? '<div class="sc-note">' + m(note) + '</div>' : '') + '</div>' +
    '<div class="sc-ico">' + g(ic) + '</div></div>';
}
function zzChart(hist, title, sub, zzW, zzH) {
  var names = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  var today = new Date(), days = [], i;
  for (i = 6; i >= 0; i--) {
    var d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    days.push({ k: d.toDateString(), lb: names[d.getDay()], sec: 0, n: 0 });
  }
  var list = hist || [];
  for (i = 0; i < list.length; i++) {
    var h = list[i];
    if (!h || !h.startedAt) continue;
    var t = new Date(h.startedAt);
    if (isNaN(t.getTime())) continue;
    var key = new Date(t.getFullYear(), t.getMonth(), t.getDate()).toDateString();
    for (var q = 0; q < days.length; q++) {
      if (days[q].k === key) { days[q].sec += Math.max(0, Number(h.durationSec) || 0); days[q].n++; break; }
    }
  }
  var totalSec = 0, maxH = 0;
  for (i = 0; i < days.length; i++) { totalSec += days[i].sec; if (days[i].sec / 3600 > maxH) maxH = days[i].sec / 3600; }
  if (maxH < 1) maxH = 1;
  var W = zzW || 340, H = zzH || 178, FS = W > 460 ? 11 : 9.5, L = 46, R = 10, T = 14, B = W > 460 ? 30 : 26;
  var plotW = W - L - R, plotH = H - T - B;
  var pts = days.map(function (x, ix) {
    var hx = x.sec / 3600;
    var px = L + (days.length === 1 ? plotW / 2 : plotW * ix / (days.length - 1));
    var py = T + plotH - (hx / maxH) * plotH;
    return { px: px, py: py, h: hx };
  });
  var line = pts.map(function (p) { return p.px.toFixed(1) + ',' + p.py.toFixed(1); }).join(' ');
  var area = line + ' ' + (L + plotW).toFixed(1) + ',' + (T + plotH).toFixed(1) + ' ' + L + ',' + (T + plotH).toFixed(1);
  var grid = [0, 0.5, 1].map(function (f) {
    var y = T + plotH - f * plotH, v = maxH * f;
    var lab = (Math.round(v * 10) / 10) + ' س';
    return '<line x1="' + L + '" y1="' + y.toFixed(1) + '" x2="' + (L + plotW) + '" y2="' + y.toFixed(1) + '" stroke="#e6ecf6" stroke-width="1" stroke-dasharray="' + (f === 0 ? '0' : '4 4') + '"/>' +
      '<text x="' + (L - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="' + FS + '" fill="#8b9bb4">' + lab + '</text>';
  }).join('');
  var xlab = days.map(function (x, ix) {
    return '<text x="' + pts[ix].px.toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="' + FS + '" fill="#8b9bb4">' + (W > 460 ? x.lb : x.lb.replace('ال', '')) + '</text>';
  }).join('');
  var dots = pts.map(function (p) {
    return '<circle cx="' + p.px.toFixed(1) + '" cy="' + p.py.toFixed(1) + '" r="3.4" fill="#fff" stroke="#1f6fe0" stroke-width="2"/>';
  }).join('');
  var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" direction="ltr" role="img" aria-label="ساعات البث في آخر 7 أيام">' +
    '<defs><linearGradient id="zzg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f6fe0" stop-opacity=".22"/><stop offset="1" stop-color="#1f6fe0" stop-opacity="0"/></linearGradient></defs>' +
    '<polygon points="' + area + '" fill="url(#zzg)"/>' + grid +
    '<polyline points="' + line + '" fill="none" stroke="#1f6fe0" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>' +
    dots + xlab + '</svg>';
  var hoursTxt = (Math.round(totalSec / 360) / 10) + ' ساعة';
  return '<div class="card"><div class="card-head"><div class="head-ico">' + g('chart') + '</div><div><h2>' + (title || 'أداء البث') + '</h2>' +
    '<p class="card-sub">' + (sub || 'ساعات البث في آخر 7 أيام') + '</p></div></div>' +
    '<div class="chart-wrap">' + svg + '</div>' +
    '<div class="chart-legend"><span>إجمالي الأسبوع</span><span class="chart-total">' + hoursTxt + '</span></div>' +
    (totalSec ? '' : '<div class="chart-empty">مفيش بثوث مسجلة في آخر 7 أيام</div>') + '</div>';
}
function zzStatsStrip(hist, sourcesN, destN) {
  var list = hist || [], totalSec = 0;
  for (var i = 0; i < list.length; i++) totalSec += Math.max(0, Number(list[i] && list[i].durationSec) || 0);
  var hours = Math.round(totalSec / 360) / 10;
  return '<div class="statrow">' +
    zzKpi('blu', 'clock', String(hours), 'ساعات البث', 'من سجل البث المحفوظ') +
    zzKpi('grn', 'live', String(list.length), 'بثوث مسجلة', list.length ? 'آخر ' + list.length + ' بث' : 'لسه مفيش بث') +
    zzKpi('lav', 'sources', String(sourcesN), 'مصادر البث', 'روابط محفوظة') +
    zzKpi('amb', 'youtube', String(destN), 'قنوات الإرسال', 'وجهات محفوظة') +
    '</div>';
}
function zzTgState(st) {
  if (!st || !st.configured) return 'الإشعارات مقفولة: مفيش توكن ولا شات متظبط، فمفيش أي رسالة هتتبعت.';
  return 'الإشعارات شغالة' + (st.source === 'file' ? ' (محفوظة من اللوحة)' : ' (من متغيرات السيرفر)') + ' — الشات: ' + st.chatId;
}
function zzTelegramCard(st, isFull) {
  st = st || { configured: false, source: 'none', chatId: '' };
  const on = !!st.configured;
  const fromFile = on && st.source === 'file';
  return '<div class="card" id="tg-card">' +
    '<div class="card-head"><div class="head-ico">' + g('bell') + '</div><div><h2>إشعارات تيليجرام</h2>' +
    '<p class="card-sub">رسالة عند بداية البث، وعند نهايته، وعند أي فشل. الإعداد هنا بياخد الأولوية على متغيرات السيرفر.</p></div></div>' +
    '<p class="hint" id="tg-state" style="margin:0 0 12px;color:' + (on ? 'var(--green)' : 'var(--muted)') + '">' + m(zzTgState(st)) + '</p>' +
    '<div class="grid2">' +
    '<div class="field"><label for="tg-token">توكن البوت (TELEGRAM_BOT_TOKEN)</label>' +
    '<input type="password" id="tg-token" dir="ltr" autocomplete="new-password" placeholder="' + (fromFile ? 'محفوظ — سيب الحقل فاضي عشان يفضل زي ما هو' : '123456789:AAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx') + '">' +
    '<p class="hint">' + (fromFile ? 'التوكن محفوظ ومش بيترجع يظهر في الصفحة. اكتب واحد جديد بس لو عايز تغيّره.' : 'بيتجاب من @BotFather على تيليجرام.') + '</p></div>' +
    '<div class="field"><label for="tg-chat">معرّف الشات (بيتعرّف لوحده)</label>' +
    '<input type="text" id="tg-chat" dir="ltr" readonly value="' + (st.chatId ? m(st.chatId) : '') + '" placeholder="لسه مش متعرّف — ابعت /start للبوت">' +
    '<p class="hint">مش محتاج تكتبه. اللوحة بتجيبه من تيليجرام لوحدها أول ما البوت يوصله رسالة.</p></div>' +
    '</div>' +
    '<p class="hint" style="margin:12px 0 0">افتح البوت في تيليجرام، ابعتله /start، وبعدين دوس «ابعت رسالة تجربة» — اللوحة هتاخد معرّف الشات لوحدها.</p>' +
    '<div class="vrow" style="margin-top:10px">' +
    '<button class="btn btn-primary btn-sm" type="button" id="tg-save">' + g('check') + 'حفظ</button>' +
    '<button class="btn btn-ghost btn-sm" type="button" id="tg-clear">' + g('trash') + 'مسح</button>' +
    '<button class="btn btn-ghost btn-sm" type="button" id="tg-test">' + g('bell') + 'ابعت رسالة تجربة</button>' +
    '</div>' +
    '<p class="hint" id="tg-out" style="margin:8px 0 0"></p>' +
    '</div>';
}
function zzRestartCard() {
  return '<div class="card" id="restart-card">' +
    '<div class="card-head"><div class="head-ico">' + g('warn') + '</div><div><h2>إعادة تشغيل اللوحة</h2>' +
    '<p class="card-sub">بتقفل العملية والمنصة بتفتحها تاني لوحدها. المصادر والقنوات والكوكيز وإعدادات تيليجرام كلها على الفوليوم، مش هتتأثر.</p></div></div>' +
    '<div class="vrow"><button class="btn btn-ghost btn-sm" type="button" id="restart-btn">' + g('warn') + 'إعادة تشغيل اللوحة</button>' +
    '<span class="hint" id="restart-out" style="margin:0"></span></div>' +
    '<p class="hint" style="margin:8px 0 0">مش هتشتغل والبث شغال أو بيبدأ — لازم توقفه الأول.</p>' +
    '</div>';
}
var zzSettingsScript = "(function(){"
  + "function el(id){return document.getElementById(id);}"
  + "function say(msg,bad){var o=el('tg-out');if(!o)return;o.textContent=msg;o.style.color=bad?'var(--red)':'var(--green)';}"
  + "function post(url,data,cb){fetch(url,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(data).toString(),credentials:'same-origin'}).then(function(r){return r.json()}).then(cb).catch(function(){cb({ok:false,error:'مش قادر أوصل للوحة'})});}"
  + "function state(st){var o=el('tg-state');if(!o||!st)return;if(!st.configured){o.textContent='الإشعارات مقفولة: مفيش توكن ولا شات متظبط، فمفيش أي رسالة هتتبعت.';o.style.color='var(--muted)';return;}o.textContent='الإشعارات شغالة'+(st.source==='file'?' (محفوظة من اللوحة)':' (من متغيرات السيرفر)')+' — الشات: '+st.chatId;o.style.color='var(--green)';}"
  + "var b=el('tg-save');if(b)b.addEventListener('click',function(){var tk=el('tg-token'),ch=el('tg-chat');b.disabled=true;post('/settings/telegram/save',{bot_token:tk?tk.value:''},function(r){b.disabled=false;if(!r.ok){say(r.error||'مش قادر أحفظ',true);return;}if(tk){tk.value='';tk.placeholder='محفوظ — سيب الحقل فاضي عشان يفضل زي ما هو';}if(ch&&r.chatId)ch.value=r.chatId;state(r.status);if(r.hint){say(r.hint,true);}else{say(r.detected?'اتحفظت، واتعرّف على الشات: '+r.chatId+'. دوس «ابعت رسالة تجربة» عشان تتأكد.':'اتحفظت. دوس «ابعت رسالة تجربة» عشان تتأكد.',false);}});});"
  + "var cl=el('tg-clear');if(cl)cl.addEventListener('click',function(){if(!confirm('تمسح إعدادات تيليجرام المحفوظة من اللوحة؟'))return;post('/settings/telegram/clear',{},function(r){state(r.status);say(r.ok?'اتمسحت. لو فيه متغيرات على السيرفر هي اللي هتشتغل.':'مش قادر',!r.ok);});});"
  + "var tb=el('tg-test');if(tb)tb.addEventListener('click',function(){tb.disabled=true;say('بيبعت…',false);post('/settings/telegram/test',{},function(r){tb.disabled=false;var ch=el('tg-chat');if(ch&&r.chatId)ch.value=r.chatId;if(r.ok){if(r.status)state(r.status);say('وصلت الرسالة على تيليجرام.'+(r.detected?' واتعرّف على الشات '+r.chatId:''),false);}else{say(r.error||'تيليجرام رفض الطلب',true);}});});"
  + "var rb=el('restart-btn');if(rb)rb.addEventListener('click',function(){if(!confirm('تعيد تشغيل اللوحة؟ لازم يكون مفيش بث شغال. الصفحة هتفصل ثواني وترجع لوحدها.'))return;rb.disabled=true;var out=el('restart-out');if(out){out.textContent='بستعد…';out.style.color='var(--muted)';}post('/settings/restart',{},function(r){if(!r.ok){rb.disabled=false;if(out){out.textContent=r.error||'مش قادر';out.style.color='var(--red)';}return;}if(out){out.textContent='جارٍ إعادة التشغيل… الصفحة هترجع لوحدها بعد شوية.';out.style.color='var(--green)';}setTimeout(function(){var tries=0;var iv=setInterval(function(){tries++;fetch('/healthz',{cache:'no-store'}).then(function(res){if(res.ok){clearInterval(iv);location.reload();}}).catch(function(){});if(tries>80)clearInterval(iv);},1500);},2500);});});"
  + "})();";

function wn(e){let t=new Date(e).getTime();if(!t||Number.isNaN(t))return"";let n=Math.floor((Date.now()-t)/6e4);if(n<1)return"\u0627\u0644\u0622\u0646";if(n<60)return n===1?"\u0642\u0628\u0644 \u062F\u0642\u064A\u0642\u0629":n===2?"\u0642\u0628\u0644 \u062F\u0642\u064A\u0642\u062A\u064A\u0646":n<11?"\u0642\u0628\u0644 "+n+" \u062F\u0642\u0627\u0626\u0642":"\u0642\u0628\u0644 "+n+" \u062F\u0642\u064A\u0642\u0629";let r=Math.floor(n/60);if(r<24)return r===1?"\u0642\u0628\u0644 \u0633\u0627\u0639\u0629":r===2?"\u0642\u0628\u0644 \u0633\u0627\u0639\u062A\u064A\u0646":r<11?"\u0642\u0628\u0644 "+r+" \u0633\u0627\u0639\u0627\u062A":"\u0642\u0628\u0644 "+r+" \u0633\u0627\u0639\u0629";let i=Math.floor(r/24);return i===1?"\u0642\u0628\u0644 \u064A\u0648\u0645":i===2?"\u0642\u0628\u0644 \u064A\u0648\u0645\u064A\u0646":i<11?"\u0642\u0628\u0644 "+i+" \u0623\u064A\u0627\u0645":"\u0642\u0628\u0644 "+i+" \u064A\u0648\u0645"}function Ye({settings:e,auth:t,destinations:n,status:r,skipped:i,tickerError:a,tickerItems:l,mode:d}){let u=[];r&&r.status==="error"&&u.push({kind:"bad",text:"\u0622\u062E\u0631 \u0628\u062B \u0648\u0642\u0639: "+(r.error||"\u0634\u0648\u0641 \u0627\u0644\u0633\u062C\u0644")});for(let o of r&&r.legs||[])o.status==="error"&&u.push({kind:"bad",text:"\u0627\u0644\u0648\u062C\u0647\u0629 \xAB"+o.name+"\xBB \u0645\u0634 \u0631\u0627\u0636\u064A\u0629 \u062A\u0633\u062A\u0642\u0628\u0644"});let f=(n||[]).filter(o=>!o.hasKey).length;f&&u.push({kind:"warn",text:f===1?"\u0641\u064A\u0647 \u0648\u062C\u0647\u0629 \u0645\u0646 \u063A\u064A\u0631 \u0645\u0641\u062A\u0627\u062D \u0628\u062B":"\u0641\u064A\u0647 "+f+" \u0648\u062C\u0647\u0627\u062A \u0645\u0646 \u063A\u064A\u0631 \u0645\u0641\u062A\u0627\u062D \u0628\u062B"}),a&&a.text&&u.push({kind:"warn",text:"\u0627\u0644\u0634\u0631\u064A\u0637 \u0645\u0634 \u0628\u064A\u0631\u0633\u0645 \u0641\u064A \u0648\u0636\u0639 \xAB\u0645\u0627\u0634\u064A\xBB\u060C \u0634\u063A\u0627\u0644 \xAB\u062B\u0627\u0628\u062A\xBB"});let s=(i||[]).length;return s&&u.push({kind:"warn",text:s===1?"\u0641\u064A\u0647 \u062E\u0628\u0631 \u0645\u0634 \u0628\u064A\u062A\u0631\u0633\u0645 \u0639\u0644\u0649 \u0627\u0644\u0634\u0631\u064A\u0637":"\u0641\u064A\u0647 "+s+" \u0623\u062E\u0628\u0627\u0631 \u0645\u0634 \u0628\u062A\u062A\u0631\u0633\u0645"}),d==="oauth-needed"&&u.push({kind:"warn",text:"\u0628\u064A\u0627\u0646\u0627\u062A \u062C\u0648\u062C\u0644 \u0645\u062D\u0641\u0648\u0638\u0629 \u0648\u0627\u0644\u0642\u0646\u0627\u0629 \u0645\u0634 \u0645\u0631\u0628\u0648\u0637\u0629"}),d==="none"&&u.push({kind:"warn",text:"\u0645\u0641\u064A\u0634 \u0648\u062C\u0647\u0629 \u0648\u0644\u0627 \u0645\u0641\u062A\u0627\u062D \u0628\u062B \u0645\u062A\u0638\u0628\u0637"}),(l||[]).length&&e&&e.tickerMode!=="scroll"&&e.tickerMode!=="fixed"&&u.push({kind:"warn",text:"\u0627\u0644\u0634\u0631\u064A\u0637 \u0645\u0642\u0641\u0648\u0644 \u0648\u0641\u064A\u0647 \u0623\u062E\u0628\u0627\u0631 \u0645\u0634 \u0647\u062A\u0638\u0647\u0631"}),u.length||u.push({kind:"ok",text:"\u0643\u0644 \u062D\u0627\u062C\u0629 \u062A\u0645\u0627\u0645"}),u}function Zs({status:e,lastBroadcast:t,sources:n,destinations:r,users:i}){let a=[],l=(d,u,f)=>{d&&!Number.isNaN(new Date(d).getTime())&&a.push({at:d,text:u,tone:f})};e&&e.startedAt&&l(e.startedAt,"\u0628\u062F\u0623 \u0628\u062B: "+(e.title||"\u0628\u062B \u062C\u062F\u064A\u062F"),"green"),t&&t.at&&l(t.at,"\u0628\u062B \u0639\u0644\u0649 \u064A\u0648\u062A\u064A\u0648\u0628: "+(t.title||"\u0628\u062B"),"blue");for(let d of n||[])l(d.createdAt,"\u0627\u062A\u0636\u0627\u0641 \u0645\u0635\u062F\u0631: "+d.name,"lav");for(let d of r||[])l(d.createdAt,"\u0627\u062A\u0636\u0627\u0641\u062A \u0648\u062C\u0647\u0629: "+d.name,"blue");for(let d of i||[])l(d.createdAt,"\u0627\u062A\u0636\u0627\u0641 \u0645\u0633\u062A\u062E\u062F\u0645: "+d.name,"amber");return a.sort((d,u)=>new Date(u.at)-new Date(d.at)),a.slice(0,5)}function Se({title:e,body:t,script:n,active:r,chan:i,isFull:a,mode:l,userName:d,role:u,alerts:f}){let s=r===null,o=Array.isArray(f)&&f.length?f:[{kind:"ok",text:"\u0643\u0644 \u062D\u0627\u062C\u0629 \u062A\u0645\u0627\u0645"}],p=o.filter(S=>S.kind!=="ok").length,b=S=>{let j=xn.find(E=>E.key===S);return j?`<a class="tab ${r===S?"active":""}" href="${j.href}"${r===S?' aria-current="page"':""}>${g(j.icon)}${m(j.label)}</a>`:""},h=S=>`<a class="nav-item ${r===S.key?"active":""}" href="${S.href}"${r===S.key?' aria-current="page"':""}>${g(S.icon)}<span class="nl">${m(S.label)}</span></a>`,v=xn.slice(0,5).map(h).join(""),y=xn.slice(5).filter(S=>S.key==="users"||S.key==="settings"?a:!0).map(h).join(""),k=`<aside class="side" id="side">
  <a class="brand" href="/">
    <img src="/assets/emblem.webp" alt="\u0633\u0648\u062A\u064A\u0631\u064A\u0627" width="138" height="92">
    <span class="brand-tag">\u0634\u0627\u0647\u062F\u0648\u0646 \u0644\u0644\u062D\u0642 \u0648\u0639\u0627\u0645\u0644\u0648\u0646 \u0644\u0644\u0645\u0644\u0643\u0648\u062A</span>
  </a>
  <nav class="side-nav" aria-label="\u0623\u0642\u0633\u0627\u0645 \u0627\u0644\u0644\u0648\u062D\u0629">${v}<div class="nav-sep"></div>${y}</nav>
  <div class="side-foot"><div class="side-card"><img src="/assets/logo-mark.png" alt=""><b>\u0633\u0648\u062A\u064A\u0631\u064A\u0627</b><span>\u062E\u062F\u0645\u0629 \u0645\u064A\u062F\u064A\u0627 \u0644\u0644\u0643\u0646\u0627\u0626\u0633</span></div></div>
</aside>`,A=`<header class="topbar">
  <div class="topbar-side">
    <a class="acct" href="/settings" title="${m(d||"")}">
      <span class="acct-av"><img src="/assets/logo-mark.png" alt=""></span>
      <span class="acct-name">${m(i&&i.text?i.text:"\u0644\u0648\u062D\u0629 \u0627\u0644\u0628\u062B")}</span>
      ${g("chevron")}
    </a>
    <details class="bell">
      <summary aria-label="\u0627\u0644\u062A\u0646\u0628\u064A\u0647\u0627\u062A">${g("bell")}${p?`<span class="bell-badge">${p}</span>`:""}</summary>
      <div class="bell-panel"><h4>\u0627\u0644\u062A\u0646\u0628\u064A\u0647\u0627\u062A</h4>${o.map(S=>`<div class="bell-row ${S.kind==="ok"?"ok":S.kind==="bad"?"bad":"warn"}">${g(S.kind==="ok"?"check":S.kind==="bad"?"alert":"warn")}<span>${m(S.text)}</span></div>`).join("")}</div>
    </details>
  </div>
  <div class="topbar-side">
    ${d?`<span class="acct-name" style="font-size:12px;color:#7386a3">${m(d)}${u==="broadcast"?" \xB7 \u0628\u062B \u0641\u0642\u0637":""}</span>`:""}
    <button class="hamburger" id="burger" type="button" aria-label="\u0627\u0644\u0642\u0627\u0626\u0645\u0629">${g("menu")}</button>
  </div>
</header>
<div class="tabbar">${Xs.map(b).join("")}</div>`,T=`${k}<div class="scrim" id="scrim"></div>
<div class="workspace">
${A}
<main class="main">
${t}
<div class="foot"><span>\xA9 2026 \u0633\u0648\u062A\u064A\u0631\u064A\u0627 \u2014 \u062C\u0645\u064A\u0639 \u0627\u0644\u062D\u0642\u0648\u0642 \u0645\u062D\u0641\u0648\u0638\u0629</span><span class="foot-tag">\u0634\u0627\u0647\u062F\u0648\u0646 \u0644\u0644\u062D\u0642 \u0648\u0639\u0627\u0645\u0644\u0648\u0646 \u0644\u0644\u0645\u0644\u0643\u0648\u062A</span></div>
</main>
</div>`;return`<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0d2b4e">
<title>${m(e)}</title>
<link rel="icon" href="/assets/favicon.png" type="image/png">
<link rel="apple-touch-icon" href="/assets/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>${Ys}${zzCss}</style>
</head>
<body data-mode="${m(l||"none")}">
${s?`<div class="login-wrap">${t}</div>`:`<div class="shell">${T}</div>`}
<script>(function(){var b=document.getElementById('burger'),s=document.getElementById('scrim');function close(){document.body.classList.remove('side-open');}if(b){b.addEventListener('click',function(){document.body.classList.toggle('side-open');});}if(s){s.addEventListener('click',close);}document.addEventListener('keydown',function(e){if(e.key==='Escape')close();});})();</script>
${n?`<script>${n}</script>`:""}
</body>
</html>`}var Xe=`
(function () {
  var LABELS = { idle: '\u0645\u062A\u0648\u0642\u0641', starting: '\u0628\u064A\u062A\u062D\u0636\u0651\u0631', live: '\u0645\u0628\u0627\u0634\u0631', stopping: '\u0628\u064A\u0648\u0642\u0641', error: '\u062E\u0637\u0623' };
  var PILL = { idle: 'grey', starting: 'amber', live: 'green', stopping: 'amber', error: 'red' };
  var el = function (id) { return document.getElementById(id); };
  var pill = el('pill'), pillText = el('pill-text'), elapsed = el('elapsed');
  var watch = el('watch'), copyBtn = el('copy'), watchNote = el('watch-note');
  var banner = el('banner'), bannerText = el('banner-text');
  var stopBox = el('stopbox'), startCard = el('start-card');
  var legsBox = el('legs');
  var progBox = el('progress');
  var logBox = el('log'), logEmpty = el('log-empty');
  var chan = el('chan'), chanText = el('chan-text');
  var last = null, startedAt = null;

  function two(n) { return (n < 10 ? '0' : '') + n; }
  function dur(iso) {
    var d = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (d < 0) d = 0;
    return two(Math.floor(d / 3600)) + ':' + two(Math.floor((d % 3600) / 60)) + ':' + two(d % 60);
  }
  function tickDur() { if (startedAt && elapsed) elapsed.textContent = dur(startedAt); }
  setInterval(tickDur, 1000);

  function copyText(text, btn) {
    var done = function () {
      if (!btn) return;
      btn.classList.add('ok');
      setTimeout(function () { btn.classList.remove('ok'); }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () {});
    } else {
      var t = document.createElement('textarea');
      t.value = text; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
      document.body.removeChild(t);
    }
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var url = watch && watch.getAttribute('href');
      if (!url || url === '#') return;
      copyText(url, copyBtn);
    });
  }

  var copyables = document.querySelectorAll('[data-copy], [data-copy-target]');
  for (var c = 0; c < copyables.length; c++) {
    copyables[c].addEventListener('click', function () {
      var v = this.getAttribute('data-copy');
      var target = this.getAttribute('data-copy-target');
      if (target) { var inp = el(target); if (inp) v = inp.value; }
      if (v) copyText(v, this);
    });
  }

  function render(s) {
    var busy = ['starting', 'connecting', 'live', 'fallback', 'reconnecting', 'stopping'].indexOf(s.status) >= 0;
    if (pill) pill.className = 'pill ' + (PILL[s.status] || 'grey');
    if (pillText) pillText.textContent = LABELS[s.status] || s.status;
    startedAt = busy && s.startedAt ? s.startedAt : null;
    if (elapsed) elapsed.textContent = startedAt ? dur(startedAt) : '00:00:00';
    if (progBox) {
      progBox.style.display = (busy || s.status === 'error' || s.progress) ? '' : 'none';
      var pr = s.progress || null;
      var stt = s.stats || {};
      if (!pr) {
        progBox.textContent = busy ? '\u0628\u0646\u0633\u062A\u0646\u0649 \u0623\u0648\u0644 \u0628\u064A\u0627\u0646\u0627\u062A \u0645\u0646 \u0627\u0644\u0648\u062C\u0647\u0627\u062A\u2026' : (s.reason ? s.reason : '\u0645\u0641\u064A\u0634 \u0628\u062B \u0634\u063A\u0627\u0644 \u062F\u0644\u0648\u0642\u062A\u064A');
      } else {
        var bits = ['\u0645\u062F\u0629 \u0627\u0644\u0628\u062B ' + (stt.uptimeSec || 0) + ' \u062B'];
        if (pr.fps) bits.push('\u0625\u0637\u0627\u0631\u0627\u062A ' + Math.round(pr.fps) + '/\u062B');
        if (pr.bitrateKbps) bits.push('\u0645\u0639\u062F\u0644 ' + pr.bitrateKbps + ' \u0643.\u0628/\u062B');
        if (pr.sizeBytes) bits.push('\u0645\u0631\u0633\u0644 ' + (Math.round(pr.sizeBytes / 1024 / 1024 * 10) / 10) + ' \u0645\u064A\u062C\u0627');
        if (pr.dropFrames) bits.push('\u0625\u0637\u0627\u0631\u0627\u062A \u0645\u0641\u0642\u0648\u062F\u0629 ' + pr.dropFrames);
        bits.push('\u0627\u0646\u0642\u0637\u0627\u0639\u0627\u062A ' + (stt.disconnects || 0));
        if (stt.attempts) bits.push('\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0625\u0639\u0627\u062F\u0629 ' + stt.attempts);
        progBox.textContent = bits.join(' \xB7 ');
      }
    }

    if (watch) {
      if (s.watchUrl) {
        watch.href = s.watchUrl;
        watch.textContent = s.watchUrl.replace(/^https?:\\/\\//, '');
        watch.className = 'url';
      } else {
        watch.href = '#';
        watch.className = 'url none';
        watch.textContent = busy
          ? ('\u0634\u063A\u0627\u0644 \u0639\u0644\u0649: ' + (s.destinationName || '\u0627\u0644\u0642\u0646\u0627\u0629'))
          : '\u0645\u0641\u064A\u0634 \u0628\u062B \u0634\u063A\u0627\u0644 \u062F\u0644\u0648\u0642\u062A\u064A';
      }
    }
    if (copyBtn) copyBtn.style.display = s.watchUrl ? 'inline-flex' : 'none';
    if (watchNote) {
      watchNote.textContent = s.watchUrl
        ? '\u062F\u0647 \u0627\u0644\u0644\u064A\u0646\u0643 \u0627\u0644\u0644\u064A \u062A\u0628\u0639\u062A\u0647 \u0644\u0644\u0646\u0627\u0633.'
        : (busy ? '\u0627\u0644\u0644\u064A\u0646\u0643 \u0628\u064A\u0638\u0647\u0631 \u0647\u0646\u0627 \u0641\u064A \u0627\u0644\u0645\u0633\u0627\u0631 \u0627\u0644\u0643\u0627\u0645\u0644\u060C \u0623\u0648 \u0645\u0646 \u0635\u0641\u062D\u0629 \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u0627\u0644\u0645\u0646\u0635\u0629.' : '\u0647\u064A\u0638\u0647\u0631 \u0647\u0646\u0627 \u0623\u0648\u0644 \u0645\u0627 \u064A\u0628\u062F\u0623 \u0627\u0644\u0628\u062B.');
    }

    if (banner) {
      if (s.status === 'live') {
        var degraded = (s.legs || []).some(function (x) { return x.status === 'error'; });
        banner.className = degraded ? 'banner warn' : 'banner ok';
        bannerText.innerHTML = '<b></b><span></span>';
        bannerText.firstElementChild.textContent = degraded ? '\u0627\u0644\u0628\u062B \u0634\u063A\u0627\u0644 \u0639\u0644\u0649 \u0628\u0639\u0636 \u0627\u0644\u0648\u062C\u0647\u0627\u062A' : '\u062A\u0645 \u0628\u062F\u0621 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0628\u062B \u0628\u0646\u062C\u0627\u062D!';
        bannerText.lastElementChild.textContent = s.title ? '\u0627\u0644\u0628\u062B \u0634\u063A\u0627\u0644 \u062F\u0644\u0648\u0642\u062A\u064A: ' + s.title : '\u0627\u0644\u0628\u062B \u0634\u063A\u0627\u0644 \u0639\u0644\u0649 \u0642\u0646\u0627\u062A\u0643';
      } else if (s.status === 'error') {
        banner.className = 'banner err';
        bannerText.innerHTML = '<b>\u062D\u0635\u0644\u062A \u0645\u0634\u0643\u0644\u0629 \u0641\u064A \u0627\u0644\u0628\u062B</b><span></span>';
        bannerText.lastElementChild.textContent = s.error || '\u0634\u0648\u0641 \u0627\u0644\u0633\u062C\u0644 \u062A\u062D\u062A.';
      } else if (s.status === 'fallback') {
        banner.className = 'banner warn';
        bannerText.innerHTML = '<b>\u0627\u0644\u0645\u0635\u062F\u0631 \u0642\u0637\u0639 \u2014 \u0627\u0644\u0645\u0634\u0627\u0647\u062F\u064A\u0646 \u0634\u0627\u064A\u0641\u064A\u0646 \xAB\u0633\u0646\u0639\u0648\u062F \u0642\u0631\u064A\u0628\u0627\u064B\xBB</b><span>\u0627\u0644\u0628\u062B \u0644\u0633\u0647 \u0631\u0627\u064A\u062D \u0644\u0644\u0648\u062C\u0647\u0627\u062A \u0628\u0634\u0627\u0634\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631\u060C \u0648\u0628\u0646\u062C\u0631\u0628 \u0646\u0631\u062C\u0639 \u0627\u0644\u0645\u0635\u062F\u0631 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.</span>';
      } else if (s.status === 'reconnecting') {
        banner.className = 'banner warn';
        bannerText.innerHTML = '<b>\u0628\u0646\u062D\u0627\u0648\u0644 \u0646\u0631\u062C\u0651\u0639 \u0627\u0644\u0628\u062B</b><span></span>';
        bannerText.lastElementChild.textContent = s.reason || '\u0627\u0646\u0642\u0637\u0639 \u0627\u0644\u0627\u062A\u0635\u0627\u0644\u060C \u0628\u0646\u0639\u064A\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629.';
      } else if (s.status === 'connecting') {
        banner.className = 'banner info';
        bannerText.innerHTML = '<b>\u0628\u0646\u0633\u062A\u0646\u0649 \u0627\u0644\u0648\u062C\u0647\u0627\u062A \u062A\u0633\u062A\u0642\u0628\u0644 \u0627\u0644\u0628\u062B\u2026</b><span>\u0627\u0644\u062D\u0627\u0644\u0629 \u0647\u062A\u0628\u0642\u0649 \xAB\u0645\u0628\u0627\u0634\u0631\xBB \u0623\u0648\u0644 \u0645\u0627 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u062A\u0648\u0635\u0644 \u0641\u0639\u0644\u064B\u0627.</span>';
      } else if (s.status === 'starting' || s.status === 'stopping') {
        banner.className = 'banner info';
        bannerText.innerHTML = '<b>' + (s.status === 'starting' ? '\u0628\u0646\u062C\u0647\u0651\u0632 \u0627\u0644\u0628\u062B\u2026' : '\u0628\u0646\u0642\u0641\u0644 \u0627\u0644\u0628\u062B\u2026') + '</b><span>\u062B\u0648\u0627\u0646\u064A \u0648\u0647\u062A\u0644\u0627\u0642\u064A \u0627\u0644\u062D\u0627\u0644\u0629 \u0627\u062A\u062D\u062F\u062B\u062A.</span>';
      } else if (s.status === 'idle' && s.reason && s.endedAt) {
        banner.className = 'banner info';
        bannerText.innerHTML = '<b>\u0622\u062E\u0631 \u0628\u062B \u062E\u0644\u0635</b><span></span>';
        bannerText.lastElementChild.textContent = s.reason;
      } else {
        banner.className = 'banner info';
        bannerText.innerHTML = '<b>\u0627\u0644\u0644\u0648\u062D\u0629 \u062C\u0627\u0647\u0632\u0629 \u0644\u0644\u0628\u062B</b><span>\u0627\u062E\u062A\u0627\u0631 \u0627\u0644\u0648\u062C\u0647\u0629 \u0648\u0627\u0644\u0645\u0635\u062F\u0631\u060C \u0648\u062D\u062F\u062F \u0648\u0642\u062A \u0627\u0644\u0646\u0647\u0627\u064A\u0629 \u0644\u0648 \u0639\u0627\u064A\u0632\u060C \u0648\u062F\u0648\u0633 \u0627\u0628\u062F\u0623 \u0627\u0644\u0628\u062B.</span>';
      }
    }

    if (legsBox) {
      var legs = s.legs || [];
      legsBox.innerHTML = '';
      for (var li = 0; li < legs.length; li++) {
        var l = legs[li];
        var row = document.createElement('div');
        row.className = 'leg ' + (l.status === 'error' ? 'bad' : l.status === 'stopped' ? 'idle' : l.status === 'reconnecting' ? 'warn' : 'good');
        var b = document.createElement('b');
        b.textContent = l.name;
        var sp = document.createElement('span');
        var legLabels = { connecting: '\u062C\u0627\u0631\u064A \u0627\u0644\u0627\u062A\u0635\u0627\u0644', live: '\u0645\u062A\u0635\u0644', reconnecting: '\u0628\u064A\u0639\u064A\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629', error: '\u062E\u0637\u0623', stopped: '\u0645\u062A\u0648\u0642\u0641' };
        if (l.status === 'error') {
          sp.textContent = '\u0645\u0634 \u0631\u0627\u0636\u064A \u064A\u0633\u062A\u0642\u0628\u0644: ';
          var code = document.createElement('span');
          code.setAttribute('dir', 'ltr');
          code.textContent = l.error || '\u062E\u0637\u0623';
          sp.appendChild(code);
        } else {
          sp.textContent = legLabels[l.status] || l.status;
        }
        row.appendChild(b);
        row.appendChild(sp);
        legsBox.appendChild(row);
      }
    }

    if (stopBox) stopBox.style.display = busy ? 'flex' : 'none';
    if (startCard) startCard.style.display = busy ? 'none' : 'block';

    if (logBox) {
      if (s.log && s.log.length) {
        logBox.textContent = s.log.join('\\n');
        logBox.style.display = 'block';
        if (logEmpty) logEmpty.style.display = 'none';
        logBox.scrollTop = logBox.scrollHeight;
      } else {
        logBox.style.display = 'none';
        if (logEmpty) logEmpty.style.display = 'block';
      }
    }

    if (chan && s.auth) {
      var nm = chan.getAttribute('data-name') || '';
      if (s.auth.connected) {
        chan.className = 'chan';
        if (chanText) chanText.textContent = s.auth.channelTitle || nm || '\u0642\u0646\u0627\u0629 \u0645\u0631\u0628\u0648\u0637\u0629';
      } else if (nm) {
        chan.className = 'chan';
        if (chanText) chanText.textContent = nm;
      } else {
        chan.className = 'chan off';
        if (chanText) chanText.textContent = '\u0642\u0646\u0627\u0629 \u063A\u064A\u0631 \u0645\u0631\u0628\u0648\u0637\u0629';
      }
    }

    if (last && last !== s.status && (s.status === 'idle' || s.status === 'error') && (last === 'stopping' || last === 'live' || last === 'reconnecting')) {
      setTimeout(function () { location.reload(); }, 800);
    }
    last = s.status;
  }

  function poll() {
    fetch('/api/status', { headers: { accept: 'application/json' }, cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(render)
      .catch(function () {});
  }
  if (pill) { poll(); setInterval(poll, 3000); }

  var srcTest = el('src-test'), srcTestOut = el('src-test-out'), srcSel = el('source_id');
  if (srcTest && srcSel) {
    srcTest.addEventListener('click', function () {
      srcTestOut.className = 'hint';
      srcTestOut.textContent = '\u0628\u0641\u062D\u0635 \u0627\u0644\u0645\u0635\u062F\u0631\u2026 (\u0645\u0645\u0643\u0646 \u064A\u0627\u062E\u062F \u0662\u0660 \u062B\u0627\u0646\u064A\u0629)';
      srcTest.disabled = true;
      var body = new URLSearchParams();
      body.set('source_id', srcSel.value);
      fetch('/source/test', { method: 'POST', body: body, credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          srcTest.disabled = false;
          if (!j.ok) { srcTestOut.className = 'hint res-bad'; srcTestOut.textContent = '\u0627\u0644\u0645\u0635\u062F\u0631 \u0645\u0634 \u062C\u0627\u0647\u0632: ' + (j.reason || '\u0633\u0628\u0628 \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641'); return; }
          var t = ['\u0627\u0644\u0645\u0635\u062F\u0631 \u0634\u063A\u0627\u0644'];
          if (j.video) t.push('\u0635\u0648\u0631\u0629 ' + (j.video.codec || '') + (j.video.width ? ' ' + j.video.width + '\xD7' + j.video.height : '') + (j.video.fps ? ' \xB7 ' + Math.round(j.video.fps) + ' \u0625\u0637\u0627\u0631/\u062B' : ''));
          if (j.audio) t.push('\u0635\u0648\u062A ' + (j.audio.codec || '') + (j.audio.sampleRate ? ' ' + j.audio.sampleRate + ' \u0647\u0631\u062A\u0632' : ''));
          if (!j.audio) t.push('\u0645\u0641\u064A\u0634 \u0635\u0648\u062A \u0641\u064A \u0627\u0644\u0645\u0635\u062F\u0631');
          if (j.frames) t.push('\u0648\u0635\u0644 ' + j.frames + ' \u0625\u0637\u0627\u0631 \u0641\u064A ' + Math.round(j.seconds || 0) + ' \u062B');
          srcTestOut.className = 'hint res-ok';
          srcTestOut.textContent = t.join(' \xB7 ');
        })
        .catch(function () { srcTest.disabled = false; srcTestOut.className = 'hint res-bad'; srcTestOut.textContent = '\u0627\u0644\u0641\u062D\u0635 \u0641\u0634\u0644\u060C \u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A'; });
    });
  }

  var ckState = el('yt-ck-state'), ckText = el('yt-ck-text'), ckSave = el('yt-ck-save'), ckClear = el('yt-ck-clear'), ckOut = el('yt-ck-out');
  function ckRender(st) {
    if (!st || !ckState) return;
    if (st.present) ckState.textContent = 'الكوكيز محفوظة: ' + st.chars + ' حرف' + (st.updatedLabel ? ' · آخر تحديث ' + st.updatedLabel : '');
    else if (st.envFallback) ckState.textContent = 'مفيش ملف محفوظ، اللوحة بتستخدم YT_COOKIES';
    else ckState.textContent = 'مفيش كوكيز خالص: الصق المحتوى واحفظ';
  }
  function ckLoad() {
    fetch('/source/ytcookies', { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (j && j.ok) ckRender(j.status); })
      .catch(function () {});
  }
  if (ckSave && ckState) {
    ckLoad();
    ckSave.addEventListener('click', function () {
      var text = ckText ? ckText.value : '';
      if (!text || !text.trim()) { ckOut.className = 'hint res-bad'; ckOut.textContent = 'الصندوق فاضي'; return; }
      ckSave.disabled = true; ckOut.className = 'hint'; ckOut.textContent = 'بحفظ…';
      var body = new URLSearchParams(); body.set('cookies', text);
      fetch('/source/ytcookies/save', { method: 'POST', body: body, credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          ckSave.disabled = false;
          if (!j.ok) { ckOut.className = 'hint res-bad'; ckOut.textContent = j.error || 'مش قادر أحفظ'; return; }
          ckOut.className = 'hint res-ok';
          ckOut.textContent = 'اتحفظت. دوس «اختبر رابط يوتيوب» فوق عشان تتأكد.';
          if (ckText) ckText.value = '';
          ckRender(j.status);
        })
        .catch(function () { ckSave.disabled = false; ckOut.className = 'hint res-bad'; ckOut.textContent = 'مفيش اتصال، جرّب تاني'; });
    });
  }
  if (ckClear) {
    ckClear.addEventListener('click', function () {
      if (!confirm('تمسح الكوكيز المحفوظة؟')) return;
      ckClear.disabled = true;
      var body = new URLSearchParams();
      fetch('/source/ytcookies/clear', { method: 'POST', body: body, credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (j) { ckClear.disabled = false; if (j && j.ok) { ckRender(j.status); ckOut.className = 'hint'; ckOut.textContent = 'اتمسحت'; } })
        .catch(function () { ckClear.disabled = false; });
    });
  }

  var ytDiag = el('yt-diag-btn'), ytDiagOut = el('yt-diag-out');
  if (ytDiag && ytDiagOut) {
    ytDiag.addEventListener('click', function () {
      var url = ((el('yt-test') || {}).value || '').trim();
      ytDiagOut.style.display = 'block';
      ytDiagOut.textContent = 'بجمع التشخيص…';
      ytDiag.disabled = true;
      var body = new URLSearchParams();
      body.set('url', url);
      fetch('/source/ytdiag', { method: 'POST', body: body, credentials: 'same-origin' })
        .then(function (r) { return r.text(); })
        .then(function (txt) { ytDiag.disabled = false; ytDiagOut.textContent = txt; })
        .catch(function () { ytDiag.disabled = false; ytDiagOut.textContent = 'التشخيص فشل، جرّب تاني'; });
    });
  }

  var ytBtn = el('yt-test-btn'), ytIn = el('yt-test'), ytOut = el('yt-test-out');
  if (ytBtn && ytIn) {
    ytBtn.addEventListener('click', function () {
      var url = (ytIn.value || '').trim();
      ytOut.className = 'hint';
      if (!url) { ytOut.textContent = 'حط رابط يوتيوب الأول'; return; }
      ytOut.textContent = 'بفحص رابط يوتيوب… (ممكن ياخد لحد ٤٥ ثانية)';
      ytBtn.disabled = true;
      var body = new URLSearchParams();
      body.set('url', url);
      fetch('/source/ytest', { method: 'POST', body: body, credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          ytBtn.disabled = false;
          if (!j.ok) { ytOut.className = 'hint res-bad'; ytOut.textContent = 'الرابط مش جاهز: ' + (j.error || j.reason || 'سبب غير معروف') + (j.code ? ' [' + j.code + ']' : ''); return; }
          var t = ['الرابط جاهز'];
          if (j.title) t.push(j.title);
          if (j.isLive) t.push('بث مباشر');
          if (j.upcoming) t.push('لسه مبدأش');
          if (j.format && j.format.height) t.push(j.format.height + 'p');
          if (j.playback && j.playback.ok && j.playback.video) t.push('ffmpeg قراه ' + (j.playback.video.codec || ''));
          ytOut.className = 'hint res-ok';
          ytOut.textContent = t.join(' · ');
        })
        .catch(function () { ytBtn.disabled = false; ytOut.className = 'hint res-bad'; ytOut.textContent = 'الفحص فشل، جرّب تاني'; });
    });
  }

  var thumb = el('thumb-input'), thumbName = el('file-name');
  if (thumb && thumbName) {
    thumb.addEventListener('change', function () {
      if (thumb.files && thumb.files.length) {
        var f = thumb.files[0];
        thumbName.textContent = '\u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629: ' + f.name + ' (' + Math.round(f.size / 1024) + ' \u0643\u064A\u0644\u0648\u0628\u0627\u064A\u062A)';
      } else {
        thumbName.textContent = '\u0645\u0641\u064A\u0634 \u0635\u0648\u0631\u0629 \u0645\u062E\u062A\u0627\u0631\u0629';
      }
    });
  }
  var destSel = el('destination_id');
  if (destSel) {
    var syncDest = function () {
      var opt = destSel.options[destSel.selectedIndex];
      var plat = opt ? opt.getAttribute('data-platform') : '';
      var yt = plat === 'youtube' && document.body.getAttribute('data-mode') === 'full';
      var block = el('yt-fields'), note = el('dest-note');
      if (block) block.style.display = yt ? '' : 'none';
      if (note) {
        note.style.display = yt ? 'none' : '';
        var t = el('dest-note-title'), b = el('dest-note-body');
        if (t) t.textContent = plat === 'facebook' ? '\u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0635\u0648\u0631\u0629 \u0628\u064A\u062A\u0638\u0628\u0637\u0648\u0627 \u0645\u0646 \u0641\u064A\u0633\u0628\u0648\u0643' : '\u0627\u0644\u0648\u0636\u0639: \u062F\u0641\u0639 \u0645\u0628\u0627\u0634\u0631';
        if (b) b.textContent = plat === 'facebook'
          ? '\u0641\u064A\u0633\u0628\u0648\u0643 \u0645\u0634 \u0628\u064A\u062F\u0639\u0645 \u0631\u0641\u0639 \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0635\u0648\u0631\u0629 \u0645\u0646 \u0628\u0631\u0629\u060C \u0641\u0638\u0628\u0637\u0647\u0645 \u0641\u064A \u0635\u0641\u062D\u0629 \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u0641\u064A\u0633\u0628\u0648\u0643 \u0642\u0628\u0644 \u0645\u0627 \u062A\u0628\u062F\u0623.'
          : '\u0627\u0644\u0644\u0648\u062D\u0629 \u0647\u062A\u0628\u062B \u0639\u0644\u0649 \u0627\u0644\u0648\u062C\u0647\u0629 \u062F\u064A \u0639\u0644\u0649 \u0637\u0648\u0644. \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0648\u0635\u0641 \u0648\u0627\u0644\u062E\u0635\u0648\u0635\u064A\u0629 \u0648\u0627\u0644\u0635\u0648\u0631\u0629 \u0628\u062A\u062A\u0638\u0628\u0637\u0648\u0627 \u0645\u0646 \u0627\u0644\u0645\u0646\u0635\u0629 \u0646\u0641\u0633\u0647\u0627.';
      }
    };
    destSel.addEventListener('change', syncDest);
  }
  var platSel = el('d-platform'), serverInput = el('d-server');
  if (platSel && serverInput) {
    var servers = { youtube: 'rtmps://a.rtmp.youtube.com:443/live2/', facebook: 'rtmps://live-api-s.facebook.com:443/rtmp/' };
    platSel.addEventListener('change', function () {
      var v = serverInput.value.trim();
      if (!v || v === servers.youtube || v === servers.facebook) serverInput.value = servers[platSel.value] || '';
    });
  }
  var pick = el('end_at_pick'), endText = el('end_at_text');
  if (pick && endText) {
    pick.addEventListener('change', function () {
      if (pick.value) endText.value = pick.value.replace('T', ' ').slice(0, 16);
    });
  }
})();
`,Qs=`
(function () {
  function post(url, data, cb) {
    var body = new URLSearchParams();
    Object.keys(data).forEach(function (k) { body.append(k, data[k]); });
    fetch(url, { method: 'POST', body: body, credentials: 'same-origin', headers: { accept: 'application/json' } })
      .then(function (r) {
        if (r.redirected) { window.location.href = r.url; return null; }
        return r.json().catch(function () { return { ok: false, error: '\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u062D\u0641\u0638 \u062F\u0644\u0648\u0642\u062A\u064A\u060C \u062C\u0631\u0628 \u062A\u0627\u0646\u064A' }; });
      })
      .then(function (r) { if (r) cb(r); }, function () { cb({ ok: false, error: '\u0645\u0641\u064A\u0634 \u0627\u062A\u0635\u0627\u0644\u060C \u062C\u0631\u0628 \u062A\u0627\u0646\u064A' }); });
  }

  function say(msg, bad) {
    var box = document.getElementById('chan-msg');
    if (!box) return;
    box.textContent = msg;
    box.className = 'hint ' + (bad ? 'errline' : 'okline');
    box.style.display = 'block';
    clearTimeout(say.t);
    say.t = setTimeout(function () { box.style.display = 'none'; }, 4000);
  }

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || t.type !== 'checkbox' || !t.getAttribute('data-dest-toggle')) return;
    var id = t.getAttribute('data-dest-toggle');
    var on = t.checked;
    var label = t.parentNode ? t.parentNode.querySelector('span') : null;
    if (label) label.textContent = on ? '\u0647\u064A\u0627\u062E\u062F \u0627\u0644\u0628\u062B' : '\u0645\u0642\u0641\u0648\u0644';
    post('/destinations/toggle', { id: id, enabled: on ? '1' : '0' }, function (r) {
      if (!r.ok) {
        t.checked = !on;
        if (label) label.textContent = !on ? '\u0647\u064A\u0627\u062E\u062F \u0627\u0644\u0628\u062B' : '\u0645\u0642\u0641\u0648\u0644';
        say(r.error, true);
        return;
      }
      say(on ? '\u0627\u0644\u0648\u062C\u0647\u0629 \u062F\u064A \u0647\u062A\u0627\u062E\u062F \u0627\u0644\u0628\u062B \u0645\u0639 \u0627\u0644\u0628\u0627\u0642\u064A' : '\u0627\u0644\u0648\u062C\u0647\u0629 \u062F\u064A \u0645\u0642\u0641\u0648\u0644\u0629\u060C \u0645\u0634 \u0647\u062A\u0627\u062E\u062F \u0627\u0644\u0628\u062B', false);
    });
  });

  function saveKey(input) {
    if (!input || !input.getAttribute) return;
    var id = input.getAttribute('data-dest-key');
    var val = (input.value || '').trim();
    if (!id || !val) return;
    input.disabled = true;
    post('/destinations/key', { id: id, key: val }, function (r) {
      input.disabled = false;
      if (!r.ok) { say(r.error, true); input.focus(); return; }
      input.value = '';
      say('\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B \u0627\u062A\u062D\u0641\u0638', false);
    });
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    var btn = t && t.closest ? t.closest('[data-dest-key-save]') : null;
    if (!btn) return;
    var id = btn.getAttribute('data-dest-key-save');
    saveKey(document.querySelector('[data-dest-key="' + id + '"]'));
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t && t.getAttribute && t.getAttribute('data-dest-key')) saveKey(t);
  });

  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if (e.key !== 'Enter') return;
    if (t && t.getAttribute && t.getAttribute('data-dest-key')) { e.preventDefault(); saveKey(t); }
  });
})();
`,el=`
(function () {
  var shot = document.getElementById('shot');
  var box = document.getElementById('shotbox');
  var tickList = document.getElementById('tickList');
  var tickEmpty = document.getElementById('tickEmpty');
  var rowTpl = document.getElementById('rowTpl');
  var warn = document.getElementById('tickerWarn');
  var warnT = document.getElementById('tickerWarnT');
  var skipWarn = document.getElementById('skipWarn');
  var skipT = document.getElementById('skipWarnT');
  var skipD = document.getElementById('skipWarnD');
  var toastEl = null, toastTimer = null, shotTimer = null, busyTimer = null, shotSeq = 0;
  var saved = {};

  ['logo_position', 'logo_size', 'ticker_mode', 'ticker_direction'].forEach(function (f) {
    var r = document.querySelector('input[name="' + f + '"]:checked');
    if (r) saved[f] = r.value;
  });

  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'ovtoast';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg || '\u062D\u0635\u0644\u062A \u0645\u0634\u0643\u0644\u0629\u060C \u062C\u0631\u0628 \u062A\u0627\u0646\u064A';
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 3200);
  }

  function busy(on) {
    if (!box) return;
    box.classList.toggle('is-busy', !!on);
    clearTimeout(busyTimer);
    if (on) busyTimer = setTimeout(function () { busy(false); }, 10000);
  }

  function refresh(delay) {
    if (!shot) return;
    clearTimeout(shotTimer);
    shotTimer = setTimeout(function () {
      var my = ++shotSeq;
      shot.setAttribute('data-seq', my);
      busy(true);
      shot.src = '/overlay/preview.png?v=' + Date.now().toString(36);
    }, delay == null ? 140 : delay);
  }
  if (shot) {
    shot.addEventListener('load', function () {
      if (Number(shot.getAttribute('data-seq')) === shotSeq) busy(false);
    });
    shot.addEventListener('error', function () {
      if (Number(shot.getAttribute('data-seq')) !== shotSeq) return;
      busy(false);
      toast('\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u0631\u0633\u0645 \u0627\u0644\u0645\u0639\u0627\u064A\u0646\u0629\u060C \u062C\u0631\u0628 \u062A\u0627\u0646\u064A');
    });
  }

  function post(url, data, cb) {
    var body = new URLSearchParams();
    Object.keys(data).forEach(function (k) { body.append(k, data[k]); });
    body.append('_json', '1');
    fetch(url, { method: 'POST', body: body, credentials: 'same-origin', headers: { accept: 'application/json' } })
      .then(function (r) {
        if (r.redirected) { window.location.href = r.url; return null; }
        return r.json().catch(function () { return { ok: false, error: '\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u062D\u0641\u0638 \u062F\u0644\u0648\u0642\u062A\u064A\u060C \u062C\u0631\u0628 \u062A\u0627\u0646\u064A' }; });
      })
      .then(function (r) { if (r) cb(r); }, function () { cb({ ok: false, error: '\u0645\u0641\u064A\u0634 \u0627\u062A\u0635\u0627\u0644\u060C \u062C\u0631\u0628 \u062A\u0627\u0646\u064A' }); });
  }

  function countItems() { return tickList ? tickList.querySelectorAll('.src').length : 0; }

  function countWord(n) { return n === 1 ? '\u062E\u0628\u0631 \u0648\u0627\u062D\u062F' : n === 2 ? '\u062E\u0628\u0631\u064A\u0646' : n + ' \u0623\u062E\u0628\u0627\u0631'; }

  function modeNow() {
    var r = document.querySelector('input[name=ticker_mode]:checked');
    return r ? r.value : '';
  }

  function checkMode(mode) {
    var r = document.querySelector('input[name=ticker_mode][value="' + mode + '"]');
    if (r && !r.checked) { r.checked = true; saved.ticker_mode = mode; }
  }

  function syncTickerWarn(mode) {
    if (!warn) return;
    var n = countItems();
    var off = mode !== 'scroll' && mode !== 'fixed';
    warn.hidden = !(n > 0 && off);
    if (warnT) warnT.textContent = '\u0627\u0644\u0634\u0631\u064A\u0637 \u0645\u0642\u0641\u0648\u0644 \u0648\u0641\u064A\u0647 ' + countWord(n);
  }

  function syncSkipped(list) {
    if (!skipWarn) return;
    list = list || [];
    if (!list.length) { skipWarn.hidden = true; return; }
    skipWarn.hidden = false;
    if (skipT) skipT.textContent = list.length === 1 ? '\u0641\u064A\u0647 \u062E\u0628\u0631 \u0645\u0634 \u0628\u064A\u062A\u0631\u0633\u0645' : '\u0641\u064A\u0647 ' + list.length + ' \u0623\u062E\u0628\u0627\u0631 \u0645\u0634 \u0628\u062A\u062A\u0631\u0633\u0645';
    if (skipD) {
      skipD.textContent = '\u0627\u0644\u0634\u0631\u064A\u0637 \u0634\u063A\u0627\u0644 \u0628\u0628\u0627\u0642\u064A \u0627\u0644\u0623\u062E\u0628\u0627\u0631\u060C \u0648\u0627\u0644\u062E\u0628\u0631 \u062F\u0647 \u0645\u0634 \u0638\u0627\u0647\u0631 \u0639\u0644\u064A\u0647: '
        + list.map(function (x) { return '\xAB' + x.text + '\xBB'; }).join('\u060C ')
        + '. \u0639\u062F\u0651\u0644\u0647 \u0623\u0648 \u0627\u0645\u0633\u062D\u0647 \u0648\u0623\u0636\u064A\u0641\u0647 \u062A\u0627\u0646\u064A.';
    }
  }

  function addRow(item) {
    if (!rowTpl || !tickList || !item) return null;
    var row = rowTpl.firstElementChild.cloneNode(true);
    var ids = row.querySelectorAll('input[name=id]');
    for (var i = 0; i < ids.length; i++) ids[i].value = item.id;
    var tx = row.querySelector('input[name=text]');
    if (tx) tx.value = item.text;
    tickList.appendChild(row);
    if (tickEmpty) tickEmpty.hidden = true;
    return row;
  }

  function flash(row) {
    if (!row || !row.classList) return;
    row.classList.add('just');
    setTimeout(function () { row.classList.remove('just'); }, 800);
  }

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || t.type !== 'radio' || !t.getAttribute('data-set')) return;
    var field = t.getAttribute('data-set');
    var value = t.value;
    if (field === 'ticker_mode') syncTickerWarn(value);
    busy(true);
    post('/overlay/set', { field: field, value: value }, function (r) {
      if (!r.ok) {
        toast(r.error);
        var back = document.querySelector('input[name="' + field + '"][value="' + saved[field] + '"]');
        if (back) back.checked = true;
        if (field === 'ticker_mode') syncTickerWarn(saved[field]);
        busy(false);
        return;
      }
      saved[field] = value;
      refresh(120);
    });
  });

  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || !f.getAttribute) return;
    var action = f.getAttribute('action') || '';
    if (action === '/overlay/items/add') {
      e.preventDefault();
      if (f.dataset.busy === '1') return;
      var input = f.querySelector('input[name=text]');
      var text = input ? input.value.trim() : '';
      if (!text) { toast('\u0627\u0643\u062A\u0628 \u0627\u0644\u062E\u0628\u0631 \u0627\u0644\u0623\u0648\u0644'); if (input) input.focus(); return; }
      f.dataset.busy = '1';
      post(action, { text: text }, function (r) {
        f.dataset.busy = '';
        if (!r.ok) { toast(r.error); if (input) input.focus(); return; }
        addRow(r.item);
        if (input) { input.value = ''; input.focus(); }
        if (r.tickerMode) checkMode(r.tickerMode);
        syncTickerWarn(r.tickerMode || modeNow());
        syncSkipped(r.skipped);
        refresh(150);
      });
      return;
    }
    if (action === '/overlay/items/save') {
      e.preventDefault();
      if (f.dataset.busy === '1') return;
      var idIn = f.querySelector('input[name=id]');
      var tx = f.querySelector('input[name=text]');
      var body = tx ? tx.value.trim() : '';
      if (!body) { toast('\u0627\u0643\u062A\u0628 \u0627\u0644\u062E\u0628\u0631 \u0627\u0644\u0623\u0648\u0644'); if (tx) tx.focus(); return; }
      f.dataset.busy = '1';
      post(action, { id: idIn ? idIn.value : '', text: body }, function (r) {
        f.dataset.busy = '';
        if (!r.ok) { toast(r.error); return; }
        flash(f.closest ? f.closest('.src') : null);
        syncSkipped(r.skipped);
        refresh(150);
      });
      return;
    }
    if (action === '/overlay/items/delete') {
      e.preventDefault();
      if (f.dataset.busy === '1') return;
      var idIn2 = f.querySelector('input[name=id]');
      var row = f.closest ? f.closest('.src') : null;
      f.dataset.busy = '1';
      post(action, { id: idIn2 ? idIn2.value : '' }, function (r) {
        f.dataset.busy = '';
        if (!r.ok) { toast(r.error); return; }
        if (row && row.parentNode) row.parentNode.removeChild(row);
        if (tickEmpty) tickEmpty.hidden = countItems() > 0;
        syncTickerWarn(modeNow());
        syncSkipped(r.skipped);
        refresh(150);
      });
      return;
    }
  });
})();
`;function tl(e){let t=e&&e.legs||[];return t.length?'<div class="legs" id="legs">'+t.map(n=>`<div class="leg ${hi(n.status)}">
    <b>${m(n.name)}</b><span>${n.status==="error"?'\u0645\u0634 \u0631\u0627\u0636\u064A \u064A\u0633\u062A\u0642\u0628\u0644: <span dir="ltr">'+m(n.error||"\u062E\u0637\u0623")+"</span>":m(gi[n.status]||n.status)}</span>
  </div>`).join("")+"</div>":'<div class="legs" id="legs"></div>'}function nl(e){return e.status==="live"?(e.legs||[]).some(n=>n.status==="error")?`<div class="banner warn" id="banner">${g("warn")}<div id="banner-text"><b>\u0627\u0644\u0628\u062B \u0634\u063A\u0627\u0644 \u0639\u0644\u0649 \u0628\u0639\u0636 \u0627\u0644\u0648\u062C\u0647\u0627\u062A</b><span>${m(e.title?"\u0627\u0644\u0628\u062B \u0634\u063A\u0627\u0644 \u062F\u0644\u0648\u0642\u062A\u064A: "+e.title:"\u0641\u064A\u0647 \u0648\u062C\u0647\u0629 \u0648\u0627\u0642\u0639\u0629\u060C \u0648\u0627\u0644\u0628\u0627\u0642\u064A \u0634\u063A\u0627\u0644.")} \u0634\u0648\u0641 \u062D\u0627\u0644\u0629 \u0643\u0644 \u0648\u062C\u0647\u0629 \u062A\u062D\u062A.</span></div></div>`:`<div class="banner ok" id="banner">${g("check")}<div id="banner-text"><b>\u062A\u0645 \u0628\u062F\u0621 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0628\u062B \u0628\u0646\u062C\u0627\u062D!</b><span>${e.title?"\u0627\u0644\u0628\u062B \u0634\u063A\u0627\u0644 \u062F\u0644\u0648\u0642\u062A\u064A: "+m(e.title):"\u0627\u0644\u0628\u062B \u0634\u063A\u0627\u0644 \u0639\u0644\u0649 \u0642\u0646\u0627\u062A\u0643"}</span></div></div>`:e.status==="error"?`<div class="banner err" id="banner">${g("alert")}<div id="banner-text"><b>\u062D\u0635\u0644\u062A \u0645\u0634\u0643\u0644\u0629 \u0641\u064A \u0627\u0644\u0628\u062B</b><span>${m(e.error||"\u0634\u0648\u0641 \u0627\u0644\u0633\u062C\u0644 \u062A\u062D\u062A.")}</span></div></div>`:e.status==="fallback"?`<div class="banner warn" id="banner">${g("warn")}<div id="banner-text"><b>\u0627\u0644\u0645\u0635\u062F\u0631 \u0642\u0637\u0639 \u2014 \u0627\u0644\u0645\u0634\u0627\u0647\u062F\u064A\u0646 \u0634\u0627\u064A\u0641\u064A\u0646 \xAB\u0633\u0646\u0639\u0648\u062F \u0642\u0631\u064A\u0628\u0627\u064B\xBB</b><span>\u0627\u0644\u0628\u062B \u0644\u0633\u0647 \u0631\u0627\u064A\u062D \u0644\u0644\u0648\u062C\u0647\u0627\u062A \u0628\u0634\u0627\u0634\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631\u060C \u0648\u0628\u0646\u062C\u0631\u0628 \u0646\u0631\u062C\u0639 \u0627\u0644\u0645\u0635\u062F\u0631 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.</span></div></div>`:e.status==="reconnecting"?`<div class="banner warn" id="banner">${g("warn")}<div id="banner-text"><b>\u0628\u0646\u062D\u0627\u0648\u0644 \u0646\u0631\u062C\u0651\u0639 \u0627\u0644\u0628\u062B</b><span>${m(e.reason||"\u0627\u0646\u0642\u0637\u0639 \u0627\u0644\u0627\u062A\u0635\u0627\u0644\u060C \u0628\u0646\u0639\u064A\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629.")}</span></div></div>`:e.status==="connecting"?`<div class="banner info" id="banner">${g("info")}<div id="banner-text"><b>\u0628\u0646\u0633\u062A\u0646\u0649 \u0627\u0644\u0648\u062C\u0647\u0627\u062A \u062A\u0633\u062A\u0642\u0628\u0644 \u0627\u0644\u0628\u062B\u2026</b><span>\u0627\u0644\u062D\u0627\u0644\u0629 \u0647\u062A\u0628\u0642\u0649 \xAB\u0645\u0628\u0627\u0634\u0631\xBB \u0623\u0648\u0644 \u0645\u0627 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u062A\u0648\u0635\u0644 \u0641\u0639\u0644\u064B\u0627.</span></div></div>`:e.status==="starting"||e.status==="stopping"?`<div class="banner info" id="banner">${g("info")}<div id="banner-text"><b>${e.status==="starting"?"\u0628\u0646\u062C\u0647\u0651\u0632 \u0627\u0644\u0628\u062B\u2026":"\u0628\u0646\u0642\u0641\u0644 \u0627\u0644\u0628\u062B\u2026"}</b><span>\u062B\u0648\u0627\u0646\u064A \u0648\u0647\u062A\u0644\u0627\u0642\u064A \u0627\u0644\u062D\u0627\u0644\u0629 \u0627\u062A\u062D\u062F\u062B\u062A.</span></div></div>`:e.status==="idle"&&e.reason&&e.endedAt?`<div class="banner info" id="banner">${g("info")}<div id="banner-text"><b>\u0622\u062E\u0631 \u0628\u062B \u062E\u0644\u0635</b><span>${m(e.reason)}</span></div></div>`:`<div class="banner info" id="banner">${g("info")}<div id="banner-text"><b>\u0627\u0644\u0644\u0648\u062D\u0629 \u062C\u0627\u0647\u0632\u0629 \u0644\u0644\u0628\u062B</b><span>\u0627\u062E\u062A\u0627\u0631 \u0627\u0644\u0648\u062C\u0647\u0629 \u0648\u0627\u0644\u0645\u0635\u062F\u0631\u060C \u0648\u062D\u062F\u062F \u0648\u0642\u062A \u0627\u0644\u0646\u0647\u0627\u064A\u0629 \u0644\u0648 \u0639\u0627\u064A\u0632\u060C \u0648\u062F\u0648\u0633 \u0627\u0628\u062F\u0623 \u0627\u0644\u0628\u062B.</span></div></div>`}var di={full:{label:"\u0627\u0644\u0645\u0633\u0627\u0631 \u0627\u0644\u0643\u0627\u0645\u0644",pill:"green",hint:"\u0627\u0644\u0644\u0648\u062D\u0629 \u0628\u062A\u0639\u0645\u0644 \u062D\u062F\u062B \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u064A\u0648\u062A\u064A\u0648\u0628 \u0648\u062A\u0631\u0641\u0639 \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0635\u0648\u0631\u0629 \u062A\u0644\u0642\u0627\u0626\u064A."},direct:{label:"\u062F\u0641\u0639 \u0645\u0628\u0627\u0634\u0631 \u0628\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B",pill:"blue",hint:"\u0628\u064A\u0628\u062B \u0639\u0644\u0649 \u0637\u0648\u0644 \u0628\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B \u0645\u0646 \u063A\u064A\u0631 YouTube API. \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0648\u0635\u0641 \u0648\u0627\u0644\u0635\u0648\u0631\u0629 \u0628\u062A\u062A\u0638\u0628\u0637 \u0645\u0646 YouTube Studio."},"oauth-needed":{label:"\u0646\u0627\u0642\u0635 \u0625\u0630\u0646 \u062C\u0648\u062C\u0644",pill:"amber",hint:"\u0628\u064A\u0627\u0646\u0627\u062A \u062C\u0648\u062C\u0644 \u0645\u062D\u0641\u0648\u0638\u0629\u060C \u0628\u0633 \u0645\u062D\u062A\u0627\u062C \u062A\u0631\u0628\u0637 \u0627\u0644\u0642\u0646\u0627\u0629 \u0645\u0631\u0629 \u0648\u0627\u062D\u062F\u0629."},none:{label:"\u0645\u0634 \u0645\u062A\u0638\u0628\u0637",pill:"red",hint:"\u062D\u0637 \u0645\u0641\u062A\u0627\u062D \u0628\u062B \u0623\u0648 \u0628\u064A\u0627\u0646\u0627\u062A \u062C\u0648\u062C\u0644 \u0639\u0634\u0627\u0646 \u062A\u0642\u062F\u0631 \u062A\u0628\u062B."}};function rl(e){return`<div class="field">
        <label for="end_at_text">\u0663. \u0648\u0642\u062A \u0627\u0644\u0646\u0647\u0627\u064A\u0629 <span class="opt">(\u0627\u062E\u062A\u064A\u0627\u0631\u064A \u2014 \u0628\u062A\u0648\u0642\u064A\u062A \u0627\u0644\u0642\u0627\u0647\u0631\u0629)</span></label>
        <input type="text" name="end_at" id="end_at_text" inputmode="numeric" autocomplete="off" dir="ltr" placeholder="2026-12-15 21:30">
        <div class="pickrow">
          <input type="datetime-local" id="end_at_pick" aria-label="\u0627\u062E\u062A\u064A\u0627\u0631 \u0648\u0642\u062A \u0627\u0644\u0646\u0647\u0627\u064A\u0629 \u0645\u0646 \u0627\u0644\u062A\u0642\u0648\u064A\u0645">
          <span class="hint" style="margin:0">\u0623\u0648 \u0627\u062E\u062A\u0627\u0631 \u0645\u0646 \u0627\u0644\u062A\u0642\u0648\u064A\u0645</span>
        </div>
        <p class="hint">\u0627\u0644\u0633\u0646\u0629-\u0627\u0644\u0634\u0647\u0631-\u0627\u0644\u064A\u0648\u0645 \u062B\u0645 \u0627\u0644\u0633\u0627\u0639\u0629:\u0627\u0644\u062F\u0642\u064A\u0642\u0629. \u0633\u064A\u0628\u0647\u0627 \u0641\u0627\u0636\u064A\u0629 \u0644\u0648 \u0639\u0627\u064A\u0632 \u062A\u0648\u0642\u0641\u0647 \u0628\u0625\u064A\u062F\u0643. \u0627\u0644\u0633\u0627\u0639\u0629 \u062F\u0644\u0648\u0642\u062A\u064A: <b>${m(e)}</b></p>
      </div>`}function ke({iconName:e,title:t,text:n,cta:r}){return`<div class="empty">
    <div class="empty-ico">${g(e||"info")}</div>
    <div class="empty-t">${m(t)}</div>
    <div class="empty-d">${m(n)}</div>
    ${r?`<a class="btn btn-ghost btn-sm" href="${r.href}">${g(r.iconName||"plus")}${m(r.text)}</a>`:""}
  </div>`}function il({sources:e,destinations:t,mode:n,auth:r,now:i,busy:a,isFull:l,settings:d}){d=d||{};let u=a?' style="display:none"':"",f=`<div class="card-head"><div class="head-ico">${g("live")}</div><div>
      <h2>\u0628\u062B \u062C\u062F\u064A\u062F</h2>
      <p class="card-sub">\u0627\u062E\u062A\u0627\u0631 \u0627\u0644\u0648\u062C\u0647\u0629 \u0627\u0644\u0644\u064A \u0627\u0644\u0628\u062B \u0647\u064A\u0631\u0648\u062D\u0644\u0647\u0627 \u0648\u0627\u0644\u0645\u0635\u062F\u0631 \u0627\u0644\u0644\u064A \u0647\u062A\u0633\u062D\u0628 \u0645\u0646\u0647\u060C \u0648\u062D\u062F\u062F \u0648\u0642\u062A \u0627\u0644\u0646\u0647\u0627\u064A\u0629 \u0644\u0648 \u0639\u0627\u064A\u0632\u0647 \u064A\u0642\u0641 \u0644\u0648\u062D\u062F\u0647.</p>
    </div></div>`;if(!t||!t.length)return`<div class="card" id="start-card"${u}>
  ${f}
  ${ke({iconName:"church",title:"\u0645\u0641\u064A\u0634 \u0648\u062C\u0647\u0629 \u0628\u062B \u0644\u0633\u0647",text:"\u0627\u0644\u0648\u062C\u0647\u0629 \u0647\u064A \u0627\u0644\u0642\u0646\u0627\u0629 \u0627\u0644\u0644\u064A \u0627\u0644\u0628\u062B \u0628\u064A\u0631\u0648\u062D\u0644\u0647\u0627 (\u064A\u0648\u062A\u064A\u0648\u0628 \u0623\u0648 \u0641\u064A\u0633\u0628\u0648\u0643) \u0648\u0645\u0639\u0627\u0647\u0627 \u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B. \u0636\u064A\u0641 \u0648\u0627\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644 \u0639\u0634\u0627\u0646 \u062A\u0642\u062F\u0631 \u062A\u0628\u062F\u0623.",cta:l?{href:"/channels",text:"\u0631\u0648\u062D \u0644\u0642\u0646\u0648\u0627\u062A YouTube",iconName:"youtube"}:null})}
  ${l?"":'<p class="hint">\u0645\u062D\u062A\u0627\u062C \u0627\u0644\u0645\u0633\u0624\u0648\u0644 \u064A\u0636\u064A\u0641 \u0648\u062C\u0647\u0629 \u0628\u062B \u0627\u0644\u0623\u0648\u0644.</p>'}
</div>`;if(!e||!e.length)return`<div class="card" id="start-card"${u}>
  ${f}
  ${ke({iconName:"sources",title:"\u0645\u0641\u064A\u0634 \u0645\u0635\u062F\u0631 \u0644\u0633\u0647",text:"\u0627\u0644\u0645\u0635\u062F\u0631 \u0647\u0648 \u0631\u0627\u0628\u0637 \u0627\u0644\u0628\u062B \u0627\u0644\u0644\u064A \u0627\u0644\u0644\u0648\u062D\u0629 \u0628\u062A\u0633\u062D\u0628 \u0645\u0646\u0647 (\u0632\u064A \u0644\u064A\u0646\u0643 \u0628\u062B \u0627\u0644\u0628\u0627\u0628\u0627). \u0636\u064A\u0641 \u0631\u0627\u0628\u0637 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0639\u0634\u0627\u0646 \u062A\u0628\u062F\u0623.",cta:l?{href:"#sources",text:"\u0636\u064A\u0641 \u0645\u0635\u062F\u0631",iconName:"plus"}:null})}
</div>`;let s=e.map(T=>`<option value="${m(T.id)}">${m(T.name)}</option>`).join(""),o=t.filter(T=>T.enabled!==!1&&(T.hasKey||T.platform==="fb_api")),p=t.map(T=>`<option value="${m(T.id)}" data-platform="${m(T.platform)}">${m(T.name)} \u2014 ${T.platform==="facebook"?"\u0641\u064A\u0633\u0628\u0648\u0643":T.platform==="fb_api"?"\u0641\u064A\u0633\u0628\u0648\u0643 (API)":"\u064A\u0648\u062A\u064A\u0648\u0628"}</option>`).join(""),b=n==="full",h=t[0],v=b&&h.platform==="youtube",y=d.videoThumb?`<div class="saved-thumb">
        <img src="/video/thumb.png?v=${m(d.videoThumb)}" alt="\u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u0645\u062D\u0641\u0648\u0638\u0629">
        <div>
          <b>\u0635\u0648\u0631\u0629 \u0645\u062D\u0641\u0648\u0638\u0629</b>
          <p class="hint" style="margin:2px 0 0">\u0647\u062A\u062A\u0631\u0641\u0639 \u0645\u0639 \u0627\u0644\u0628\u062B. \u0644\u0648 \u062E\u062A\u0631\u062A \u0635\u0648\u0631\u0629 \u062A\u0627\u0646\u064A\u0629 \u062A\u062D\u062A\u060C \u062F\u064A \u0628\u062A\u062A\u0633\u062A\u0628\u062F\u0644.</p>
          <label class="radio" style="margin-top:6px"><input type="checkbox" name="clear_thumb" value="1"><span>\u0627\u0645\u0633\u062D \u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u0645\u062D\u0641\u0648\u0638\u0629</span></label>
        </div>
      </div>`:"",k=`<div id="yt-fields" style="${v?"":"display:none"}">
    <p class="hint" style="margin-top:10px">\u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0648\u0635\u0641 \u0648\u0627\u0644\u0635\u0648\u0631\u0629 \u0628\u064A\u062A\u062D\u0641\u0638\u0648\u0627 \u0647\u0646\u0627. \u0627\u0636\u063A\u0637 \xAB\u0627\u062D\u0641\u0638 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A\xBB \u0639\u0634\u0627\u0646 \u062A\u0641\u0636\u0644 \u0645\u062D\u0641\u0648\u0638\u0629 \u0644\u0644\u0628\u062B \u0627\u0644\u062C\u0627\u064A\u060C \u0623\u0648 \u0633\u064A\u0628\u0647\u0627 \u0648\u0627\u0628\u062F\u0623 \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u0637\u0648\u0644.</p>
    <div class="grid2" style="margin-top:12px">
      <div class="field">
        <label for="title">\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0628\u062B</label>
        <input type="text" name="title" id="title" value="${m(d.videoTitle||"\u0628\u062B \u0645\u0628\u0627\u0634\u0631")}" maxlength="100">
        <p class="hint">\u062F\u0647 \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0644\u064A \u0647\u064A\u0638\u0647\u0631 \u0639\u0644\u0649 \u064A\u0648\u062A\u064A\u0648\u0628.</p>
      </div>
      <div class="field">
        <label for="description">\u0627\u0644\u0648\u0635\u0641 <span class="opt">(\u0627\u062E\u062A\u064A\u0627\u0631\u064A)</span></label>
        <textarea name="description" id="description" placeholder="\u0645\u062B\u0627\u0644: \u0642\u062F\u0627\u0633 \u0627\u0644\u0623\u062D\u062F \u0645\u0646 \u0643\u0646\u064A\u0633\u0629 \u0633\u0648\u062A\u064A\u0631\u064A\u0627" style="min-height:48px">${m(d.videoDescription||"")}</textarea>
        <p class="hint">\u0633\u0637\u0631 \u0623\u0648 \u0627\u062A\u0646\u064A\u0646 \u0628\u064A\u0638\u0647\u0631\u0648\u0627 \u062A\u062D\u062A \u0627\u0644\u0641\u064A\u062F\u064A\u0648.</p>
      </div>
    </div>
    <div class="grid2" style="margin-top:12px">
      <div class="field">
        <label for="privacy">\u0627\u0644\u062E\u0635\u0648\u0635\u064A\u0629</label>
        <select name="privacy" id="privacy">
          <option value="public">\u0639\u0627\u0645 \u2014 \u0623\u064A \u062D\u062F \u064A\u0642\u062F\u0631 \u064A\u0634\u0648\u0641\u0647</option>
          <option value="unlisted">\u063A\u064A\u0631 \u0645\u062F\u0631\u062C \u2014 \u0628\u0627\u0644\u0644\u064A\u0646\u0643 \u0628\u0633</option>
        </select>
        <p class="hint">\xAB\u0639\u0627\u0645\xBB \u0628\u064A\u0638\u0647\u0631 \u0641\u064A \u0627\u0644\u0642\u0646\u0627\u0629 \u0648\u0641\u064A \u0627\u0644\u0628\u062D\u062B.</p>
      </div>
      <div class="field">
        <label for="thumb-input">\u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u0645\u0635\u063A\u0631\u0629 <span class="opt">(\u0627\u062E\u062A\u064A\u0627\u0631\u064A)</span></label>
        ${y}
        <input type="file" name="thumbnail" id="thumb-input" accept="image/png,image/jpeg,image/webp" class="file-hidden">
        <label class="file-label" for="thumb-input">${g("plus")}\u0627\u062E\u062A\u0627\u0631 \u0635\u0648\u0631\u0629 \u0645\u0646 \u0627\u0644\u0645\u0648\u0628\u0627\u064A\u0644</label>
        <p class="file-name" id="file-name">\u0645\u0641\u064A\u0634 \u0635\u0648\u0631\u0629 \u0645\u062E\u062A\u0627\u0631\u0629</p>
        <p class="hint">\u0645\u0642\u0627\u0633 \u0661\u0662\u0668\u0660\xD7\u0667\u0662\u0660 \u0648\u0623\u0642\u0644 \u0645\u0646 \u0662 \u0645\u064A\u062C\u0627. \u0645\u062D\u062A\u0627\u062C\u0629 \u0642\u0646\u0627\u0629 \u0645\u062A\u0623\u0643\u062F\u0629 \u0628\u0631\u0642\u0645 \u062A\u0644\u064A\u0641\u0648\u0646.</p>
      </div>
    </div>
    <div class="vrow">
      <button class="btn btn-ghost btn-sm" type="submit" name="action" value="save">\u0627\u062D\u0641\u0638 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u062F\u064A</button>
      <button class="btn btn-ghost btn-sm" type="button" id="vcheck">\u0627\u0641\u062D\u0635 \u0631\u0628\u0637 \u064A\u0648\u062A\u064A\u0648\u0628</button>
      <button class="btn btn-ghost btn-sm" type="button" id="vapply">\u0637\u0628\u0651\u0642 \u0639\u0644\u0649 \u0627\u0644\u0628\u062B \u0627\u0644\u062D\u0627\u0644\u064A</button>
    </div>
    <p class="hint" id="vstatus" style="margin-top:6px"></p>
    <script>
    (function(){
      var out=document.getElementById('vstatus');
      var chk=document.getElementById('vcheck');
      var app=document.getElementById('vapply');
      if(chk)chk.addEventListener('click',function(){
        out.textContent='\u0628\u0641\u062D\u0635 \u0631\u0628\u0637 \u064A\u0648\u062A\u064A\u0648\u0628\u2026';
        fetch('/video/check').then(function(r){return r.json();}).then(function(j){
          if(!j.ok){out.textContent='\u0627\u0644\u0641\u062D\u0635 \u0641\u0634\u0644: '+j.error;return;}
          var t=[];
          t.push(j.canWrite?'\u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0643\u0627\u0641\u064A\u0629 \u0644\u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0648\u0631\u0641\u0639 \u0627\u0644\u0635\u0648\u0631\u0629':'\u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0646\u0627\u0642\u0635\u0629\u060C \u0644\u0627\u0632\u0645 \u062A\u0631\u0628\u0637 \u0627\u0644\u0642\u0646\u0627\u0629 \u062A\u0627\u0646\u064A');
          t.push(j.verified?'\u0627\u0644\u0642\u0646\u0627\u0629 \u0645\u062A\u0623\u0643\u062F\u0629\u060C \u064A\u0648\u062A\u064A\u0648\u0628 \u0627\u0644\u0645\u0641\u0631\u0648\u0636 \u064A\u0642\u0628\u0644 \u0627\u0644\u0635\u0648\u0631\u0629':'\u0627\u0644\u0642\u0646\u0627\u0629 \u0645\u0634 \u0645\u062A\u0623\u0643\u062F\u0629 \u0628\u0631\u0642\u0645 \u062A\u0644\u064A\u0641\u0648\u0646\u060C \u064A\u0648\u062A\u064A\u0648\u0628 \u0647\u064A\u0631\u0641\u0636 \u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u0645\u0635\u063A\u0631\u0629');
          if(j.channel&&j.channel.title)t.push('\u0627\u0644\u0642\u0646\u0627\u0629: '+j.channel.title);
          out.textContent=t.join(' \xB7 ');
        }).catch(function(){out.textContent='\u0627\u0644\u0641\u062D\u0635 \u0641\u0634\u0644\u060C \u062C\u0631\u0628 \u062A\u0627\u0646\u064A';});
      });
      if(app)app.addEventListener('click',function(){
        out.textContent='\u0628\u0637\u0628\u0651\u0642 \u0639\u0644\u0649 \u0627\u0644\u0628\u062B \u0627\u0644\u062D\u0627\u0644\u064A\u2026';
        fetch('/video/apply',{method:'POST'}).then(function(r){location.href=r.url||'/';}).catch(function(){out.textContent='\u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u0641\u0634\u0644';});
      });
    })();
    </script>
  </div>`,A=`<div class="banner info" id="dest-note" style="margin:12px 0 0;${v?"display:none":""}">${g("info")}<div><b id="dest-note-title">${h.platform==="facebook"?"\u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0635\u0648\u0631\u0629 \u0628\u064A\u062A\u0638\u0628\u0637\u0648\u0627 \u0645\u0646 \u0641\u064A\u0633\u0628\u0648\u0643":"\u0627\u0644\u0648\u0636\u0639: \u062F\u0641\u0639 \u0645\u0628\u0627\u0634\u0631"}</b><span id="dest-note-body">${h.platform==="facebook"?"\u0641\u064A\u0633\u0628\u0648\u0643 \u0645\u0634 \u0628\u064A\u062F\u0639\u0645 \u0631\u0641\u0639 \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0635\u0648\u0631\u0629 \u0645\u0646 \u0628\u0631\u0629\u060C \u0641\u0638\u0628\u0637\u0647\u0645 \u0641\u064A \u0635\u0641\u062D\u0629 \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u0641\u064A\u0633\u0628\u0648\u0643 \u0642\u0628\u0644 \u0645\u0627 \u062A\u0628\u062F\u0623.":"\u0627\u0644\u0644\u0648\u062D\u0629 \u0647\u062A\u0628\u062B \u0639\u0644\u0649 \u0627\u0644\u0648\u062C\u0647\u0629 \u062F\u064A \u0639\u0644\u0649 \u0637\u0648\u0644. \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0648\u0635\u0641 \u0648\u0627\u0644\u062E\u0635\u0648\u0635\u064A\u0629 \u0648\u0627\u0644\u0635\u0648\u0631\u0629 \u0628\u062A\u062A\u0638\u0628\u0637\u0648\u0627 \u0645\u0646 \u0627\u0644\u0645\u0646\u0635\u0629 \u0646\u0641\u0633\u0647\u0627."}</span></div></div>`;return`<div class="card" id="start-card"${u}>
  ${f}
  <form method="post" action="/start" id="start-form" enctype="multipart/form-data">
    <div class="grid2">
      <div class="field">
        <label for="destination_id">\u0661. \u0648\u062C\u0647\u0629 \u0627\u0644\u0628\u062B</label>
        <select name="destination_id" id="destination_id" required>${p}</select>
        <p class="hint">\u0627\u0644\u0642\u0646\u0627\u0629 \u0627\u0644\u0644\u064A \u0627\u0644\u0628\u062B \u0647\u064A\u0631\u0648\u062D\u0644\u0647\u0627. \u0643\u0644 \u0648\u062C\u0647\u0629 \u0644\u064A\u0647\u0627 \u0645\u0641\u062A\u0627\u062D \u0628\u062B \u0644\u0648\u062D\u062F\u0647\u0627.</p>
        ${o.length?`<p class="hint" style="margin-top:6px"><b>\u0627\u0644\u0648\u062C\u0647\u0627\u062A \u0627\u0644\u0644\u064A \u0647\u062A\u0627\u062E\u062F \u0627\u0644\u0628\u062B \u0645\u0639 \u0628\u0639\u0636: ${o.map(T=>m(T.name)).join(" + ")}</b> \u2014 \u0643\u0644 \u0627\u0644\u0648\u062C\u0647\u0627\u062A \u0627\u0644\u0645\u0641\u062A\u0648\u062D\u0629 \u0628\u062A\u0627\u062E\u062F \u0646\u0641\u0633 \u0627\u0644\u0628\u062B. \u062A\u0642\u0641\u0644 \u0623\u064A \u0648\u0627\u062D\u062F\u0629 \u0645\u0646 \u0635\u0641\u062D\u0629 \u0627\u0644\u0642\u0646\u0648\u0627\u062A.</p>`:""}
      </div>
      <div class="field">
        <label for="source_id">\u0662. \u0627\u0644\u0645\u0635\u062F\u0631</label>
        <select name="source_id" id="source_id" required>${s}</select>
        <div class="vrow" style="margin-top:8px">
          <button class="btn btn-ghost btn-sm" type="button" id="src-test">${g("play")}\u0627\u0641\u062D\u0635 \u0627\u0644\u0645\u0635\u062F\u0631</button>
          <span class="hint" id="src-test-out" style="margin:0">\u0628\u064A\u0641\u062D\u0635 \u0627\u0644\u0631\u0627\u0628\u0637: \u0635\u0648\u0631\u0629\u060C \u0635\u0648\u062A\u060C \u062F\u0642\u0629\u060C \u0648\u0645\u0639\u062F\u0644 \u0625\u0637\u0627\u0631\u0627\u062A.</span>
        </div>
        <p class="hint">\u0627\u0644\u0631\u0627\u0628\u0637 \u0627\u0644\u0644\u064A \u0627\u0644\u0644\u0648\u062D\u0629 \u0647\u062A\u0633\u062D\u0628 \u0645\u0646\u0647. \u0628\u064A\u062A\u0636\u0627\u0641 \u0645\u0646 \u0642\u0633\u0645 \u0627\u0644\u0645\u0635\u0627\u062F\u0631.</p>
      </div>
    </div>
    <div class="grid2" style="margin-top:12px">
      ${rl(i)}
      <div class="field" style="align-self:end">
        <div class="subcard" style="margin-top:0">
          <h3>${g("info")}\u0642\u0628\u0644 \u0645\u0627 \u062A\u062F\u0648\u0633 \u0627\u0628\u062F\u0623</h3>
          <p class="hint" style="margin:6px 0 0">\u0627\u062A\u0623\u0643\u062F \u0625\u0646 \u0627\u0644\u0645\u0635\u062F\u0631 \u0634\u063A\u0627\u0644 \u062F\u0644\u0648\u0642\u062A\u064A. \u0627\u0644\u0628\u062B \u0628\u064A\u0628\u062F\u0623 \u0641\u064A \u062E\u0644\u0627\u0644 \u062B\u0648\u0627\u0646\u064A\u060C \u0648\u0627\u0644\u062D\u0627\u0644\u0629 \u0628\u062A\u062A\u062D\u062F\u062B \u0644\u0648\u062D\u062F\u0647\u0627 \u062A\u062D\u062A.</p>
        </div>
      </div>
    </div>
    ${k}
    ${A}
    <button class="btn btn-primary btn-block" type="submit" style="margin-top:16px">${g("play")}\u0627\u0628\u062F\u0623 \u0627\u0644\u0628\u062B</button>
    <button class="btn btn-ghost btn-block" type="button" id="start-reset" style="margin-top:8px">${g("trash")}مسح الحقول</button>
    <p class="hint" id="start-reset-note" hidden style="text-align:center;color:var(--green);margin-top:6px">اتمسحت الحقول اللي كتبتها. المصادر والقنوات والإعدادات زي ما هي.</p>
    <p class="hint" style="text-align:center">\u0647\u064A\u0642\u0641 \u0644\u0648\u062D\u062F\u0647 \u0641\u064A \u0648\u0642\u062A \u0627\u0644\u0646\u0647\u0627\u064A\u0629\u060C \u0623\u0648 \u0644\u0645\u0627 \u062A\u062F\u0648\u0633 \u0648\u0642\u0641 \u0627\u0644\u0628\u062B.</p>
  </form>
</div>`}function pi({sources:e,isFull:t}){let n=e&&e.length?e.map(i=>t?`<div class="src">
  <div class="src-ico">${g("link")}</div>
  <div class="src-body">
    <div class="src-name">${m(i.name)}</div>
    <div class="src-line">
      <span class="src-url">${m(i.url)}</span>
      <button class="iconbtn iconbtn-sm" type="button" title="\u0646\u0633\u062E \u0627\u0644\u0631\u0627\u0628\u0637" data-copy="${m(i.url)}">${g("copy")}</button>
    </div>
    <details class="edit">
      <summary>${g("edit")}\u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0645\u0635\u062F\u0631</summary>
      <div class="editbox">
        <form method="post" action="/sources/save">
          <input type="hidden" name="id" value="${m(i.id)}">
          <div class="field" style="margin-bottom:10px">
            <label>\u0627\u0644\u0627\u0633\u0645</label>
            <input type="text" name="name" value="${m(i.name)}">
          </div>
          <div class="field" style="margin-bottom:10px">
            <label>\u0627\u0644\u0631\u0627\u0628\u0637</label>
            <input type="text" name="url" value="${m(i.url)}" dir="ltr">
          </div>
          <button class="btn btn-primary btn-sm" type="submit">\u062D\u0641\u0638 \u0627\u0644\u062A\u0639\u062F\u064A\u0644</button>
        </form>
        <form method="post" action="/sources/delete" onsubmit="return confirm('\u062A\u062D\u0630\u0641 \u0627\u0644\u0645\u0635\u062F\u0631 \u062F\u0647\u061F')" style="margin-top:8px">
          <input type="hidden" name="id" value="${m(i.id)}">
          <button class="btn btn-ghost btn-sm danger" type="submit">${g("trash")}\u062D\u0630\u0641 \u0627\u0644\u0645\u0635\u062F\u0631</button>
        </form>
      </div>
    </details>
  </div>
</div>`:`<div class="src">
  <div class="src-ico">${g("link")}</div>
  <div class="src-body">
    <div class="src-name">${m(i.name)}</div>
    <div class="src-line">
      <span class="src-url">${m(i.url)}</span>
      <button class="iconbtn iconbtn-sm" type="button" title="\u0646\u0633\u062E \u0627\u0644\u0631\u0627\u0628\u0637" data-copy="${m(i.url)}">${g("copy")}</button>
    </div>
  </div>
</div>`).join(""):ke({iconName:"sources",title:"\u0645\u0641\u064A\u0634 \u0645\u0635\u0627\u062F\u0631 \u0644\u0633\u0647",text:t?"\u0636\u064A\u0641 \u0631\u0627\u0628\u0637 \u0627\u0644\u0628\u062B \u0627\u0644\u0644\u064A \u0647\u062A\u0633\u062D\u0628 \u0645\u0646\u0647 \u0645\u0646 \u0627\u0644\u0641\u0648\u0631\u0645 \u062A\u062D\u062A.":"\u0627\u0637\u0644\u0628 \u0645\u0646 \u0627\u0644\u0645\u0633\u0624\u0648\u0644 \u064A\u0636\u064A\u0641 \u0645\u0635\u062F\u0631 \u0644\u0644\u0628\u062B.",cta:t?{href:"#s-new",text:"\u0636\u064A\u0641 \u0645\u0635\u062F\u0631",iconName:"plus"}:null}),r=t?`<div class="subcard" id="s-new">
      <h3>${g("plus")}\u0645\u0635\u062F\u0631 \u062C\u062F\u064A\u062F</h3>
      <p class="hint" style="margin:4px 0 10px">\u0627\u0633\u0645 \u0644\u0644\u062A\u0645\u064A\u064A\u0632 + \u0631\u0627\u0628\u0637 \u0627\u0644\u0628\u062B \u0646\u0641\u0633\u0647.</p>
      <div class="field" style="margin:0 0 10px">
        <label for="yt-test">اختبار رابط يوتيوب</label>
        <input type="text" id="yt-test" dir="ltr" placeholder="https://www.youtube.com/watch?v=...">
      </div>
      <button class="btn btn-sm" type="button" id="yt-test-btn">اختبر رابط يوتيوب</button>
      <button class="btn btn-sm" type="button" id="yt-diag-btn">تشخيص يوتيوب</button>
      <div class="hint" id="yt-test-out" style="margin:6px 0 10px"></div>
      <pre class="hint" id="yt-diag-out" dir="ltr" style="display:none;white-space:pre-wrap;word-break:break-all;margin:0 0 14px;font-size:12px;text-align:left"></pre>
      <details class="edit" style="margin:0 0 14px">
        <summary>الكوكيز وصلاحية يوتيوب</summary>
        <div class="editbox">
          <div class="hint" id="yt-ck-state" style="margin:0 0 8px">بتحميل الحالة…</div>
          <div class="field" style="margin-bottom:10px">
            <label for="yt-ck-text">الصق محتوى cookies.txt هنا</label>
            <textarea id="yt-ck-text" rows="6" dir="ltr" style="width:100%;font-size:12px;font-family:monospace" placeholder="# Netscape HTTP Cookie File"></textarea>
          </div>
          <button class="btn btn-primary btn-sm" type="button" id="yt-ck-save">حفظ الكوكيز</button>
          <button class="btn btn-sm" type="button" id="yt-ck-clear">مسح الكوكيز</button>
          <div class="hint" id="yt-ck-out" style="margin:8px 0 0"></div>
        </div>
      </details>
      <form method="post" action="/sources/add">
        <div class="grid2">
          <div class="field">
            <label for="s-name">\u0627\u0633\u0645 \u0627\u0644\u0645\u0635\u062F\u0631</label>
            <input type="text" name="name" id="s-name" placeholder="\u0645\u062B\u0627\u0644: \u0628\u062B \u0627\u0644\u0643\u0646\u064A\u0633\u0629" required>
          </div>
          <div class="field">
            <label for="s-url">\u0631\u0627\u0628\u0637 \u0627\u0644\u0628\u062B</label>
            <input type="text" name="url" id="s-url" placeholder="https://example.com/live/index.m3u8" dir="ltr" required>
          </div>
        </div>
        <p class="hint">\u0628\u064A\u062A\u0642\u0628\u0644 \u0631\u0627\u0628\u0637 <code>m3u8</code> \u0623\u0648 \u0623\u064A \u0631\u0627\u0628\u0637 ffmpeg \u064A\u0642\u062F\u0631 \u064A\u0642\u0631\u0627\u0647.</p>
        <button class="btn btn-ghost" type="submit" style="margin-top:12px">${g("plus")}\u0623\u0636\u0641 \u0645\u0635\u062F\u0631</button>
      </form>
    </div>`:"";return`<div class="card" id="sources">
  <div class="card-head"><div class="head-ico">${g("sources")}</div><div>
      <h2>\u0627\u0644\u0645\u0635\u0627\u062F\u0631</h2>
      <p class="card-sub">\u0631\u0648\u0627\u0628\u0637 \u0627\u0644\u0628\u062B \u0627\u0644\u0644\u064A \u0627\u0644\u0644\u0648\u062D\u0629 \u0628\u062A\u0633\u062D\u0628 \u0645\u0646\u0647\u0627. \u0636\u064A\u0641 \u0627\u0644\u0631\u0627\u0628\u0637 \u0645\u0631\u0629 \u0648\u0627\u062D\u062F\u0629 \u0648\u0627\u0633\u062A\u062E\u062F\u0645\u0647 \u0643\u0644 \u0645\u0631\u0629.</p>
    </div></div>
  ${n}
  ${r}
</div>`}function ol({mode:e,auth:t,tokenBlock:n,hasCreds:r,isFull:i}){let a=t&&t.channelTitle?m(t.channelTitle):"";return e==="full"?`<div class="subcard">
      <h3>${g("check")}\u0642\u0646\u0627\u0629 \u064A\u0648\u062A\u064A\u0648\u0628 \u0645\u0631\u0628\u0648\u0637\u0629</h3>
      <p class="hint" style="margin:4px 0 0">${a?"\u0645\u0631\u0628\u0648\u0637\u0629 \u0639\u0644\u0649: <b>"+a+"</b>. ":""}\u0627\u0644\u0644\u0648\u062D\u0629 \u0628\u062A\u0639\u0645\u0644 \u062D\u062F\u062B \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u064A\u0648\u062A\u064A\u0648\u0628 \u0648\u062A\u0631\u0641\u0639 \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0635\u0648\u0631\u0629 \u062A\u0644\u0642\u0627\u0626\u064A.</p>
      ${i?`<div class="clearrow">
        <a class="btn btn-ghost btn-sm" href="/auth/google">${g("external")}\u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0631\u0628\u0637</a>
      </div>`:""}
      ${n}
    </div>`:e==="oauth-needed"?`<div class="subcard">
      <h3>${g("alert")}\u0646\u0627\u0642\u0635 \u062E\u0637\u0648\u0629 \u0648\u0627\u062D\u062F\u0629</h3>
      <p class="hint" style="margin:4px 0 0">\u0628\u064A\u0627\u0646\u0627\u062A \u062C\u0648\u062C\u0644 \u0645\u062D\u0641\u0648\u0638\u0629\u060C \u0628\u0633 \u0644\u0627\u0632\u0645 \u062A\u0631\u0628\u0637 \u0627\u0644\u0642\u0646\u0627\u0629 \u0645\u0631\u0629 \u0648\u0627\u062D\u062F\u0629 \u0639\u0634\u0627\u0646 \u0627\u0644\u0644\u0648\u062D\u0629 \u062A\u0642\u062F\u0631 \u062A\u0639\u0645\u0644 \u062D\u062F\u062B \u0627\u0644\u0628\u062B \u0648\u062A\u0638\u0628\u0637 \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0635\u0648\u0631\u0629.</p>
      ${i?`<div class="clearrow">
        <a class="btn btn-primary btn-sm" href="/auth/google">${g("link")}\u0627\u0631\u0628\u0637 \u0642\u0646\u0627\u0629 \u064A\u0648\u062A\u064A\u0648\u0628</a>
      </div>`:'<p class="hint">\u0645\u062D\u062A\u0627\u062C \u0627\u0644\u0645\u0633\u0624\u0648\u0644 \u064A\u0631\u0628\u0637 \u0627\u0644\u0642\u0646\u0627\u0629.</p>'}
    </div>`:`<div class="subcard">
    <h3>${g("info")}\u0645\u0634 \u0645\u0631\u0628\u0648\u0637\u0629 \u0628\u062C\u0648\u062C\u0644</h3>
    <p class="hint" style="margin:4px 0 0">${r?"\u0645\u0641\u064A\u0634 \u0642\u0646\u0627\u0629 \u0645\u0631\u0628\u0648\u0637\u0629. \u062A\u0642\u062F\u0631 \u062A\u0631\u0628\u0637\u0647\u0627\u060C \u0623\u0648 \u062A\u0633\u064A\u0628\u0647\u0627 \u0648\u062A\u0634\u062A\u063A\u0644 \u0628\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B \u0627\u0644\u0645\u0628\u0627\u0634\u0631 \u0645\u0646 \u063A\u064A\u0631 YouTube API.":"\u0639\u0634\u0627\u0646 \u062A\u0631\u0628\u0637 \u0642\u0646\u0627\u0629 \u064A\u0648\u062A\u064A\u0648\u0628\u060C \u062D\u0637 Google client id \u0648 client secret \u0641\u064A \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0623\u0648\u0644. \u0645\u0646 \u063A\u064A\u0631\u0647\u0645 \u0627\u0644\u0628\u062B \u0634\u063A\u0627\u0644 \u0639\u0627\u062F\u064A \u0628\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B\u060C \u0628\u0633 \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0635\u0648\u0631\u0629 \u0628\u062A\u062A\u0638\u0628\u0637 \u0645\u0646 YouTube Studio."}</p>
    ${i?`<div class="clearrow">
      ${r?`<a class="btn btn-primary btn-sm" href="/auth/google">${g("link")}\u0627\u0631\u0628\u0637 \u0642\u0646\u0627\u0629 \u064A\u0648\u062A\u064A\u0648\u0628</a>`:`<a class="btn btn-ghost btn-sm" href="/settings">${g("settings")}\u0631\u0648\u062D \u0644\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A</a>`}
    </div>`:""}
  </div>`}function al({destinations:e,isFull:t}){let fbd=(e||[]).filter(d=>d.platform==="fb_api"),n=(e||[]).filter(d=>d.platform!=="fb_api"),r=n.some(d=>d.platform==="facebook"),i=n.length?n.map(d=>{let u=/^rtmp:\/\//i.test(String(d.serverUrl||"")),f=d.enabled!==!1;return`<div class="src" data-dest="${m(d.id)}">
    <div class="src-ico">${g(d.platform==="facebook"?"link":"youtube")}</div>
    <div class="src-body">
      <div class="src-name">${m(d.name)}
        <span class="chip ${d.platform==="facebook"?"blue":""}">${d.platform==="facebook"?"\u0641\u064A\u0633\u0628\u0648\u0643":"\u064A\u0648\u062A\u064A\u0648\u0628"}</span>
        ${d.hasKey?"":`<span class="chip warn">${g("warn")}\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B \u0645\u0634 \u0645\u062D\u0637\u0648\u0637</span>`}
        ${u?`<span class="chip warn" title="\u0645\u0639\u0638\u0645 \u0627\u0644\u0627\u0633\u062A\u0636\u0627\u0641\u0627\u062A \u0628\u062A\u062D\u062C\u0628 \u0627\u0644\u0628\u0648\u0631\u062A 1935">${g("warn")}rtmp \u0639\u0644\u0649 80</span>`:""}
      </div>
      ${t?`<div class="kv"><span>\u0627\u0644\u0633\u064A\u0631\u0641\u0631:</span><span class="mono">${m(d.serverUrl)}</span></div>`:""}
      ${t?`<div class="field" style="margin:10px 0 0">
        <label for="key-${m(d.id)}">\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B ${d.hasKey?`<span class="opt">\u0645\u062D\u0641\u0648\u0638: ${m(d.keyMasked)}</span>`:""}</label>
        <div class="tick-edit">
          <input type="text" id="key-${m(d.id)}" data-dest-key="${m(d.id)}" value="" placeholder="${d.hasKey?"\u0633\u064A\u0628\u0647\u0627 \u0641\u0627\u0636\u064A\u0629 \u0644\u0648 \u0645\u0634 \u0639\u0627\u064A\u0632 \u062A\u063A\u064A\u0651\u0631\u0647":"\u0627\u0644\u0635\u0642 \u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B \u0647\u0646\u0627"}" dir="ltr" autocomplete="off">
          <button class="iconbtn iconbtn-sm" type="button" data-dest-key-save="${m(d.id)}" title="\u0627\u062D\u0641\u0638 \u0627\u0644\u0645\u0641\u062A\u0627\u062D" aria-label="\u0627\u062D\u0641\u0638 \u0627\u0644\u0645\u0641\u062A\u0627\u062D">${g("check")}</button>
        </div>
        <p class="hint">\u0628\u064A\u062A\u062D\u0641\u0638 \u0623\u0648\u0644 \u0645\u0627 \u062A\u0633\u064A\u0628 \u0627\u0644\u062E\u0627\u0646\u0629\u060C \u0645\u0646 \u063A\u064A\u0631 \u0632\u0631\u0627\u0631 \u062D\u0641\u0638.</p>
      </div>`:""}
      ${t?`<div class="dest-actions">
        <label class="switchline" title="\u0627\u0644\u0648\u062C\u0647\u0629 \u062F\u064A \u062A\u0627\u062E\u062F \u0627\u0644\u0628\u062B \u0645\u0639 \u0627\u0644\u0628\u0627\u0642\u064A">
          <input type="checkbox" data-dest-toggle="${m(d.id)}"${f?" checked":""}>
          <span>${f?"\u0647\u064A\u0627\u062E\u062F \u0627\u0644\u0628\u062B":"\u0645\u0642\u0641\u0648\u0644"}</span>
        </label>
        <form method="post" action="/destinations/delete" onsubmit="return confirm('\u062A\u0634\u064A\u0644 \u0627\u0644\u0648\u062C\u0647\u0629 \u062F\u064A\u061F')">
          <input type="hidden" name="id" value="${m(d.id)}">
          <button class="btn btn-ghost btn-sm danger" type="submit">${g("trash")}\u0634\u064A\u0644</button>
        </form>
      </div>`:""}
    </div>
  </div>`}).join(""):ke({iconName:"church",title:"\u0645\u0641\u064A\u0634 \u0648\u062C\u0647\u0627\u062A \u0644\u0633\u0647",text:"\u0636\u064A\u0641 \u0648\u062C\u0647\u0629 \u0648\u0627\u062D\u062F\u0629 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644: \u0627\u0633\u0645\u0647\u0627\u060C \u0648\u0627\u0644\u0645\u0646\u0635\u0629\u060C \u0648\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B \u0627\u0644\u0644\u064A \u0647\u062A\u0644\u0627\u0642\u064A\u0647 \u0641\u064A \u064A\u0648\u062A\u064A\u0648\u0628 \u0623\u0648 \u0641\u064A\u0633\u0628\u0648\u0643.",cta:null}),a=t&&!r?`<form method="post" action="/destinations/facebook" style="margin:10px 0 0">
    <button class="btn btn-ghost btn-sm" type="submit">${g("plus")}\u0636\u064A\u0641 \u0641\u064A\u0633\u0628\u0648\u0643</button>
    <span class="hint" style="display:inline-block;margin:0 8px 0 0">\u0628\u064A\u0636\u064A\u0641 \u0648\u062C\u0647\u0629 \u0641\u064A\u0633\u0628\u0648\u0643 \u0628\u0639\u0646\u0648\u0627\u0646\u0647\u0627 \u0627\u0644\u062C\u0627\u0647\u0632\u060C \u0648\u062A\u0644\u0632\u0642 \u0645\u0641\u062A\u0627\u062D\u0647\u0627 \u0628\u0639\u062F\u0647\u0627.</span>
  </form>`:"",l=t?`<div class="subcard" id="d-new">
    <h3>${g("plus")}\u0648\u062C\u0647\u0629 \u062C\u062F\u064A\u062F\u0629</h3>
    <p class="hint" style="margin:4px 0 10px">\u0636\u064A\u0641 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0642\u0646\u0627\u0629 \u0623\u0648 \u0627\u0644\u0635\u0641\u062D\u0629 \u0627\u0644\u0644\u064A \u0647\u062A\u0628\u0639\u062A \u0644\u0647\u0627 \u0627\u0644\u0628\u062B. \u0643\u0644 \u0627\u0644\u0648\u062C\u0647\u0627\u062A \u0627\u0644\u0645\u0641\u062A\u0648\u062D\u0629 \u0628\u062A\u0627\u062E\u062F \u0627\u0644\u0628\u062B \u0641\u064A \u0646\u0641\u0633 \u0627\u0644\u0648\u0642\u062A.</p>
    <form method="post" action="/destinations/add">
      <div class="grid2">
        <div class="field">
          <label for="d-name">\u0627\u0633\u0645 \u0627\u0644\u0648\u062C\u0647\u0629</label>
          <input type="text" name="name" id="d-name" placeholder="\u0645\u062B\u0627\u0644: \u0642\u0646\u0627\u0629 \u0627\u0644\u0643\u0646\u064A\u0633\u0629" required>
          <p class="hint">\u0627\u062E\u062A\u0627\u0631 \u0627\u0633\u0645 \u0645\u0646 \u0639\u0646\u062F\u0643 \u064A\u0633\u0647\u0651\u0644 \u0639\u0644\u064A\u0643 \u062A\u0639\u0631\u0641 \u0627\u0644\u0648\u062C\u0647\u0629 \u0648\u0627\u0646\u062A \u0628\u062A\u0628\u062F\u0623 \u0627\u0644\u0628\u062B.</p>
        </div>
        <div class="field">
          <label for="d-platform">\u0627\u0644\u0645\u0646\u0635\u0629</label>
          <select name="platform" id="d-platform">
            <option value="youtube">\u064A\u0648\u062A\u064A\u0648\u0628</option>
            <option value="facebook">\u0641\u064A\u0633\u0628\u0648\u0643</option>
          </select>
          <p class="hint">\u0627\u0644\u0645\u0646\u0635\u0629 \u0628\u062A\u062D\u062F\u062F \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0627\u0641\u062A\u0631\u0627\u0636\u064A \u0628\u0633\u061B \u062A\u0642\u062F\u0631 \u062A\u063A\u064A\u0651\u0631\u0647.</p>
        </div>
      </div>
      <div class="field" style="margin-top:12px">
        <label for="d-server">\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0633\u064A\u0631\u0641\u0631</label>
        <input type="text" name="server_url" id="d-server" dir="ltr" placeholder="rtmps://a.rtmp.youtube.com:443/live2/">
        <p class="hint">\u0633\u064A\u0628\u0647 \u0641\u0627\u0636\u064A \u0648\u0647\u064A\u062A\u062D\u0637 \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0627\u0641\u062A\u0631\u0627\u0636\u064A \u0644\u0644\u0645\u0646\u0635\u0629. \u0627\u0644\u0623\u0641\u0636\u0644 rtmps \u0639\u0644\u0649 443.</p>
      </div>
      <div class="field" style="margin-top:12px">
        <label for="d-key">\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B</label>
        <input type="text" name="key" id="d-key" dir="ltr" autocomplete="off" placeholder="\u0627\u0644\u0635\u0642 \u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B">
        <p class="hint">\u0645\u0646 \u064A\u0648\u062A\u064A\u0648\u0628: YouTube Studio \u2190 \u0628\u062B \u0645\u0628\u0627\u0634\u0631 \u2190 \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0628\u062B \u2190 \u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B. \u0645\u0646 \u0641\u064A\u0633\u0628\u0648\u0643: Live Producer \u2190 \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0628\u062B.</p>
      </div>
      <button class="btn btn-primary btn-sm" type="submit" style="margin-top:12px">${g("plus")}\u0636\u064A\u0641 \u0627\u0644\u0648\u062C\u0647\u0629</button>
    </form>
  </div>`:"";let fbc=t?`<div class="card" id="fbapi" style="margin-top:16px">
  <div class="card-head"><div class="head-ico">${g("link")}</div><div>
    <h2>فيسبوك (API)</h2>
    <p class="card-sub">هنا بتدي رقم الصفحة وتوكن الصفحة مرة واحدة، والبانل يعمل الفيديو المباشر بنفسه وياخد مفتاح البث من فيسبوك. مش محتاج تفتح Live Producer.</p>
  </div></div>
  <div style="margin-top:14px">
    ${fbd.length?fbd.map(d=>`<div class="src" data-dest="${m(d.id)}">
      <div class="src-ico">${g("link")}</div>
      <div class="src-body">
        <div class="src-name">${m(d.name)}</div>
        <div class="src-meta">صفحة ${m(d.pageId||"")} · توكن ${m(d.tokenMasked||"غير محفوظ")}</div>
      </div>
      <div class="src-actions">
        <form method="post" action="/destinations/fb-api/test" style="display:inline"><input type="hidden" name="id" value="${m(d.id)}"><button class="btn btn-ghost btn-sm" type="submit">اختبار</button></form>
        <form method="post" action="/destinations/delete" style="display:inline"><input type="hidden" name="id" value="${m(d.id)}"><button class="btn btn-ghost btn-sm" type="submit">حذف</button></form>
      </div>
    </div>`).join(""):`<p class="hint">مفيش وجهة فيسبوك بالـ API لسه.</p>`}
    <form method="post" action="/destinations/fb-api/save" style="margin-top:12px">
      <div class="grid2">
        <div class="field"><label for="fb-name">اسم الوجهة</label><input type="text" name="name" id="fb-name" placeholder="مثال: صفحة الكنيسة" required></div>
        <div class="field"><label for="fb-page">رقم الصفحة (Page ID)</label><input type="text" name="page_id" id="fb-page" dir="ltr" placeholder="1234567890" required><p class="hint">من إعدادات الصفحة ← About ← Page ID.</p></div>
      </div>
      <div class="field" style="margin-top:12px"><label for="fb-token">توكن الصفحة</label><input type="text" name="token" id="fb-token" dir="ltr" autocomplete="off" placeholder="Page access token"><p class="hint">توكن طويل الأمد للصفحة، محتاج صلاحيات pages_manage_posts و publish_video.</p></div>
      <button class="btn btn-primary btn-sm" type="submit" style="margin-top:12px">${g("plus")}ضيف وجهة فيسبوك</button>
    </form>
  </div>
</div>`:"";return`${i}
  ${a}
  ${fbc}
  ${l}`}function sl({destinations:e,mode:t,auth:n,tokenBlock:r,hasCreds:i,isFull:a}){return`<div class="section" id="channels">
<div class="card">
  <div class="card-head"><div class="head-ico">${g("youtube")}</div><div>
    <h2>\u0642\u0646\u0648\u0627\u062A YouTube</h2>
    <p class="card-sub">\u0627\u0644\u0642\u0646\u0627\u0629 \u0627\u0644\u0645\u0631\u0628\u0648\u0637\u0629 \u0628\u062D\u0633\u0627\u0628 \u062C\u0648\u062C\u0644\u060C \u0648\u0627\u0644\u0648\u062C\u0647\u0627\u062A \u0627\u0644\u0644\u064A \u0627\u0644\u0628\u062B \u0628\u064A\u0631\u0648\u062D\u0644\u0647\u0627. \u062A\u0642\u062F\u0631 \u062A\u0636\u064A\u0641 \u0623\u0643\u062A\u0631 \u0645\u0646 \u0648\u062C\u0647\u0629 \u0648\u062A\u062E\u062A\u0627\u0631 \u0648\u0627\u062D\u062F\u0629 \u0648\u0642\u062A \u0627\u0644\u0628\u062B.</p>
  </div></div>
  <div style="margin-top:16px">
    <h3 style="font-size:13.5px;margin:0 0 4px;display:flex;align-items:center;gap:8px;color:#344054">${g("live")}\u0648\u062C\u0647\u0627\u062A \u0627\u0644\u0628\u062B</h3>
    <p class="hint" id="chan-msg" style="display:none;margin:0 0 6px"></p>
    <p class="hint" style="margin:0 0 6px">\u0643\u0644 \u0648\u062C\u0647\u0629 \u0644\u064A\u0647\u0627 \u0639\u0646\u0648\u0627\u0646 \u0633\u064A\u0631\u0641\u0631 \u0648\u0645\u0641\u062A\u0627\u062D \u062E\u0627\u0635 \u0628\u064A\u0647\u0627. \u0643\u0644 \u0627\u0644\u0648\u062C\u0647\u0627\u062A \u0627\u0644\u0645\u0641\u062A\u0648\u062D\u0629 \u0628\u062A\u0627\u062E\u062F \u0646\u0641\u0633 \u0627\u0644\u0628\u062B \u0641\u064A \u0646\u0641\u0633 \u0627\u0644\u0648\u0642\u062A\u060C \u0648\u062A\u0642\u062F\u0631 \u062A\u0642\u0641\u0644 \u0623\u064A \u0648\u0627\u062D\u062F\u0629 \u0644\u0648 \u0639\u0627\u064A\u0632 \u062A\u0628\u062B \u0639\u0644\u0649 \u0627\u0644\u062A\u0627\u0646\u064A\u0629 \u0644\u0648\u062D\u062F\u0647\u0627.</p>
    ${al({destinations:e,isFull:a})}
  </div>
  ${ol({mode:t,auth:n,tokenBlock:r,hasCreds:i,isFull:a})}
</div>
</div>`}function ll({settings:e,mode:t,auth:n,redirectUri:r,session:i,backups:a,fallback:l,itemsCount:d}){let u=di[t]||di.none,f=l||{enabled:!0,hasCustom:!1,imageV:"default"},s=e.logoPosition!=="off"||(e.tickerMode==="scroll"||e.tickerMode==="fixed")&&Number(d||0)>0;return`<div class="section" id="settings">
<div class="card">
  <div class="card-head"><div class="head-ico">${g("settings")}</div><div>
    <h2>\u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A</h2>
    <p class="card-sub">\u0627\u0633\u0645 \u0627\u0644\u0642\u0646\u0627\u0629 \u0627\u0644\u0644\u064A \u0628\u064A\u0638\u0647\u0631 \u0641\u0648\u0642\u060C \u0648\u0628\u064A\u0627\u0646\u0627\u062A \u062C\u0648\u062C\u0644 \u0627\u0644\u0644\u064A \u0628\u062A\u062E\u0644\u064A \u0627\u0644\u0644\u0648\u062D\u0629 \u062A\u062A\u062D\u0643\u0645 \u0641\u064A \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u064A\u0648\u062A\u064A\u0648\u0628 \u0644\u0648\u062D\u062F\u0647\u0627.</p>
  </div></div>
  <div class="moderow" style="margin-bottom:6px">
    <span class="pill ${u.pill}">${g("settings")}\u0627\u0644\u0648\u0636\u0639 \u0627\u0644\u062D\u0627\u0644\u064A: ${u.label}</span>
  </div>
  <p class="hint" style="margin:0 0 12px">${u.hint}</p>
  <form method="post" action="/settings">
    <div class="field">
      <label for="channel_name">\u0627\u0633\u0645 \u0627\u0644\u0642\u0646\u0627\u0629</label>
      <input type="text" id="channel_name" name="channel_name" value="${m(e.channelName)}" placeholder="\u0645\u062B\u0627\u0644: \u0643\u0646\u064A\u0633\u0629 \u0633\u0648\u062A\u064A\u0631\u064A\u0627">
      <p class="hint">\u0627\u0643\u062A\u0628 \u0627\u0633\u0645 \u0627\u0644\u0643\u0646\u064A\u0633\u0629 \u0627\u0644\u0644\u064A \u062A\u062D\u0628 \u064A\u0638\u0647\u0631 \u0641\u064A \u0627\u0644\u0634\u0631\u064A\u0637 \u0641\u0648\u0642. \u062F\u0647 \u0627\u0633\u0645 \u0644\u0644\u0639\u0631\u0636\u060C \u0645\u0634 \u0628\u064A\u0631\u0628\u0637 \u0627\u0644\u0642\u0646\u0627\u0629 \u0628\u062C\u0648\u062C\u0644.</p>
    </div>

    <div class="subcard">
      <h3>${g("key")}\u0631\u0628\u0637 \u064A\u0648\u062A\u064A\u0648\u0628 <span class="opt" style="font-weight:400;color:#667085;font-size:12px">(\u0627\u062E\u062A\u064A\u0627\u0631\u064A)</span></h3>
      <p class="hint" style="margin:4px 0 0">\u0645\u0646 \u063A\u064A\u0631 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u062F\u064A \u0627\u0644\u0644\u0648\u062D\u0629 \u0628\u062A\u0634\u062A\u063A\u0644 \u0628\u0627\u0644\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u0645\u0628\u0627\u0634\u0631\u0629: \u0628\u062A\u062F\u0641\u0639 \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u0627\u0644\u0648\u062C\u0647\u0629 \u0628\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B\u060C \u0648\u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0635\u0648\u0631\u0629 \u0628\u062A\u0638\u0628\u0637\u0647\u0645 \u0645\u0646 YouTube Studio. \u0644\u0648 \u062D\u0637\u064A\u062A\u0647\u0627 \u0648\u0631\u0628\u0637\u062A \u0627\u0644\u0642\u0646\u0627\u0629\u060C \u0627\u0644\u0644\u0648\u062D\u0629 \u0628\u062A\u0639\u0645\u0644 \u062D\u062F\u062B \u0627\u0644\u0628\u062B \u0648\u062A\u0638\u0628\u0637 \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0635\u0648\u0631\u0629 \u0648\u0627\u0644\u062E\u0635\u0648\u0635\u064A\u0629 \u0644\u0648\u062D\u062F\u0647\u0627.</p>
      ${r?`<div class="field" style="margin-top:10px">
        <label for="redirect_uri">\u0631\u0627\u0628\u0637 \u0627\u0644\u0631\u062C\u0648\u0639 (Redirect URI)</label>
        <div class="copybox">
          <input type="text" id="redirect_uri" placeholder="https://example.com/auth/google/callback" value="${m(r)}" readonly dir="ltr" onclick="this.select()">
          <button class="iconbtn" type="button" title="\u0646\u0633\u062E \u0631\u0627\u0628\u0637 \u0627\u0644\u0631\u062C\u0648\u0639" aria-label="\u0646\u0633\u062E \u0631\u0627\u0628\u0637 \u0627\u0644\u0631\u062C\u0648\u0639" data-copy-target="redirect_uri">${g("copy")}</button>
        </div>
        <p class="hint">\u062F\u0647 \u0627\u0644\u0631\u0627\u0628\u0637 \u0627\u0644\u0644\u064A \u062C\u0648\u062C\u0644 \u0628\u064A\u0631\u062C\u0639\u0643 \u0639\u0644\u064A\u0647 \u0628\u0639\u062F \u0627\u0644\u0631\u0628\u0637. \u0627\u0646\u0633\u062E \u0627\u0644\u0642\u064A\u0645\u0629 \u0627\u0644\u0644\u064A \u0641\u0648\u0642 \u0632\u064A \u0645\u0627 \u0647\u064A \u0648\u062D\u0637\u0651\u0647\u0627 \u0641\u064A Google Cloud Console \u2190 Google Auth Platform \u2190 Clients \u2190 \u0639\u0645\u064A\u0644 \u0627\u0644\u0648\u064A\u0628 \u2190 Authorized redirect URIs.</p>
      </div>`:""}
      <div class="grid2" style="margin-top:12px">
        <div class="field">
          <label for="google_client_id">\u0645\u0639\u0631\u0651\u0641 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 (Google Client ID)</label>
          <input type="text" id="google_client_id" name="google_client_id" value="${m(e.googleClientId)}" dir="ltr" placeholder="1234567890-example.apps.googleusercontent.com">
          <p class="hint">\u062F\u0647 \u0645\u0639\u0631\u0651\u0641 \u0627\u0644\u0644\u0648\u062D\u0629 \u0639\u0646\u062F \u062C\u0648\u062C\u0644. \u0627\u0646\u0633\u062E Client ID \u0645\u0646 Google Cloud Console \u2190 Google Auth Platform \u2190 Clients \u2190 \u0639\u0645\u064A\u0644 \u0627\u0644\u0648\u064A\u0628.</p>
        </div>
        <div class="field">
          <label for="google_client_secret">\u0633\u0631\u0651 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 (Google Client Secret)</label>
          <input type="password" id="google_client_secret" name="google_client_secret" autocomplete="off" dir="ltr" placeholder="\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022">
          <p class="hint">${e.hasClientSecret?'\u0645\u062D\u0641\u0648\u0638 \u062D\u0627\u0644\u064A\u064B\u0627: <b dir="ltr">'+m(e.clientSecretMasked)+"</b>":"\u0644\u0633\u0647 \u0645\u0634 \u0645\u062D\u0641\u0648\u0638."} \u062F\u0647 \u0633\u0631\u0651 \u062A\u0637\u0628\u064A\u0642 \u062C\u0648\u062C\u0644\u060C \u0645\u0634 \u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B. \u0647\u0627\u062A\u0647 \u0645\u0646 Google Cloud Console \u2190 Google Auth Platform \u2190 Clients \u2190 \u0639\u0645\u064A\u0644 \u0627\u0644\u0648\u064A\u0628 \u2190 Client secrets. \u0644\u0648 \u0645\u062D\u0641\u0648\u0638\u060C \u0633\u064A\u0628 \u0627\u0644\u062E\u0627\u0646\u0629 \u0641\u0627\u0636\u064A\u0629 \u0639\u0634\u0627\u0646 \u064A\u0641\u0636\u0644 \u0632\u064A \u0645\u0627 \u0647\u0648.</p>
        </div>
      </div>
    </div>

    <div class="subcard">
      <h3>${g("live")}\u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A\u0629</h3>
      <p class="hint" style="margin:4px 0 0">\u0644\u0648 \u0627\u0644\u0645\u0635\u062F\u0631 \u0623\u0648 \u0627\u0644\u0625\u0646\u062A\u0631\u0646\u062A \u0642\u0637\u0639\u060C \u0627\u0644\u0644\u0648\u062D\u0629 \u0628\u062A\u062D\u0627\u0648\u0644 \u062A\u0631\u062C\u0639 \u0627\u0644\u0628\u062B \u0644\u0648\u062D\u062F\u0647\u0627 \u0642\u0628\u0644 \u0645\u0627 \u062A\u0639\u0644\u0646 \u062E\u0637\u0623\u060C \u0648\u0628\u062A\u0648\u0631\u064A\u0643 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0627\u0644\u0644\u064A \u0647\u064A \u0641\u064A\u0647\u0627.</p>
      <div class="grid2" style="margin-top:10px">
        <div class="field">
          <label for="reconnect_max">\u0639\u062F\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0627\u062A</label>
          <input type="number" id="reconnect_max" name="reconnect_max" min="0" max="10" value="${m(String(e.reconnectMax==null?3:e.reconnectMax))}">
          <p class="hint">\u0635\u0641\u0631 \u0645\u0639\u0646\u0627\u0647: \u0645\u0641\u064A\u0634 \u0645\u062D\u0627\u0648\u0644\u0627\u062A\u060C \u0648\u0627\u0644\u062E\u0637\u0623 \u0628\u064A\u0639\u0644\u0646 \u0639\u0644\u0649 \u0637\u0648\u0644.</p>
        </div>
        <div class="field">
          <label for="reconnect_interval">\u0627\u0644\u0641\u0627\u0635\u0644 \u0628\u064A\u0646 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0627\u062A (\u062B\u0627\u0646\u064A\u0629)</label>
          <input type="number" id="reconnect_interval" name="reconnect_interval" min="3" max="300" value="${m(String(e.reconnectIntervalSec==null?10:e.reconnectIntervalSec))}">
        </div>
      </div>
    </div>

    <button class="btn btn-primary" type="submit" style="margin-top:14px">${g("check")}\u062D\u0641\u0638 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A</button>
  </form>
  <div class="clearrow">
    ${e.hasStreamKey?`<form method="post" action="/settings" onsubmit="return confirm('\u062A\u0645\u0633\u062D \u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B\u061F')"><input type="hidden" name="clear_stream_key" value="1"><button class="btn btn-ghost btn-sm danger" type="submit">${g("trash")}\u0627\u0645\u0633\u062D \u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B</button></form>`:""}
    ${e.hasClientSecret?`<form method="post" action="/settings" onsubmit="return confirm('\u062A\u0645\u0633\u062D \u0633\u0631 \u062C\u0648\u062C\u0644\u061F')"><input type="hidden" name="clear_client_secret" value="1"><button class="btn btn-ghost btn-sm danger" type="submit">${g("trash")}\u0627\u0645\u0633\u062D \u0633\u0631 \u062C\u0648\u062C\u0644</button></form>`:""}
  </div>
</div>
<div class="card">
  <div class="card-head"><div class="head-ico">${g("download")}</div><div>
    <h2>\u0627\u0644\u0646\u0633\u062E \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A \u0648\u0627\u0644\u0627\u0633\u062A\u0639\u0627\u062F\u0629</h2>
    <p class="card-sub">\u0627\u0644\u0645\u0644\u0641 \u0641\u064A\u0647 \u0643\u0644 \u062D\u0627\u062C\u0629: \u0627\u0644\u0645\u0635\u0627\u062F\u0631\u060C \u0627\u0644\u0648\u062C\u0647\u0627\u062A\u060C \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645\u064A\u0646\u060C \u0648\u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A. \u0646\u0632\u0651\u0644\u0647 \u0648\u0627\u062D\u062A\u0641\u0638 \u0628\u064A\u0647 \u0628\u0631\u0647 \u0627\u0644\u0633\u064A\u0631\u0641\u0631.</p>
  </div></div>
  <div class="vrow">
    <a class="btn btn-ghost btn-sm" href="/settings/backup.json">${g("download")}\u0646\u0632\u0651\u0644 \u0646\u0633\u062E\u0629 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629</a>
  </div>
  <form method="post" action="/settings/restore" enctype="multipart/form-data" style="margin-top:12px">
    <div class="field">
      <label for="backup-file">\u0627\u0633\u062A\u0631\u062C\u0627\u0639 \u0645\u0646 \u0645\u0644\u0641</label>
      <input type="file" name="backup" id="backup-file" accept="application/json,.json" class="file-hidden">
      <label class="file-label" for="backup-file">${g("plus")}\u0627\u062E\u062A\u0627\u0631 \u0645\u0644\u0641 \u0627\u0644\u0646\u0633\u062E\u0629</label>
      <p class="hint">\u0628\u064A\u062A\u0639\u0645\u0644 \u0646\u0633\u062E\u0629 \u0645\u0646 \u0627\u0644\u062D\u0627\u0644\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0642\u0628\u0644 \u0627\u0644\u0627\u0633\u062A\u0628\u062F\u0627\u0644\u060C \u0648\u0628\u062A\u062A\u062D\u0641\u0638 \u0641\u064A \u0645\u062C\u0644\u062F backups.</p>
    </div>
    <button class="btn btn-ghost btn-sm danger" type="submit" onclick="return confirm('\u062A\u0633\u062A\u0628\u062F\u0644 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0628\u0627\u0644\u0646\u0633\u062E\u0629 \u062F\u064A\u061F')">\u0627\u0633\u062A\u0631\u062C\u0639</button>
  </form>
  ${(a||[]).length?`<p class="hint" style="margin-top:10px">\u0622\u062E\u0631 \u0646\u0633\u062E \u062A\u0644\u0642\u0627\u0626\u064A\u0629: ${a.map(o=>m(o.name)).join(" \xB7 ")}</p>`:""}
  ${i?`<p class="hint" style="margin-top:10px">\u0627\u0644\u062C\u0644\u0633\u0629 \u062F\u064A \u0635\u0627\u0644\u062D\u0629 \u0644\u062D\u062F ${m(new Date(i.expiresAt).toLocaleString("ar-EG",{hour12:!1}))}\u060C \u0648\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 ${m(String(i.ttlHours))} \u0633\u0627\u0639\u0629 \u0623\u0648 \u0662\u0664 \u0633\u0627\u0639\u0629 \u062E\u0645\u0648\u0644.</p>`:""}
  <form method="post" action="/logout" style="margin-top:8px">
    <button class="btn btn-ghost btn-sm" type="submit">\u062E\u0631\u0648\u062C \u0645\u0646 \u0627\u0644\u0644\u0648\u062D\u0629</button>
  </form>
</div>
<div class="card" id="fallback">
  <div class="card-head"><div class="head-ico">${g("warn")}</div><div>
    <h2>\u0634\u0627\u0634\u0629 \xAB\u0633\u0646\u0639\u0648\u062F \u0642\u0631\u064A\u0628\u0627\u064B\xBB</h2>
    <p class="card-sub">\u0644\u0645\u0627 \u0627\u0644\u0645\u0635\u062F\u0631 \u064A\u0642\u0637\u0639 \u0648\u0633\u0637 \u0627\u0644\u0628\u062B\u060C \u0627\u0644\u0644\u0648\u062D\u0629 \u0628\u062A\u0641\u0636\u0644 \u062A\u0628\u0639\u062A \u0634\u0627\u0634\u0629 \u0627\u0646\u062A\u0638\u0627\u0631 \u0644\u0644\u0648\u062C\u0647\u0627\u062A \u0628\u062F\u0644 \u0645\u0627 \u0627\u0644\u0628\u062B \u064A\u0642\u0639\u060C \u0648\u0628\u062A\u0631\u062C\u0639 \u0644\u0644\u0645\u0635\u062F\u0631 \u0644\u0648\u062D\u062F\u0647\u0627 \u0623\u0648\u0644 \u0645\u0627 \u064A\u0631\u062C\u0639.</p>
  </div></div>
  <div class="grid2">
    <div class="field">
      <label>\u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629</label>
      <img src="/fallback.png?v=${m(f.imageV)}" alt="\u0634\u0627\u0634\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631" style="width:100%;max-width:420px;border:1px solid var(--line);border-radius:12px">
      <p class="hint">\u0661\u0669\u0662\u0660\xD7\u0661\u0660\u0668\u0660. ${f.hasCustom?"\u062F\u064A \u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u0644\u064A \u0631\u0641\u0639\u062A\u0647\u0627.":"\u062F\u064A \u0635\u0648\u0631\u0629 \u0633\u0648\u062A\u064A\u0631\u064A\u0627 \u0627\u0644\u0623\u0635\u0644\u064A\u0629 \u0627\u0644\u0644\u064A \u062C\u0627\u064A\u0629 \u0645\u0639 \u0627\u0644\u0644\u0648\u062D\u0629."}</p>
    </div>
    <div class="field">
      <form method="post" action="/settings/fallback" enctype="multipart/form-data">
        <label for="fallback-file">\u0627\u0631\u0641\u0639 \u0635\u0648\u0631\u0629 \u062A\u0627\u0646\u064A\u0629</label>
        <input type="file" name="fallback" id="fallback-file" accept="image/png,image/jpeg,image/webp" class="file-hidden">
        <label class="file-label" for="fallback-file">${g("plus")}\u0627\u062E\u062A\u0627\u0631 \u0635\u0648\u0631\u0629</label>
        <button class="btn btn-ghost btn-sm" type="submit" style="margin-top:8px">\u0627\u062D\u0641\u0638 \u0627\u0644\u0635\u0648\u0631\u0629</button>
      </form>
      ${f.hasCustom?'<form method="post" action="/settings/fallback-clear" style="margin-top:8px"><button class="btn btn-ghost btn-sm danger" type="submit">\u0631\u062C\u0651\u0639 \u0635\u0648\u0631\u0629 \u0633\u0648\u062A\u064A\u0631\u064A\u0627 \u0627\u0644\u0623\u0635\u0644\u064A\u0629</button></form>':""}
      <form method="post" action="/settings" style="margin-top:12px">
        <input type="hidden" name="fallback_enabled" value="0">
        <label class="radio"><input type="checkbox" name="fallback_enabled" value="1"${f.enabled?" checked":""}><span>\u0634\u063A\u0651\u0644 \u0634\u0627\u0634\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631</span></label>
        <button class="btn btn-ghost btn-sm" type="submit" style="margin-top:8px">\u062D\u0641\u0638</button>
      </form>
    </div>
  </div>
  ${f.enabled!==!1?`<div class="banner ok" style="margin-top:12px">${g("check")}<div><b>شاشة الانتظار جاهزة</b><span>لو المصدر قطع، الصورة بتوصل للوجهات لوحدها — حتى لو اللوجو والشريط مقفولين، وترجع للصورة الأصلية أول ما المصدر يرجع.</span></div></div>`:""}
  <p class="hint" style="margin-top:10px">\u0639\u062F\u062F \u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0627\u0644\u0631\u062C\u0648\u0639 \u0644\u0644\u0645\u0635\u062F\u0631 \u0648\u0627\u0644\u0641\u0627\u0635\u0644 \u0628\u064A\u0646\u0647\u0627 \u0647\u0645\u0627 \u0646\u0641\u0633 \u0625\u0639\u062F\u0627\u062F\u0627\u062A \xAB\u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A\u0629\xBB \u0641\u0648\u0642.</p>
</div>
</div>`}function cl({settings:e,status:t,previewV:n,previewLive:r,itemCount:i}){i=i||0;let a=e.logoPosition==="right"?"right":e.logoPosition==="left"?"left":"off",l=t&&(t.status==="live"||t.status==="starting"),d=i===1?"\u062E\u0628\u0631 \u0648\u0627\u062D\u062F":i===2?"\u062E\u0628\u0631\u064A\u0646":i+" \u0623\u062E\u0628\u0627\u0631";return`<div class="section" id="logo">
<div class="card">
  <div class="card-head"><div class="head-ico">${g("church")}</div><div>
    <h2>\u0627\u0644\u0644\u0648\u062C\u0648 \u0639\u0644\u0649 \u0627\u0644\u0628\u062B</h2>
    <p class="card-sub">\u0627\u0644\u0644\u0648\u062C\u0648 \u0647\u0648 \u0646\u0641\u0633\u0647 \u0627\u0644\u0644\u064A \u0628\u064A\u0638\u0647\u0631 \u0641\u064A \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A\u0643: \u0639\u0644\u0627\u0645\u0629 \u0633\u0648\u062A\u064A\u0631\u064A\u0627 \u0627\u0644\u0630\u0647\u0628\u064A\u0629. \u0628\u064A\u062A\u062D\u0631\u0642 \u0641\u064A \u0627\u0644\u0635\u0648\u0631\u0629 \u0642\u0628\u0644 \u0645\u0627 \u062A\u0631\u0648\u062D \u0644\u064A\u0648\u062A\u064A\u0648\u0628\u060C \u0641\u064A \u0627\u0644\u0631\u0643\u0646 \u0627\u0644\u0644\u064A \u062A\u062E\u062A\u0627\u0631\u0647\u060C \u0648\u062B\u0627\u0628\u062A \u0637\u0648\u0644 \u0627\u0644\u0628\u062B.</p>
  </div></div>
  ${l?`<div class="banner warn">${g("warn")}<div>\u0641\u064A \u0628\u062B \u0634\u063A\u0627\u0644 \u062F\u0644\u0648\u0642\u062A\u064A. \u0627\u0644\u062A\u063A\u064A\u064A\u0631 \u0647\u0646\u0627 \u0628\u064A\u0645\u0634\u064A \u0639\u0644\u0649 \u0627\u0644\u0628\u062B \u0627\u0644\u0644\u064A \u062C\u0627\u064A.</div></div>`:""}
  <div class="shotwrap">
    <div class="shotbox" id="shotbox">
      <img class="shot" id="shot" src="/overlay/preview.png?v=${encodeURIComponent(n||"1")}" alt="\u0634\u0627\u0634\u0629 \u0627\u0644\u0628\u062B \u0632\u064A \u0645\u0627 \u0647\u062A\u0637\u0644\u0639" width="854" height="480">
      <span class="shotbusy" id="shotbusy"><i></i>\u0628\u064A\u062A\u062D\u062F\u062B\u2026</span>
    </div>
    <p class="hint">\u062F\u064A \u0635\u0648\u0631\u0629 \u0645\u0646 \u0634\u0627\u0634\u0629 \u0627\u0644\u0628\u062B \u0632\u064A \u0645\u0627 \u0647\u062A\u0637\u0644\u0639 \u0628\u0627\u0644\u0638\u0628\u0637\u060C \u0627\u0644\u0644\u0648\u062C\u0648 \u0648\u0627\u0644\u0634\u0631\u064A\u0637 \u0645\u0631\u0633\u0648\u0645\u064A\u0646 \u0628\u0646\u0641\u0633 \u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0644\u064A \u0628\u064A\u0631\u0633\u0645\u0647\u0645 \u0639\u0644\u0649 \u0627\u0644\u0628\u062B. ${r?"\u0627\u0644\u0635\u0648\u0631\u0629 \u062F\u064A \u0645\u0646 \u0628\u062B\u0643 \u0627\u0644\u0644\u064A \u0634\u063A\u0627\u0644 \u062F\u0644\u0648\u0642\u062A\u064A.":"\u0645\u0641\u064A\u0634 \u0628\u062B \u0634\u063A\u0627\u0644 \u062F\u0644\u0648\u0642\u062A\u064A\u060C \u0641\u0627\u0644\u0635\u0648\u0631\u0629 \u062A\u062C\u0631\u064A\u0628\u064A\u0629."} \u0628\u062A\u062A\u062D\u062F\u062B \u0644\u0648\u062D\u062F\u0647\u0627 \u0643\u0644 \u0645\u0627 \u062A\u063A\u064A\u0631 \u0623\u064A \u062D\u0627\u062C\u0629 \u062A\u062D\u062A\u060C \u0645\u0646 \u063A\u064A\u0631 \u0632\u0631\u0627\u0631 \u062D\u0641\u0638.</p>
  </div>
  <form method="post" action="/overlay/save">
    <div class="field">
      <label>\u0645\u0643\u0627\u0646 \u0627\u0644\u0644\u0648\u062C\u0648</label>
      <div class="radios">
        <label class="radio"><input type="radio" name="logo_position" data-set="logo_position" value="right"${a==="right"?" checked":""}><span>\u064A\u0645\u064A\u0646</span></label>
        <label class="radio"><input type="radio" name="logo_position" data-set="logo_position" value="left"${a==="left"?" checked":""}><span>\u0634\u0645\u0627\u0644</span></label>
        <label class="radio"><input type="radio" name="logo_position" data-set="logo_position" value="off"${a==="off"?" checked":""}><span>\u0645\u0634 \u0638\u0627\u0647\u0631</span></label>
      </div>
      <p class="hint">\u0627\u0644\u0631\u0643\u0646 \u0641\u0648\u0642. \xAB\u0634\u0645\u0627\u0644\xBB \u064A\u0639\u0646\u064A \u062C\u0646\u0628 \u0623\u0648\u0644 \u0627\u0644\u0643\u0644\u0627\u0645\u060C \u0648\xAB\u064A\u0645\u064A\u0646\xBB \u064A\u0639\u0646\u064A \u0627\u0644\u0646\u0627\u062D\u064A\u0629 \u0627\u0644\u062A\u0627\u0646\u064A\u0629. \u0648\u0644\u0648 \u0627\u062E\u062A\u0631\u062A \xAB\u0645\u0634 \u0638\u0627\u0647\u0631\xBB\u060C \u0627\u0644\u0628\u062B \u0628\u064A\u062A\u0646\u0642\u0644 \u0632\u064A \u0645\u0627 \u0647\u0648 \u0645\u0646 \u063A\u064A\u0631 \u062A\u0631\u0645\u064A\u0632 (\u0646\u0641\u0633 \u0627\u0644\u0644\u064A \u0643\u0627\u0646 \u0642\u0628\u0644 \u0643\u062F\u0647).</p>
    </div>

    <div class="field" style="margin-top:14px">
      <label>\u062D\u062C\u0645 \u0627\u0644\u0644\u0648\u062C\u0648</label>
      <div class="radios">
        <label class="radio"><input type="radio" name="logo_size" data-set="logo_size" value="small"${(e.logoSize||"medium")==="small"?" checked":""}><span>\u0635\u063A\u064A\u0631</span></label>
        <label class="radio"><input type="radio" name="logo_size" data-set="logo_size" value="medium"${(e.logoSize||"medium")==="medium"?" checked":""}><span>\u0648\u0633\u0637</span></label>
        <label class="radio"><input type="radio" name="logo_size" data-set="logo_size" value="large"${e.logoSize==="large"?" checked":""}><span>\u0643\u0628\u064A\u0631</span></label>
      </div>
      <p class="hint">\u0627\u0644\u0639\u0631\u0636 \u0639\u0644\u0649 \u0664\u0668\u0660: \u0635\u063A\u064A\u0631 \u0667\u0660\u060C \u0648\u0633\u0637 \u0661\u0661\u0665\u060C \u0643\u0628\u064A\u0631 \u0661\u0666\u0660. \u0627\u0644\u0637\u0648\u0644 \u0628\u064A\u064A\u062C\u064A \u0645\u0646 \u0646\u0633\u0628\u0629 \u0627\u0644\u0635\u0648\u0631\u0629 \u0646\u0641\u0633\u0647\u0627\u060C \u0641\u0627\u0644\u0644\u0648\u062C\u0648 \u0627\u0644\u0643\u0627\u0645\u0644 \u0645\u0627 \u0628\u064A\u062A\u0636\u063A\u0637\u0634. \u0627\u0644\u062D\u062C\u0645 \u0628\u064A\u0645\u0634\u064A \u0639\u0644\u0649 \u0623\u064A \u0644\u0648\u062C\u0648 \u062A\u0631\u0641\u0639\u0647 \u0643\u0645\u0627\u0646.</p>
    </div>

    <div class="field" style="margin-top:14px">
      <label>\u0634\u0631\u064A\u0637 \u0627\u0644\u0623\u062E\u0628\u0627\u0631</label>
      <div class="radios">
        <label class="radio"><input type="radio" name="ticker_mode" data-set="ticker_mode" value="off"${e.tickerMode!=="scroll"&&e.tickerMode!=="fixed"?" checked":""}><span>\u0645\u0642\u0641\u0648\u0644</span></label>
        <label class="radio"><input type="radio" name="ticker_mode" data-set="ticker_mode" value="scroll"${e.tickerMode==="scroll"?" checked":""}><span>\u0645\u0627\u0634\u064A</span></label>
        <label class="radio"><input type="radio" name="ticker_mode" data-set="ticker_mode" value="fixed"${e.tickerMode==="fixed"?" checked":""}><span>\u062B\u0627\u0628\u062A</span></label>
      </div>
      <p class="hint">\u0634\u0631\u064A\u0637 \u0631\u0645\u0627\u062F\u064A \u062A\u062D\u062A \u0627\u0644\u0635\u0648\u0631\u0629\u060C \u0628\u062E\u0637\u064A\u0646 \u0630\u0647\u0628\u064A\u064A\u0646\u060C \u0648\u0627\u0644\u0623\u062E\u0628\u0627\u0631 \u0628\u062A\u0639\u062F\u0651\u064A \u062C\u0648\u0627\u0647 \u0648\u0639\u0644\u0627\u0645\u0629 \u0633\u0648\u062A\u064A\u0631\u064A\u0627 \u0628\u062A\u0641\u0635\u0644 \u0628\u064A\u0646 \u062E\u0628\u0631 \u0648\u062E\u0628\u0631. \xAB\u062B\u0627\u0628\u062A\xBB \u064A\u0639\u0646\u064A \u0627\u0644\u062E\u0628\u0631 \u0628\u064A\u0642\u0641 \u0641\u064A \u0627\u0644\u0646\u0635 \u0648\u064A\u062A\u0628\u062F\u0644 \u0645\u0643\u0627\u0646\u0647 \u0643\u0644 \u0661\u0660 \u062B\u0648\u0627\u0646\u064A \u0645\u0646 \u063A\u064A\u0631 \u0645\u0627 \u064A\u0645\u0634\u064A.</p>
      <div class="banner err" id="tickerWarn" style="margin:10px 0 0"${i>0&&e.tickerMode!=="scroll"&&e.tickerMode!=="fixed"?"":" hidden"}>${g("alert")}<div><b id="tickerWarnT">\u0627\u0644\u0634\u0631\u064A\u0637 \u0645\u0642\u0641\u0648\u0644 \u0648\u0641\u064A\u0647 ${d}</b><span id="tickerWarnD">\u0627\u0644\u0623\u062E\u0628\u0627\u0631 \u0645\u0634 \u0647\u062A\u0638\u0647\u0631 \u0639\u0644\u0649 \u0627\u0644\u0628\u062B \u0648\u0644\u0627 \u0641\u064A \u0627\u0644\u0645\u0639\u0627\u064A\u0646\u0629. \u0627\u062E\u062A\u0627\u0631 \xAB\u0645\u0627\u0634\u064A\xBB \u0623\u0648 \xAB\u062B\u0627\u0628\u062A\xBB \u0648\u0647\u064A\u062A\u062D\u0641\u0638 \u0644\u0648\u062D\u062F\u0647 \u0639\u0644\u0649 \u0637\u0648\u0644.</span></div></div>
    </div>

    <div class="field" style="margin-top:14px">
      <label>\u0627\u062A\u062C\u0627\u0647 \u0627\u0644\u062D\u0631\u0643\u0629</label>
      <div class="radios">
        <label class="radio"><input type="radio" name="ticker_direction" data-set="ticker_direction" value="ltr"${e.tickerDirection!=="rtl"?" checked":""}><span>\u0632\u064A ctv: \u0645\u0646 \u0627\u0644\u0634\u0645\u0627\u0644 \u0644\u0644\u064A\u0645\u064A\u0646</span></label>
        <label class="radio"><input type="radio" name="ticker_direction" data-set="ticker_direction" value="rtl"${e.tickerDirection==="rtl"?" checked":""}><span>\u0645\u0639\u0643\u0648\u0633: \u0645\u0646 \u0627\u0644\u064A\u0645\u064A\u0646 \u0644\u0644\u0634\u0645\u0627\u0644</span></label>
      </div>
      <p class="hint">\u0632\u064A ctv \u0647\u0648 \u0627\u0644\u0627\u0641\u062A\u0631\u0627\u0636\u064A: \u0627\u0644\u0646\u0635 \u0628\u064A\u062F\u062E\u0644 \u0645\u0646 \u0646\u0627\u062D\u064A\u0629 \u0627\u0644\u0634\u0645\u0627\u0644 \u0648\u064A\u0637\u0644\u0639 \u0639\u0646\u062F \u0646\u0627\u062D\u064A\u0629 \u0627\u0644\u064A\u0645\u064A\u0646. \u0627\u0644\u0627\u062A\u062C\u0627\u0647 \u0645\u0627\u0644\u0648\u0634 \u0644\u0627\u0632\u0645\u0629 \u0641\u064A \u0648\u0636\u0639 \xAB\u062B\u0627\u0628\u062A\xBB.</p>
    </div>

    <noscript><button class="btn btn-primary btn-sm" type="submit" style="margin-top:12px">${g("check")}\u062D\u0641\u0638 \u0627\u0644\u0627\u062E\u062A\u064A\u0627\u0631\u0627\u062A</button></noscript>
  </form>

  <div class="clearrow">
    <form method="post" action="/overlay/logo" enctype="multipart/form-data">
      <label class="file-label" for="logo_file">${g("download")}\u0627\u0631\u0641\u0639 \u0644\u0648\u062C\u0648 \u062A\u0627\u0646\u064A</label>
      <input class="file-hidden" type="file" id="logo_file" name="logo" accept="image/png,image/jpeg,image/webp" onchange="this.form.submit()">
    </form>
    ${e.logoFile?`<form method="post" action="/overlay/logo"><input type="hidden" name="clear_logo" value="1"><button class="btn btn-ghost btn-sm" type="submit">${g("trash")}\u0631\u062C\u0651\u0639 \u0644\u0648\u062C\u0648 \u0633\u0648\u062A\u064A\u0631\u064A\u0627</button></form>`:""}
  </div>
  <p class="hint">${e.logoFile?"\u0628\u062A\u0633\u062A\u062E\u062F\u0645 \u0644\u0648\u062C\u0648 \u0645\u0631\u0641\u0648\u0639.":"\u0628\u062A\u0633\u062A\u062E\u062F\u0645 \u0639\u0644\u0627\u0645\u0629 \u0633\u0648\u062A\u064A\u0631\u064A\u0627 \u0627\u0644\u0623\u0635\u0644\u064A\u0629."} \u0627\u0644\u0635\u0648\u0631\u0629 \u0623\u0641\u0636\u0644 \u062A\u0643\u0648\u0646 PNG \u0628\u062E\u0644\u0641\u064A\u0629 \u0634\u0641\u0627\u0641\u0629.</p>
</div>
</div>`}function ui({id:e,text:t}){return`<div class="src">
    <div class="src-ico">${g("sources")}</div>
    <form method="post" action="/overlay/items/save" class="tick-edit">
      <input type="hidden" name="id" value="${m(e||"")}">
      <input type="text" name="text" value="${m(t||"")}" maxlength="160" aria-label="\u0646\u0635 \u0627\u0644\u062E\u0628\u0631" onchange="this.form.submit()" onkeydown="if(event.key==='Enter'){event.preventDefault();this.form.submit();}">
      <button class="iconbtn iconbtn-sm" type="submit" title="\u062D\u0641\u0638 \u0627\u0644\u062A\u0639\u062F\u064A\u0644" aria-label="\u062D\u0641\u0638 \u0627\u0644\u062A\u0639\u062F\u064A\u0644">${g("check")}</button>
    </form>
    <form method="post" action="/overlay/items/delete">
      <input type="hidden" name="id" value="${m(e||"")}">
      <button class="iconbtn iconbtn-sm danger" type="submit" title="\u0645\u0633\u062D \u0627\u0644\u062E\u0628\u0631" aria-label="\u0645\u0633\u062D \u0627\u0644\u062E\u0628\u0631">${g("trash")}</button>
    </form>
  </div>`}function dl(){return`<div class="empty"><div class="empty-ico">${g("sources")}</div><div class="empty-t">\u0645\u0641\u064A\u0634 \u0623\u062E\u0628\u0627\u0631 \u0644\u0633\u0647</div><div class="empty-d">\u0636\u064A\u0641 \u0623\u0648\u0644 \u062E\u0628\u0631 \u0645\u0646 \u062A\u062D\u062A\u060C \u0648\u0639\u062F\u0651\u0644 \u0623\u064A \u062E\u0628\u0631 \u0645\u0646 \u0627\u0644\u062E\u0627\u0646\u0629 \u0628\u062A\u0627\u0639\u062A\u0647.</div></div>`}function pl({items:e,added:t}){let n=e.map(r=>ui(r)).join("");return`<div class="section" id="ticker">
<div class="card">
  <div class="card-head"><div class="head-ico">${g("sources")}</div><div>
    <h2>\u0623\u062E\u0628\u0627\u0631 \u0627\u0644\u0634\u0631\u064A\u0637</h2>
    <p class="card-sub">\u0627\u0644\u0628\u0646\u0648\u062F \u0627\u0644\u0644\u064A \u0647\u062A\u0645\u0634\u064A \u0641\u064A \u0627\u0644\u0634\u0631\u064A\u0637\u060C \u0628\u0627\u0644\u062A\u0631\u062A\u064A\u0628. \u0643\u0644 \u0628\u0646\u062F \u0628\u064A\u062A\u0641\u0635\u0644 \u0639\u0646 \u0627\u0644\u0644\u064A \u0628\u0639\u062F\u0647 \u0628\u0639\u0644\u0627\u0645\u0629 \u0633\u0648\u062A\u064A\u0631\u064A\u0627.</p>
  </div></div>
  <div id="tickList">${n}</div>
  <div id="tickEmpty"${e.length?" hidden":""}>${dl()}</div>
  <div id="rowTpl" hidden>${ui({id:"",text:""})}</div>
  <form method="post" action="/overlay/items/add" style="margin-top:12px" id="addForm">
    <div class="field">
      <label for="ticker_new">\u0636\u064A\u0641 \u062E\u0628\u0631</label>
      <input type="text" id="ticker_new" name="text" maxlength="160" placeholder="\u0645\u062B\u0627\u0644: \u0642\u062F\u0627\u0633 \u0627\u0644\u0623\u062D\u062F \u0627\u0644\u0633\u0627\u0639\u0629 \u0667 \u0635\u0628\u0627\u062D\u064B\u0627"${t?" autofocus":""}>
      <p class="hint">\u062E\u0628\u0631 \u0642\u0635\u064A\u0631 \u0641\u064A \u0633\u0637\u0631 \u0648\u0627\u062D\u062F\u060C \u0623\u0642\u0644 \u0645\u0646 \u0661\u0666\u0660 \u062D\u0631\u0641\u060C \u0639\u0634\u0627\u0646 \u064A\u062A\u0642\u0631\u0623 \u0648\u0647\u0648 \u0645\u0627\u0634\u064A.</p>
    </div>
    <button class="btn btn-primary btn-sm" type="submit" style="margin-top:10px">${g("plus")}\u0636\u064A\u0641</button>
  </form>
</div>
</div>`}function ul({settings:e,tickerItems:t,skipped:n,added:r,status:i,mode:a,auth:l,notice:d,noticeKind:u,role:f,userName:s,previewV:o,previewLive:p,tickerError:b}){let h=f==="full",v=b&&b.text?String(b.text):"",y=v?`<div class="banner err" style="margin:0 0 12px">${g("alert")}<div><b>\u0627\u0644\u0634\u0631\u064A\u0637 \u0645\u0634 \u0631\u0627\u0636\u064A \u064A\u062A\u0631\u0633\u0645 \u0641\u064A \u0648\u0636\u0639 \xAB\u0645\u0627\u0634\u064A\xBB</b><span>\u0627\u0644\u0623\u062E\u0628\u0627\u0631 \u0628\u062A\u062A\u0631\u0633\u0645 \xAB\u062B\u0627\u0628\u062A\xBB \u062F\u0644\u0648\u0642\u062A\u064A \u0639\u0634\u0627\u0646 \u0645\u0627 \u062A\u062E\u062A\u0641\u064A\u0634. \u0644\u0648 \u0641\u0636\u0644 \u0643\u062F\u0647 \u062C\u0631\u0651\u0628 \u062A\u062E\u062A\u0627\u0631 \xAB\u0645\u0627\u0634\u064A\xBB \u062A\u0627\u0646\u064A\u060C \u0648\u0644\u0648 \u0631\u062C\u0639 \u0646\u0641\u0633 \u0627\u0644\u0643\u0644\u0627\u0645 \u0627\u0628\u0639\u062A\u0644\u064A \u0627\u0644\u0635\u0648\u0631\u0629 \u062F\u064A. \u0627\u0644\u062A\u0641\u0627\u0635\u064A\u0644: ${m(v.slice(0,220))}</span></div></div>`:"",k=(n||[]).filter(S=>S&&S.text),A=`<div class="banner err" id="skipWarn" style="margin:0 0 12px"${k.length?"":" hidden"}>${g("alert")}<div><b id="skipWarnT">${k.length===1?"\u0641\u064A\u0647 \u062E\u0628\u0631 \u0645\u0634 \u0628\u064A\u062A\u0631\u0633\u0645":"\u0641\u064A\u0647 "+k.length+" \u0623\u062E\u0628\u0627\u0631 \u0645\u0634 \u0628\u062A\u062A\u0631\u0633\u0645"}</b><span id="skipWarnD">\u0627\u0644\u0634\u0631\u064A\u0637 \u0634\u063A\u0627\u0644 \u0628\u0628\u0627\u0642\u064A \u0627\u0644\u0623\u062E\u0628\u0627\u0631\u060C \u0648\u0627\u0644\u062E\u0628\u0631 \u062F\u0647 \u0645\u0634 \u0638\u0627\u0647\u0631 \u0639\u0644\u064A\u0647: ${k.map(S=>"\xAB"+m(S.text)+"\xBB").join("\u060C ")}. \u0639\u062F\u0651\u0644\u0647 \u0623\u0648 \u0627\u0645\u0633\u062D\u0647 \u0648\u0623\u0636\u064A\u0641\u0647 \u062A\u0627\u0646\u064A.</span></div></div>`,T=`${Ze(d,u)}
${y}
${A}
${cl({settings:e,status:i,previewV:o,previewLive:p,itemCount:(t||[]).length})}
${pl({items:t||[],added:r})}`;return Se({title:"\u0627\u0644\u0634\u0631\u064A\u0637 \u0648\u0627\u0644\u0644\u0648\u062C\u0648 \xB7 \u0633\u0648\u062A\u064A\u0631\u064A\u0627",body:T,script:Xe+el,active:"overlay",chan:Qe(e,l),isFull:h,mode:a,userName:s,role:f,alerts:Ye({settings:e,auth:l,status:i,skipped:n,tickerError:b,tickerItems:t,mode:a})})}function fl({users:e,isFull:t}){let n=e||[],r=n.length?n.map(i=>`<div class="urow">
    <div class="uav">${m(String(i.name||"\u061F").slice(0,1))}</div>
    <div class="uinfo">
      <div class="uname">${m(i.name||"")}</div>
      <div class="usub">${i.createdAt?"\u0627\u062A\u0636\u0627\u0641 "+m(wn(i.createdAt)):"\u0639\u0636\u0648 \u0641\u064A \u0627\u0644\u0644\u0648\u062D\u0629"}</div>
    </div>
    <span class="badge ${i.role==="broadcast"?"off":"ok"}">${i.role==="broadcast"?"\u0628\u062B \u0641\u0642\u0637":"\u0643\u0627\u0645\u0644"}</span>
  </div>`).join(""):'<div class="empty" style="padding:14px"><div class="empty-t">\u0645\u0641\u064A\u0634 \u0645\u0633\u062A\u062E\u062F\u0645\u064A\u0646 \u062A\u0627\u0646\u064A\u064A\u0646</div><div class="empty-d">\u0627\u0646\u062A \u062F\u0627\u062E\u0644 \u0628\u0643\u0644\u0645\u0629 \u0633\u0631 \u0627\u0644\u0644\u0648\u062D\u0629 \u0627\u0644\u0623\u0633\u0627\u0633\u064A\u0629. \u0636\u064A\u0641 \u0645\u0633\u062A\u062E\u062F\u0645 \u0644\u0648 \u0639\u0627\u064A\u0632 \u062D\u062F \u064A\u0633\u0627\u0639\u062F\u0643 \u0641\u064A \u0627\u0644\u0628\u062B.</div></div>';return`<div class="card" id="home-users">
  <div class="card-head"><div class="head-ico">${g("users")}</div><div><h2>\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645\u0648\u0646</h2></div></div>
  ${r}
  ${t?`<a class="morelink" href="/settings#users">\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645\u064A\u0646 ${g("chevron")}</a>`:""}
</div>`}function ml({users:e}){let t=e&&e.length?e.map(n=>`<div class="src">
    <div class="src-ico">${g("users")}</div>
    <div class="src-body">
      <div class="src-name">${m(n.name)} <span class="chip">${n.role==="broadcast"?"\u0628\u062B \u0641\u0642\u0637":"\u0643\u0627\u0645\u0644"}</span></div>
      <div class="kv"><span>${n.role==="broadcast"?"\u064A\u0634\u0648\u0641 \u0627\u0644\u0645\u0635\u0627\u062F\u0631 \u0648\u064A\u0628\u062F\u0623 \u0648\u064A\u0648\u0642\u0641 \u0628\u062B\u060C \u0648\u0645\u0634 \u0628\u064A\u0641\u062A\u062D \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A.":"\u0643\u0644 \u062D\u0627\u062C\u0629: \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0648\u0627\u0644\u0648\u062C\u0647\u0627\u062A \u0648\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645\u064A\u0646."}</span></div>
    </div>
    <form method="post" action="/users/delete" onsubmit="return confirm('\u062A\u0634\u064A\u0644 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u062F\u0647\u061F')">
      <input type="hidden" name="id" value="${m(n.id)}">
      <button class="btn btn-ghost btn-sm danger" type="submit">${g("trash")}\u0634\u064A\u0644</button>
    </form>
  </div>`).join(""):ke({iconName:"users",title:"\u0645\u0641\u064A\u0634 \u0645\u0633\u062A\u062E\u062F\u0645\u064A\u0646 \u062A\u0627\u0646\u064A\u064A\u0646",text:"\u0627\u0646\u062A \u062F\u0627\u062E\u0644 \u0628\u0643\u0644\u0645\u0629 \u0633\u0631 \u0627\u0644\u0644\u0648\u062D\u0629 \u0627\u0644\u0623\u0633\u0627\u0633\u064A\u0629. \u0636\u064A\u0641 \u0645\u0633\u062A\u062E\u062F\u0645 \u0644\u0648 \u0639\u0627\u064A\u0632 \u062D\u062F \u062A\u0627\u0646\u064A \u064A\u0628\u062F\u0623 \u0648\u064A\u0648\u0642\u0641 \u0627\u0644\u0628\u062B \u0645\u0646 \u063A\u064A\u0631 \u0645\u0627 \u064A\u0634\u0648\u0641 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A.",cta:null});return`<div class="card" id="users">
  <div class="card-head"><div class="head-ico">${g("users")}</div><div>
    <h2>\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645\u0648\u0646</h2>
    <p class="card-sub">\u0643\u0644 \u062D\u062F \u062A\u0636\u064A\u0641\u0647 \u0628\u064A\u062F\u062E\u0644 \u0627\u0644\u0644\u0648\u062D\u0629 \u0628\u0627\u0633\u0645\u0647 \u0648\u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631 \u0628\u062A\u0627\u0639\u062A\u0647. \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629 \u0628\u062A\u062A\u062D\u062F\u062F \u0645\u0646 \u0647\u0646\u0627 \u0648\u0628\u062A\u062A\u0637\u0628\u0642 \u0639\u0644\u0649 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0646\u0641\u0633\u0647.</p>
  </div></div>
  ${t}
  <div class="subcard" id="u-new">
    <h3>${g("plus")}\u0645\u0633\u062A\u062E\u062F\u0645 \u062C\u062F\u064A\u062F</h3>
    <form method="post" action="/users/add" style="margin-top:6px">
      <div class="grid2">
        <div class="field">
          <label for="u-name">\u0627\u0644\u0627\u0633\u0645</label>
          <input type="text" name="name" id="u-name" placeholder="\u0645\u062B\u0627\u0644: \u0645\u064A\u0646\u0627" required>
          <p class="hint">\u0647\u0648 \u0627\u0644\u0644\u064A \u0628\u064A\u062F\u062E\u0644 \u0628\u064A\u0647 \u0641\u064A \u062E\u0627\u0646\u0629 \u0627\u0644\u0627\u0633\u0645.</p>
        </div>
        <div class="field">
          <label for="u-pass">\u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631</label>
          <input type="password" name="password" id="u-pass" autocomplete="new-password" required>
          <p class="hint">\u0666 \u062D\u0631\u0648\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644. \u0645\u0634 \u0647\u062A\u0638\u0647\u0631 \u062A\u0627\u0646\u064A \u0628\u0639\u062F \u0627\u0644\u062D\u0641\u0638.</p>
        </div>
      </div>
      <div class="field" style="margin-top:10px">
        <label for="u-role">\u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629</label>
        <select name="role" id="u-role">
          <option value="broadcast">\u0628\u062B \u0641\u0642\u0637 \u2014 \u064A\u0628\u062F\u0623 \u0648\u064A\u0648\u0642\u0641 \u0627\u0644\u0628\u062B \u0628\u0633</option>
          <option value="full">\u0643\u0627\u0645\u0644 \u2014 \u0643\u0644 \u062D\u0627\u062C\u0629</option>
        </select>
        <p class="hint">\xAB\u0628\u062B \u0641\u0642\u0637\xBB \u0645\u0634 \u0628\u064A\u0634\u0648\u0641 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0648\u0644\u0627 \u0645\u0641\u0627\u062A\u064A\u062D \u0627\u0644\u0628\u062B \u0648\u0644\u0627 \u064A\u0642\u062F\u0631 \u064A\u0639\u062F\u0644 \u0645\u0635\u062F\u0631.</p>
      </div>
      <button class="btn btn-ghost" type="submit" style="margin-top:12px">${g("plus")}\u0636\u064A\u0641 \u0645\u0633\u062A\u062E\u062F\u0645</button>
    </form>
  </div>
</div>`}function Ze(e,t){return e?`<div class="banner ${t==="warn"?"err":t==="ok"?"ok":"info"}">${g(t==="warn"?"alert":t==="ok"?"check":"info")}<div>${m(e)}</div></div>`:""}function Qe(e,t){let n=e.channelName||t&&t.channelTitle||"";return n?{text:n,off:!1}:{text:"\u0642\u0646\u0627\u0629 \u063A\u064A\u0631 \u0645\u0631\u0628\u0648\u0637\u0629",off:!0}}function gl({sources:e,status:t,auth:n,lastBroadcast:r,mode:i,settings:a,destinations:l,users:d,notice:u,noticeKind:f,now:s,role:o,userName:p,skipped:b,tickerItems:h,tickerError:v,schedules:y,fallback:k,history:zzHist,resource:zzRes}){let A=o==="full",T=["starting","connecting","live","fallback","reconnecting","stopping"].includes(t.status),S=t.progress||null,j=t.stats||{},E=S?["\u0645\u062F\u0629 \u0627\u0644\u0628\u062B "+Math.round(j.uptimeSec||0)+" \u062B",S.fps?"\u0625\u0637\u0627\u0631\u0627\u062A "+Math.round(S.fps)+"/\u062B":"",S.bitrateKbps?"\u0645\u0639\u062F\u0644 "+S.bitrateKbps+" \u0643.\u0628/\u062B":"",S.sizeBytes?"\u0645\u0631\u0633\u0644 "+Math.round(S.sizeBytes/1024/1024*10)/10+" \u0645\u064A\u062C\u0627":"",S.dropFrames?"\u0625\u0637\u0627\u0631\u0627\u062A \u0645\u0641\u0642\u0648\u062F\u0629 "+S.dropFrames:"","\u0627\u0646\u0642\u0637\u0627\u0639\u0627\u062A "+(j.disconnects||0)].filter(Boolean).join(" \xB7 "):T?"\u0628\u0646\u0633\u062A\u0646\u0649 \u0623\u0648\u0644 \u0628\u064A\u0627\u0646\u0627\u062A \u0645\u0646 \u0627\u0644\u0648\u062C\u0647\u0627\u062A\u2026":t.reason||"",R=t.watchUrl||null,Y=R?m(R.replace(/^https?:\/\//,"")):T?"\u0634\u063A\u0627\u0644 \u0639\u0644\u0649: "+m(t.destinationName||"\u0627\u0644\u0642\u0646\u0627\u0629"):"\u0645\u0641\u064A\u0634 \u0628\u062B \u0634\u063A\u0627\u0644 \u062F\u0644\u0648\u0642\u062A\u064A",z=l||[],U=a.logoPosition!=="off"||(a.tickerMode==="scroll"||a.tickerMode==="fixed")&&(h||[]).length>0,ue=(k?k.enabled:!0)!==!1,V=z.filter(L=>(L.hasKey||L.hasToken)&&L.enabled!==!1),Nt=Ye({settings:a,auth:n,destinations:z,status:t,skipped:b,tickerError:v,tickerItems:h,mode:i}),tt=Zs({status:t,lastBroadcast:r,sources:e,destinations:z,users:[]}),nt=h||[],rt=a.tickerMode==="scroll"||a.tickerMode==="fixed",it=(L,ot,Dt,Yi)=>`<div class="statcard ${L}">
    <div><div class="sc-num">${m(Dt)}</div><div class="sc-lbl">${m(Yi)}</div></div>
    <div class="sc-ico">${g(ot)}</div>
  </div>`,Fi=`<div class="statrow">
  ${zzKpi("lav","youtube","—","مشاهدات يوتيوب","مش متاحة من اللوحة",true)}
  ${zzKpi("blu","facebook","—","مشاهدات فيسبوك","مش متاحة من اللوحة",true)}
  ${zzKpi("grn","live",T?"1":"0","بثوث تعمل الآن",T?"البث شغال دلوقتي":"مفيش بث شغال")}
  ${zzKpi("amb","pause",T?"0":"1","بث متوقف",T?"مقفول أثناء البث":"جاهز للبث")}
</div>`,Hi=`<div class="card">
  <div class="card-head"><div class="head-ico">${g("clock")}</div><div><h2>\u0622\u062E\u0631 \u0627\u0644\u0646\u0634\u0627\u0637\u0627\u062A</h2></div></div>
  <div class="activity">
    ${tt.length?tt.map(L=>`<div class="act-row"><span class="act-dot ${L.tone}"></span><span class="act-txt">${m(L.text)}</span><span class="act-time">${m(wn(L.at))}</span></div>`).join(""):'<div class="act-row"><span class="act-dot"></span><span class="act-txt">\u0645\u0641\u064A\u0634 \u0646\u0634\u0627\u0637 \u0644\u0633\u0647</span></div>'}
  </div>
  <a class="morelink" href="#sources">\u0639\u0631\u0636 \u0627\u0644\u0643\u0644 ${g("chevron")}</a>
</div>`,Wi=`<div class="hero hero-lg">
  <img class="hero-mark" src="/assets/emblem.webp" alt="">
  <div class="hero-t">مرحبًا بك في سوتيريا</div>
  <p class="hero-d">اختار مصدر، وابعت البث على قناتك.</p>
  <a class="btn btn-primary" href="#start-card">${g("play")}إنشاء بث جديد</a>
</div>`,Gi=L=>{let Dt=(L.hasKey||L.hasToken)&&L.enabled!==!1?'<span class="badge ok">\u0645\u062A\u0635\u0644\u0629</span>':(L.hasKey||L.hasToken)?'<span class="badge off">\u0645\u0642\u0641\u0648\u0644\u0629</span>':'<span class="badge warn">\u0645\u0641\u062A\u0627\u062D \u0646\u0627\u0642\u0635</span>';return`<div class="chrow">
      <div class="ci ${L.platform==="facebook"||L.platform==="fb_api"?"fb":"yt"}">${g(L.platform==="facebook"||L.platform==="fb_api"?"facebook":"youtube")}</div>
      <div class="cb"><div class="cn">${m(L.name)}</div><div class="cs">${L.createdAt?"\u0627\u062A\u0636\u0627\u0641\u062A "+m(wn(L.createdAt)):"\u062C\u0627\u0647\u0632\u0629 \u0644\u0644\u0628\u062B"}</div></div>
      ${Dt}
    </div>`},Ki=`<div class="card">
  <div class="card-head"><div class="head-ico">${g("link")}</div><div><h2>\u062D\u0627\u0644\u0629 \u0627\u0644\u0642\u0646\u0648\u0627\u062A</h2></div></div>
  ${z.length?z.map(Gi).join(""):ke({iconName:"youtube",title:"\u0645\u0641\u064A\u0634 \u0642\u0646\u0648\u0627\u062A \u0644\u0633\u0647",text:"\u0636\u064A\u0641 \u0648\u062C\u0647\u0629 \u0628\u062B \u0645\u0646 \u0635\u0641\u062D\u0629 \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0625\u0631\u0633\u0627\u0644.",cta:A?{href:"/channels",text:"\u0631\u0648\u062D \u0644\u0644\u0642\u0646\u0648\u0627\u062A",iconName:"plus"}:null})}
  ${z.length?`<a class="morelink" href="/channels">\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0642\u0646\u0648\u0627\u062A ${g("chevron")}</a>`:""}
</div>`,_e=(L,ot)=>`<div class="rd-row ${L===!0?"good":L==="warn"?"warn":"bad"}">${g(L===!0?"check":L==="warn"?"warn":"alert")}<span>${m(ot)}</span></div>`,qi=`<div class="card">
  <div class="card-head"><div class="head-ico">${g("shield")}</div><div><h2>\u062C\u0627\u0647\u0632\u064A\u0629 \u0627\u0644\u0628\u062B</h2></div></div>
  <div class="readiness">
    ${_e(!!(e||[]).length,(e||[]).length?e.length===1?"\u0645\u0635\u062F\u0631 \u0648\u0627\u062D\u062F \u062C\u0627\u0647\u0632":e.length+" \u0645\u0635\u0627\u062F\u0631 \u062C\u0627\u0647\u0632\u0629":"\u0645\u0641\u064A\u0634 \u0645\u0635\u062F\u0631 \u0645\u062A\u0633\u062C\u0644")}
    ${_e(V.length?!0:"warn",V.length?V.length===1?"\u0648\u062C\u0647\u0629 \u0648\u0627\u062D\u062F\u0629 \u0647\u062A\u0627\u062E\u062F \u0627\u0644\u0628\u062B":V.length+" \u0648\u062C\u0647\u0627\u062A \u0647\u062A\u0627\u062E\u062F \u0627\u0644\u0628\u062B":"\u0645\u0641\u064A\u0634 \u0648\u062C\u0647\u0629 \u0645\u0641\u062A\u0627\u062D\u0629 \u0628\u0645\u0641\u062A\u0627\u062D")}
    ${_e(i==="full"?!0:"warn",i==="full"?"\u0642\u0646\u0627\u0629 \u064A\u0648\u062A\u064A\u0648\u0628 \u0645\u0631\u0628\u0648\u0637\u0629":"\u064A\u0648\u062A\u064A\u0648\u0628 \u0645\u0634 \u0645\u0631\u0628\u0648\u0637\u060C \u0627\u0644\u0628\u062B \u0628\u0645\u0641\u062A\u0627\u062D \u0628\u0633")}
    ${_e(rt?!0:"warn",rt?"\u0627\u0644\u0634\u0631\u064A\u0637 \u0634\u063A\u0627\u0644 \u0648"+(nt.length===1?"\u0641\u064A\u0647 \u062E\u0628\u0631 \u0648\u0627\u062D\u062F":"\u0641\u064A\u0647 "+nt.length+" \u0623\u062E\u0628\u0627\u0631"):"\u0627\u0644\u0634\u0631\u064A\u0637 \u0645\u0642\u0641\u0648\u0644")}
    ${_e(ue?!0:"warn",ue?"\u0634\u0627\u0634\u0629 \xAB\u0633\u0646\u0639\u0648\u062F \u0642\u0631\u064A\u0628\u0627\u064B\xBB \u062C\u0627\u0647\u0632\u0629 \u0644\u0648 \u0627\u0644\u0645\u0635\u062F\u0631 \u0642\u0637\u0639 \u2014 \u062D\u062A\u0649 \u0645\u0646 \u063A\u064A\u0631 \u0644\u0648\u062C\u0648 \u0623\u0648 \u0634\u0631\u064A\u0637":"\u0634\u0627\u0634\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631 \u0645\u0642\u0641\u0648\u0644\u0629 \u0645\u0646 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A")}
    ${_e(t.status!=="error",t.status==="error"?"\u0622\u062E\u0631 \u0628\u062B \u0648\u0642\u0639":T?"\u0627\u0644\u062A\u0631\u0645\u064A\u0632 \u0634\u063A\u0627\u0644 \u062F\u0644\u0648\u0642\u062A\u064A":"\u0627\u0644\u062A\u0631\u0645\u064A\u0632 \u0645\u0633\u062A\u0639\u062F")}
  </div>
</div>`,Vi=`<div class="card livecard">
  <div class="card-head"><div class="head-ico"><i class="dot red"></i></div><div><h2>\u0627\u0644\u0628\u062B \u0627\u0644\u062D\u0627\u0644\u064A</h2></div></div>
  <div class="lc-thumb">${a.videoThumb?`<img src="/video/thumb.png?v=${m(a.videoThumb)}" alt="">`:`<span class="lc-ph">${T?"\u0627\u0644\u0628\u062B \u0634\u063A\u0627\u0644":"\u0645\u0641\u064A\u0634 \u0635\u0648\u0631\u0629 \u0644\u0644\u0628\u062B"}</span>`}${T?'<span class="lc-badge"><i class="dot"></i>\u0645\u0628\u0627\u0634\u0631</span>':""}</div>
  <div class="lc-title">${m(t.title||(T?"\u0628\u062B \u0634\u063A\u0627\u0644":"\u0645\u0641\u064A\u0634 \u0628\u062B \u0634\u063A\u0627\u0644 \u062F\u0644\u0648\u0642\u062A\u064A"))}</div>
  <div class="lc-meta">
    <span class="pill ${mi[t.status]||"grey"}" id="pill"><i class="dot"></i><span id="pill-text">${m(fi[t.status]||t.status)}</span></span>
    <span>\u0627\u0644\u0645\u062F\u0629: <b id="elapsed">${t.startedAt&&T?Vs(t.startedAt):"00:00:00"}</b></span>
  </div>
  <div class="lc-meta progbar" id="progress" style="margin-top:6px${(T||t.status==="error")?"":";display:none"}">${m(E)}</div>
  <div class="lc-meta" style="margin-top:8px${(R||T)?"":";display:none"}">
    <a class="url${R?"":" none"}" id="watch" href="${m(R||"#")}" target="_blank" rel="noopener">${Y}</a>
    <button class="iconbtn iconbtn-sm" id="copy" type="button" title="\u0646\u0633\u062E \u0627\u0644\u0631\u0627\u0628\u0637" style="${R?"":"display:none"}">${g("copy")}</button>
  </div>
  <div class="lc-meta" id="watch-note" style="font-size:11.5px">${R?"\u062F\u0647 \u0627\u0644\u0644\u064A\u0646\u0643 \u0627\u0644\u0644\u064A \u062A\u0628\u0639\u062A\u0647 \u0644\u0644\u0646\u0627\u0633.":T?"\u0627\u0644\u0644\u064A\u0646\u0643 \u0628\u064A\u0638\u0647\u0631 \u0647\u0646\u0627 \u0641\u064A \u0627\u0644\u0645\u0633\u0627\u0631 \u0627\u0644\u0643\u0627\u0645\u0644\u060C \u0623\u0648 \u0645\u0646 \u0635\u0641\u062D\u0629 \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u0627\u0644\u0645\u0646\u0635\u0629.":"\u0647\u064A\u0638\u0647\u0631 \u0647\u0646\u0627 \u0623\u0648\u0644 \u0645\u0627 \u064A\u0628\u062F\u0623 \u0627\u0644\u0628\u062B."}</div>
  <div id="stopbox" style="display:${T?"flex":"none"};margin-top:12px">
    <form method="post" action="/stop" onsubmit="return confirm('\u062A\u0642\u0641\u0644 \u0627\u0644\u0628\u062B\u061F')" style="width:100%">
      <button class="btn btn-danger btn-block" type="submit">${g("stop")}\u0625\u064A\u0642\u0627\u0641</button>
    </form>
  </div>
  <div class="lc-actions">
    <a class="btn btn-soft btn-sm" href="/stats">${g("info")}\u062A\u0641\u0627\u0635\u064A\u0644</a>
    ${T?"":`<a class="btn btn-primary btn-sm" href="#start-card">${g("play")}\u0627\u0628\u062F\u0623 \u0627\u0644\u0628\u062B</a>`}
  </div>
</div>`,Ji=`${Ze(u,f)}
${nl(t)}
${tl(t)}
${Fi}
<div class="homerow two">
  ${Hi}
  ${Wi}
</div>
<div class="homerow">
  ${Ki}
  ${zzChart(zzHist,'أداء البث','ساعات البث في آخر 7 أيام',340,178)}
  ${Vi}
</div>

${il({settings:a,sources:e,destinations:l,mode:i,auth:n,now:s,busy:T,isFull:A})}

${hl({sources:e,destinations:z,schedules:y,isFull:A,now:s})}

${A?`<div class="homerow">
  ${fl({users:d,isFull:A})}
  ${qi}
  ${pi({sources:e,isFull:A})}
</div>`:`<div class="homerow two">
  ${qi}
  ${pi({sources:e,isFull:A})}
</div>`}

<div class="card" id="log-card">
  <div class="card-head"><div class="head-ico">${g("download")}</div><div>
    <h2>\u0633\u062C\u0644 ffmpeg</h2>
    <p class="card-sub">\u0622\u062E\u0631 \u0633\u0637\u0648\u0631 ffmpeg. \u0645\u0641\u064A\u062F\u0629 \u0644\u0648 \u0627\u0644\u0628\u062B \u0642\u0637\u0639 \u0623\u0648 \u0645\u0628\u062F\u0623\u0634 \u2014 \u0622\u062E\u0631 \u0633\u0637\u0631 \u0628\u064A\u0642\u0648\u0644 \u0627\u0644\u0633\u0628\u0628 \u063A\u0627\u0644\u0628\u064B\u0627.</p>
  </div></div>
  <p class="log-empty" id="log-empty" style="display:${(t.log||[]).length?"none":"block"}">\u0645\u0641\u064A\u0634 \u0644\u0648\u062C \u0644\u0633\u0647. \u0623\u0648\u0644 \u0645\u0627 \u064A\u0628\u062F\u0623 \u0628\u062B \u0647\u062A\u0644\u0627\u0642\u064A \u0622\u062E\u0631 \u0627\u0644\u0633\u0637\u0648\u0631 \u0647\u0646\u0627.</p>
  <pre class="log" id="log" style="display:${(t.log||[]).length?"block":"none"}">${m((t.log||[]).join(`
`))}</pre>
</div>`;return Se({title:"\u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0628\u062B \xB7 \u0633\u0648\u062A\u064A\u0631\u064A\u0627",body:Ji,script:Xe+zzResetScript,active:"live",chan:Qe(a,n),isFull:A,mode:i,userName:p,role:o,alerts:Nt})}function hl({sources:e,destinations:t,schedules:n,isFull:r,now:i}){let a=n||[],l=(e||[]).map(o=>`<option value="${m(o.id)}">${m(o.name)}</option>`).join(""),d=(t||[]).filter(o=>o.hasKey).map(o=>`<option value="${m(o.id)}">${m(o.name)}</option>`).join(""),u={pending:"\u0645\u0633\u062A\u0646\u064A\u0629",started:"\u0628\u062F\u0623\u062A",missed:"\u0641\u0627\u062A\u062A",skipped:"\u0627\u062A\u062E\u0637\u062A",failed:"\u0641\u0634\u0644\u062A"},f=r&&l&&d?`<form method="post" action="/schedules/add">
    <div class="grid2">
      <div class="field">
        <label for="sch_start">\u0645\u0648\u0639\u062F \u0627\u0644\u0628\u062F\u0627\u064A\u0629 <span class="opt">(\u0628\u062A\u0648\u0642\u064A\u062A \u0627\u0644\u0642\u0627\u0647\u0631\u0629)</span></label>
        <input type="text" name="start_at" id="sch_start" dir="ltr" placeholder="2026-12-20 19:00">
      </div>
      <div class="field">
        <label for="sch_end">\u0645\u0648\u0639\u062F \u0627\u0644\u0646\u0647\u0627\u064A\u0629 <span class="opt">(\u0627\u062E\u062A\u064A\u0627\u0631\u064A)</span></label>
        <input type="text" name="end_at" id="sch_end" dir="ltr" placeholder="2026-12-20 21:00">
      </div>
    </div>
    <div class="grid2" style="margin-top:12px">
      <div class="field">
        <label for="sch_source">\u0627\u0644\u0645\u0635\u062F\u0631</label>
        <select name="source_id" id="sch_source">${l}</select>
      </div>
      <div class="field">
        <label for="sch_dest">\u0627\u0644\u0648\u062C\u0647\u0629</label>
        <select name="destination_id" id="sch_dest">${d}</select>
      </div>
    </div>
    <div class="field" style="margin-top:12px">
      <label for="sch_title">\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0628\u062B <span class="opt">(\u0627\u062E\u062A\u064A\u0627\u0631\u064A)</span></label>
      <input type="text" name="title" id="sch_title" maxlength="100" placeholder="\u0642\u062F\u0627\u0633 \u0627\u0644\u0623\u062D\u062F">
    </div>
    <button class="btn btn-ghost btn-sm" type="submit" style="margin-top:12px">${g("clock")}\u0623\u0636\u0641 \u062C\u062F\u0648\u0644\u0629</button>
    <p class="hint">\u0627\u0644\u0633\u0627\u0639\u0629 \u062F\u0644\u0648\u0642\u062A\u064A: <b>${m(i)}</b>. \u0627\u0644\u062C\u062F\u0648\u0644\u0629 \u0628\u062A\u0634\u062A\u063A\u0644 \u0637\u0648\u0644 \u0645\u0627 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0634\u063A\u0627\u0644\u060C \u0648\u0628\u062A\u0641\u0636\u0644 \u0645\u062D\u0641\u0648\u0638\u0629 \u0628\u0639\u062F \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u062A\u0634\u063A\u064A\u0644.</p>
  </form>`:'<p class="hint">\u0627\u0644\u062C\u062F\u0648\u0644\u0629 \u0645\u062D\u062A\u0627\u062C\u0629 \u0645\u0635\u062F\u0631 \u0648\u0648\u062C\u0647\u0629 \u0628\u0645\u0641\u062A\u0627\u062D \u0628\u062B.</p>',s=a.length?`<div class="scrollx" style="margin-top:14px"><table class="hist">
    <tr><th>\u0627\u0644\u0645\u0648\u0639\u062F</th><th>\u0627\u0644\u0646\u0647\u0627\u064A\u0629</th><th>\u0627\u0644\u0648\u062C\u0647\u0629</th><th>\u0627\u0644\u062D\u0627\u0644\u0629</th><th></th></tr>
    ${a.map(o=>`<tr>
      <td dir="ltr">${m(String(o.startAt||"").slice(0,16).replace("T"," "))}</td>
      <td dir="ltr">${o.endAt?m(String(o.endAt).slice(0,16).replace("T"," ")):"\u2014"}</td>
      <td>${m(o.title||"\u2014")}</td>
      <td>${m(u[o.status]||o.status)}${o.note?" \u2014 "+m(o.note):""}</td>
      <td>${r?`<form method="post" action="/schedules/delete"><input type="hidden" name="id" value="${m(o.id)}"><button class="btn btn-ghost btn-sm" type="submit">\u0627\u0645\u0633\u062D</button></form>`:""}</td>
    </tr>`).join("")}
  </table></div>`:'<p class="hint" style="margin-top:10px">\u0645\u0641\u064A\u0634 \u062C\u062F\u0648\u0644\u0629 \u0645\u062D\u0641\u0648\u0638\u0629.</p>';return`<div class="card" id="schedule-card">
  <div class="card-head"><div class="head-ico">${g("clock")}</div><div>
    <h2>\u062C\u062F\u0648\u0644\u0629 \u0627\u0644\u0628\u062B</h2>
    <p class="card-sub">\u062D\u062F\u062F \u0645\u0648\u0639\u062F \u0628\u062F\u0627\u064A\u0629 \u0648\u0646\u0647\u0627\u064A\u0629\u060C \u0648\u0627\u0644\u0644\u0648\u062D\u0629 \u0647\u062A\u0628\u062F\u0623 \u0648\u062A\u0642\u0641\u0644 \u0644\u0648\u062D\u062F\u0647\u0627 \u0641\u064A \u0627\u0644\u0648\u0642\u062A \u062F\u0647.</p>
  </div></div>
  ${f}
  ${s}
</div>`}function bl({sources:e,status:t,auth:n,lastBroadcast:r,mode:i,settings:a,destinations:l,users:d,notice:u,noticeKind:f,role:s,userName:o,history:p,resource:b}){let h=s==="full",v=(t.legs||[]).map(E=>`<div class="leg ${hi(E.status)}"><b>${m(E.name)}</b><span>${E.status==="error"?'\u0645\u0634 \u0631\u0627\u0636\u064A \u064A\u0633\u062A\u0642\u0628\u0644: <span dir="ltr">'+m(E.error||"\u062E\u0637\u0623")+"</span>":m(gi[E.status]||E.status)}</span></div>`).join(""),y=p||[],k={ended:"\u062E\u0644\u0635 \u0637\u0628\u064A\u0639\u064A",stopped:"\u0627\u062A\u0648\u0642\u0641 \u064A\u062F\u0648\u064A",failed:"\u0641\u0634\u0644",expired:"\u0648\u0642\u062A \u0627\u0644\u0646\u0647\u0627\u064A\u0629 \u0639\u062F\u0649"},A=t.progress||null,T=b||{},S=E=>{let R=Math.max(0,Number(E)||0),Y=Math.floor(R/3600),z=Math.floor(R%3600/60),U=R%60;return(Y?Y+" \u0633 ":"")+(z?z+" \u062F ":"")+U+" \u062B"},j=`${Ze(u,f)}
${zzStatsStrip(y,(e||[]).length,(l||[]).length)}
${zzChart(y,'أداء البث','ساعات البث في آخر 7 أيام',960,240)}
<div class="card">
  <div class="card-head"><div class="head-ico">${g("chart")}</div><div>
    <h2>إحصائيات</h2>
    <p class="card-sub">\u0645\u0644\u062E\u0635 \u0627\u0644\u0645\u0635\u0627\u062F\u0631 \u0648\u0627\u0644\u0648\u062C\u0647\u0627\u062A \u0648\u062D\u0627\u0644\u0629 \u0627\u0644\u0628\u062B \u0645\u0646 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0644\u0648\u062D\u0629.</p>
  </div></div>
  <div class="tiles">
    <div class="stat"><div class="stat-head">\u0627\u0644\u0645\u0635\u0627\u062F\u0631</div><div class="stat-value" style="font-size:20px;direction:rtl;text-align:right">${e.length}</div><div class="stat-note">\u0631\u0648\u0627\u0628\u0637 \u0628\u062B \u0645\u062D\u0641\u0648\u0638\u0629</div></div>
    <div class="stat"><div class="stat-head">\u0627\u0644\u0648\u062C\u0647\u0627\u062A</div><div class="stat-value" style="font-size:20px;direction:rtl;text-align:right">${l.length}</div><div class="stat-note">\u0648\u062C\u0647\u0627\u062A \u0645\u062D\u0641\u0648\u0638\u0629</div></div>
    ${h?`<div class="stat"><div class="stat-head">\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645\u0648\u0646</div><div class="stat-value" style="font-size:20px;direction:rtl;text-align:right">${(d||[]).length}</div><div class="stat-note">\u063A\u064A\u0631 \u062D\u0633\u0627\u0628\u0643 \u0627\u0644\u0623\u0633\u0627\u0633\u064A</div></div>`:""}
    <div class="stat"><div class="stat-head">\u0642\u0646\u0627\u0629 \u062C\u0648\u062C\u0644</div><div class="stat-value" style="font-size:20px;direction:rtl;text-align:right">${i==="full"?"\u0645\u062A\u0635\u0644\u0629":"\u0645\u0634 \u0645\u062A\u0635\u0644\u0629"}</div><div class="stat-note">${i==="full"?n&&n.channelTitle?m(n.channelTitle):"\u062C\u0627\u0647\u0632\u0629 \u0644\u0644\u0628\u062B":"\u0627\u0644\u0628\u062B \u0628\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0628\u062B"}</div></div>
  </div>
  <h3 style="font-size:13.5px;margin:16px 0 6px;color:#344054">\u0622\u062E\u0631 \u0628\u062B \u0639\u0645\u0644\u062A\u0647 \u0627\u0644\u0644\u0648\u062D\u0629 \u0639\u0644\u0649 \u064A\u0648\u062A\u064A\u0648\u0628</h3>
  ${r&&r.watchUrl?`<div class="src">
        <div class="src-ico">${g("clock")}</div>
        <div class="src-body">
          <div class="src-name">${m(r.title||"\u0628\u062B \u0633\u0627\u0628\u0642")}</div>
          <div class="kv"><span>\u0627\u062A\u0639\u0645\u0644:</span><b>${r.at?m(new Date(r.at).toLocaleString("ar-EG",{hour12:!1})):"\u2014"}</b></div>
        </div>
        <a class="btn btn-ghost btn-sm" href="${m(r.watchUrl)}" target="_blank" rel="noopener">${g("external")}\u0627\u0641\u062A\u062D</a>
      </div>`:ke({iconName:"live",title:"\u0645\u0641\u064A\u0634 \u0628\u062B \u0645\u062D\u0641\u0648\u0638 \u0647\u0646\u0627",text:"\u0647\u0646\u0627 \u0628\u064A\u0638\u0647\u0631 \u0622\u062E\u0631 \u0628\u062B \u0639\u0645\u0644\u062A\u0647 \u0627\u0644\u0644\u0648\u062D\u0629 \u0645\u0646 \u062E\u0644\u0627\u0644 \u0631\u0628\u0637 \u064A\u0648\u062A\u064A\u0648\u0628. \u0627\u0644\u0628\u062B \u0628\u0645\u0641\u062A\u0627\u062D \u0628\u0633 \u0645\u0634 \u0628\u064A\u0638\u0647\u0631 \u0647\u0646\u0627."})}
  <h3 style="font-size:13.5px;margin:16px 0 6px;color:#344054">\u0627\u0644\u0628\u062B \u0627\u0644\u062D\u0627\u0644\u064A</h3>
  <div class="kv" style="font-size:13px">
    <span class="pill ${mi[t.status]||"grey"}"><i class="dot"></i>${m(fi[t.status]||t.status)}</span>
    ${t.title?`<span>\u0627\u0644\u0639\u0646\u0648\u0627\u0646: <b>${m(t.title)}</b></span>`:""}
    ${t.sourceName?`<span>\u0627\u0644\u0645\u0635\u062F\u0631: <b>${m(t.sourceName)}</b></span>`:""}
    ${t.startedAt?`<span>\u0628\u062F\u0623: <b>${m(Js(t.startedAt))}</b></span>`:"<span>\u0645\u0641\u064A\u0634 \u0628\u062B \u0634\u063A\u0627\u0644 \u062F\u0644\u0648\u0642\u062A\u064A</span>"}
  </div>
  ${v?`<h3 style="font-size:13.5px;margin:16px 0 6px;color:#344054">\u062D\u0627\u0644\u0629 \u0643\u0644 \u0648\u062C\u0647\u0629</h3><div class="legs">${v}</div>`:""}
  ${A?`<h3 style="font-size:13.5px;margin:16px 0 6px;color:#344054">\u0625\u062D\u0635\u0627\u064A\u0627\u062A \u0627\u0644\u0628\u062B \u0627\u0644\u062D\u064A</h3>
  <div class="kv" style="font-size:13px">
    <span>\u0627\u0644\u0645\u062F\u0629: <b>${S(t.stats&&t.stats.uptimeSec)}</b></span>
    <span>\u0645\u0639\u062F\u0644 \u0627\u0644\u0625\u0631\u0633\u0627\u0644: <b>${A.bitrateKbps||0} \u0643.\u0628/\u062B</b></span>
    <span>\u0627\u0644\u0625\u0637\u0627\u0631\u0627\u062A: <b>${Math.round(A.fps||0)}/\u062B</b></span>
    <span>\u0627\u0644\u0645\u0631\u0633\u0644: <b>${Math.round((A.sizeBytes||0)/1024/1024*10)/10} \u0645\u064A\u062C\u0627</b></span>
    <span>\u0625\u0637\u0627\u0631\u0627\u062A \u0645\u0641\u0642\u0648\u062F\u0629: <b>${A.dropFrames||0}</b></span>
    <span>\u0627\u0646\u0642\u0637\u0627\u0639\u0627\u062A: <b>${t.stats&&t.stats.disconnects||0}</b></span>
    <span>\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0625\u0639\u0627\u062F\u0629: <b>${t.stats&&t.stats.attempts||0}</b></span>
  </div>`:""}
  <h3 style="font-size:13.5px;margin:18px 0 6px;color:#344054">\u0633\u062C\u0644 \u0627\u0644\u0628\u062B\u0648\u062B \u0627\u0644\u0633\u0627\u0628\u0642\u0629</h3>
  ${y.length?`<div class="scrollx"><table class="hist">
    <tr><th>\u0627\u0644\u062A\u0627\u0631\u064A\u062E</th><th>\u0627\u0644\u0645\u062F\u0629</th><th>\u0627\u0644\u0645\u0635\u062F\u0631</th><th>\u0627\u0644\u0648\u062C\u0647\u0627\u062A</th><th>\u0627\u0644\u0646\u062A\u064A\u062C\u0629</th><th>\u0627\u0644\u0633\u0628\u0628</th><th>\u0627\u0644\u0644\u064A\u0646\u0643</th></tr>
    ${y.map(E=>`<tr>
      <td dir="ltr">${m(E.startedAt?new Date(E.startedAt).toLocaleString("ar-EG",{hour12:!1}):"\u2014")}</td>
      <td>${m(S(E.durationSec))}</td>
      <td>${m(E.sourceName||"\u2014")}</td>
      <td class="wrap">${m((E.destinations||[]).join(" + ")||"\u2014")}</td>
      <td>${m(k[E.result]||E.result||"\u2014")}</td>
      <td class="wrap">${m(E.reason||"\u2014")}</td>
      <td>${E.watchUrl?`<a href="${m(E.watchUrl)}" target="_blank" rel="noopener">\u0627\u0641\u062A\u062D</a>`:"\u2014"}</td>
    </tr>`).join("")}
  </table></div>`:'<p class="hint">\u0645\u0641\u064A\u0634 \u0628\u062B\u0648\u062B \u0645\u0633\u062C\u0644\u0629 \u0644\u0633\u0647.</p>'}
  <h3 style="font-size:13.5px;margin:18px 0 6px;color:#344054">\u0645\u0648\u0627\u0631\u062F \u0627\u0644\u0633\u064A\u0631\u0641\u0631</h3>
  <div class="kv" style="font-size:13px">
    <span>\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0639\u0645\u0644\u064A\u0629: <b>${T.rssMb||0} \u0645\u064A\u062C\u0627</b></span>
    <span>\u0645\u062F\u0629 \u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u0633\u064A\u0631\u0641\u0631: <b>${S(T.uptimeSec)}</b></span>
    <span>\u0627\u0644\u062D\u0645\u0644: <b>${T.load1==null?"\u2014":T.load1}</b></span>
    <span>\u0623\u0646\u0648\u064A\u0629 \u0627\u0644\u0645\u0639\u0627\u0644\u062C: <b>${T.cpus||"\u2014"}</b></span>
    <span>\u0630\u0627\u0643\u0631\u0629 \u062D\u0631\u0629: <b>${T.freeMemMb||0} \u0645\u064A\u062C\u0627</b></span>
  </div>
</div>`;return Se({title:"\u0625\u062D\u0635\u0627\u0626\u064A\u0627\u062A \xB7 \u0633\u0648\u062A\u064A\u0631\u064A\u0627",body:j,script:Xe,active:"stats",chan:Qe(a,n),isFull:h,mode:i,userName:o,role:s,alerts:Ye({settings:a,auth:n,destinations:l,status:t,mode:i})})}function vl({destinations:e,mode:t,auth:n,settings:r,notice:i,noticeKind:a,role:l,userName:d,redirectUri:u}){let f=l==="full",s=!!(r.googleClientId&&r.hasClientSecret),o=f&&n&&n.refreshToken&&!n.fromEnv?`<details class="tokline">
        <summary>${g("key")}\u0646\u0633\u062E \u0627\u0644\u062A\u0648\u0643\u0646 (\u0639\u0634\u0627\u0646 \u0627\u0644\u0625\u0630\u0646 \u064A\u0641\u0636\u0644 \u0628\u0639\u062F \u0623\u064A \u0646\u0634\u0631)</summary>
        <p class="hint">\u0627\u0644\u0635\u0642\u0647 \u0641\u064A \u0645\u062A\u063A\u064A\u0631 <b>GOOGLE_REFRESH_TOKEN</b> \u0639\u0644\u0649 \u0627\u0644\u0633\u064A\u0631\u0641\u0631. \u0645\u062A\u0634\u0627\u0631\u0643\u0648\u0634 \u0645\u0639 \u062D\u062F.</p>
        <input type="text" readonly value="${m(n.refreshToken)}" onclick="this.select()" dir="ltr">
      </details>`:"",p=`${Ze(i,a)}
${sl({destinations:e,mode:t,auth:n,tokenBlock:o,hasCreds:s,isFull:f})}`;return Se({title:"\u0642\u0646\u0648\u0627\u062A YouTube \xB7 \u0633\u0648\u062A\u064A\u0631\u064A\u0627",body:p,script:Xe+Qs,active:"channels",chan:Qe(r,n),isFull:f,mode:t,userName:d,role:l,alerts:Ye({settings:r,auth:n,destinations:e,mode:t})})}function yl({settings:e,mode:t,auth:n,users:r,notice:i,noticeKind:a,role:l,userName:d,redirectUri:u,session:f,backups:s,fallback:o,tickerItems:p}){let b=l==="full",h=`${Ze(i,a)}
${ll({settings:e,mode:t,auth:n,redirectUri:u,session:f,backups:s,fallback:o,itemsCount:(p||[]).length})}
${b?zzTelegramCard(tgCfg.status(),b):""}
${b?zzRestartCard():""}
${ml({users:r})}`;return Se({title:"\u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A \xB7 \u0633\u0648\u062A\u064A\u0631\u064A\u0627",body:h,script:Xe+zzSettingsScript,active:"settings",chan:Qe(e,n),isFull:b,mode:t,userName:d,role:l,alerts:Ye({settings:e,auth:n,mode:t})})}function xl(e){let t=`<div class="login-wrap">
  <div class="login-card">
    ${e?`<div class="banner err">${g("alert")}<div>${m(e)}</div></div>`:""}
    <div class="card">
      <div class="card-head"><div class="head-ico">${g("key")}</div><div>
        <h2>\u062F\u062E\u0648\u0644 \u0627\u0644\u0644\u0648\u062D\u0629</h2>
        <p class="card-sub">\u0644\u0648\u062D\u0629 \u0625\u0639\u0627\u062F\u0629 \u0628\u062B \u0627\u0644\u0643\u0646\u064A\u0633\u0629. \u0627\u062E\u062A\u0627\u0631 \u0645\u0635\u062F\u0631\u060C \u0648\u0627\u0628\u0639\u062A \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u0642\u0646\u0627\u062A\u0643.</p>
      </div></div>
      <form method="post" action="/login">
        <div class="field">
          <label for="name">\u0627\u0644\u0627\u0633\u0645 <span class="opt">(\u0644\u0648 \u0627\u0646\u062A \u0639\u0636\u0648 \u0641\u064A \u0627\u0644\u0644\u0648\u062D\u0629)</span></label>
          <input type="text" name="name" id="name" autocomplete="username" placeholder="\u0633\u064A\u0628\u0647 \u0641\u0627\u0636\u064A \u0644\u0648 \u0628\u062A\u062F\u062E\u0644 \u0628\u0643\u0644\u0645\u0629 \u0633\u0631 \u0627\u0644\u0644\u0648\u062D\u0629">
          <p class="hint">\u0635\u0627\u062D\u0628 \u0627\u0644\u0644\u0648\u062D\u0629 \u0628\u064A\u062F\u062E\u0644 \u0628\u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631 \u0628\u0633 \u0645\u0646 \u063A\u064A\u0631 \u0627\u0633\u0645. \u0627\u0644\u0623\u0639\u0636\u0627\u0621 \u0628\u064A\u062F\u062E\u0644\u0648\u0627 \u0628\u0627\u0644\u0627\u0633\u0645 \u0648\u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631.</p>
        </div>
        <div class="field" style="margin-top:12px">
          <label for="password">\u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631</label>
          <input type="password" name="password" id="password" autocomplete="current-password" required autofocus>
        </div>
        <button class="btn btn-primary btn-block" type="submit" style="margin-top:14px">\u062F\u062E\u0648\u0644</button>
      </form>
    </div>
  </div>
</div>`;return Se({title:"\u062F\u062E\u0648\u0644 \xB7 \u0633\u0648\u062A\u064A\u0631\u064A\u0627",body:t,script:"",active:null})}function wl(e,t){let n=`<div class="login-wrap">
  <div class="login-card">
    <div class="card">
      <h2>${g("info")}${m(e)}</h2>
      <p style="margin:0 0 14px">${m(t)}</p>
      <a class="btn btn-primary btn-block" href="/">\u0631\u062C\u0648\u0639 \u0644\u0644\u0648\u062D\u0629</a>
    </div>
  </div>
</div>`;return Se({title:m(e),body:n,script:"",active:null})}bi.exports={panelPage:gl,statsPage:bl,channelsPage:vl,settingsPage:yl,overlayPage:ul,loginPage:xl,messagePage:wl,esc:m}});var Ti=B((pc,$i)=>{"use strict";function yi(e){let t=new Error("\u0627\u0644\u0645\u0644\u0641 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u0645\u0633\u0645\u0648\u062D ("+Math.round(e/1048576)+" \u0645\u064A\u062C\u0627)");return t.code="too_large",t}function wi(e,t){let n=Number(t||15728640);return new Promise((r,i)=>{let a=[],l=0,d=!1,u=(s,o)=>{d||(d=!0,s(o))},f=!1;e.on("data",s=>{if(l+=s.length,l>n){if(f=!0,a.length=0,l>n*4){u(i,yi(n));try{e.destroy()}catch{}}return}f||a.push(s)}),e.on("end",()=>{f?u(i,yi(n)):u(r,Buffer.concat(a))}),e.on("aborted",()=>{let s=new Error("\u0627\u0644\u0637\u0644\u0628 \u0627\u062A\u0642\u0637\u0639 \u0642\u0628\u0644 \u0645\u0627 \u064A\u0648\u0635\u0644 \u0643\u0627\u0645\u0644");s.code="aborted",u(i,s)}),e.on("error",s=>u(i,s))})}function xi(e){try{return decodeURIComponent(e.replace(/\+/g," "))}catch{return e}}function ki(e){let t={},n=e.toString("utf8");for(let r of n.split("&")){if(!r)continue;let i=r.indexOf("="),a=xi(i===-1?r:r.slice(0,i)),l=i===-1?"":xi(r.slice(i+1));a&&(t[a]=l)}return{fields:t,files:{}}}function Si(e,t){let n=/boundary="?([^";]+)"?/i.exec(t||"");if(!n)throw new Error("\u0645\u0641\u064A\u0634 boundary \u0641\u064A \u0627\u0644\u0637\u0644\u0628");let r=Buffer.from("--"+n[1]),i={},a={},l=0,d=e.indexOf(r);for(;d!==-1;){if(l+=1,l>64)throw new Error("\u0627\u0644\u0637\u0644\u0628 \u0641\u064A\u0647 \u0623\u062C\u0632\u0627\u0621 \u0643\u062A\u064A\u0631");let u=d+r.length;if(e[u]===45&&e[u+1]===45)break;e[u]===13&&e[u+1]===10&&(u+=2);let f=e.indexOf(r,u);if(f===-1)break;let s=e.subarray(u,f-2),o=s.indexOf(`\r
\r
`);if(o!==-1){let p=s.subarray(0,o).toString("utf8"),b=s.subarray(o+4),h=/name="([^"]*)"/i.exec(p),v=/filename="([^"]*)"/i.exec(p),y=/content-type:\s*([^\r\n]+)/i.exec(p),k=h?h[1]:null;k&&(v&&v[1]?b.length>0&&(a[k]={filename:v[1],type:y?y[1].trim():"application/octet-stream",data:Buffer.from(b)}):i[k]=b.toString("utf8"))}d=f}return{fields:i,files:a}}async function kl(e,t){let r=await wi(e,(t||{}).limit),i=String(e.headers["content-type"]||"");if(i.includes("multipart/form-data"))return Si(r,i);if(i.includes("application/x-www-form-urlencoded")||i==="")return ki(r);let a=new Error("\u0646\u0648\u0639 \u0627\u0644\u0637\u0644\u0628 \u0645\u0634 \u0645\u062F\u0639\u0648\u0645");throw a.code="bad_content_type",a}$i.exports={DEFAULT_LIMIT:15728640,readBody:wi,readForm:kl,parseUrlEncoded:ki,parseMultipart:Si}});var Sl=require("node:http"),{PUBLIC:$l}=Ie(),Te=require("node:crypto"),de=require("node:fs"),et=require("node:path"),kn=require("node:os"),x=me(),$e=Rt(),te=un(),Tl=ft(),_i=Zt(),_l=Vt(),N=Jr(),W=nn(),Il=rn(),Oi=Qr(),{validateSourceUrl:$t}=oi(),{validateImage:Tt}=li(),{panelPage:Al,statsPage:Ml,channelsPage:El,settingsPage:Cl,overlayPage:Ol,loginPage:Sn,messagePage:pe}=vi(),jl=new Map([["/",Al],["/stats",Ml],["/channels",El],["/settings",Cl],["/overlay",Ol]]),{readForm:Nl}=Ti(),{parseCairoDateTime:$n,nowHHMM:Dl}=Bt(),Ii=Number(process.env.SERVER_PORT||process.env.PORT||8080),Ai=String(process.env.PUBLIC_URL||"").replace(/\/+$/,""),ji=String(process.env.PANEL_PASSWORD||""),An=process.env.DATA_DIR||et.join(__dirname,"data"),Ni=Te.randomBytes(6).toString("hex"),Mn=ji||Ni,Di=Te.createHash("sha256").update("panel-session:"+Mn+":"+String(process.env.SESSION_SECRET||"")).digest(),Ui=Te.createHash("sha256").update("panel-csrf:"+Mn+":"+String(process.env.SESSION_SECRET||"")).digest().toString("hex"),Li=Number(process.env.SESSION_TTL_HOURS||168),Ul=Number(process.env.SESSION_IDLE_HOURS||24),Ot=N.sessionPolicy({absoluteTtlMs:Math.max(.001,Li)*N.HOUR,idleTtlMs:Math.max(1,Ul)*N.HOUR}),Ll=String(process.env.ALLOWED_ORIGINS||"").split(",").map(e=>e.trim()).filter(Boolean),_t=["1","true","on"].includes(String(process.env.SOURCE_ALLOW_PRIVATE||"").toLowerCase()),It=String(process.env.SOURCE_ALLOWED_HOSTS||""),Mi=N.createRateLimiter({max:Number(process.env.LOGIN_MAX_ATTEMPTS||5),windowMs:10*N.MINUTE,blockMs:Number(process.env.LOGIN_BLOCK_MINUTES||15)*N.MINUTE}),Pl=N.createRateLimiter({max:Number(process.env.ACTION_MAX_ATTEMPTS||120),windowMs:5*N.MINUTE,blockMs:5*N.MINUTE});if(!ji){let e=et.join(An,"panel-password.txt");try{de.mkdirSync(An,{recursive:!0}),de.writeFileSync(e,Ni+`
`,{mode:384}),de.chmodSync(e,384),console.log("[panel] PANEL_PASSWORD \u0645\u0634 \u0645\u062A\u0638\u0628\u0637. \u0643\u0644\u0645\u0629 \u0633\u0631 \u0645\u0624\u0642\u062A\u0629 \u0627\u062A\u062D\u0641\u0638\u062A \u0641\u064A "+e+" (\u0627\u0642\u0631\u0627\u0647\u0627 \u0645\u0646 \u0627\u0644\u0633\u064A\u0631\u0641\u0631\u060C \u0648\u0634\u064A\u0644 \u0627\u0644\u0645\u0644\u0641 \u0628\u0639\u062F \u0623\u0648\u0644 \u062F\u062E\u0648\u0644)")}catch(t){console.log("[panel] PANEL_PASSWORD \u0645\u0634 \u0645\u062A\u0638\u0628\u0637 \u0648\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u0643\u062A\u0628 \u0645\u0644\u0641 \u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631: "+W.line(t.message,160))}}function jt(e){let t={},n=String(e.headers.cookie||"");for(let r of n.split(";")){let i=r.indexOf("=");if(i>0)try{t[r.slice(0,i).trim()]=decodeURIComponent(r.slice(i+1).trim())}catch{}}return t}function Pi(e){let t=Buffer.from(JSON.stringify(e)).toString("base64url"),n=Te.createHmac("sha256",Di).update(t).digest("base64url");return t+"."+n}function Rl(e){let t=jt(e).sess;if(!t||t.indexOf(".")<0)return null;let n=t.lastIndexOf("."),r=t.slice(0,n),i=t.slice(n+1),a=Te.createHmac("sha256",Di).update(r).digest("base64url");if(!N.timingSafeEqualStrings(i,a))return null;let l;try{l=JSON.parse(Buffer.from(r,"base64url").toString("utf8"))}catch{return null}return!l||!l.r||!l.sid||!N.sessionIsValid(l,Ot,Date.now())||l.uid&&!x.listUsers().some(u=>u.id===l.uid)?null:l}function Ct(e,t){return{httpOnly:!0,sameSite:"Lax",secure:N.requestIsSecure(e,process.env),path:"/",maxAgeSeconds:t}}function En(e,t,n,r,i){e.setHeader("set-cookie",N.serializeCookie(n,encodeURIComponent(r),Ct(t,i)))}function Ri(e,t,n,r,i){let a=N.serializeCookie(n,encodeURIComponent(r),Ct(t,i)),l=e.getHeader("set-cookie"),d=Array.isArray(l)?l.slice():l?[String(l)]:[];d.push(a),e.setHeader("set-cookie",d)}function zl(e,t,n){let r=Date.now(),i=Object.assign({},n,{sid:N.newSessionId(),iat:r,seen:r});return En(e,t,"sess",Pi(i),Math.floor(Ot.absoluteTtlMs/1e3)),i}function Bl(e,t,n){let r=Date.now();if(r-Number(n.seen||0)<5*N.MINUTE)return n;let i=Object.assign({},n,{seen:r});return En(e,t,"sess",Pi(i),Math.floor((N.sessionExpiresAt(i,Ot)-r)/1e3)),i}function Fl(e,t){let r=jt(e).csrfid;return(!r||r.length<16)&&(r=Te.randomBytes(16).toString("hex"),Ri(t,e,"csrfid",r,10080*60)),r}function At(e,t){return N.csrfToken(Ui,Fl(e,t))}function zi(e){return String(e.headers["x-forwarded-for"]||"").split(",")[0].trim()||String(e.socket&&e.socket.remoteAddress||"unknown")}function Tn(e){if(process.env.REDIRECT_URI)return process.env.REDIRECT_URI;if(Ai)return Ai+"/auth/google/callback";let t=e.headers["x-forwarded-host"]||e.headers.host;return(e.headers["x-forwarded-proto"]||"https")+"://"+t+"/auth/google/callback"}function D(e,t,n,r){e.writeHead(t,{"content-type":r||"text/html; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"same-origin","x-frame-options":"DENY"}),e.end(n)}function w(e,t){e.writeHead(303,{location:t,"cache-control":"no-store"}),e.end()}function F(e,t,n){let r=JSON.stringify(t);e.writeHead(n||200,{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}),e.end(r)}function _n(e){return!!(e&&e._json)}function Ei(e){let t=String(e||"");return t?t.length<=4?"\u2022\u2022\u2022\u2022":"\u2022\u2022\u2022\u2022"+t.slice(-4):""}function In(){try{let e=x.listTickerItems().slice(0,20),t=[];for(let n of e){let r=_l.validateItem(n.text);r.ok||t.push({text:n.text,reason:r.error})}return x.setTickerSkipped(t),t}catch{return x.getTickerSkipped()}}function Ci(e,t,n){let r=!!(e.googleClientId&&e.googleClientSecret),i=Array.isArray(n)?n.length>0:!1;return r&&t&&i?"full":i?"direct":r?"oauth-needed":"none"}function Mt(e,t){let n='<meta name="csrf-token" content="'+t+'">';return String(e).replace(/<form\b[^>]*>/g,i=>i+'<input type="hidden" name="_csrf" value="'+t+'">').replace("</head>",n+`<script>(function(){var m=document.querySelector('meta[name="csrf-token"]');if(!m)return;var t=m.getAttribute('content');var f=window.fetch;window.fetch=function(u,o){o=o||{};var meth=String(o.method||'GET').toUpperCase();if(meth!=='GET'&&meth!=='HEAD'){var h=o.headers;if(typeof Headers!=='undefined'&&h instanceof Headers){h.set('x-csrf-token',t);}else{o.headers=Object.assign({},h||{},{'x-csrf-token':t});}}return f.call(this,u,o);};})();</script>`+"</head>")}function Hl(e,t){return D(e,200,t)}async function O(e,t,n){let r=n||{};if(!N.checkRequestOrigin(e,{allowedOrigins:Ll}).ok)return D(t,403,pe("\u0627\u0644\u0637\u0644\u0628 \u0645\u0631\u0641\u0648\u0636","\u0627\u0644\u0637\u0644\u0628 \u062F\u0647 \u062C\u0627\u064A \u0645\u0646 \u0645\u0635\u062F\u0631 \u0645\u0634 \u0645\u0639\u0631\u0648\u0641. \u062D\u062F\u0651\u062B \u0627\u0644\u0635\u0641\u062D\u0629 \u0648\u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A.")),null;let a=zi(e);if(!Pl.attempt("post:"+a).allowed)return D(t,429,pe("\u0637\u0644\u0628\u0627\u062A \u0643\u062A\u064A\u0631","\u0641\u064A\u0647 \u0637\u0644\u0628\u0627\u062A \u0643\u062A\u064A\u0631 \u0641\u064A \u0648\u0642\u062A \u0642\u0635\u064A\u0631. \u0627\u0633\u062A\u0646\u0649 \u062F\u0642\u064A\u0642\u0629 \u0648\u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A.")),null;let d;try{d=await Nl(e,{limit:r.limit})}catch(s){return s&&s.code==="too_large"?(D(t,413,pe("\u0627\u0644\u0645\u0644\u0641 \u0643\u0628\u064A\u0631",s.message)),null):(D(t,400,pe("\u0627\u0644\u0637\u0644\u0628 \u0645\u0634 \u0645\u0641\u0647\u0648\u0645",W.line(s&&s.message?s.message:s,200))),null)}let u=d.fields&&(d.fields._csrf||d.fields.csrf)||String(e.headers["x-csrf-token"]||""),f=jt(e).csrfid||"";return N.verifyCsrf(Ui,f,u)?d:(D(t,403,pe("\u0627\u0644\u062A\u0648\u0643\u0646 \u0627\u0644\u0623\u0645\u0646\u064A \u0645\u0634 \u0635\u062D\u064A\u062D","\u062D\u062F\u0651\u062B \u0627\u0644\u0635\u0641\u062D\u0629 \u0648\u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A\u060C \u0623\u0648 \u0633\u062C\u0651\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0645\u0646 \u062C\u062F\u064A\u062F.")),null)}function Et(){let e=process.memoryUsage();return{uptimeSec:Math.round(process.uptime()),rssMb:Math.round(e.rss/(1024*1024)),heapMb:Math.round(e.heapUsed/(1024*1024)),load1:Math.round((kn.loadavg()[0]||0)*100)/100,cpus:kn.cpus().length,freeMemMb:Math.round(kn.freemem()/(1024*1024))}}var Wl=Sl.createServer(async(e,t)=>{let n=new URL(e.url,"http://localhost"),r=n.pathname,i=e.method||"GET";try{if(r==="/healthz"){let s=te.snapshot();return D(t,200,JSON.stringify({ok:!0,status:s.status,uptimeSec:Math.round(process.uptime()),rssMb:Et().rssMb}),"application/json; charset=utf-8")}if(r==="/assets/")return D(t,404,"not found","text/plain; charset=utf-8");if(r.startsWith("/assets/")){let s=et.basename(r),p={".png":"image/png",".webp":"image/webp",".svg":"image/svg+xml",".ico":"image/x-icon"}[et.extname(s).toLowerCase()];if(!p)return D(t,404,"not found","text/plain; charset=utf-8");try{let b=de.readFileSync(et.join($l,s));return t.writeHead(200,{"content-type":p,"cache-control":"public, max-age=86400","x-content-type-options":"nosniff"}),t.end(b)}catch{return D(t,404,"not found","text/plain; charset=utf-8")}}if(r==="/overlay/logo.png"){let s=Tl.logoPathFor(x.getSettings());try{let o=de.readFileSync(s);return t.writeHead(200,{"content-type":s.endsWith(".png")?"image/png":s.endsWith(".webp")?"image/webp":"image/jpeg","cache-control":"no-store"}),t.end(o)}catch{return D(t,404,"not found","text/plain; charset=utf-8")}}if(r==="/login"){if(i==="POST"){let s=zi(e),o=Mi.attempt("login:"+s);if(!o.allowed){let y=Math.max(1,Math.ceil(o.retryAfterMs/6e4));return console.log("[panel] \u0645\u062D\u0627\u0648\u0644\u0629 \u062F\u062E\u0648\u0644 \u0645\u0631\u0641\u0648\u0636\u0629 (\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F) \u0645\u0646 "+s),D(t,429,Mt(Sn("\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0643\u062A\u064A\u0631. \u0627\u0633\u062A\u0646\u0649 "+y+" \u062F\u0642\u064A\u0642\u0629 \u0648\u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A."),At(e,t)))}let p=await O(e,t,{limit:64*1024});if(!p)return;let b=String(p.fields.name||"").trim(),h=String(p.fields.password||""),v=null;if(!b&&N.timingSafeEqualStrings(h,Mn))v={n:"\u0627\u0644\u0645\u0627\u0644\u0643",r:"full",uid:null};else if(b){let y=x.verifyUser(b,h);y&&(v={n:y.name,r:y.role,uid:y.id})}return v?(Mi.reset("login:"+s),zl(t,e,v),w(t,"/")):(console.log("[panel] \u0645\u062D\u0627\u0648\u0644\u0629 \u062F\u062E\u0648\u0644 \u0641\u0627\u0634\u0644\u0629 \u0645\u0646 "+s),D(t,401,Mt(Sn("\u0627\u0644\u0627\u0633\u0645 \u0623\u0648 \u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631 \u063A\u0644\u0637"),At(e,t))))}return D(t,200,Mt(Sn(null),At(e,t)))}let a=Rl(e);if(!a)return w(t,"/login");a=Bl(t,e,a);let l=a.r==="full",d=()=>D(t,403,pe("\u0645\u0634 \u0645\u0633\u0645\u0648\u062D","\u0627\u0644\u062D\u0633\u0627\u0628 \u062F\u0647 \u0635\u0644\u0627\u062D\u064A\u062A\u0647 \u0628\u062B \u0641\u0642\u0637\u060C \u0648\u0645\u0634 \u0645\u0633\u0645\u0648\u062D \u0644\u0647 \u0628\u0627\u0644\u062A\u0639\u062F\u064A\u0644 \u0647\u0646\u0627.")),u=At(e,t);if(r==="/logout"&&i==="POST")return await O(e,t,{limit:65536})?(t.setHeader("set-cookie",[N.clearCookie("sess",Ct(e)),N.clearCookie("csrfid",Ct(e))]),w(t,"/login")):void 0;if(r==="/auth/google"){if(!l)return d();let s=Te.randomBytes(16).toString("hex");return En(t,e,"ostate",s,600),w(t,$e.authUrl(Tn(e),s))}if(r==="/auth/google/callback"){if(!l)return d();let s=h=>w(t,"/channels?notice="+encodeURIComponent(h)),o=Object.fromEntries(n.searchParams);if(o.error)return s("\u0627\u0644\u0625\u0630\u0646 \u0627\u062A\u0644\u063A\u0649. \u062C\u0648\u062C\u0644 \u0631\u062C\u0651\u0639: "+o.error);if(!o.code)return s("\u0645\u0641\u064A\u0634 \u0643\u0648\u062F \u0645\u0646 \u062C\u0648\u062C\u0644. \u062F\u0648\u0633 \u0627\u0631\u0628\u0637 \u0642\u0646\u0627\u0629 \u064A\u0648\u062A\u064A\u0648\u0628 \u0648\u062D\u0627\u0648\u0644 \u062A\u0627\u0646\u064A.");let b=jt(e).ostate||"";if(!b||!o.state||!N.timingSafeEqualStrings(String(o.state),b))return s("\u0631\u0627\u0628\u0637 \u0627\u0644\u0625\u0630\u0646 \u0642\u062F\u064A\u0645 \u0623\u0648 \u0645\u0634 \u0645\u0646 \u0646\u0641\u0633 \u0627\u0644\u0645\u062A\u0635\u0641\u062D. \u062F\u0648\u0633 \xAB\u0627\u0631\u0628\u0637 \u0642\u0646\u0627\u0629 \u064A\u0648\u062A\u064A\u0648\u0628\xBB \u0645\u0646 \u062C\u062F\u064A\u062F.");Ri(t,e,"ostate","",0);try{let h=await $e.exchangeCode(o.code,Tn(e));if(!h.refresh_token)return s("\u062C\u0648\u062C\u0644 \u0645\u062F\u0651\u0627\u0634 refresh token. \u0634\u064A\u0644 \u0625\u0630\u0646 \u0627\u0644\u0644\u0648\u062D\u0629 \u0645\u0646 myaccount.google.com/permissions \u0648\u0628\u0639\u062F\u064A\u0646 \u0627\u0631\u0628\u0637 \u062A\u0627\u0646\u064A.");let v=null;try{v=await $e.getChannel()}catch{}return x.setAuth({refreshToken:h.refresh_token,channelTitle:v,at:new Date().toISOString()}),w(t,"/channels?ok=1")}catch(h){return s("\u0627\u0644\u0625\u0630\u0646 \u0641\u0634\u0644: "+W.line(h.message,200))}}if(r==="/api/status"){let s=x.getAuth(),o=te.snapshot();return o.auth=s?{connected:!0,channelTitle:s.channelTitle||null}:{connected:!1},o.resource=Et(),D(t,200,JSON.stringify(o),"application/json; charset=utf-8")}if(r==="/api/health"){let s=te.snapshot();return F(t,{ok:!0,stream:{status:s.status,legs:s.legs,progress:s.progress},resource:Et(),disk:(()=>{try{let o=de.statfsSync?de.statfsSync(An):null;return o?{freeMb:Math.round(o.bfree*o.bsize/(1024*1024))}:null}catch{return null}})()})}if(r==="/settings/telegram"&&i==="GET"){if(!l)return F(t,{ok:!1,error:"مش مسموح"},403);return F(t,{ok:!0,status:tgCfg.status()},200)}
if(r==="/settings/telegram/save"&&i==="POST"){if(!l)return d();let bd=await O(e,t,{limit:16384});if(!bd)return;let r1=await tgCfg.saveAndDetect(String(bd.fields.bot_token||""));return F(t,r1.ok?{ok:!0,detected:r1.detected,chatId:r1.chatId,hint:r1.hint,status:r1.status}:{ok:!1,error:r1.error},200)}
if(r==="/settings/telegram/clear"&&i==="POST"){if(!l)return d();let bd=await O(e,t,{limit:16384});if(!bd)return;let r2=tgCfg.clear();return F(t,{ok:!0,status:r2.status},200)}
if(r==="/settings/telegram/test"&&i==="POST"){if(!l)return d();let bd=await O(e,t,{limit:16384});if(!bd)return;let out=await tgNotify.sendTest();return F(t,out,200)}
if(r==="/settings/restart"&&i==="POST"){if(!l)return d();let bd=await O(e,t,{limit:16384});if(!bd)return;let sn=te.snapshot()||{};let st=String(sn.status||"");if(["starting","connecting","live","reconnecting","stopping"].includes(st))return F(t,{ok:!1,error:"فيه بث شغال أو بيبدأ دلوقتي. وقّف البث الأول وبعدين اعمل إعادة تشغيل — مش هقفل اللوحة وسط بث."},200);F(t,{ok:!0},200);setTimeout(function(){try{console.log("[panel] إعادة تشغيل من اللوحة")}catch{};process.exit(1)},900);return}
if(r==="/source/ytcookies"&&i==="GET"){if(!l)return F(t,{ok:!1,error:"\u0645\u0634 \u0645\u0633\u0645\u0648\u062d"},403);return F(t,{ok:!0,status:ytSource.cookieStatus()},200)}if(r==="/source/ytcookies/save"&&i==="POST"){if(!l)return d();let ck=await O(e,t,{limit:524288});if(!ck)return;let cr=ytSource.saveCookies(String(ck.fields.cookies||""));return F(t,cr.ok?{ok:!0,status:ytSource.cookieStatus()}:{ok:!1,error:cr.error},200)}if(r==="/source/ytcookies/clear"&&i==="POST"){if(!l)return d();let ck=await O(e,t,{limit:65536});if(!ck)return;ytSource.clearCookies();return F(t,{ok:!0,status:ytSource.cookieStatus()},200)}if(r==="/source/ytdiag"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:262144});if(!s)return;let p=String(s.fields.url||"").trim();let out=await ytSource.diagnose(p,{timeoutMs:3e4});return D(t,200,out,"text/plain; charset=utf-8")}if(r==="/source/ytest"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:262144});if(!s)return;let p=String(s.fields.url||"").trim();if(!p)return F(t,{ok:!1,code:"empty",error:"حط رابط يوتيوب الأول"},200);let b=await $t(p,{allowPrivate:_t,allowedHosts:It});if(!b.ok)return F(t,{ok:!1,code:b.code,error:b.reason},200);if(!ytSource.isYouTubeUrl(b.url))return F(t,{ok:!1,code:"not_youtube",error:ytSource.message("not_youtube")},200);let q=await ytSource.probe(b.url,{timeoutMs:45e3,ffmpegCheck:!0,readSeconds:3});return F(t,q,200)}if(r==="/source/test"&&i==="POST"){let s=await O(e,t,{limit:262144});if(!s)return;let p=String(s.fields.url||"").trim();if(!p&&s.fields.source_id){let v=x.getSource(String(s.fields.source_id));p=v?v.url:""}let b=await $t(p,{allowPrivate:_t,allowedHosts:It});if(!b.ok)return F(t,{ok:!1,reason:b.reason,code:b.code},200);let h=await Il.testSource(b.url,{timeoutMs:25e3});return F(t,h,200)}if(r==="/sources/add"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:256*1024});if(!s)return;let o=String(s.fields.name||"").trim(),p=String(s.fields.url||"").trim();if(!o||!p)return w(t,"/?notice="+encodeURIComponent("\u0627\u0644\u0627\u0633\u0645 \u0648\u0627\u0644\u0631\u0627\u0628\u0637 \u0645\u0637\u0644\u0648\u0628\u064A\u0646"));let b=await $t(p,{allowPrivate:_t,allowedHosts:It});return b.ok?(x.addSource(o,b.url),w(t,"/")):w(t,"/?notice="+encodeURIComponent("\u0627\u0644\u0631\u0627\u0628\u0637 \u0645\u0631\u0641\u0648\u0636: "+b.reason))}if(r==="/sources/save"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:256*1024});if(!s)return;let o=String(s.fields.url||"").trim();if(o){let p=await $t(o,{allowPrivate:_t,allowedHosts:It});if(!p.ok)return w(t,"/?notice="+encodeURIComponent("\u0627\u0644\u0631\u0627\u0628\u0637 \u0645\u0631\u0641\u0648\u0636: "+p.reason))}return x.updateSource(String(s.fields.id||""),s.fields.name,o?String(s.fields.url).trim():""),w(t,"/")}if(r==="/sources/delete"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:64*1024});return s?(x.deleteSource(String(s.fields.id||"")),w(t,"/")):void 0}if(r==="/settings"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:256*1024});if(!s)return;let o=s.fields,p={};return typeof o.channel_name=="string"&&(p.channelName=String(o.channel_name).trim()),typeof o.google_client_id=="string"&&(p.googleClientId=String(o.google_client_id).trim()),String(o.stream_key||"").trim()&&(p.streamKey=String(o.stream_key).trim()),String(o.google_client_secret||"").trim()&&(p.googleClientSecret=String(o.google_client_secret).trim()),o.clear_stream_key&&(p.streamKey=""),o.clear_client_secret&&(p.googleClientSecret=""),o.reconnect_max!==void 0&&(p.reconnectMax=Math.min(10,Math.max(0,Number(o.reconnect_max)||0))),o.reconnect_interval!==void 0&&(p.reconnectIntervalSec=Math.min(300,Math.max(3,Number(o.reconnect_interval)||10))),o.auto_reconnect!==void 0&&(p.autoReconnect=String(o.auto_reconnect)==="1"),o.fallback_enabled!==void 0&&(p.fallbackEnabled=String(o.fallback_enabled)==="1"),x.setSettings(p),w(t,"/settings?saved=1")}if(r==="/settings/backup.json"&&i==="GET"){if(!l)return d();let s=x.exportState();return t.writeHead(200,{"content-type":"application/json; charset=utf-8","content-disposition":'attachment; filename="panel-backup-'+new Date().toISOString().slice(0,10)+'.json"',"cache-control":"no-store"}),t.end(s)}if(r==="/settings/restore"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:8*1024*1024});if(!s)return;let o=s.files.backup;if(!o||!o.data||!o.data.length)return w(t,"/settings?notice="+encodeURIComponent("\u0627\u062E\u062A\u0627\u0631 \u0645\u0644\u0641 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0627\u0644\u0623\u0648\u0644"));try{let p=x.importState(o.data.toString("utf8"));return w(t,"/settings?notice="+encodeURIComponent("\u0627\u062A\u0633\u062A\u0631\u062C\u0639: "+p.sources+" \u0645\u0635\u062F\u0631\u060C "+p.destinations+" \u0648\u062C\u0647\u0629\u060C "+p.users+" \u0645\u0633\u062A\u062E\u062F\u0645"))}catch(p){return w(t,"/settings?notice="+encodeURIComponent("\u0627\u0644\u0627\u0633\u062A\u0631\u062C\u0627\u0639 \u0641\u0634\u0644: "+p.message))}}if(r==="/overlay/save"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:256*1024});if(!s)return;let o=s.fields,p={};return typeof o.logo_position=="string"&&(p.logoPosition=["left","right"].includes(o.logo_position)?o.logo_position:"off"),typeof o.logo_size=="string"&&(p.logoSize=["small","medium","large"].includes(o.logo_size)?o.logo_size:"medium"),typeof o.ticker_mode=="string"&&(p.tickerMode=["scroll","fixed"].includes(o.ticker_mode)?o.ticker_mode:"off"),typeof o.ticker_direction=="string"&&(p.tickerDirection=o.ticker_direction==="rtl"?"rtl":"ltr"),x.setSettings(p),w(t,"/overlay?saved=1")}if(r==="/overlay/set"&&i==="POST"){if(!l)return F(t,{ok:!1,error:"\u0627\u0644\u062D\u0633\u0627\u0628 \u062F\u0647 \u0645\u0634 \u0645\u0633\u0645\u0648\u062D \u0644\u0647 \u0628\u0627\u0644\u062A\u0639\u062F\u064A\u0644"},403);let s=await O(e,t,{limit:64*1024});if(!s)return;let o=String(s.fields.field||""),p=String(s.fields.value||""),b={};if(o==="logo_position")b.logoPosition=["left","right"].includes(p)?p:"off";else if(o==="logo_size")b.logoSize=["small","medium","large"].includes(p)?p:"medium";else if(o==="ticker_mode")b.tickerMode=["scroll","fixed"].includes(p)?p:"off";else if(o==="ticker_direction")b.tickerDirection=p==="rtl"?"rtl":"ltr";else return F(t,{ok:!1,error:"\u0625\u0639\u062F\u0627\u062F \u0645\u0634 \u0645\u0639\u0631\u0648\u0641"},400);return x.setSettings(b),F(t,{ok:!0,v:Date.now().toString(36)})}if(r==="/overlay/logo"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:4*1024*1024});if(!s)return;if(s.fields.clear_logo)return x.clearLogo(),w(t,"/overlay?saved=1");let o=s.files.logo;if(!o||!o.data||!o.data.length)return w(t,"/overlay?notice="+encodeURIComponent("\u0627\u062E\u062A\u0627\u0631 \u0635\u0648\u0631\u0629 \u0627\u0644\u0644\u0648\u062C\u0648 \u0627\u0644\u0623\u0648\u0644"));let p=Tt(o.data,{maxBytes:3*1024*1024});if(!p.ok)return w(t,"/overlay?notice="+encodeURIComponent(p.reason));try{x.saveLogo(o.data,p.type)}catch(b){return w(t,"/overlay?notice="+encodeURIComponent("\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u062D\u0641\u0638 \u0627\u0644\u0644\u0648\u062C\u0648: "+W.line(b.message,160)))}return w(t,"/overlay?saved=1")}if(r==="/settings/fallback"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:8*1024*1024});if(!s)return;let o=s.files.fallback;if(!o||!o.data||!o.data.length)return w(t,"/settings?notice="+encodeURIComponent("\u0627\u062E\u062A\u0627\u0631 \u0635\u0648\u0631\u0629 \u0627\u0644\u0634\u0627\u0634\u0629 \u0627\u0644\u0623\u0648\u0644"));let p=Tt(o.data,{maxBytes:8*1024*1024});if(!p.ok)return w(t,"/settings?notice="+encodeURIComponent(p.reason));try{x.saveFallbackImage(o.data,p.type)}catch(b){return w(t,"/settings?notice="+encodeURIComponent("\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u062D\u0641\u0638 \u0627\u0644\u0635\u0648\u0631\u0629: "+W.line(b.message,160)))}return w(t,"/settings?saved=1#fallback")}if(r==="/settings/fallback-clear"&&i==="POST")return l?await O(e,t,{limit:64*1024})?(x.clearFallbackImage(),w(t,"/settings?saved=1#fallback")):void 0:d();if(r==="/fallback.png")try{let s=te.fallbackImage(),o=de.readFileSync(s);return t.writeHead(200,{"content-type":s.endsWith(".png")?"image/png":s.endsWith(".webp")?"image/webp":"image/jpeg","cache-control":"no-store"}),t.end(o)}catch{return D(t,404,"not found","text/plain; charset=utf-8")}if(r==="/overlay/items/add"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:256*1024});if(!s)return;let o=s.fields,p=_n(o),b=null;try{b=x.addTickerItem(o.text)}catch(y){return p?F(t,{ok:!1,error:y.message},400):w(t,"/overlay?notice="+encodeURIComponent(y.message))}let h=In(),v=x.getSettings();return v.tickerMode!=="scroll"&&v.tickerMode!=="fixed"&&x.setSettings({tickerMode:"scroll"}),p?F(t,{ok:!0,item:{id:b.id,text:b.text},tickerMode:x.getSettings().tickerMode,skipped:h,v:Date.now().toString(36)}):w(t,"/overlay?added=1#ticker_new")}if(r==="/overlay/items/save"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:256*1024});if(!s)return;let o=_n(s.fields);try{x.updateTickerItem(String(s.fields.id||""),s.fields.text)}catch(b){return o?F(t,{ok:!1,error:b.message},400):w(t,"/overlay?notice="+encodeURIComponent(b.message))}let p=In();return o?F(t,{ok:!0,skipped:p,v:Date.now().toString(36)}):w(t,"/overlay?saved=1#ticker")}if(r==="/overlay/items/delete"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:64*1024});if(!s)return;let o=_n(s.fields);x.deleteTickerItem(String(s.fields.id||""));let p=In();return o?F(t,{ok:!0,skipped:p,v:Date.now().toString(36)}):w(t,"/overlay?saved=1#ticker")}if(r==="/destinations/add"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:256*1024});if(!s)return;try{return x.addDestination({name:s.fields.name,platform:s.fields.platform,serverUrl:s.fields.server_url,key:s.fields.key}),w(t,"/channels?saved=1")}catch(o){return w(t,"/channels?notice="+encodeURIComponent(o.message))}}if(r==="/destinations/facebook"&&i==="POST"){if(!l)return d();if(!await O(e,t,{limit:64*1024}))return;try{x.addDestination({name:"\u0641\u064A\u0633\u0628\u0648\u0643",platform:"facebook",serverUrl:"",key:""})}catch(o){return w(t,"/channels?notice="+encodeURIComponent(o.message))}return w(t,"/channels?saved=1#channels")}if(r==="/destinations/fb-api/save"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:256*1024});if(!s)return;try{let o=String(s.fields.id||"").trim();if(o){let k=x.setDestinationToken(o,s.fields.token);if(!k)return w(t,"/channels?notice="+encodeURIComponent("الوجهة مش موجودة"));return w(t,"/channels?saved=1#fbapi")}x.addDestination({name:s.fields.name,platform:"fb_api",pageId:s.fields.page_id,token:s.fields.token});return w(t,"/channels?saved=1#fbapi")}catch(o){return w(t,"/channels?notice="+encodeURIComponent(o.message))}}if(r==="/destinations/fb-api/test"&&i==="POST"){if(!l)return F(t,{ok:!1,error:"الحساب ده مش مسموح له بالتعديل"},403);let s=await O(e,t,{limit:64*1024});if(!s)return;let o=x.getDestination(String(s.fields.id||""));if(!o)return F(t,{ok:!1,error:"الوجهة مش موجودة"},404);let v=await fbApi.verify(o.pageId,o.token);if(_n(s.fields))return F(t,v);let txt=v.ok?("فيسبوك: التوكن سليم والصفحة «"+(v.name||o.pageId)+"»"+(v.followers==null?"":" — "+v.followers+" متابع")):("فيسبوك: "+v.error);return w(t,"/channels?notice="+encodeURIComponent(txt)+"#fbapi")}if(r==="/destinations/toggle"&&i==="POST"){if(!l)return F(t,{ok:!1,error:"\u0627\u0644\u062D\u0633\u0627\u0628 \u062F\u0647 \u0645\u0634 \u0645\u0633\u0645\u0648\u062D \u0644\u0647 \u0628\u0627\u0644\u062A\u0639\u062F\u064A\u0644"},403);let s=await O(e,t,{limit:64*1024});if(!s)return;let o=x.setDestinationEnabled(String(s.fields.id||""),String(s.fields.enabled||"")==="1");return o?F(t,{ok:!0,enabled:o.enabled}):F(t,{ok:!1,error:"\u0627\u0644\u0648\u062C\u0647\u0629 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F\u0629"},404)}if(r==="/destinations/key"&&i==="POST"){if(!l)return F(t,{ok:!1,error:"\u0627\u0644\u062D\u0633\u0627\u0628 \u062F\u0647 \u0645\u0634 \u0645\u0633\u0645\u0648\u062D \u0644\u0647 \u0628\u0627\u0644\u062A\u0639\u062F\u064A\u0644"},403);let s=await O(e,t,{limit:64*1024});if(!s)return;try{let o=x.setDestinationKey(String(s.fields.id||""),s.fields.key);return o?F(t,{ok:!0,keyMasked:o.keyMasked}):F(t,{ok:!1,error:"\u0627\u0644\u0648\u062C\u0647\u0629 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F\u0629"},404)}catch(o){return F(t,{ok:!1,error:o.message},400)}}if(r==="/destinations/delete"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:64*1024});return s?(x.deleteDestination(String(s.fields.id||"")),w(t,"/channels?saved=1")):void 0}if(r==="/users/add"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:256*1024});if(!s)return;try{return x.addUser(s.fields.name,s.fields.password,s.fields.role),w(t,"/settings?saved=1")}catch(o){return w(t,"/settings?notice="+encodeURIComponent(o.message))}}if(r==="/users/delete"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:64*1024});return s?(x.deleteUser(String(s.fields.id||"")),w(t,"/settings?saved=1")):void 0}if(r==="/schedules/add"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:256*1024});if(!s)return;let o=$n(s.fields.start_at);if(o.error||!o.value)return w(t,"/?notice="+encodeURIComponent(o.error||"\u0648\u0642\u062A \u0627\u0644\u0628\u062F\u0627\u064A\u0629 \u0645\u0637\u0644\u0648\u0628"));if(o.value.getTime()<Date.now()-6e4)return w(t,"/?notice="+encodeURIComponent("\u0648\u0642\u062A \u0627\u0644\u0628\u062F\u0627\u064A\u0629 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0641\u064A \u0627\u0644\u0645\u0633\u062A\u0642\u0628\u0644"));let p=$n(s.fields.end_at);if(p.error)return w(t,"/?notice="+encodeURIComponent(p.error));let b=x.getSource(String(s.fields.source_id||"")),h=x.getDestination(String(s.fields.destination_id||""));return!b||!h?w(t,"/?notice="+encodeURIComponent("\u0627\u062E\u062A\u0627\u0631 \u0627\u0644\u0645\u0635\u062F\u0631 \u0648\u0627\u0644\u0648\u062C\u0647\u0629 \u0644\u0644\u062C\u062F\u0648\u0644\u0629")):(x.addSchedule({startAt:o.value,endAt:p.value,sourceId:b.id,destinationId:h.id,title:s.fields.title||"",privacy:s.fields.privacy}),w(t,"/?notice="+encodeURIComponent("\u0627\u062A\u062C\u062F\u0648\u0644 \u0627\u0644\u0628\u062B \u0639\u0644\u0649 \u0627\u0644\u0633\u0627\u0639\u0629 "+o.value.toISOString().slice(11,16)+" UTC")))}if(r==="/schedules/delete"&&i==="POST"){if(!l)return d();let s=await O(e,t,{limit:64*1024});return s?(x.deleteSchedule(String(s.fields.id||"")),w(t,"/?notice="+encodeURIComponent("\u0627\u062A\u0634\u0627\u0644\u062A \u0627\u0644\u062C\u062F\u0648\u0644\u0629"))):void 0}if(r==="/start"&&i==="POST"){let s=await O(e,t,{limit:15728640});if(!s)return;let o=s.fields,p=s.files;if(String(o.action||"")==="save"){x.saveVideoMeta({title:o.title,description:o.description}),String(o.clear_thumb||"")==="1"&&x.clearVideoThumb();let U=p.thumbnail;if(U&&U.data&&U.data.length){let ue=Tt(U.data,{maxBytes:8388608});if(!ue.ok)return w(t,"/?notice="+encodeURIComponent("\u0627\u0644\u0635\u0648\u0631\u0629 \u0645\u0627 \u0627\u062A\u062D\u0641\u0638\u062A\u0634: "+ue.reason));try{x.saveVideoThumb(U.data,ue.type)}catch(V){return w(t,"/?notice="+encodeURIComponent("\u0627\u0644\u0635\u0648\u0631\u0629 \u0645\u0627 \u0627\u062A\u062D\u0641\u0638\u062A\u0634: "+V.message))}}return w(t,"/?notice="+encodeURIComponent("\u0627\u062A\u062D\u0641\u0638\u062A \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0641\u064A\u062F\u064A\u0648. \u0647\u062A\u062A\u0631\u0641\u0639 \u0645\u0639 \u0627\u0644\u0628\u062B \u0627\u0644\u062C\u0627\u064A\u060C \u0623\u0648 \u0627\u0636\u063A\u0637 \xAB\u0637\u0628\u0651\u0642 \u0639\u0644\u0649 \u0627\u0644\u0628\u062B \u0627\u0644\u062D\u0627\u0644\u064A\xBB \u0644\u0648 \u0641\u064A\u0647 \u0628\u062B \u0634\u063A\u0627\u0644."))}if(!l&&o.source_id===void 0)return d();let b=x.getSource(String(o.source_id||""));if(!b)return w(t,"/?notice="+encodeURIComponent("\u0627\u062E\u062A\u0627\u0631 \u0645\u0635\u062F\u0631 \u0627\u0644\u0623\u0648\u0644"));if(te.busy())return w(t,"/?notice="+encodeURIComponent("\u0641\u064A \u0628\u062B \u0634\u063A\u0627\u0644 \u0628\u0627\u0644\u0641\u0639\u0644"));let h=await $t(b.url,{allowPrivate:_t,allowedHosts:It});if(!h.ok)return w(t,"/?notice="+encodeURIComponent("\u0631\u0627\u0628\u0637 \u0627\u0644\u0645\u0635\u062F\u0631 \u0645\u0631\u0641\u0648\u0636: "+h.reason));let v=$n(o.end_at);if(v.error)return w(t,"/?notice="+encodeURIComponent(v.error));let y=v.value,k=x.getSettings(),A=x.getAuth(),T=Ci(k,A,x.listDestinations()),S=x.getDestination(String(o.destination_id||""));if(!S)return w(t,"/?notice="+encodeURIComponent(l?"\u0627\u062E\u062A\u0627\u0631 \u0648\u062C\u0647\u0629 \u0627\u0644\u0628\u062B \u0627\u0644\u0623\u0648\u0644\u060C \u0623\u0648 \u0636\u064A\u0641\u0647\u0627 \u0645\u0646 \u0635\u0641\u062D\u0629 \u0627\u0644\u0642\u0646\u0648\u0627\u062A.":"\u0627\u062E\u062A\u0627\u0631 \u0648\u062C\u0647\u0629 \u0627\u0644\u0628\u062B \u0627\u0644\u0623\u0648\u0644\u060C \u0623\u0648 \u0627\u0637\u0644\u0628 \u0645\u0646 \u0627\u0644\u0645\u0633\u0624\u0648\u0644 \u064A\u0636\u064A\u0641\u0647\u0627."));if(S.platform==="fb_api"&&(!S.pageId||!S.token))return w(t,"/channels?notice="+encodeURIComponent("\u0648\u062C\u0647\u0629 \u0641\u064A\u0633\u0628\u0648\u0643 \xAB"+S.name+"\xBB \u0645\u062D\u062A\u0627\u062C\u0629 \u0631\u0642\u0645 \u0627\u0644\u0635\u0641\u062D\u0629 \u0648\u0627\u0644\u062A\u0648\u0643\u0646. \u0636\u064A\u0641\u0647\u0645 \u0645\u0646 \u0635\u0641\u062D\u0629 \u0627\u0644\u0642\u0646\u0648\u0627\u062A."));if(!S.key&&S.platform!=="fb_api")return w(t,"/channels?notice="+encodeURIComponent("\u0627\u0644\u0648\u062C\u0647\u0629 \xAB"+S.name+"\xBB \u0645\u0641\u064A\u0647\u0627\u0634 \u0645\u0641\u062A\u0627\u062D \u0628\u062B\u060C \u0645\u0634 \u0647\u062A\u0633\u062A\u0642\u0628\u0644 \u0627\u0644\u0628\u062B"));let j=S.platform==="youtube"&&T==="full",E=String(o.title||"").trim()||String(k.videoTitle||"").trim()||"\u0628\u062B \u0645\u0628\u0627\u0634\u0631",R=String(o.description||"").trim()||String(k.videoDescription||""),Y=o.privacy==="unlisted"?"unlisted":"public",z=null;if(p.thumbnail&&p.thumbnail.data&&p.thumbnail.data.length){let U=Tt(p.thumbnail.data,{maxBytes:8388608});z=U.ok?{data:p.thumbnail.data,type:U.type}:null}else z=x.getVideoThumb();try{await te.start({mode:j?"full":"direct",destination:S,source:{id:b.id,name:b.name,url:h.url},title:E,description:R,privacy:Y,endAt:y,thumbnail:z})}catch(U){return console.log("[panel] start error: "+W.line(U.message,200)),w(t,"/?notice="+encodeURIComponent("\u0627\u0644\u0628\u062B \u0645\u0628\u062F\u0623\u0634: "+U.message))}return w(t,"/")}if(r==="/stop"&&i==="POST")return await O(e,t,{limit:65536})?(te.stop("\u0637\u0644\u0628\u062A \u0627\u0644\u0625\u064A\u0642\u0627\u0641").catch(()=>{}),w(t,"/")):void 0;if(r==="/video/thumb.png"){let s=x.getVideoThumb();return s?(t.writeHead(200,{"content-type":s.type,"cache-control":"no-store"}),t.end(s.data)):D(t,404,"not found","text/plain; charset=utf-8")}if(r==="/video/check")try{let s=await $e.grantedScopes(),o=await $e.channelStatus(),p=["https://www.googleapis.com/auth/youtube","https://www.googleapis.com/auth/youtube.force-ssl"],b=s.some(v=>p.includes(v)),h=o.longUploadsStatus==="allowed";return D(t,200,JSON.stringify({ok:!0,canWrite:b,verified:h,channel:o,scopes:s}),"application/json; charset=utf-8")}catch(s){return D(t,200,JSON.stringify({ok:!1,error:W.line(s.message,200)}),"application/json; charset=utf-8")}if(r==="/video/apply"&&i==="POST"){if(!await O(e,t,{limit:65536}))return;let o=te.snapshot?te.snapshot():null,p=o&&o.broadcastId;if(!p)return w(t,"/?notice="+encodeURIComponent("\u0645\u0641\u064A\u0634 \u0628\u062B \u0645\u0639\u0645\u0648\u0644 \u0639\u0644\u0649 \u064A\u0648\u062A\u064A\u0648\u0628 \u062F\u0644\u0648\u0642\u062A\u064A. \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0645\u062D\u0641\u0648\u0638\u0629 \u0648\u0647\u062A\u062A\u0631\u0641\u0639 \u0645\u0639 \u0627\u0644\u0628\u062B \u0627\u0644\u062C\u0627\u064A."));let b=x.getSettings(),h="";try{await $e.updateVideo(p,{title:b.videoTitle||"\u0628\u062B \u0645\u0628\u0627\u0634\u0631",description:b.videoDescription||""}),h="\u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0648\u0627\u0644\u0648\u0635\u0641 \u0627\u062A\u0638\u0628\u0637\u0648\u0627 \u0639\u0644\u0649 \u0627\u0644\u0628\u062B \u0627\u0644\u062D\u0627\u0644\u064A"}catch(y){return w(t,"/?notice="+encodeURIComponent("\u064A\u0648\u062A\u064A\u0648\u0628 \u0631\u0641\u0636 \u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0639\u0646\u0648\u0627\u0646: "+W.line(y.message,200)))}let v=x.getVideoThumb();if(v)try{await $e.setThumbnail(p,v.data,v.type),h+="\u060C \u0648\u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u062A\u0631\u0641\u0639\u062A"}catch(y){let k=y.body&&y.body.error&&y.body.error.errors&&y.body.error.errors[0]?y.body.error.errors[0].reason:"";return w(t,"/?notice="+encodeURIComponent(h+". \u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u062A\u0631\u0641\u0636\u062A: "+W.line(y.message,160)+(k?" ("+k+")":"")+" \u2014 \u063A\u0627\u0644\u0628\u0627\u064B \u0627\u0644\u0642\u0646\u0627\u0629 \u0645\u062D\u062A\u0627\u062C\u0629 \u062A\u0623\u0643\u064A\u062F \u0628\u0631\u0642\u0645 \u062A\u0644\u064A\u0641\u0648\u0646."))}return w(t,"/?notice="+encodeURIComponent(h))}if(r==="/overlay/preview.png"){let s;try{s=_i.get(x.getSettings(),x.listTickerItems());let o=de.readFileSync(s.path);return t.writeHead(200,{"content-type":"image/png","cache-control":"no-store","content-length":o.length}),t.end(o)}catch(o){return D(t,500,pe("\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u0631\u0633\u0645 \u0634\u0627\u0634\u0629 \u0627\u0644\u0628\u062B",W.line(o&&o.message?o.message:o,200)))}}let f=i==="GET"&&jl.get(r);if(f){if(r==="/settings"&&!l)return d();let s=x.getAuth(),o=x.getSettings(),p=x.listDestinations(),b=Ci(o,s,p),h=r==="/channels"?"\u062A\u0645 \u062D\u0641\u0638 \u0627\u0644\u0648\u062C\u0647\u0627\u062A":r==="/overlay"?"\u062A\u0645 \u0627\u0644\u062D\u0641\u0638":"\u062A\u0645 \u062D\u0641\u0638 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A",v=n.searchParams.get("saved")?h:null,y=n.searchParams.get("notice")||(n.searchParams.get("ok")?"\u062A\u0645 \u0631\u0628\u0637 \u0627\u0644\u0642\u0646\u0627\u0629":null)||v,k=f({sources:x.listSources(),status:te.snapshot(),auth:s,lastBroadcast:x.getLastBroadcast(),mode:b,destinations:p,settings:{channelName:o.channelName,googleClientId:o.googleClientId,hasStreamKey:!!o.streamKey,streamKeyMasked:Ei(o.streamKey),hasClientSecret:!!o.googleClientSecret,clientSecretMasked:Ei(o.googleClientSecret),logoPosition:o.logoPosition,logoSize:o.logoSize,tickerMode:o.tickerMode,tickerDirection:o.tickerDirection,logoFile:o.logoFile,videoTitle:o.videoTitle,videoDescription:o.videoDescription,videoThumb:o.videoThumb,reconnectMax:o.reconnectMax==null?3:o.reconnectMax,reconnectIntervalSec:o.reconnectIntervalSec==null?10:o.reconnectIntervalSec},tickerItems:x.listTickerItems(),skipped:x.getTickerSkipped(),tickerError:x.getTickerError(),added:n.searchParams.get("added")==="1",previewV:Date.now().toString(36),previewLive:_i.hasLiveFrame(),role:a.r,userName:a.n,users:l?x.listUsers():[],notice:y,noticeKind:n.searchParams.get("notice")?"warn":v||n.searchParams.has("ok")?"ok":null,redirectUri:Tn(e),now:Dl(),history:x.listBroadcastRecords(20),schedules:x.listSchedules().slice(-10).reverse(),backups:l?x.listBackups().slice(0,5):[],fallback:{enabled:o.fallbackEnabled!==!1,hasCustom:!!o.fallbackImage,imageV:String(o.fallbackImage||"default")},resource:Et(),session:{expiresAt:N.sessionExpiresAt(a,Ot),ttlHours:Li}});return Hl(t,Mt(k,u))}return D(t,404,pe("\u0645\u0634 \u0645\u0648\u062C\u0648\u062F","\u0627\u0644\u0635\u0641\u062D\u0629 \u062F\u064A \u0645\u0634 \u0645\u0648\u062C\u0648\u062F\u0629."))}catch(a){console.log("[panel] error: "+W.line(a&&a.stack?a.stack:a,600));try{return D(t,500,pe("\u062D\u0635\u0644 \u062E\u0637\u0623",W.line(a&&a.message?a.message:a,300)))}catch{return t.end()}}});try{x.migrateDestinations()}catch(e){console.log("[panel] migrate: "+W.line(e.message,200))}Wl.listen(Ii,"0.0.0.0",()=>{console.log("[panel] \u0634\u063A\u0627\u0644 \u0639\u0644\u0649 \u0627\u0644\u0628\u0648\u0631\u062A "+Ii);try{x.snapshotBackup("boot")}catch{}try{let e=x.pruneFiles({keepDays:7});console.log("[panel] \u062A\u0646\u0638\u064A\u0641 \u0627\u0644\u0645\u0644\u0641\u0627\u062A \u0627\u0644\u0645\u0624\u0642\u062A\u0629: "+JSON.stringify(e))}catch(e){console.log("[panel] \u062A\u0646\u0638\u064A\u0641 \u0627\u0644\u0645\u0644\u0641\u0627\u062A \u0641\u0634\u0644: "+W.line(e.message,160))}Oi.start(),te.resumeOnBoot().catch(e=>console.log("[panel] resume error: "+W.line(e.message,200)))});function Bi(e){console.log("[panel] "+e+"\u060C \u0628\u0648\u0642\u0641 ffmpeg \u0645\u0624\u0642\u062A\u064B\u0627 (\u0627\u0644\u0628\u062B \u0647\u064A\u0643\u0645\u0644 \u0628\u0639\u062F \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u062A\u0634\u063A\u064A\u0644)"),Oi.stop();try{te.pauseForRestart()}catch{}setTimeout(()=>process.exit(0),1500)}process.on("SIGTERM",()=>Bi("SIGTERM"));process.on("SIGINT",()=>Bi("SIGINT"));
