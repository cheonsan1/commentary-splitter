/* Browser-only PDF engine. Selected PDFs and extracted text never leave this device. */
import * as pdfjs from './vendor/pdf.mjs';
pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.mjs',import.meta.url).href;
const {PDFDocument,PDFName,PDFHexString}=globalThis.PDFLib;
let source=null,pdf=null,reader=null,sourceURL=null,documentInfo=null,fontBytes=null;
const downloads=new Map(),jobs=new Map();let resultURLs=[];
const msg=(ko,en,lang)=>lang==='en'?en:ko;
const id=()=>crypto.randomUUID();
const label=(a,b,l)=>l==='en'?(a===b?`Chapter ${a}`:`Chapters ${a}–${b}`):(a===b?`${a}장`:`${a}–${b}장`);
const safe=s=>s.normalize('NFC').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').replace(/[. ]+$/g,'').slice(0,100)||'Commentary';
function error(ko,en,l){throw new Error(msg(ko,en,l));}
function textLines(content){
 const groups=[];
 for(const item of content.items){if(!('str' in item)||!item.str)continue;const y=item.transform[5],x=item.transform[4];let row=groups.find(r=>Math.abs(r.y-y)<3);if(!row){row={y,items:[]};groups.push(row)}row.items.push({x,text:item.str})}
 return groups.sort((a,b)=>b.y-a.y).map(r=>r.items.sort((a,b)=>a.x-b.x).map(i=>i.text).join(' ')).join('\n');
}
async function pageText(n){return textLines(await (await reader.getPage(n)).getTextContent())}
export function candidates(texts,offset,total){
 const map=new Map();
 for(const text of texts)for(const line of text.split('\n')){
  const m=/\(?\s*(\d{1,3})\s*:\s*(\d{1,3})\s*[-–—~]\s*(?:(\d{1,3})\s*:\s*)?(\d{1,3})\s*\)?/.exec(line),e=/\s(\d{1,4})\s*$/.exec(line);
  if(!m||!e||e.index<m.index+m[0].length||!line.slice(0,m.index).trim())continue;
  const c1=+m[1],c2=+(m[3]||m[1]),start=+e[1]+offset;
  if(c1<1||c2<c1||c2>150||start<1||start>total)continue;
  const r={ref:m[0].trim().replace(/^\(|\)$/g,''),c1,c2,start,end:total,title:line.slice(0,m.index).trim().replace(/[ .…]+$/g,'')};map.set(start+':'+r.ref,r);
 }
 const rows=[...map.values()].sort((a,b)=>a.start-b.start||(a.c2-a.c1)-(b.c2-b.c1));rows.slice(0,-1).forEach((r,i)=>r.end=rows[i+1].start);return rows;
}
function rights(p,d){
 const r=p.copyright||d.copyright;
 if(r.mode==='source'){
  const raw=Array.isArray(r.pages)?r.pages:String(r.pages).split(',').map(x=>x.trim()).filter(Boolean);const pages=[...new Set(raw.map(Number))];
  if(!pages.length||pages.length>10||pages.some(x=>!Number.isInteger(x)||x<1||x>d.pages))error('원본 저작권 페이지 번호를 확인해 주세요.','Check the original copyright page numbers.',p.lang);
  return {mode:'source',pages,text:''};
 }
 if(r.mode!=='notice')error('저작권 첫 페이지 방식을 확인해 주세요.','Choose a copyright page mode.',p.lang);
 const text=String(r.text||'').trim()||msg('저작권 표시를 원본에서 확인할 수 없습니다. 원자료의 저작권 정보를 확인해 주세요.','The source copyright notice could not be verified. Please check the original work.',p.lang);
 if(text.length>4000)error('저작권 안내 문구는 4,000자 이하로 입력해 주세요.','Limit the copyright notice to 4,000 characters.',p.lang);
 return {mode:'notice',pages:[],text};
}
function validatedRows(rows,d,l){
 if(!Array.isArray(rows)||!rows.length||rows.length>2000)error('주석 단락을 1~2,000개 등록해 주세요.','Add between 1 and 2,000 sections.',l);
 return rows.map((r,i)=>{if(!['c1','c2','start','end'].every(k=>Number.isInteger(r[k]))||r.c1<1||r.c2<r.c1||r.c2>150||r.start<1||r.end<r.start||r.end>d.pages)error(`${i+1}번째 단락의 장과 PDF 페이지 범위를 확인해 주세요.`,`Check the chapters and PDF page range in section ${i+1}.`,l);return {...r}});
}
export function plan(p,d=documentInfo){
 const rows=validatedRows(p.sections,d,p.lang),lo=Number(p.from),hi=Number(p.to);
 if(!Number.isInteger(lo)||!Number.isInteger(hi)||lo<1||hi<lo||hi>150)error('저장할 장 범위를 확인해 주세요.','Check the chapter range to export.',p.lang);
 if(!['individual','cumulative','range'].includes(p.mode))error('저장 방식을 확인해 주세요.','Choose an export mode.',p.lang);
 for(let n=lo;n<=hi;n++)if(!rows.some(r=>r.c1<=n&&r.c2>=n))error(`${n}장의 단락이 없습니다.`, `No sections are registered for Chapter ${n}.`,p.lang);
 const specs=p.mode==='range'?[[lo,hi]]:Array.from({length:hi-lo+1},(_,i)=>p.mode==='cumulative'?[lo,lo+i]:[lo+i,lo+i]);
 const r=rights(p,d),first=Math.min(...rows.map(r=>r.start));
 return specs.map(([a,b])=>{const selected=rows.filter(r=>r.c1<=b&&r.c2>=a),numbers=new Set();if(p.intro)for(let n=1;n<first;n++)numbers.add(n);for(const row of selected)for(let n=row.start;n<=row.end;n++)numbers.add(n);const body=[...numbers].sort((a,b)=>a-b),ordered=[...r.pages,...body.filter(n=>!r.pages.includes(n))];return {from_chapter:a,to_chapter:b,label:label(a,b,p.lang),body,ordered,rights:r,pages:ordered.length+(r.mode==='notice'?1:0),content_pages:body.length,copyright_pages:r.mode==='notice'?1:r.pages.length,first:body[0],last:body.at(-1),shared:selected.filter(r=>r.c1<r.c2).map(r=>r.ref)}});
}
function releaseResults(){for(const url of resultURLs)URL.revokeObjectURL(url);resultURLs=[];downloads.clear()}
async function analyze(bytes,name,l,notify){
 const buffer=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
 if(buffer.byteLength>512*1024**2)error('PWA에서는 512MB 이하 PDF를 선택해 주세요. 큰 파일은 데스크톱 앱을 이용하세요.','In the PWA select a PDF up to 512 MB. Use the desktop app for larger files.',l);
 // Parse before replacing the current document, so a rejected file does not lose work.
 let next,nextReader;
 try {next=await PDFDocument.load(buffer,{updateMetadata:false});nextReader=await pdfjs.getDocument({data:buffer.slice(),isEvalSupported:false,useSystemFonts:true,cMapUrl:new URL('./vendor/cmaps/',import.meta.url).href,cMapPacked:true,standardFontDataUrl:new URL('./vendor/standard_fonts/',import.meta.url).href}).promise}
 catch(e){error('PDF를 열지 못했습니다. 암호를 해제한 PDF인지 확인해 주세요.','Could not open the PDF. Check that it is valid and not password protected.',l)}
 if(!next.getPageCount())error('페이지가 없는 PDF입니다.','The PDF has no pages.',l);
 const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))].map(x=>x.toString(16).padStart(2,'0')).join('');
 const preset=await (await fetch('./presets.json')).json(),demo=digest===preset.demo_sha256,wbc=digest===preset.wbc_sha256;
 const texts=[];for(let i=1;i<=Math.min(12,next.getPageCount());i++){notify(msg(`앞부분 확인 중 ${i}페이지`,`Checking front matter, page ${i}`,l));texts.push(textLines(await (await nextReader.getPage(i)).getTextContent()))}
 const choices=texts.map((text,i)=>({page:i+1,text,score:5*Number(/©|저작권|copyright/i.test(text))+4*Number(/all rights reserved/i.test(text))+2*Number(/isbn/i.test(text))+2*Number(/published by|출판|발행/i.test(text))})).filter(r=>/©|copyright|저작권|all rights reserved/i.test(r.text)).sort((a,b)=>b.score-a.score||a.page-b.page);
 releaseResults();if(sourceURL)URL.revokeObjectURL(sourceURL);if(reader)await reader.destroy();source=buffer;pdf=next;reader=nextReader;sourceURL=URL.createObjectURL(new Blob([buffer],{type:'application/pdf'}));
 const sections=wbc?preset.wbc:demo?preset.demo:candidates(texts,0,pdf.getPageCount());
 documentInfo={id:id(),name,pages:pdf.getPageCount(),size:buffer.byteLength,book:wbc?'고린도후서':demo?'예제 주석':name.replace(/\.pdf$/i,''),book_en:wbc?'2 Corinthians':demo?'Demo Commentary':(/[가-힣]/.test(name)?'Commentary':name.replace(/\.pdf$/i,'')),chapter_count:wbc?13:demo?3:Math.max(1,...sections.map(r=>r.c2)),sections,preset:wbc||demo,preset_kind:wbc?'wbc':demo?'demo':'none',needs_review:!wbc&&!demo,text_chars:texts.join('').replace(/\s/g,'').length,text_sample:texts.join('\n\n'),source_sha256:digest,source_title:pdf.getTitle()||name,ocr_available:true,copyright_candidates:choices.map(r=>({page:r.page,excerpt:r.text.slice(0,300)})),copyright:demo?{mode:'notice',pages:[],text:'Practice document for Commentary Splitter. No third-party biblical commentary is reproduced in this demo.'}:choices.length?{mode:'source',pages:[choices[0].page],text:choices[0].text.slice(0,4000)}:{mode:'notice',pages:[],text:''}};
 return structuredClone(documentInfo);
}
function bookmarks(out,entries){
 const ctx=out.context,root=ctx.obj({Type:'Outlines'}),rootRef=ctx.register(root),items=entries.map(e=>ctx.obj({Title:PDFHexString.fromText(e.title),Parent:rootRef,Dest:[out.getPage(e.page).ref,'Fit']})),refs=items.map(i=>ctx.register(i));
 items.forEach((item,i)=>{if(i)item.set(PDFName.of('Prev'),refs[i-1]);if(i+1<refs.length)item.set(PDFName.of('Next'),refs[i+1])});root.set(PDFName.of('First'),refs[0]);root.set(PDFName.of('Last'),refs.at(-1));root.set(PDFName.of('Count'),ctx.obj(refs.length));out.catalog.set(PDFName.of('Outlines'),rootRef);
}
async function addNotice(out,p,s){
 out.registerFontkit(globalThis.fontkit);fontBytes||=new Uint8Array(await (await fetch('./fonts/NanumGothic-Regular.ttf')).arrayBuffer());const font=await out.embedFont(fontBytes,{subset:true}),page=out.addPage([595,842]);let y=780;
 const pieces=[[msg('출처 및 저작권 안내','Source and copyright notice',p.lang),20],[msg('원자료: ','Source: ',p.lang)+documentInfo.source_title,11],[msg('원본 파일: ','Original file: ',p.lang)+documentInfo.name,11],[msg('추출 범위: ','Extracted range: ',p.lang)+s.label,11],['',11],[s.rights.text,11]];
 const charset=new Set(font.getCharacterSet());
 for(const [raw,size] of pieces){const text=raw.normalize('NFC').replace(/\t/g,'    ').replace(/\r/g,'');if([...text].some(c=>c!=='\n'&&!charset.has(c.codePointAt(0))))error('안내문에 지원되지 않는 문자가 있습니다. 원본 저작권 페이지를 이용해 주세요.','The notice contains unsupported characters. Use the original copyright page.',p.lang);for(const para of text.split('\n')){let line='';for(const ch of para){if(font.widthOfTextAtSize(line+ch,size)>490){if(y<95)error('저작권 안내가 한 페이지를 넘습니다. 문구를 줄이거나 원본 페이지를 사용하세요.','The notice exceeds one page. Shorten it or use original pages.',p.lang);page.drawText(line,{x:52,y,font,size});y-=size*1.5;line=''}line+=ch}if(y<95)error('저작권 안내가 한 페이지를 넘습니다.','The notice exceeds one page.',p.lang);if(line)page.drawText(line,{x:52,y,font,size});y-=size*1.5}y-=10}
 page.drawText(msg('원본의 저작권 표시와 이용 조건을 확인해 주세요.','Please consult the original copyright notice and terms of use.',p.lang),{x:52,y:48,font,size:9});
}
function storeFile(bytes,name,mime){const key=id(),url=URL.createObjectURL(new Blob([bytes],{type:mime}));resultURLs.push(url);downloads.set(key,{url,name});return key}
async function exportFiles(p,notify){
 if(p.doc!==documentInfo?.id)error('먼저 PDF를 선택해 주세요.','Select a PDF first.',p.lang);
 const plans=plan(p),files=[],archive=new globalThis.JSZip();
 // Keep previous valid downloads until the new export has completely succeeded.
 const created=[];
 for(let i=0;i<plans.length;i++){
  const s=plans[i];notify(msg(`${s.label} 저장 중 ${i+1}/${plans.length}`,`Creating ${s.label} ${i+1}/${plans.length}`,p.lang));await new Promise(r=>setTimeout(r,0));const out=await PDFDocument.create(),offset=Number(s.rights.mode==='notice');
  if(offset)await addNotice(out,p,s);
  for(const page of await out.copyPages(pdf,s.ordered.map(n=>n-1)))out.addPage(page);
  const marks=[{title:msg('출처 및 저작권 안내','Source and copyright notice',p.lang),page:0}];
  for(const row of p.sections)if(row.c1<=s.to_chapter&&row.c2>=s.from_chapter&&s.ordered.includes(row.start))marks.push({title:row.ref+' '+(p.lang==='en'?(row.title_en||(/[가-힣]/.test(row.title||'')?'Commentary on '+row.ref:row.title)):row.title),page:s.ordered.indexOf(row.start)+offset});
  bookmarks(out,marks);const name=safe(p.book||documentInfo.book)+'_'+(p.lang==='en'?s.label.replaceAll(' ','_').replaceAll('–','-'):s.label)+'.pdf';out.setTitle((p.book||documentInfo.book)+' '+s.label);out.setLanguage(p.lang==='en'?'en-US':'ko-KR');const bytes=await out.save();const check=await PDFDocument.load(bytes);if(check.getPageCount()!==s.pages)error('저장 결과의 페이지 수가 일치하지 않습니다.','Output page count mismatch.',p.lang);archive.file(name,bytes);created.push({bytes,name,pages:s.pages,content_pages:s.content_pages,size:bytes.byteLength});
 }
 const record={version:'5.0-PWA',language:p.lang,source:documentInfo.name,source_sha256:documentInfo.source_sha256,source_pages:documentInfo.pages,copyright:plans[0].rights,mode:p.mode,sections:p.sections.map(r=>({...r,title:p.lang==='en'?(r.title_en||(/[가-힣]/.test(r.title||'')?'Commentary on '+r.ref:r.title)):r.title})),outputs:plans.map(s=>({label:s.label,output_source_pages:s.ordered,output_page_count:s.pages}))};
 archive.file(p.lang==='en'?'split_manifest.json':'분할기록.json',JSON.stringify(record,null,2));const zipped=await archive.generateAsync({type:'uint8array',compression:'STORE'});releaseResults();
 for(const f of created){const key=storeFile(f.bytes,f.name,'application/pdf');files.push({id:key,name:f.name,pages:f.pages,content_pages:f.content_pages,size:f.size})}const zip=storeFile(zipped,p.lang==='en'?'Commentary_Exports.zip':'주석_분할결과.zip','application/zip');return {files,zip};
}
async function ocr(p,notify){
 if(p.doc!==documentInfo?.id)error('먼저 PDF를 선택해 주세요.','Select a PDF first.',p.lang);const a=+p.first,b=+p.last;if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||b<a||b>documentInfo.pages||b-a>=30)error('목차는 한 번에 1~30페이지를 지정해 주세요.','Select 1–30 TOC pages.',p.lang);
 let texts=[];for(let n=a;n<=b;n++)texts.push(await pageText(n));let used=false;
 if(p.force_ocr||texts.join('').replace(/\s/g,'').length<80){used=true;notify(msg('이미지 인식 도구를 준비하고 있습니다.','Preparing image recognition.',p.lang));const base=new URL('./vendor/',import.meta.url).href;const worker=await globalThis.Tesseract.createWorker(['kor','eng'],1,{workerPath:base+'worker.min.js',langPath:base,corePath:base,workerBlobURL:false,logger:m=>{if(m.status==='recognizing text')notify(msg(`목차 이미지 인식 ${Math.round((m.progress||0)*100)}%`,`Recognizing TOC ${Math.round((m.progress||0)*100)}%`,p.lang))}});texts=[];
  try{for(let n=a;n<=b;n++){const page=await reader.getPage(n),raw=page.getViewport({scale:1}),scale=Math.min(2.5,2200/Math.max(raw.width,raw.height)),viewport=page.getViewport({scale}),canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;const result=await worker.recognize(canvas);texts.push(result.data.text);canvas.width=0;canvas.height=0;notify(msg(`${n-a+1}/${b-a+1}페이지 인식 완료`,`Recognized ${n-a+1}/${b-a+1} pages`,p.lang))}}finally{await worker.terminate()}
 }
 return {sections:candidates(texts,+p.offset||0,documentInfo.pages),text:texts.map((t,i)=>`[PDF ${a+i}]\n${t}`).join('\n\n'),ocr:used};
}
function start(task,l){const key=id(),job={state:'running',message:msg('처리하고 있습니다.','Processing.',l)};jobs.set(key,job);Promise.resolve().then(()=>task(m=>job.message=m)).then(result=>{job.state='done';job.result=result}).catch(e=>{job.state='error';job.message=e.message});return {job:key}}
export const engine={
 async request(route,p={},l='ko'){
  if(route==='info')return {sample:true,ocr:true,version:'5.0-PWA'};
  if(route==='sample')return start(async n=>analyze(await (await fetch('./demo.pdf')).arrayBuffer(),'demo.pdf',l,n),l);
  if(route==='upload')return start(n=>analyze(p.bytes,p.name,l,n),l);
  if(route==='plan')return {plans:plan(p)};
  if(route==='export')return start(n=>exportFiles(p,n),l);
  if(route==='ocr')return start(n=>ocr(p,n),l);
  if(route==='shutdown'){releaseResults();if(sourceURL)URL.revokeObjectURL(sourceURL);if(reader)await reader.destroy();source=null;pdf=null;reader=null;documentInfo=null;return {ok:true}}
  throw Error('Unknown local operation');
 },async renderPreview(n,canvas,generation,current){const page=await reader.getPage(n);if(generation!==current())return;const viewport=page.getViewport({scale:1.4});canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise},job(key){return jobs.get(key)},download(key){return downloads.get(key)},preview(){return sourceURL}
};
globalThis.PWAEngine=engine;
