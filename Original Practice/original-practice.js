(function(){
"use strict";
var PAGE_FILE=decodeURIComponent((location.pathname.split("/").pop()||"").toLowerCase());
if(PAGE_FILE==="computer_complete_practice"||PAGE_FILE==="computer_pyqs")PAGE_FILE+=".html";
var CONFIGS={
 "computer_complete_practice.html":{slug:"computer",label:"Computer"},
 "computer_pyqs.html":{slug:"computer-pyqs",label:"Computer PYQs"},
 "history_complete_practice.html":{slug:"history",label:"History"},
 "polity_complete_practice.html":{slug:"polity",label:"Polity"},
 "science_complete_practice.html":{slug:"science",label:"Science"},
 "geography_complete_practice.html":{slug:"geography",label:"Geography"},
 "economics_complete_practice.html":{slug:"economics",label:"Economics"},
 "environment_ecology_complete_practice.html":{slug:"ecology",label:"Environment & Ecology"},
 "static_gk_complete_practice.html":{slug:"staticgk",label:"Static GK"}
};
if(!/\.html$/.test(PAGE_FILE)&&CONFIGS[PAGE_FILE+".html"])PAGE_FILE+=".html";
var CFG=CONFIGS[PAGE_FILE]||{slug:"practice",label:"Practice"};
var bankMigration=window.EFPOriginalBankMigration;
var pyqBank=CFG.slug==="computer-pyqs"&&window.EFPComputerPyqBank;
var pyqNavigation=0;
var pyqSearchLoad=null;
var pyqSearchReady=false;

function setPyqLoadStatus(message){
 var status=document.getElementById("pyq-load-status");
 if(!status)return;
 status.textContent=message;
 status.hidden=!message;
}
function withPyqChapter(chapter,open){
 var chapters=MASTER[pyqBank.subject];
 if(!Object.prototype.hasOwnProperty.call(chapters,chapter))return;
 var navigation=++pyqNavigation;
 setPyqLoadStatus("");
 if(chapters[chapter]){open();return}
 var loading=pyqBank.loadChapter(chapter).then(function(sections){
  chapters[chapter]=sections;
  if(navigation===pyqNavigation)open();
 },function(){
  if(navigation===pyqNavigation)setPyqLoadStatus("Could not load this chapter. Select it again to retry. / अध्याय लोड नहीं हुआ। फिर से चुनें।");
 });
 if(window.EFPPracticeNavigation)window.EFPPracticeNavigation.holdFor(loading);
 return loading;
}
function pyqReadyForSearch(){
 if(state.screen!=="quiz"||pyqSearchReady)return true;
 if(!pyqSearchLoad){
  // The search dock can step across the whole book. Load the other chapters
  // only when a question search opens it.
  pyqSearchLoad=Promise.allSettled(pyqBank.names.map(function(chapter){
   return pyqBank.loadChapter(chapter).then(function(sections){
    MASTER[pyqBank.subject][chapter]=sections;
   });
  })).then(function(){
   pyqSearchReady=true;
   if(window.EFP_SEARCH_CONTEXT)window.EFP_SEARCH_CONTEXT.refresh();
  });
 }
 return false;
}

/* Polity Chapter 11 exact-question deduplication, 2026-11-13.
   Original entries and answer choices are retained for every unique question. */
var EFP_P11_REMOVED={},EFP_P11_TARGETS={},EFP_P11_DEDUP_ACTIVE=false;
if(CFG.slug==="polity"&&typeof MASTER!=="undefined"&&MASTER&&MASTER["Indian Polity"]){
 (function(){
  var chapters=MASTER["Indian Polity"],key=Object.keys(chapters).filter(function(k){return /^11\./.test(k)})[0];
  var sections=key&&chapters[key],oldTotal=0,duplicates=0;
  if(!Array.isArray(sections)||sections.length!==10)return;
  sections.forEach(function(s){oldTotal+=s.questions.length});
  if(oldTotal!==195)return; // Do not double-filter a future clean master.
  var seen=new Map(),updated=[];
  sections.forEach(function(section,si){
   var keep=[];EFP_P11_REMOVED[si]=[];
   section.questions.forEach(function(q,qi){
    var norm=String(q&&q.q&&q.q.en||"").trim().toLowerCase()
      .replace(/\s+/g," ").replace(/[‘’“”]/g,"'").replace(/[?!.,;:]+$/,"");
    if(seen.has(norm)){
     EFP_P11_REMOVED[si].push(qi);
     EFP_P11_TARGETS[si+"-"+qi]=seen.get(norm);
     duplicates++;
    }else{seen.set(norm,si+"-"+keep.length);keep.push(q)}
   });
   updated.push(keep);
  });
  if(duplicates!==28||updated[8].length!==36||updated[9].length!==32)return;
  sections.forEach(function(section,si){section.questions=updated[si]});
  EFP_P11_DEDUP_ACTIVE=true;
  document.querySelectorAll("meta[content]").forEach(function(meta){
   var c=meta.getAttribute("content")||"";
   if(c.indexOf("4,052 bilingual Polity")>=0)meta.setAttribute("content",c.replace("4,052","4,024"));
  });
  setTimeout(function(){if(typeof state!=="undefined"&&state.screen==="home"&&typeof render==="function")render()},0);
 })();
}


// Section titles describe revision content independently of exam-specific branding.
// Address only these title objects; question banks and progress keys stay intact.
if(PAGE_FILE==="science_complete_practice.html"){
 [
  ["Physics","12. Semiconductor",5,"6. High-Yield Exam Points","6. महत्वपूर्ण परीक्षा बिंदु"],
  ["Physics","13. Our Universe",9,"10. Key Revision Points","10. मुख्य पुनरावृत्ति बिंदु"],
  ["Chemistry","1. Matter & States of Matter",9,"10. High-Yield Exam Points","10. महत्वपूर्ण परीक्षा बिंदु"],
  ["Chemistry","2. Atomic Structure",8,"9. Key Revision Points","9. मुख्य पुनरावृत्ति बिंदु"]
 ].forEach(function(row){
  var sections=MASTER[row[0]]&&MASTER[row[0]][row[1]];
  var section=sections&&sections[row[2]];
  if(section&&section.title&&typeof section.title==="object"){
   section.title.en=row[3];section.title.hi=row[4];
  }
 });
}
function improveHomeExamHeading(){
 if(state.screen!=="home")return;
 var heading=document.querySelector("#app .text-center.mb-10 p.text-xs.mt-1.text-gray-500");
 if(!heading)return;
 var before=heading.textContent.trim();
 if(before==="SSC · Railway · BPSC · BSSC exam preparation — offline practice"){
  heading.textContent="SSC · Railway · UPSC · BPSC exam preparation — offline practice";
 }else if(before==="SSC · Railway · Banking · BPSC · BSSC exam preparation — offline practice"){
  heading.textContent="SSC · Railway · Banking · UPSC · BPSC exam preparation — offline practice";
 }
}

var PROGRESS_KEY="efp_visited_originalpractice_"+CFG.slug;
var BOOKMARK_KEY="efp_bookmarks";
var ATTEMPT_PREFIX="efp_original_practice_attempt_v2:";
var LEGACY_APP_ATTEMPT_KEY="efp_app_original_practice_attempt_v1";
var bookmarkOnly=false;
var pendingDeepQuestion=null;
var deepFocusTimer=null;
var searchEntryQuestion=Number(new URL(location.href).searchParams.get("q"))||0;

// All Original Practice pages use the same site-wide dark-mode preference as
// ExamFusion Home. The Complete Practice HTML files are very large, so
// guarantee the shared controller here instead of duplicating theme code in
// every question bank. This also keeps future subjects automatically synced.
function ensureSharedDarkMode(){
 try{
  if(typeof window.toggleBlackMode==="function")return;
  var scripts=document.scripts||[];
  for(var i=0;i<scripts.length;i++){
   if(/(?:^|\/)black-mode\.js(?:[?#]|$)/.test(scripts[i].src||""))return;
  }
  var wantsOn=localStorage.getItem("efp_black_mode")==="on";
  if(wantsOn)document.documentElement.style.visibility="hidden";
  var s=document.createElement("script");
  s.src=new URL("../black-mode.js?v=20260905opdark1",document.baseURI).href;
  s.async=false;
  s.onerror=function(){document.documentElement.style.visibility=""};
  (document.head||document.documentElement).appendChild(s);
 }catch(e){document.documentElement.style.visibility=""}
}
ensureSharedDarkMode();


function ensureGlobalOriginalPracticeNavigation(){
 try{
  var defs=[
   {needle:"/home-nav.js",src:"/home-nav.js?v=20260909mobilecompact1"},
   {needle:"/back-parent-map.js",src:"/back-parent-map.js?v=20260915staticgk1"},
   {needle:"/back-nav.js",src:"/back-nav.js?v=20261007searchaudit1"}
  ];
  function alreadyLoaded(needle){
   var scripts=document.scripts||[];
   for(var i=0;i<scripts.length;i++)if((scripts[i].src||"").indexOf(needle)>=0)return true;
   return false;
  }
  for(var i=0;i<defs.length;i++){
   if(alreadyLoaded(defs[i].needle))continue;
   var s=document.createElement("script");
   s.src=defs[i].src;
   s.async=false;
   (document.head||document.documentElement).appendChild(s);
  }
 }catch(e){}
}
ensureGlobalOriginalPracticeNavigation();


// Keep every chapter attempt until the learner explicitly resets it. Answers,
// score, option order and last section now survive refresh, Back and reopening
// on browsers as well as installed Android/Windows apps.
if(!state.answerMap) state.answerMap={};
function clearLegacyPersistedAnswers(){try{localStorage.removeItem("efp_quiz_answer_state_v1")}catch(e){}}
clearLegacyPersistedAnswers();
function attemptStorageKey(){
 return ATTEMPT_PREFIX+encodeURIComponent(CFG.slug)+":"+encodeURIComponent(String(state.subject||""))+":"+encodeURIComponent(String(state.chapterName||""));
}
function attemptSignature(sections){
 return (sections||state.quizData||[]).map(function(sec){
  var qs=sec.questions||[];
  var first=qs[0]&&qs[0].q&&qs[0].q.en||"",last=qs[qs.length-1]&&qs[qs.length-1].q&&qs[qs.length-1].q.en||"";
  return qs.length+":"+first.slice(0,72)+":"+last.slice(0,72);
 }).join("|");
}
function saveAppAttempt(){
 if(state.screen!=="quiz"||!state.quizData)return;
 var answers={},orders={};
 Object.keys(state.answerMap||{}).forEach(function(key){
  var selected=Number(state.answerMap[key]&&state.answerMap[key].selectedOrigIdx);
  var order=state.shuffleMap&&state.shuffleMap[key];
  if(!Number.isInteger(selected)||!Array.isArray(order))return;
  answers[key]=selected;orders[key]=order.slice();
 });
 try{localStorage.setItem(attemptStorageKey(),JSON.stringify({
  path:location.pathname,subject:state.subject,chapter:state.chapterName,
  signature:attemptSignature(),answers:answers,orders:orders,section:Math.max(0,Number(state.currentSection)||0),
  ts:Date.now()
 }));localStorage.removeItem(LEGACY_APP_ATTEMPT_KEY)}catch(e){}
}
function isCorrectOption(q,selected){
 return Array.isArray(q.correct)?q.correct.includes(selected):selected===currentAnswerIndex(q);
}
function restoreAppAttempt(preserveSection){
 if(state.screen!=="quiz"||!state.quizData)return false;
 try{
  var key=attemptStorageKey(),saved=JSON.parse(localStorage.getItem(key)||"null");
  saved=efpP11MigrateAttempt(saved);
  if(bankMigration&&saved&&saved.signature!==attemptSignature()){
   var updated=bankMigration.attempt(CFG.slug,state.subject,state.chapterName,saved,attemptSignature());
   if(updated){localStorage.setItem(key,JSON.stringify(updated));saved=updated}
  }
  if(!saved||(bankMigration&&bankMigration.affects(CFG.slug)?bankMigration.path(String(saved.path||""))!==bankMigration.path(location.pathname):saved.path!==location.pathname)||saved.subject!==state.subject||
     saved.chapter!==state.chapterName||saved.signature!==attemptSignature()){
   if(saved&&!(bankMigration&&bankMigration.affects(CFG.slug)))try{localStorage.removeItem(key)}catch(_){}
   return false;
  }
  var answers={},orders={},score={correct:0,wrong:0,attempted:0};
  Object.keys(saved.answers||{}).forEach(function(answerKey){
   var pair=/^(\d+)-(\d+)$/.exec(answerKey);
   if(!pair)return;
   var sec=state.quizData[Number(pair[1])];
   var q=sec&&sec.questions[Number(pair[2])];
   var order=saved.orders&&saved.orders[answerKey];
   var selected=Number(saved.answers[answerKey]);
   if(!q||(Array.isArray(q.correct)&&!q.correct.length)||!Array.isArray(order)||order.length!==q.o.length||
      order.some(function(value,i){return !Number.isInteger(value)||value<0||value>=q.o.length||order.indexOf(value)!==i})||
      !Number.isInteger(selected)||selected<0||selected>=q.o.length)return;
   answers[answerKey]={selectedOrigIdx:selected};orders[answerKey]=order.slice();
   score.attempted++;
   if(isCorrectOption(q,selected))score.correct++;else score.wrong++;
  });
  state.answerMap=answers;state.shuffleMap=orders;state.score=score;
  if(!preserveSection&&Number.isFinite(Number(saved.section))){
   state.currentSection=Math.max(0,Math.min(state.quizData.length-1,Math.floor(Number(saved.section))));
  }
  return true;
 }catch(e){return false}
}
function clearCurrentSavedAttempt(){
 if(window.EFP_QUIZ_CONTINUITY)window.EFP_QUIZ_CONTINUITY.clear();
 try{if(state.subject&&state.chapterName)localStorage.removeItem(attemptStorageKey())}catch(e){}
}
function clearTransientAttempt(){
 state.answerMap={};
 state.shuffleMap={};
 state.score={correct:0,wrong:0,attempted:0};
 clearLegacyPersistedAnswers();
}
window.addEventListener("pageshow",function(event){
 clearLegacyPersistedAnswers();
 if(event.persisted&&state.screen==="quiz"){
  restoreAppAttempt(true);
  render();
 }
});
document.addEventListener("visibilitychange",function(){if(document.visibilityState==="hidden")saveAppAttempt()});
document.addEventListener("freeze",saveAppAttempt);
window.addEventListener("pagehide",saveAppAttempt);
window.addEventListener("beforeunload",saveAppAttempt);
function answerStateKey(sectionIndex,qi){return String(sectionIndex)+"-"+String(qi)}
function restoreAnsweredSection(){
 var secIndex=state.currentSection;
 var sec=state.quizData&&state.quizData[secIndex];
 if(!sec||!state.answerMap)return;
 sec.questions.forEach(function(q,qi){
  var saved=state.answerMap[answerStateKey(secIndex,qi)];
  if(!saved)return;
  var order=state.shuffleMap[answerStateKey(secIndex,qi)];
  if(!order)return;
  var btns=document.querySelectorAll("#opts-"+qi+" .option-btn");
  if(!btns.length)return;
  btns.forEach(function(b,i){
   b.classList.add("answered");b.onclick=null;
   if(isCorrectOption(q,order[i]))b.classList.add("correct");
   else if(order[i]===saved.selectedOrigIdx)b.classList.add("incorrect");
  });
  var exp=document.getElementById("exp-"+qi);
  if(exp)exp.classList.remove("hidden");
 });
}
function safeParse(s,f){try{var v=JSON.parse(s);return v==null?f:v}catch(e){return f}}
function unique(arr){var seen={},out=[];(arr||[]).forEach(function(x){x=String(x);if(!seen[x]){seen[x]=1;out.push(x)}});return out}
function getVisited(){return unique(safeParse(localStorage.getItem(PROGRESS_KEY),[]))}
function saveVisited(v){try{localStorage.setItem(PROGRESS_KEY,JSON.stringify(unique(v)))}catch(e){}}
function token(subject,chapter){return subject+"||"+chapter}
function markVisited(subject,chapter){if(!subject||!chapter)return;var v=getVisited(),t=token(subject,chapter);if(v.indexOf(t)<0){v.push(t);saveVisited(v)}}
function isVisited(subject,chapter){return getVisited().indexOf(token(subject,chapter))>=0}

function efpP11Ready(){
 return EFP_P11_DEDUP_ACTIVE&&CFG.slug==="polity"&&state.subject==="Indian Polity"&&
 /^11\./.test(String(state.chapterName||""))&&Array.isArray(state.quizData)&&
 state.quizData.length===10&&state.quizData[8].questions.length===36&&state.quizData[9].questions.length===32;
}
function efpP11Position(si,qi,allowDuplicate){
 si=Number(si);qi=Number(qi);
 if(!Number.isInteger(si)||!Number.isInteger(qi)||si<0||si>=10||qi<0)return null;
 var removed=EFP_P11_REMOVED[si]||[];
 if(removed.indexOf(qi)>=0)return allowDuplicate?(EFP_P11_TARGETS[si+"-"+qi]||null):null;
 return si+"-"+(qi-removed.filter(function(i){return i<qi}).length);
}
function efpP11MigrateAttempt(saved){
 if(!efpP11Ready()||!saved||typeof saved.signature!=="string"||
    saved.signature===attemptSignature()||
    saved.signature.indexOf("|58:How does the President")<0||
    saved.signature.indexOf("|34:PM & Council")<0)return saved;
 var answers={},orders={};
 Object.keys(saved.answers||{}).forEach(function(oldKey){
  var m=/^(\d+)-(\d+)$/.exec(oldKey);
  if(!m)return;
  var newKey=efpP11Position(m[1],m[2],false);
  if(newKey!==null&&saved.orders&&Array.isArray(saved.orders[oldKey])){
   answers[newKey]=saved.answers[oldKey];
   orders[newKey]=saved.orders[oldKey];
  }
 });
 saved.answers=answers;saved.orders=orders;saved.signature=attemptSignature();
 try{localStorage.setItem(attemptStorageKey(),JSON.stringify(saved))}catch(_){}
 return saved;
}
function efpP11MigrateBookmarks(v){
 if(!efpP11Ready())return v;
 var flag="efp_polity_ch11_bookmark_migration_20261113politydedup2";
 try{if(localStorage.getItem(flag)==="1")return v}catch(_){}
 var prefix=location.pathname+"#op|"+CFG.slug+"|"+enc(state.subject)+"|"+enc(state.chapterName)+"|";
 var changed=[],moved={};
 Object.keys(v).forEach(function(k){
  if(k.indexOf(prefix)!==0)return;
  var m=/^(\d+)\|(\d+)$/.exec(k.slice(prefix.length));
  if(!m)return;
  var newPos=efpP11Position(m[1],m[2],true);
  if(newPos===null)return;
  var newKey=prefix+newPos.replace("-","|");
  if(newKey!==k){changed.push(k);moved[newKey]=v[k]}
 });
 changed.forEach(function(k){delete v[k]});
 Object.keys(moved).forEach(function(k){v[k]=v[k]||moved[k]});
 try{localStorage.setItem(BOOKMARK_KEY,JSON.stringify(v));localStorage.setItem(flag,"1")}catch(_){}
 return v;
}

function getBookmarks(){var v=safeParse(localStorage.getItem(BOOKMARK_KEY),{});return v&&typeof v==="object"&&!Array.isArray(v)?efpP11MigrateBookmarks(v):{}}
function saveBookmarks(v){try{localStorage.setItem(BOOKMARK_KEY,JSON.stringify(v))}catch(e){}}
function enc(v){return encodeURIComponent(String(v==null?"":v))}
function qKey(qi){return pagePrefix()+enc(state.subject)+"|"+enc(state.chapterName)+"|"+state.currentSection+"|"+qi+(bankMigration&&bankMigration.affects(CFG.slug)?"|opbanks1":"")}
function bookmarkPath(){return bankMigration&&bankMigration.affects(CFG.slug)?bankMigration.path(location.pathname):location.pathname}
function pagePrefix(){return bookmarkPath()+"#op|"+CFG.slug+"|"}
function pageBookmarkCount(){var b=getBookmarks(),p=pagePrefix(),n=0;Object.keys(b).forEach(function(k){if(b[k]&&k.indexOf(p)===0&&(!bankMigration||!bankMigration.affects(CFG.slug)||/\|opbanks1$/.test(k)))n++});return n}
function track(name,params){try{if(typeof gtag==="function")gtag("event",name,params||{})}catch(e){}}
function hiName(subject,chapter){
 try{if(typeof CHAPTER_HI!=="undefined"&&CHAPTER_HI[subject]&&CHAPTER_HI[subject][chapter])return CHAPTER_HI[subject][chapter]}catch(e){}
 var parts=String(chapter).split(" - ");if(parts.length>1&&/[\u0900-\u097f]/.test(parts[parts.length-1]))return parts[parts.length-1];return "";
}
function enName(chapter){var parts=String(chapter).split(" - ");if(parts.length>1&&/[\u0900-\u097f]/.test(parts[parts.length-1]))return parts.slice(0,-1).join(" - ");return String(chapter)}
function norm(s){return String(s||"").toLowerCase().replace(/[’‘`]/g,"'").replace(/[^a-z0-9\u0900-\u097f]+/g," ").replace(/\s+/g," ").trim()}
function allChapters(subjectOnly){var out=[];Object.keys(MASTER).forEach(function(s){if(subjectOnly&&s!==subjectOnly)return;Object.keys(MASTER[s]).forEach(function(c){out.push({subject:s,chapter:c,en:enName(c),hi:hiName(s,c)})})});return out}
function countVisited(subject){var n=0;Object.keys(MASTER[subject]||{}).forEach(function(c){if(isVisited(subject,c))n++});return n}
var OP_HISTORY_KEY="efpOriginalPracticeNav";
var opHistoryRestoring=false;
function opHistoryEntry(mode,hasParent){
 return {
  efpOriginalPracticeNav:true,
  screen:mode,
  hasParent:!!hasParent,
  subject:mode==="home"?"":String(state.subject||""),
  chapter:mode==="quiz"?String(state.chapterName||""):"",
  section:mode==="quiz"?Math.max(0,Number(state.currentSection)||0):0
 };
}
function opHasManagedParent(){
 try{return !!(history.state&&history.state[OP_HISTORY_KEY]===true&&history.state.hasParent)}catch(e){return false}
}
function opRunAfterQuizGuardRelease(action){
 var warning=window.EFP_QUIZ_PROGRESS_WARNING;
 if(!opHistoryRestoring&&state.screen==="quiz"&&warning&&typeof warning.releaseBackGuard==="function"){
  var release=function(){warning.releaseBackGuard(action)};
  if(typeof warning.isArmed==="function"&&warning.isArmed()&&typeof warning.confirmLeave==="function"){
   warning.confirmLeave(release);
   return;
  }
  release();
  return;
 }
 action();
}
function opBackToParent(fallback){
 opRunAfterQuizGuardRelease(function(){
  if(opHasManagedParent()){
   try{history.back();return}catch(e){}
  }
  fallback();
 });
}
function syncUrl(mode,push){
 try{
  var u=new URL(location.href),searchReturn=u.searchParams.get("efSearchReturn"),searchRestore=u.searchParams.get("efSearchRestore"),searchQuery=u.searchParams.get("efSearchQuery"),searchFrom=u.searchParams.get("from");u.search="";
  if(searchReturn)u.searchParams.set("efSearchReturn",searchReturn);
  if(searchRestore)u.searchParams.set("efSearchRestore",searchRestore);
  if(searchQuery)u.searchParams.set("efSearchQuery",searchQuery);
  if(searchQuery&&searchFrom)u.searchParams.set("from",searchFrom);
  if(mode!=="home"&&state.subject&&!(pyqBank&&mode==="chapters"))u.searchParams.set("subject",state.subject);
  if(mode==="quiz"&&state.chapterName){u.searchParams.set("chapter",state.chapterName);u.searchParams.set("section",String((state.currentSection||0)+1))}
  var previous=history.state,hasParent=push?true:!!(previous&&previous[OP_HISTORY_KEY]===true&&previous.hasParent);
  var entry=opHistoryEntry(mode,hasParent);
  if(previous&&previous.efpSearchReturnToken)entry.efpSearchReturnToken=previous.efpSearchReturnToken;
  if(previous&&previous.efpSearchSnapshot&&!push)entry.efpSearchSnapshot=previous.efpSearchSnapshot;
  // Section changes rewrite the current quiz URL. Preserve the shared
  // synthetic system-Back guard on that same entry; dropping it here makes
  // the next answered question push another guard and stacks duplicate Back
  // steps across sections. Reset intentionally releases the guard first, so
  // its replaceState stays guard-free.
  if(!push&&previous&&previous.efpQuizQuitGuard===true)entry.efpQuizQuitGuard=true;
  if(push)history.pushState(entry,"",u.pathname+u.search+u.hash);
  else history.replaceState(entry,"",u.pathname+u.search+u.hash);
 }catch(e){}
}
function restoreOriginalPracticeHistory(entry){
 if(!entry||entry[OP_HISTORY_KEY]!==true)return;
 opHistoryRestoring=true;
 try{
  clearTransientAttempt();
  if(entry.screen==="home"){
   if(typeof baseGoHome==="function")baseGoHome();
  }else if(entry.screen==="chapters"){
   if(typeof baseGoToChapters==="function")baseGoToChapters(entry.subject);
  }else if(entry.screen==="quiz"&&entry.subject&&entry.chapter){
   if(typeof baseGoToChapters==="function")baseGoToChapters(entry.subject);
   if(typeof baseGoToQuiz==="function")baseGoToQuiz(entry.chapter);
   restoreAppAttempt(true);
   if(Number.isInteger(Number(entry.section))&&Number(entry.section)>0&&typeof baseSwitchSection==="function")baseSwitchSection(Number(entry.section));
  }
  try{window.scrollTo(0,0)}catch(_){}
 }catch(e){}finally{opHistoryRestoring=false}
}
window.addEventListener("popstate",function(event){
 if(pyqBank){pyqNavigation++;setPyqLoadStatus("")}
 var entry=event.state;
 if(!entry||entry[OP_HISTORY_KEY]!==true)return;
 if(pyqBank&&entry.screen==="quiz"&&entry.subject===pyqBank.subject){
  withPyqChapter(entry.chapter,function(){restoreOriginalPracticeHistory(entry)});
 }else restoreOriginalPracticeHistory(entry);
});

function efpSeoCountQuestions(subject,chapter){
 var total=0,sections=MASTER&&MASTER[subject]&&MASTER[subject][chapter];
 (sections||[]).forEach(function(section){total+=(section&&section.questions&&section.questions.length)||0});
 return total;
}
function efpSeoPlainChapter(chapter){
 return enName(chapter).replace(/^\s*\d+(?:\.[ivx]+(?:\.[a-z])?)?\.?\s*/i,"").trim();
}
function efpSeoSetMeta(selector,attr,value){
 var node=document.head.querySelector(selector);
 if(!node){node=document.createElement("meta");if(selector.indexOf('property=')>=0)node.setAttribute("property",attr);else node.setAttribute("name",attr);document.head.appendChild(node)}
 node.setAttribute("content",value);
}
function efpApplySeoMeta(){
 try{
  var chapter=state.screen==="quiz"&&state.chapterName?state.chapterName:"";
  var subject=state.subject||CFG.label;
  var canonical=new URL(location.href);canonical.hash="";canonical.search="";
  var title,desc;
  if(chapter){
   canonical.searchParams.set("subject",subject);canonical.searchParams.set("chapter",chapter);
   var clean=efpSeoPlainChapter(chapter),count=efpSeoCountQuestions(subject,chapter);
   title=clean+" MCQ Practice | ExamFusion Prep";
   desc="Practice "+clean+(count?" with "+count+" questions":"")+" in ExamFusion Prep Original Practice. Bilingual competitive-exam questions with answers and explanations.";
  }else if(state.screen==="chapters"&&state.subject){
   if(!pyqBank)canonical.searchParams.set("subject",state.subject);
   title=state.subject+" Practice Questions | ExamFusion Prep";
   desc="Practice "+state.subject+" chapter-wise questions in ExamFusion Prep Original Practice with bilingual explanations, bookmarks and progress tracking.";
  }else{
   title=CFG.label+" Original Practice | ExamFusion Prep";
   desc=CFG.slug==="computer"
    ? "Practice bilingual Computer MCQs and previous-year questions with exam details, explanations and progress tracking."
    : "Practice chapter-wise "+CFG.label+" questions in ExamFusion Prep Original Practice for SSC, Railway, UPSC and BPSC.";
  }
  document.title=title;
  efpSeoSetMeta('meta[name="description"]',"description",desc);
  efpSeoSetMeta('meta[name="robots"]',"robots","index,follow");
  efpSeoSetMeta('meta[property="og:title"]',"og:title",title);
  efpSeoSetMeta('meta[property="og:description"]',"og:description",desc);
  efpSeoSetMeta('meta[property="og:url"]',"og:url",canonical.href);
  var link=document.head.querySelector('link[rel="canonical"]');if(!link){link=document.createElement("link");link.rel="canonical";document.head.appendChild(link)}link.href=canonical.href;
 }catch(e){}
}

function addTopbar(){var app=document.getElementById("app");if(!app||app.querySelector(".efp-op-topbar"))return;var bar=document.createElement("div");bar.className="efp-op-topbar";bar.innerHTML=(CFG.slug==="computer-pyqs"&&(!pyqBank||state.screen==="quiz")?'<a href="./Computer_Complete_Practice.html">Computer</a>':'')+'<a href="./index.html">Original Practice Home</a><a href="../index.html">ExamFusion Home</a><button type="button" id="efpOpDark" hidden aria-hidden="true" tabindex="-1">Dark Mode: <span>OFF</span></button>';app.insertBefore(bar,app.firstChild);var btn=bar.querySelector("#efpOpDark");function sync(){var on=false;try{on=localStorage.getItem("efp_black_mode")==="on"}catch(e){}btn.querySelector("span").textContent=on?"ON":"OFF"}sync();document.addEventListener("efp-black-mode-changed",sync)}
var opFullSearchClient=null;
function getOpFullSearchClient(){
 if(opFullSearchClient)return opFullSearchClient;
 if(typeof efCreateSearchWorker!=="function")return null;
 var specialIndex=CFG.slug==="computer-pyqs"?{file:"../search-snippets-computer-pyqs.js?v=20261113computerpyqs2",global:"EF_COMPUTER_PYQS_SNIPPET_INDEX"}:CFG.slug==="computer"?{file:"../search-snippets-computer-original-practice.js?v=20261113opbanks1",global:"EF_COMPUTER_ORIGINAL_PRACTICE_SNIPPET_INDEX"}:CFG.slug==="economics"?{file:"../search-snippets-economics-original-practice.js?v=20261113opbanks1",global:"EF_ECONOMICS_ORIGINAL_PRACTICE_SNIPPET_INDEX"}:CFG.slug==="ecology"?{file:"../search-snippets-ecology-original-practice.js?v=20261113opbanks1",global:"EF_ECOLOGY_ORIGINAL_PRACTICE_SNIPPET_INDEX"}:CFG.slug==="staticgk"?{file:"../search-snippets-static-gk-original-practice.js?v=20261113opbanks1",global:"EF_STATIC_GK_ORIGINAL_PRACTICE_SNIPPET_INDEX"}:CFG.slug==="polity"?{file:"../search-snippets-polity-original-practice.js?v=20261114politylanguage1",global:"EF_POLITY_ORIGINAL_PRACTICE_SNIPPET_INDEX"}:{file:"../search-snippets-original-practice.js?v=20261113opbanks1",global:"EF_ORIGINAL_PRACTICE_SNIPPET_INDEX"};
 opFullSearchClient=efCreateSearchWorker({
  workerUrl:new URL("../search-worker.js?v=20261114politylanguage1",document.baseURI).href,
  logicUrl:new URL("../search-logic.js?v=20261114politylanguage1",document.baseURI).href,
  indexUrl:new URL(specialIndex.file,document.baseURI).href,
  mode:"snippet",
  globalName:specialIndex.global,
  sectionPrefix:"./Original%20Practice/",
  limit:30
 });
 return opFullSearchClient;
}
function decodeOpSearchHit(hit){var raw=String(hit&&hit.x||""),qi=-1;if(raw){var c=raw.charCodeAt(0);if(c>=0xE000&&c<=0xF8FF){qi=c-0xE000;raw=raw.slice(1).replace(/^\s+/,"")}else if(c===1){var cut=raw.indexOf("\u0002");if(cut>0)raw=raw.slice(cut+1)}}var rel=String(hit&&hit.f||"").replace(/^\.\//,"");var url=new URL("../"+rel,location.href).href;if(qi>=0&&!new URL(url).searchParams.has("q"))url+=(url.indexOf("?")<0?"?":"&")+"q="+(qi+1);return{url:url,text:raw,qi:qi}}
function opSearchSnippet(text,q){text=String(text||"");var terms=norm(q).split(" ").filter(Boolean),low=text.toLowerCase(),pos=-1;for(var i=0;i<terms.length;i++){var p=low.indexOf(terms[i]);if(p>=0&&(pos<0||p<pos))pos=p}var start=pos<0?0:Math.max(0,pos-55),end=Math.min(text.length,start+210);return(start>0?"…":"")+text.slice(start,end)+(end<text.length?"…":"")}
function searchPanel(subjectOnly){
 var box=document.createElement("div");box.className="efp-op-search";box.innerHTML='<div class="efp-op-search-row"><span aria-hidden="true">🔎</span><input type="search" autocomplete="off" placeholder="Search chapter or question / अध्याय या प्रश्न खोजें…" aria-label="Search Original Practice chapters and questions"></div><div class="efp-op-search-results" aria-live="polite"></div>';
 var input=box.querySelector("input"),results=box.querySelector(".efp-op-search-results"),records=allChapters(subjectOnly),seq=0,timer=null;
 results.addEventListener("click",function(event){var b=event.target.closest("button[data-search-chapter]");if(!b||b.__efpSearchLive)return;var open=function(){state.subject=b.dataset.searchSubject;goToQuiz(b.dataset.searchChapter)};if(window.EFP_SEARCH_RETURN)window.EFP_SEARCH_RETURN.openInPage(open);else open()});
 input.addEventListener("input",function(){
  var rawQ=input.value.trim(),q=norm(rawQ),my=++seq;clearTimeout(timer);results.innerHTML="";if(q.length<2)return;
  var terms=q.split(" "),hits=records.filter(function(r){var hay=norm(r.subject+" "+r.en+" "+r.hi);return terms.every(function(t){return hay.indexOf(t)>=0})}).slice(0,12);
  if(hits.length){var h=document.createElement("div");h.className="efp-op-search-heading";h.textContent="Chapters / अध्याय";results.appendChild(h)}
  hits.forEach(function(r){var b=document.createElement("button");b.type="button";b.className="efp-op-search-result";b.dataset.searchSubject=r.subject;b.dataset.searchChapter=r.chapter;b.__efpSearchLive=true;b.innerHTML="<strong>"+escapeHtml(r.en)+(r.hi?" / "+escapeHtml(r.hi):"")+"</strong><small>"+escapeHtml(r.subject)+"</small>";b.addEventListener("click",function(){var open=function(){state.subject=r.subject;goToQuiz(r.chapter)};if(window.EFP_SEARCH_RETURN)window.EFP_SEARCH_RETURN.openInPage(open);else open()});results.appendChild(b)});
  var loading=document.createElement("div");loading.className="efp-op-search-loading";loading.textContent="Searching questions… / प्रश्न खोजे जा रहे हैं…";results.appendChild(loading);
  timer=setTimeout(function(){var client=getOpFullSearchClient();if(!client){loading.textContent="Loading full-text search… / पूर्ण खोज लोड हो रही है…";return}client.search(rawQ).then(function(full){if(my!==seq||input.value.trim()!==rawQ)return;loading.remove();full=Array.isArray(full)?full:[];full=full.filter(function(hit){return String(hit.b||"").indexOf(CFG.slug==="computer-pyqs"?"Original Practice / Computer / PYQs /":"Original Practice / "+CFG.label+" /")===0});var seen={},rows=[];full.forEach(function(hit){var d=decodeOpSearchHit(hit);if(!d.url||seen[d.url])return;seen[d.url]=1;rows.push({hit:hit,d:d})});rows=rows.slice(0,12);if(rows.length){var h=document.createElement("div");h.className="efp-op-search-heading";h.textContent="Question Matches / प्रश्न मिलान";results.appendChild(h)}rows.forEach(function(row){var a=document.createElement("a");a.className="efp-op-search-result efp-op-search-question";a.href=row.d.url;a.innerHTML="<strong>"+escapeHtml(row.hit.t||"Question match")+"</strong><small>"+escapeHtml(row.hit.b||"Original Practice")+"</small><span>"+escapeHtml(opSearchSnippet(row.d.text,rawQ))+"</span>";results.appendChild(a)});if(!hits.length&&!rows.length){results.innerHTML='<div class="efp-op-search-none">No matching chapter or question / कोई मिलान नहीं मिला</div>'}}).catch(function(){if(my===seq){loading.remove();if(!hits.length)results.innerHTML='<div class="efp-op-search-none">Question search could not load. Please retry.</div>';opFullSearchClient=null}})},120)
 });
 return box
}
function escapeHtml(v){return String(v).replace(/[&<>\"]/g,function(c){return({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]})}
function addProgress(subject,host){if(!host)return;var total=Object.keys(MASTER[subject]||{}).length,done=countVisited(subject),pct=total?Math.round(done*100/total):0;var wrap=document.createElement("div");wrap.className="efp-op-progress";wrap.innerHTML='<div class="efp-op-progress-head"><span>Chapter progress / अध्याय प्रगति: '+done+' / '+total+'</span><button class="efp-op-progress-reset" type="button">Reset</button></div><div class="efp-op-progress-track"><div class="efp-op-progress-fill" style="width:'+pct+'%"></div></div>';wrap.querySelector("button").addEventListener("click",function(){if(confirm("Reset opened-chapter progress for "+CFG.label+"?")){localStorage.removeItem(PROGRESS_KEY);render()}});host.appendChild(wrap)}
function enhanceHome(){var root=document.querySelector("#app .max-w-5xl");if(!root)return;var header=root.querySelector(".text-center.mb-10");if(header)header.insertAdjacentElement("afterend",searchPanel(null));var cards=root.querySelectorAll('div[onclick^="goToChapters"]');var subjects=Object.keys(MASTER);cards.forEach(function(card,i){var s=subjects[i];if(!s)return;card.setAttribute("role","button");card.setAttribute("tabindex","0");card.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();goToChapters(s)}});var p=document.createElement("span");p.className="efp-op-card-progress";p.textContent=countVisited(s)+" / "+Object.keys(MASTER[s]).length+" chapters opened";var target=card.querySelector(".p-5")||card;p && target.appendChild(p)});if(CFG.slug==="computer-pyqs")return;var note=document.createElement("div");note.className="efp-op-original-note";note.textContent="यह अभ्यास सामग्री ExamFusion Prep द्वारा प्रतियोगी परीक्षाओं की तैयारी के लिए स्वतंत्र रूप से तैयार की गई है।";root.appendChild(note)}
function enhanceChapters(){var root=document.querySelector("#app .max-w-4xl");if(!root||!state.subject)return;var header=root.querySelector(".mb-6");if(header){var holder=document.createElement("div");header.insertAdjacentElement("afterend",holder);addProgress(state.subject,holder);holder.insertAdjacentElement("afterend",searchPanel(state.subject))}var cards=root.querySelectorAll('[onclick^="goToQuiz"]'),names=Object.keys(MASTER[state.subject]||{});cards.forEach(function(card,i){var c=names[i];if(!c)return;if(card.tagName!=="BUTTON"){card.setAttribute("role","button");card.setAttribute("tabindex","0");card.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();goToQuiz(c)}})}if(isVisited(state.subject,c))card.classList.add("efp-op-visited")})}
function toggleBookmark(qi,button){var b=getBookmarks(),k=qKey(qi);if(b[k])delete b[k];else b[k]=true;saveBookmarks(b);track("original_practice_bookmark",{subject:state.subject,chapter:state.chapterName,bookmarked:!!b[k]});applyBookmarkFilter();updateBookmarkBar()}
function updateBookmarkBar(){var bar=document.querySelector(".efp-op-bookmarkbar");if(!bar)return;var meta=bar.querySelector(".efp-op-bookmark-meta");if(meta)meta.textContent="⭐ "+pageBookmarkCount()+" saved on this subject page";var btn=bar.querySelector(".efp-op-bookmark-filter");if(btn){btn.classList.toggle("active",bookmarkOnly);btn.textContent=bookmarkOnly?"Show all questions":"Bookmarked only"}}
function applyBookmarkFilter(){var b=getBookmarks(),cards=document.querySelectorAll("#questions-container > [id^='q-']"),shown=0;cards.forEach(function(card){var qi=Number((card.id||"").replace("q-","")),yes=!!b[qKey(qi)];var star=card.querySelector(".efp-op-star");if(star){star.textContent=yes?"★":"☆";star.classList.toggle("is-bookmarked",yes);star.setAttribute("aria-label",yes?"Remove bookmark":"Bookmark this question")}var hide=bookmarkOnly&&!yes;card.classList.toggle("efp-op-bookmark-hidden",hide);if(!hide)shown++});var empty=document.querySelector(".efp-op-empty");if(empty)empty.classList.toggle("show",bookmarkOnly&&shown===0)}
function resetCurrentQuiz(){
 if(!state.subject||!state.chapterName)return;
 if(!confirm("Reset progress for this chapter? Your bookmarks will stay saved."))return;
 clearCurrentSavedAttempt();clearTransientAttempt();state.currentSection=0;bookmarkOnly=false;
 var finishReset=function(){
  clearTransientAttempt();state.currentSection=0;bookmarkOnly=false;
  syncUrl("quiz",false);render();window.scrollTo({top:0,behavior:"smooth"});
 };
 var warning=window.EFP_QUIZ_PROGRESS_WARNING;
 if(warning&&typeof warning.releaseBackGuard==="function"){warning.releaseBackGuard(finishReset);return}
 if(warning&&typeof warning.disarm==="function")warning.disarm();
 finishReset();
}

var EFP_STANDALONE_FIRST_PROMPTS={
 economics:{
  "01. Demand, Supply and Market - मांग, आपूर्ति एवं बाज़ार":{en:"What topics form the core of demand, supply and market analysis in microeconomics?",hi:"व्यष्टि अर्थशास्त्र में मांग, आपूर्ति और बाजार विश्लेषण के मुख्य विषय कौन-से हैं?"}
 },
 geography:{
  "1. India Location Borders & Standard Time":{en:"Which map-based facts are essential for understanding India's location, borders and standard time?",hi:"भारत की अवस्थिति, सीमाओं और मानक समय को समझने के लिए कौन-से मानचित्र-आधारित तथ्य आवश्यक हैं?"},
  "2. Geological Structure of India":{en:"Which concepts are central to understanding the geological structure of India?",hi:"भारत की भूगर्भिक संरचना को समझने के लिए कौन-सी अवधारणाएँ प्रमुख हैं?"},
  "3. Physical Divisions of India":{en:"Which six major physical divisions form India's physiographic framework?",hi:"भारत के भौतिक स्वरूप के छह प्रमुख विभाग कौन-से हैं?"},
  "4. Rivers of India":{en:"Which major drainage systems and river patterns are essential to Indian geography?",hi:"भारतीय भूगोल में कौन-सी प्रमुख जल-निकासी प्रणालियाँ और नदी-पैटर्न महत्वपूर्ण हैं?"},
  "5. Lakes & Waterfalls of India":{en:"Which topics are central to the study of India's lakes and waterfalls?",hi:"भारत की झीलों और जलप्रपातों के अध्ययन के प्रमुख विषय कौन-से हैं?"},
  "10. Agriculture & Animal Husbandry":{en:"Which combination best describes the common exam pattern for Indian agriculture?",hi:"भारतीय कृषि से जुड़े प्रश्नों का सामान्य परीक्षा-पैटर्न किस संयोजन पर आधारित है?"},
  "11. Mineral Resources":{en:"Which areas are most important for exam preparation on India's mineral resources?",hi:"भारत के खनिज संसाधनों से जुड़े परीक्षा प्रश्नों के लिए कौन-से क्षेत्र सबसे महत्वपूर्ण हैं?"},
  "12. Energy Resources":{en:"Which areas are most important for exam preparation on India's energy resources?",hi:"भारत के ऊर्जा संसाधनों से जुड़े परीक्षा प्रश्नों के लिए कौन-से क्षेत्र सबसे महत्वपूर्ण हैं?"},
  "13. Industries":{en:"What patterns do exam questions on Indian industries mostly follow?",hi:"भारतीय उद्योगों से जुड़े परीक्षा प्रश्न अधिकतर किन पैटर्न का पालन करते हैं?"},
  "14. Transport & Communication":{en:"What do exam questions on India's transport and communication mostly revolve around?",hi:"भारत के परिवहन और संचार से जुड़े परीक्षा प्रश्न अधिकतर किन तथ्यों के इर्द-गिर्द घूमते हैं?"},
  "15. Population & Urbanization":{en:"Which facts are most important for exam questions on India's population and urbanization?",hi:"भारत की जनसंख्या और शहरीकरण से जुड़े परीक्षा प्रश्नों में किस प्रकार के तथ्य सबसे महत्वपूर्ण हैं?"},
  "16. Races & Tribes of India":{en:"Which two main areas are essential for studying races and tribes of India?",hi:"भारत की नस्लों और जनजातियों के अध्ययन के लिए कौन-से दो मुख्य क्षेत्र आवश्यक हैं?"},
  "17. States & Union Territories of India":{en:"What are the key exam-relevant facts about India's states and Union Territories?",hi:"भारत के राज्यों और केंद्र शासित प्रदेशों से जुड़े प्रमुख परीक्षा-उपयोगी तथ्य कौन-से हैं?"},
  "1. Geography: An Introduction":{en:"Which foundational topics are central to an introduction to geography?",hi:"भूगोल के परिचय में कौन-से आधारभूत विषय प्रमुख हैं?"},
  "2. Universe":{en:"Which topics are central to the study of the universe in geography?",hi:"भूगोल में ब्रह्मांड के अध्ययन के प्रमुख विषय कौन-से हैं?"},
  "14. Rivers, Lakes & Waterfalls":{en:"Which topics are most important for studying the world's rivers, lakes and waterfalls?",hi:"विश्व की नदियों, झीलों और जलप्रपातों के अध्ययन के सबसे महत्वपूर्ण विषय कौन-से हैं?"},
  "22. Soils & Natural Vegetation":{en:"Which sequence best summarizes the key topics in soils and natural vegetation?",hi:"मिट्टी और प्राकृतिक वनस्पति के प्रमुख विषयों को कौन-सा क्रम सबसे अच्छी तरह संक्षेपित करता है?"},
  "23. Agriculture & Animal Husbandry":{en:"Which areas form the core of world agriculture and animal husbandry?",hi:"विश्व कृषि और पशुपालन के मुख्य अध्ययन-क्षेत्र कौन-से हैं?"},
  "24. Minerals & Energy Resources":{en:"Which areas form the core of world minerals and energy resources?",hi:"विश्व के खनिज और ऊर्जा संसाधनों के मुख्य अध्ययन-क्षेत्र कौन-से हैं?"},
  "25. Major Industries of the World":{en:"Which areas form the core of the world's major industries?",hi:"विश्व के प्रमुख उद्योगों के मुख्य अध्ययन-क्षेत्र कौन-से हैं?"},
  "26. Transport":{en:"Which modes and systems form the core of world transport?",hi:"विश्व परिवहन के मुख्य साधन और प्रणालियाँ कौन-सी हैं?"},
  "27. Population & Urbanization":{en:"Which areas form the core of world population and urbanization?",hi:"विश्व जनसंख्या और शहरीकरण के मुख्य अध्ययन-क्षेत्र कौन-से हैं?"},
  "28. Human Races, Tribes & Languages":{en:"Which areas are covered under human races, tribes and languages in world geography?",hi:"विश्व भूगोल में मानव नस्लों, जनजातियों और भाषाओं के अंतर्गत कौन-से प्रमुख क्षेत्र आते हैं?"}
 }
};
function applyStandaloneFirstQuestionPrompt(){
 if(state.screen!=="quiz"||state.currentSection!==0)return;
 var bySubject=EFP_STANDALONE_FIRST_PROMPTS[CFG.slug],prompt=bySubject&&bySubject[state.chapterName];
 if(!prompt||(bankMigration&&bankMigration.affects(CFG.slug)))return;
 var card=document.getElementById("q-0");if(!card)return;
 var paras=card.querySelectorAll(":scope > p");
 if(paras[0])paras[0].textContent="1. "+prompt.en;
 if(paras[1])paras[1].textContent=prompt.hi;
}

function enhanceQuiz(){var cont=document.getElementById("questions-container");if(!cont)return;applyStandaloneFirstQuestionPrompt();var bar=document.createElement("div");bar.className="efp-op-bookmarkbar";bar.innerHTML='<span class="efp-op-bookmark-meta"></span><span class="efp-op-bookmark-actions"><button class="efp-op-bookmark-filter" type="button"></button><button class="efp-op-reset-attempt" type="button">↻ Reset Quiz</button></span>';bar.querySelector(".efp-op-bookmark-filter").addEventListener("click",function(){bookmarkOnly=!bookmarkOnly;applyBookmarkFilter();updateBookmarkBar()});bar.querySelector(".efp-op-reset-attempt").addEventListener("click",resetCurrentQuiz);cont.parentNode.insertBefore(bar,cont);var cards=cont.querySelectorAll(":scope > [id^='q-']");cards.forEach(function(card){card.classList.add("efp-op-qcard");var qi=Number((card.id||"").replace("q-",""));var star=document.createElement("button");star.type="button";star.className="efp-op-star";star.addEventListener("click",function(e){e.stopPropagation();toggleBookmark(qi,star)});card.appendChild(star)});var empty=document.createElement("div");empty.className="efp-op-empty";empty.textContent="No bookmarked questions in this section / इस सेक्शन में कोई बुकमार्क प्रश्न नहीं है।";cont.insertAdjacentElement("afterend",empty);restoreAnsweredSection();applyBookmarkFilter();updateBookmarkBar()}
function enhance(){addTopbar();if(state.screen==="home")enhanceHome();else if(state.screen==="chapters")enhanceChapters();else if(state.screen==="quiz")enhanceQuiz()}
var baseSelectOption=selectOption;
selectOption=function(qi,displayIdx){
 var k=answerStateKey(state.currentSection,qi);
 if(state.answerMap&&state.answerMap[k])return;
 var order=state.shuffleMap[k];
 if(!order||displayIdx<0||displayIdx>=order.length)return;
 var selectedOrigIdx=order[displayIdx],q=state.quizData[state.currentSection].questions[qi];
 if(Array.isArray(q.correct)&&!q.correct.length)return;
 baseSelectOption(qi,displayIdx);
 if(!state.answerMap)state.answerMap={};
 state.answerMap[k]={selectedOrigIdx:selectedOrigIdx};
 saveAppAttempt();
 track("original_practice_answer",{practice:CFG.label,subject:state.subject,chapter:state.chapterName,section:state.currentSection+1,question:qi+1,correct:isCorrectOption(q,selectedOrigIdx)});
};
var baseRender=render;render=function(){baseRender();improveHomeExamHeading();enhance();efpApplySeoMeta();if(state.screen==="quiz"&&pendingDeepQuestion!==null){var qi=pendingDeepQuestion;pendingDeepQuestion=null;clearTimeout(deepFocusTimer);deepFocusTimer=setTimeout(function(){var card=document.getElementById("q-"+qi);if(!card)return;if(window.EFP_SEARCH_CONTEXT&&window.EFP_SEARCH_CONTEXT.isDismissed(card))return;card.classList.add("efp-op-deep-focus");if(!(window.EFP_SEARCH_CONTEXT&&window.EFP_SEARCH_CONTEXT.focusTarget&&window.EFP_SEARCH_CONTEXT.focusTarget(card))){try{card.scrollIntoView({behavior:"smooth",block:"center"})}catch(e){card.scrollIntoView()}}setTimeout(function(){card.classList.remove("efp-op-deep-focus")},2200)},80)}};
var baseSwitchSection=switchSection;switchSection=function(i){pendingDeepQuestion=null;baseSwitchSection(i);syncUrl("quiz",false);saveAppAttempt()};
var basePrevSection=prevSection;prevSection=function(){pendingDeepQuestion=null;basePrevSection();if(state.screen==="quiz"){syncUrl("quiz",false);saveAppAttempt()}};
var baseNextSection=nextSection;nextSection=function(){pendingDeepQuestion=null;baseNextSection();if(state.screen==="quiz"){syncUrl("quiz",false);saveAppAttempt()}};
var baseGoHome=goHome;goHome=function(){
 if(!opHistoryRestoring&&state.screen==="chapters"&&opHasManagedParent()){clearTransientAttempt();history.back();return}
 clearTransientAttempt();baseGoHome();syncUrl("home",false)
};
var baseGoToChapters=goToChapters;goToChapters=function(subject){
 if(!opHistoryRestoring&&state.screen==="quiz"){
  var targetSubject=subject||state.subject;
  opBackToParent(function(){clearTransientAttempt();baseGoToChapters(targetSubject);syncUrl("chapters",false)});
  return;
 }
 var from=state.screen;clearTransientAttempt();baseGoToChapters(subject);syncUrl("chapters",!opHistoryRestoring&&from==="home");track("original_practice_subject_open",{practice:CFG.label,subject:subject})
};
var baseGoToQuiz=goToQuiz;
function openPracticeQuiz(chapterName){
 if(pyqBank&&state.screen==="chapters"&&!(history.state&&history.state[OP_HISTORY_KEY]))syncUrl("chapters",false);
 var from=state.screen;clearTransientAttempt();markVisited(state.subject,chapterName);baseGoToQuiz(chapterName);restoreAppAttempt(false);render();syncUrl("quiz",!opHistoryRestoring&&from!=="quiz");track("original_practice_chapter_open",{practice:CFG.label,subject:state.subject,chapter:chapterName})
}
goToQuiz=function(chapterName){
 if(pyqBank)return withPyqChapter(chapterName,function(){openPracticeQuiz(chapterName)});
 else openPracticeQuiz(chapterName);
};
function applyDeepLink(){try{var p=new URLSearchParams(location.search),s=p.get("subject"),c=p.get("chapter"),sec=Number(p.get("section")||1),q=Number(p.get("q")||0);if(s&&MASTER[s]){state.subject=s;if(c&&MASTER[s][c]){markVisited(s,c);state.screen="quiz";state.chapterName=c;state.quizData=MASTER[s][c];if(!Number.isFinite(sec)||sec<1)sec=1;state.currentSection=Math.min(state.quizData.length-1,Math.max(0,Math.floor(sec)-1));state.score={correct:0,wrong:0,attempted:0};state.shuffleMap={};state.answerMap={};if(Number.isFinite(q)&&q>=1&&state.quizData[state.currentSection]&&q<=state.quizData[state.currentSection].questions.length)pendingDeepQuestion=Math.floor(q)-1}else{state.screen="chapters";state.chapterName=null;state.quizData=null}}}catch(e){}}
// Page search includes chapters/sections that are rendered only when opened.
window.EFP_HTML_SEARCH_PAGE={
 ready:pyqBank?pyqReadyForSearch:undefined,
 viewKey:function(){return state.screen+"|"+state.subject+"|"+state.chapterName+"|"+state.currentSection+"|"+bookmarkOnly},
 currentKey:function(el){return state.subject+"|"+state.chapterName+"|"+state.currentSection+"|"+(el&&el.id||searchEntryQuestion&&"q-"+(searchEntryQuestion-1)||"")},
 results:function(query,matches){
  if(state.screen!=="quiz")return [];
  var out=[];Object.keys(MASTER).forEach(function(subject){Object.keys(MASTER[subject]).forEach(function(chapter){(MASTER[subject][chapter]||[]).forEach(function(section,si){section.questions.forEach(function(q,qi){
   if(!matches(query,[q.q,q.o,q.a,q.exp,q.exam]))return;
   out.push({key:subject+"|"+chapter+"|"+si+"|q-"+qi,id:"q-"+qi,subject:subject,chapter:chapter,section:si,qi:qi,label:chapterDisplayName(chapter)+" · Section "+(si+1)+" · Question "+(qi+1)});
  })})})});return out;
 },
 element:function(record){return state.screen==="quiz"&&state.subject===record.subject&&state.chapterName===record.chapter&&state.currentSection===record.section?document.getElementById(record.id):null},
 open:function(record){
  pendingDeepQuestion=null;clearTimeout(deepFocusTimer);searchEntryQuestion=record.qi+1;bookmarkOnly=false;
  if(state.subject!==record.subject||state.chapterName!==record.chapter){
   saveAppAttempt();state.subject=record.subject;state.chapterName=record.chapter;state.quizData=MASTER[record.subject][record.chapter];
   state.screen="quiz";state.answerMap={};state.shuffleMap={};state.score={correct:0,wrong:0,attempted:0};restoreAppAttempt(true);markVisited(record.subject,record.chapter);
  }
  state.currentSection=record.section;syncUrl("quiz",false);render();saveAppAttempt();
 }
};
function migrateComputerProgress(){
 if(CFG.slug!=="computer")return;
 try{
  var migrationKey="efp_computer_shared_progress_migrated_v1";
  if(localStorage.getItem(migrationKey))return;
  var bookmarks=getBookmarks(),visited=getVisited(),changed=false;
  var previousBookmarks=safeParse(localStorage.getItem("efp_computer_complete_bookmarks_v1"),{});
  var lastChapter=localStorage.getItem("efp_computer_complete_last_chapter_v1");
  Object.entries(MASTER.Computer).forEach(function(entry){
   var chapter=entry[0],sections=entry[1],code=String(parseInt(chapter,10)).padStart(2,"0");
   var previous=safeParse(localStorage.getItem("efp_computer_ch"+code+"_quiz_progress_v1"),null);
   var attemptKey=ATTEMPT_PREFIX+"computer:Computer:"+enc(chapter);
   if(previous&&previous.version===1&&!localStorage.getItem(attemptKey)){
    localStorage.setItem(attemptKey,JSON.stringify({
     path:location.pathname,subject:"Computer",chapter:chapter,signature:attemptSignature(sections),
     answers:previous.answers,orders:previous.orders,section:previous.section,ts:Date.now()
    }));
   }
   if(previous||lastChapter===JSON.stringify(chapter))visited.push(token("Computer",chapter));
   sections.forEach(function(section,si){
    section.questions.forEach(function(q,qi){
     if(!previousBookmarks[code+":"+q.num])return;
     bookmarks[pagePrefix()+"Computer|"+enc(chapter)+"|"+si+"|"+qi]=true;
     changed=true;
    });
   });
  });
  if(visited.length)localStorage.setItem(PROGRESS_KEY,JSON.stringify(unique(visited)));
  if(changed)localStorage.setItem(BOOKMARK_KEY,JSON.stringify(bookmarks));
  localStorage.setItem(migrationKey,"1");
 }catch(e){}
}
migrateComputerProgress();
if(bankMigration)bankMigration.bookmarks();
function finishPracticeStartup(){
 applyDeepLink();restoreAppAttempt(true);syncUrl(state.screen||"home",false);render();
}
var pyqEntry=pyqBank&&new URLSearchParams(location.search);
if(pyqEntry&&pyqEntry.get("subject")===pyqBank.subject&&Object.prototype.hasOwnProperty.call(MASTER[pyqBank.subject],pyqEntry.get("chapter"))){
 render();
 withPyqChapter(pyqEntry.get("chapter"),finishPracticeStartup);
}else finishPracticeStartup();
})();
