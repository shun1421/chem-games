/* 本の問題集テスト型の共通本体(booktest.css とセット)。
   使うページ: basic-chem-test.html(No.100 化学基礎500選)・iochem-test.html(No.101 無機化学600選)。
   ページは設定 BOOKTEST を書いてから common.js → booktest.js の順に読む:
     var BOOKTEST={
       game:'basic-chem-test',      // localStorage のキー chemgames:<game>:rec / miss / self / opt / seen
       data:'data/basic-chem-500',  // 目録 <data>.json と章ごとの <data>-ch<章>.json
       title:'化学基礎500選テスト', chip:'化学基礎', book:'化学基礎500選',
       advFrom:11, adv:{8:10,15:12}  // 基本/発展の境目: 各項目で何問目から発展か(既定 advFrom、項目ごとの例外 adv)
     };
   章・項目の名前は目録 JSON の toc(書式は data/basic-chem-500.README.md)。
   採点の関数は node からも読める(module.exports。データの検算用) */
(function(){

// ================= 採点 =================
const J=(function(){
  const SUPS={'⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9','⁺':'+','⁻':'-'};
  function pre(s){ // 上つき文字は ^ をつけて普通の文字に(10²³ → 10^23、Cu²⁺ → Cu^2+)
    return String(s||'').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+/g,m=>'^'+[...m].map(c=>SUPS[c]).join('')).normalize('NFKC');
  }
  function normText(s){
    s=pre(s).toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
    return s.replace(/[\s　。、，．,.・･「」『』"'`()\[\]{}（）［］【】〔〕<>＜＞]/g,'').replace(/です$/,'');
  }
  function normFormula(s){
    s=pre(s).replace(/[−‐‑–—ー－﹣]/g,'-').replace(/[\s^_{}]/g,'').replace(/[*・･•.]/g,'·');
    s=s.replace(/([+\-])(\d+)$/,'$2$1');            // Cu+2 → Cu2+
    s=s.replace(/([A-Za-z)\]])1([+\-])$/,'$1$2');   // Na1+ → Na+
    return s;
  }
  function parseNum(s,unit){
    s=pre(s).replace(/[\s,]/g,'').replace(/[−‐‑–—ー－]/g,'-');
    if(unit){const u=normFormula(unit);if(u&&s.endsWith(u))s=s.slice(0,-u.length);}
    // 単位らしい末尾(g/mol、mol/L、%、個 など、最後の数字よりうしろの数字以外)は取りのぞく
    s=s.replace(/^(.*\d)\)?[^\d]+$/,(m,a)=>a+(m.slice(a.length).charAt(0)===')'?')':''));
    s=s.replace(/[×xX*]/g,'x');
    let m;
    if((m=s.match(/^([-+]?\d*\.?\d+)$/)))return +m[1];
    if((m=s.match(/^([-+]?\d*\.?\d+)x10\^?\(?([-+]?\d+)\)?$/)))return +m[1]*Math.pow(10,+m[2]);
    if((m=s.match(/^([-+]?\d*\.?\d+)e([-+]?\d+)$/i)))return +m[1]*Math.pow(10,+m[2]);
    if((m=s.match(/^10\^?\(?([-+]?\d+)\)?$/)))return Math.pow(10,+m[1]);
    return NaN;
  }
  function numOk(p,x){
    if(!isFinite(x))return false;
    if(p.range)return x>=p.range[0]-1e-12&&x<=p.range[1]+1e-12;
    const tol=p.tol==null?0.02:p.tol;
    return Math.abs(x-p.num)<=Math.abs(p.num)*tol+1e-12;
  }
  // ok の要素は文字列か「同じものの言いかえ」の配列(グループ)。どちらも1つの正解候補として数える
  const okFlat=p=>(p.ok||[]).reduce((a,g)=>a.concat(Array.isArray(g)?g:[g]),[]);
  function okOne(p,a,v){
    if(p.k==='formula'){const x=normFormula(v);return !!x&&normFormula(a)===x;}
    const x=normText(v);return !!x&&normText(a)===x;
  }
  function partOk(p,v){ // v は入力(文字列)
    if(p.k==='num'){
      // sign:true(酸化数) … 正の値は + をつけたときだけ正解(+6 は正解、6 は不正解)
      if(p.sign&&p.num>0&&typeof v==='string'&&!/^\+/.test(pre(v).replace(/\s/g,'')))return false;
      return numOk(p,typeof v==='number'?v:parseNum(v,p.unit));
    }
    return okFlat(p).some(a=>okOne(p,a,v));
  }
  // 入力 v が合う正解候補(グループ)のキー。重複の判定に使う
  function groupKeys(p,v,k){
    if(p.k==='num')return partOk(p,v)?['#'+k]:[];
    const out=[];
    (p.ok||[]).forEach(g=>{
      const G=Array.isArray(g)?g:[g];
      if(G.some(a=>okOne(p,a,v)))out.push(G.map(a=>p.k==='formula'?normFormula(a):normText(a)).sort().join('|'));
    });
    return out;
  }
  // 順不同: 各欄を、別々の欄(part)の別々の正解候補(グループ)に1対1で割り当てられるか
  function matchAny(parts,vals){
    const cand=vals.map(x=>x.raw===''?[]:[].concat(...parts.map((p,k)=>groupKeys(p,x.v,k).map(g=>({k:k,g:g})))));
    const res=vals.map(()=>false);
    let best=null;
    (function dfs(i,usedK,usedG,cur){
      if(best&&best.n===vals.length)return;
      if(i===vals.length){const n=cur.filter(Boolean).length;if(!best||n>best.n)best={n:n,r:cur.slice()};return;}
      for(const c of cand[i]){
        if(usedK.has(c.k)||usedG.has(c.g))continue;
        usedK.add(c.k);usedG.add(c.g);cur.push(true);
        dfs(i+1,usedK,usedG,cur);
        cur.pop();usedK.delete(c.k);usedG.delete(c.g);
      }
      cur.push(false);dfs(i+1,usedK,usedG,cur);cur.pop();
    })(0,new Set(),new Set(),[]);
    return best?best.r:res;
  }
  function caseSlip(p,v){ // 化学式で大文字・小文字だけちがう
    if(p.k!=='formula')return false;
    const x=normFormula(v).toLowerCase();return !!x&&okFlat(p).some(a=>normFormula(a).toLowerCase()===x);
  }
  return {pre,normText,normFormula,parseNum,numOk,okFlat,okOne,partOk,groupKeys,matchAny,caseSlip};
})();
if(typeof module==='object'&&module.exports)module.exports=J;
if(typeof document==='undefined')return;
const {pre,normText,normFormula,parseNum,numOk,okFlat,okOne,partOk,groupKeys,matchAny,caseSlip}=J;

const C=window.BOOKTEST||{};
const E=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// ================= 画面の骨組み =================
document.getElementById('app').outerHTML=`<header class="top"><a class="back" href="index.html" aria-label="一覧へ">‹</a><div class="ttl">${E(C.title)}</div><span class="chip">${E(C.chip)}</span></header>
<main class="game">

<section id="start" class="panel start pop">
  <h1>${E(C.title)}</h1>
  <div id="say"></div>
  <div id="classPane" class="hidden">
    <div class="bt-class" id="classTx"></div>
    <button class="btn" id="classGo">スタート</button>
    <button class="btn white" id="classOff">ふつうのメニューへ</button>
  </div>
  <div id="normal">
  <div class="bt-lb">出題のしかた</div>
  <div class="bt-seg" id="modes">
    <button data-m="area">分野を<br>えらぶ</button>
    <button data-m="rand">ランダム<small>全範囲</small></button>
    <button data-m="miss">まちがえた<br>問題<small id="missN"></small></button>
    <button data-m="mini">小テスト<small>6問・時間</small></button>
  </div>
  <div id="paneArea">
    <div class="bt-lb">分野(章をおすと全部、▸ で項目をえらべる)</div>
    <div class="bt-tree" id="tree"></div>
    <div class="bt-quick"><button class="bt-mini" id="selAll">ぜんぶ選ぶ</button><button class="bt-mini" id="selNone">選択をはずす</button></div>
  </div>
  <div id="paneRand" class="hidden"><div class="bt-lb">範囲</div><div class="bt-pane" id="randTx"></div></div>
  <div id="paneMiss" class="hidden"><div class="bt-lb">まちがいリスト</div><div class="bt-pane" id="missTx"></div></div>
  <div id="paneMini" class="hidden">
    <div class="bt-pane" id="miniTx" style="margin-top:12px"></div>
    <div class="bt-lb">分野(項目を1つか2つ)</div>
    <div class="bt-tree" id="miniTree"></div>
    <div class="bt-lb">制限時間</div>
    <div class="bt-time">
      <button class="bt-mini" data-dt="-60">−1分</button><button class="bt-mini" data-dt="-10">−10秒</button>
      <b class="num" id="miniT">5:00</b>
      <button class="bt-mini" data-dt="10">＋10秒</button><button class="bt-mini" data-dt="60">＋1分</button>
    </div>
    <p class="bt-note">時間は分野(項目の組)ごとにこの端末に保存される。</p>
  </div>
  <div id="paneCount"><div class="bt-lb">問題数</div>
  <div class="bt-seg num" id="counts">
    <button data-n="5">5</button><button data-n="10">10</button><button data-n="20">20</button><button data-n="30">30</button><button data-n="0" style="font-family:inherit;font-size:14px">全部</button>
  </div></div>
  <div class="bt-sum" id="sum"></div>
  <button class="btn" id="go">スタート</button>
  <button class="btn white" id="toStats">分野ごとの正答率</button>
  <p class="bt-note" id="saveNote"></p>
  <div style="text-align:center"><button class="bt-teach" id="toLink">先生用: 授業用リンクをつくる</button></div>
  </div>
</section>

<section id="link" class="panel hidden">
  <h1>授業用リンクをつくる</h1>
  <p class="desc">小テストの項目(1つか2つ)と制限時間を決めると、その設定で開くリンクができる。生徒はリンクを開いて「スタート」をおすだけ(生徒は項目と時間を変えられない)。</p>
  <div class="bt-lb">分野(項目を1つか2つ)</div>
  <div class="bt-tree" id="linkTree"></div>
  <div class="bt-lb">制限時間</div>
  <div class="bt-time" id="linkTime">
    <button class="bt-mini" data-dt="-60">−1分</button><button class="bt-mini" data-dt="-10">−10秒</button>
    <b class="num" id="linkT">5:00</b>
    <button class="bt-mini" data-dt="10">＋10秒</button><button class="bt-mini" data-dt="60">＋1分</button>
  </div>
  <div class="bt-lb">リンク</div>
  <textarea class="bt-url" id="linkUrl" readonly rows="3"></textarea>
  <div class="bt-note" id="linkMsg"></div>
  <div class="bt-btns">
    <button class="btn" id="linkCopy">コピー</button>
    <a class="btn white" id="linkOpen" href="#" target="_blank" rel="noopener">このリンクを開いてためす</a>
    <button class="btn white" id="linkBack">最初の画面へ</button>
  </div>
</section>

<section id="play" class="hidden">
  <div class="bt-head">
    <div class="bt-cnt"><span id="qi">1</span><small> / <span id="qn">10</span></small></div>
    <div class="bt-prog"><i id="prog"></i></div>
    <button class="bt-quit" id="quit">ここで終わる</button>
  </div>
  <div class="bt-timer hidden" id="timer"><div class="bt-tbar"><i id="tfill"></i></div><b class="num" id="tnum">5:00</b></div>
  <button class="bt-mark" id="mark" aria-pressed="false">☆ 見直しの印をつける</button>
  <div class="panel">
    <div class="bt-where" id="where"></div>
    <div class="bt-qt" id="qt"></div>
    <div id="fig"></div>
    <div class="bt-ans" id="ans"></div>
    <div id="fb"></div>
  </div>
</section>

<section id="end" class="hidden">
  <div class="panel">
    <div class="bt-big"><b id="rOk">0</b><span>/ <span id="rN">0</span> 問 正解</span></div>
    <div class="bt-kpi">
      <div>正答率<b id="rRate"></b></div><div>合計時間<b id="rSum"></b></div><div>1問あたり<b id="rAvg"></b></div>
    </div>
    <div id="rSay"></div>
  </div>
  <div class="panel">
    <div class="bt-lb" style="margin-top:0">問題ごとの結果(タップで問題・答え・補足)</div>
    <div class="bt-seg" id="filt" style="margin-bottom:10px">
      <button data-f="all" class="on">すべて</button><button data-f="ng">× だけ</button><button data-f="mk">★ 印だけ</button>
    </div>
    <div id="missHd"></div>
    <div class="bt-list" id="rList"></div>
  </div>
  <div class="bt-btns">
    <button class="btn" id="toCard">先生に見せる結果画面</button>
    <button class="btn white" id="again">同じ条件でもう一度</button>
    <button class="btn white" id="retry">まちがえた問題をもう一度</button>
    <button class="btn white" id="toTop">最初の画面へ</button>
  </div>
</section>

<section id="card" class="hidden">
  <div class="panel" id="whoForm">
    <h1>先生に見せる結果画面</h1>
    <div class="bt-lb" style="margin-top:0">年・組・番号と名前を入れて「表示する」(空欄のままでも表示できる)</div>
    <div class="bt-who">
      <label><input class="bt-in sm" id="wY" inputmode="numeric" autocomplete="off" maxlength="2">年</label>
      <label><input class="bt-in sm" id="wC" autocomplete="off" maxlength="4">組</label>
      <label><input class="bt-in sm" id="wN" inputmode="numeric" autocomplete="off" maxlength="3">番</label>
      <input class="bt-in" id="wName" autocomplete="off" maxlength="20" placeholder="名前" aria-label="名前">
    </div>
    <p class="bt-note">この端末には保存しない。このページを開いているあいだは覚えているので、続けてテストしたときは入れなおさなくてよい。ページを閉じると消える。</p>
    <div class="bt-btns">
      <button class="btn" id="wOk">表示する</button>
      <button class="btn white" id="wCancel">まとめにもどる</button>
    </div>
  </div>
  <div id="cardBody">
  <div class="panel bt-card">
    <div class="bt-cttl">${E(C.title)} 結果</div>
    <div class="bt-cwho" id="cWho"></div>
    <div class="bt-cdate num" id="cDate"></div>
    <div class="bt-cscore"><b id="cOk"></b><span>/ <span id="cN"></span> 問</span><em id="cPct"></em></div>
    <div class="bt-crow"><span class="k">分野</span><span id="cArea"></span></div>
    <div class="bt-crow hidden" id="cTime"></div>
    <div class="bt-crow hidden" id="cSelf"></div>
    <div class="bt-cgrid" id="cGrid"></div>
    <div class="bt-note">上の数字は出題順、下は問題集の番号(項目-何問目)。「自」は自動採点では不正解で、自分で正解に直した問題(点数には正解として入る)。</div>
  </div>
  <div class="bt-btns">
    <button class="btn white" id="cEdit">年・組・番号・名前を直す</button>
    <button class="btn white" id="cBack">まとめにもどる</button>
  </div>
  </div>
</section>

<section id="stats" class="panel hidden">
  <h1>分野ごとの正答率</h1>
  <div id="stBody"></div>
  <p class="bt-note">この端末のこのブラウザに保存した記録です(先生からは見えません)。正答率は「正解した回数 ÷ 答えた回数」。</p>
  <div class="bt-btns">
    <button class="btn" id="stBack">最初の画面へ</button>
    <button class="btn white" id="stClear">記録をすべて消す</button>
  </div>
</section>

</main>`;

const G=C.game;
// 問題データのファイル名の頭。目録 <DATA_PREFIX>.json と章ごとの <DATA_PREFIX>-ch<章>.json を読む
const DATA_PREFIX=C.data;
// 章と項目(目次)。目録 JSON の toc から読む(読みこみ後に入る)。ファイルがない章は「準備中」
// [{ch, t:章名, items:[[項目番号, 項目名]…]}]
let BOOK=[];
let tocOk=false; // 目録を読めたか
const $=CG.$;
// 基本と発展: 各項目で「発展開始番号」以降の問題が発展(元の問題集の build_tex.py の ADV)。既定は C.advFrom(ふつう 11)
const ADV=C.adv||{},ADV_FROM=C.advFrom||11;
function isAdv(id){
  const m=String(id).match(/^(\d+)-(\d+)/);if(!m)return false;
  return +m[2]>=(ADV[+m[1]]||ADV_FROM);
}
const MINI_DEF=300; // 小テストの制限時間の既定(秒)
let miniSel=[];      // 小テストの項目(1つか2つ。選んだ順)
const Q={};          // id → 問題(読みこめた章のぶん)。q._item, q._ch をつける
const ITEMQ={};      // 項目番号 → [問題…]
const FIGS={};       // 図の名前 → SVG
const LOADED={};     // 章 → true
let mode='area',count=10,sel=new Set(),openCh=new Set([1]);
let run=null;        // {list:[問題], i, log:[], cfg}

// ================= 保存(消えても困らない記録だけ) =================
let canSave=true;
try{const k=CG.PRE+G+':_t';localStorage.setItem(k,'1');localStorage.removeItem(k);}catch(e){canSave=false;}
function loadJ(k,d){try{const v=JSON.parse(CG.load(G+':'+k)||'null');return v==null?d:v;}catch(e){return d;}}
function saveJ(k,v){CG.save(G+':'+k,JSON.stringify(v));}
let REC=loadJ('rec',{});            // id → [答えた回数, 正解した回数]
let MISS=new Set(loadJ('miss',[])); // まちがいリスト(問題ID)
if(typeof REC!=='object'||Array.isArray(REC))REC={};
const OPT=loadJ('opt',{});
// 自己判定で正解にした答え(判定ルールを直す手がかり。個人情報ではない) id → [答え…](新しい10件)
let SELF=loadJ('self',{});if(typeof SELF!=='object'||Array.isArray(SELF))SELF={};
if(OPT.mode)mode=OPT.mode;
if(OPT.n!=null)count=OPT.n;
if(Array.isArray(OPT.sel))sel=new Set(OPT.sel);
if(Array.isArray(OPT.mini))miniSel=OPT.mini.slice(0,2).map(Number);
let MINIT=(OPT.miniT&&typeof OPT.miniT==='object')?OPT.miniT:{}; // 項目の組 → 制限時間(秒)
function storeOpt(){saveJ('opt',{mode:mode,n:count,sel:[...sel],mini:miniSel,miniT:MINIT});}
const miniKey=()=>miniSel.slice().sort((a,b)=>a-b).join(',');
function miniTime(){return MINIT[miniKey()]||MINI_DEF;}
const mmss=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
// 授業用リンク: <ページ>.html?mini=12,13&t=300(項目1〜2つ、制限時間 30〜3600 秒。t を省くと 300)
// リンクの設定は端末に保存しない。読みこみ後に、項目が実在しなければ無視してふつうの画面にする
let CLASS=null;
(function(){
  try{
    const u=new URLSearchParams(location.search),m=u.get('mini');
    if(m==null)return;
    const its=m.split(',').map(x=>x.trim());
    if(!its.length||its.length>2||its.some(x=>!/^\d+$/.test(x)))return;
    const n=its.map(Number);if(n[0]===n[1])return;
    const ts=u.get('t');let t=MINI_DEF;
    if(ts!=null){if(!/^\d+$/.test(ts))return;t=+ts;if(t<30||t>3600)return;}
    CLASS={items:n,t:t};
  }catch(e){}
})();
function storeRec(){saveJ('rec',REC);saveJ('miss',[...MISS]);}

// ================= 表示用:化学式 {…} を <sub>/<sup> に =================
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function fm(s){ // {} の中身
  let o='',i=0;
  while(i<s.length){
    const r=s.slice(i);let m;
    if((m=r.match(/^(<=>|<-->)/))){o+='⇄';i+=m[0].length;continue;}
    if((m=r.match(/^->/))){o+='→';i+=2;continue;}
    if((m=r.match(/^\^(\d+)_(\d+)/))){o+='<span class="iso"><sup>'+m[1]+'</sup><sub>'+m[2]+'</sub></span>';i+=m[0].length;continue;}
    if((m=r.match(/^\^(\d*[+\-]|\d+|[A-Za-z]+)/))){o+='<sup>'+m[1].replace('-','−')+'</sup>';i+=m[0].length;continue;}
    if((m=r.match(/^_(\d+|[A-Za-z]+)/))){o+='<sub>'+m[1]+'</sub>';i+=m[0].length;continue;}
    if((m=r.match(/^\d+/))){
      const p=i>0?s[i-1]:'';
      o+=/[A-Za-z)\]]/.test(p)?'<sub>'+m[0]+'</sub>':m[0];i+=m[0].length;continue;
    }
    o+=esc(s[i]);i++;
  }
  return o;
}
// 問題文などの文字列 → HTML。flex/grid の直下に置いても崩れないよう span で包む
function rich(s){
  s=String(s==null?'':s);
  let o='',i=0;
  while(i<s.length){
    const a=s.indexOf('{',i);
    if(a<0){o+=esc(s.slice(i));break;}
    const b=s.indexOf('}',a);
    if(b<0){o+=esc(s.slice(i));break;}
    o+=esc(s.slice(i,a))+fm(s.slice(a+1,b));i=b+1;
  }
  return '<span>'+o.replace(/\n/g,'<br>')+'</span>';
}

// ================= 読みこみ =================
function boot(){
  // 目録の toc で章・項目の名前を決め、chapters にある章だけ読む(ない章を読みにいって 404 を出さないため)
  fetch(DATA_PREFIX+'.json').then(r=>{if(!r.ok)throw 0;return r.json();})
    .then(m=>{
      BOOK=(m.toc||[]).map(c=>({ch:+c.ch,t:String(c.title||''),items:(c.items||[]).map(it=>[+it.no,String(it.title||'')])}));
      tocOk=true;
      const list=Array.isArray(m.chapters)?m.chapters.map(Number):BOOK.map(b=>b.ch);
      loadChapters(BOOK.filter(b=>list.includes(b.ch)));
    },()=>{CLASS=null;paintStart();});
}
function loadChapters(chs){
  Promise.all(chs.map(b=>
    fetch(DATA_PREFIX+'-ch'+b.ch+'.json')
      .then(r=>{if(!r.ok)throw 0;return r.json();})
      .then(d=>{
        Object.assign(FIGS,d.figs||{});
        (d.items||[]).forEach(it=>{
          ITEMQ[it.no]=it.questions||[];
          ITEMQ[it.no].forEach(q=>{q._item=it.no;q._ch=b.ch;Q[q.id]=q;});
        });
        LOADED[b.ch]=true;
      }).catch(()=>{})
  )).then(()=>{
    // まだない章の項目は選択から外す
    sel.forEach(n=>{if(!(ITEMQ[n]&&ITEMQ[n].length))sel.delete(n);});
    miniSel=miniSel.filter(n=>ITEMQ[n]&&ITEMQ[n].length);
    if(CLASS&&!CLASS.items.every(n=>ITEMQ[n]&&ITEMQ[n].length))CLASS=null; // 存在しない・準備中の項目
    if(!sel.size&&!OPT.sel)BOOK.forEach(b=>{if(LOADED[b.ch])b.items.forEach(([n])=>sel.add(n));});
    paintStart();
  });
}
const itemTitle=n=>{for(const b of BOOK)for(const it of b.items)if(it[0]===n)return it[1];return '';};
const chOf=n=>BOOK.find(b=>b.items.some(it=>it[0]===n));
const allIds=()=>Object.keys(Q);
const missIds=()=>[...MISS].filter(id=>Q[id]);

// ================= スタート画面 =================
function paintStart(){
  const nLoaded=allIds().length;
  const say=nLoaded?'問題集「'+esc(C.book)+'」から出題するよ。時間制限はないから、じっくり考えて。'
    +'答えは<b>入力</b>か<b>えらぶ</b>。わからないときは空のまま「確定」でいい。'
    :tocOk&&!BOOK.some(b=>LOADED[b.ch])?'問題集「'+esc(C.book)+'」の問題は準備中。できた章から、ここで出題できるようになるよ。'
    :'問題のデータを読みこめなかった。通信を確かめて、もう一度ひらいてみて。';
  $('say').innerHTML=CG.mascot(CLASS?'授業の小テストだよ。時間を気にしながら、落ちついて答えよう。答えの正誤は最後にまとめて出る。':say);
  $('classPane').classList.toggle('hidden',!CLASS);
  $('normal').classList.toggle('hidden',!!CLASS);
  if(CLASS){
    $('classTx').innerHTML='授業の小テスト<br><b>'+esc(CLASS.items.slice().sort((a,b)=>a-b).map(n=>'項目'+n+' '+itemTitle(n)).join('、'))+'</b><br>'
      +'6問(基本4+発展2)・制限時間 <b class="num">'+mmss(CLASS.t)+'</b>';
    return;
  }
  document.querySelectorAll('#modes button').forEach(b=>b.classList.toggle('on',b.dataset.m===mode));
  document.querySelectorAll('#counts button').forEach(b=>b.classList.toggle('on',+b.dataset.n===count));
  $('paneArea').classList.toggle('hidden',mode!=='area');
  $('paneRand').classList.toggle('hidden',mode!=='rand');
  $('paneMiss').classList.toggle('hidden',mode!=='miss');
  $('paneMini').classList.toggle('hidden',mode!=='mini');
  $('paneCount').classList.toggle('hidden',mode==='mini');
  if(mode==='mini')paintMini();
  const mi=missIds();
  $('missN').textContent=mi.length?mi.length+'問':'';
  // 章 → 項目
  let h='';
  for(const b of BOOK){
    const on=LOADED[b.ch],its=b.items.filter(([n])=>ITEMQ[n]&&ITEMQ[n].length);
    const nSel=its.filter(([n])=>sel.has(n)).length,nQ=its.reduce((s,[n])=>s+ITEMQ[n].length,0);
    const st=!on?'':nSel===0?'':nSel===its.length?'on':'part';
    h+='<div class="bt-ch"><div class="bt-chrow'+(on?'':' off')+'">'
      +'<button class="bt-ck '+st+'" data-ch="'+b.ch+'"'+(on?'':' disabled')+' aria-label="第'+b.ch+'章をえらぶ">'+(st==='on'?'✓':'')+'</button>'
      +'<span class="bt-chname" data-ch="'+b.ch+'">第'+b.ch+'章 '+b.t+'<small>'+(on?nQ+'問':'準備中')+'</small></span>'
      +(on?'<button class="bt-open'+(openCh.has(b.ch)?' on':'')+'" data-open="'+b.ch+'" aria-label="項目をひらく">▸</button>':'')
      +'</div>';
    if(on&&openCh.has(b.ch)){
      h+='<div class="bt-items">';
      for(const [n,t] of b.items){
        const q=ITEMQ[n]||[];if(!q.length)continue;
        h+='<div class="bt-it" data-it="'+n+'"><span class="bt-ck'+(sel.has(n)?' on':'')+'">'+(sel.has(n)?'✓':'')+'</span>'
          +'<span class="n">'+n+'</span><span class="t">'+esc(t)+'</span><span class="c">'+q.length+'問</span></div>';
      }
      h+='</div>';
    }
    h+='</div>';
  }
  $('tree').innerHTML=h;
  $('randTx').innerHTML='読みこめた全範囲 <b class="num">'+nLoaded+'</b> 問からランダムに出題。'
    +(BOOK.some(b=>!LOADED[b.ch])?'<br><small>準備中の章: '+BOOK.filter(b=>!LOADED[b.ch]).map(b=>'第'+b.ch+'章').join('・')+'</small>':'');
  if(!canSave)$('missTx').innerHTML='この端末では記録を保存できないので、まちがいリストは使えない(このページを開いているあいだだけ記録する)。'+(mi.length?'<br>いまのリスト: <b class="num">'+mi.length+'</b> 問':'');
  else if(!mi.length)$('missTx').innerHTML='まちがいリストは空っぽ。<br>まちがえた問題は自動でここにたまるよ。';
  else{
    const by={};mi.forEach(id=>{const c=Q[id]._ch;by[c]=(by[c]||0)+1;});
    $('missTx').innerHTML='まちがえた問題 <b class="num">'+mi.length+'</b> 問から出題。<br><small>'
      +Object.keys(by).map(c=>'第'+c+'章 '+by[c]+'問').join(' / ')+'</small><br><small>正解した問題は、結果画面でリストから外せる。</small>';
  }
  if(mode==='mini'){
    const ids=miniPick(true);
    $('sum').innerHTML=miniSel.length?'出題 <b>'+ids.length+'</b> 問 <small>(基本 '+ids.filter(id=>!isAdv(id)).length+' + 発展 '+ids.filter(isAdv).length+')・制限時間 '+mmss(miniTime())+'</small>'
      :'<small>項目を1つか2つえらぶ</small>';
    $('go').disabled=!ids.length;
  }else{
  const pool=poolIds(),n=count&&count<pool.length?count:pool.length;
  $('sum').innerHTML=pool.length?'出題 <b>'+n+'</b> 問 <small>(えらんだ範囲 '+pool.length+' 問)</small>':'<small>出題できる問題がない</small>';
  $('go').disabled=!pool.length;
  }
  $('saveNote').textContent=canSave?'記録(正答率・まちがいリスト)はこの端末のこのブラウザにだけ保存される。':'この端末では記録を保存できない。テストはふつうにできる。';
}
function poolIds(){
  if(mode==='rand')return allIds();
  if(mode==='miss')return missIds();
  const a=[];[...sel].sort((x,y)=>x-y).forEach(n=>(ITEMQ[n]||[]).forEach(q=>a.push(q.id)));return a;
}
$('modes').onclick=e=>{const b=e.target.closest('button');if(!b)return;mode=b.dataset.m;CG.sfx.tap();storeOpt();paintStart();};
$('counts').onclick=e=>{const b=e.target.closest('button');if(!b)return;count=+b.dataset.n;CG.sfx.tap();storeOpt();paintStart();};
$('tree').onclick=e=>{
  const op=e.target.closest('[data-open]');
  if(op){const c=+op.dataset.open;openCh.has(c)?openCh.delete(c):openCh.add(c);paintStart();return;}
  const ch=e.target.closest('[data-ch]');
  if(ch){
    const b=BOOK.find(x=>x.ch===+ch.dataset.ch);if(!LOADED[b.ch])return;
    const its=b.items.map(x=>x[0]).filter(n=>ITEMQ[n]&&ITEMQ[n].length);
    const all=its.every(n=>sel.has(n));
    its.forEach(n=>all?sel.delete(n):sel.add(n));
    CG.sfx.tap();storeOpt();paintStart();return;
  }
  const it=e.target.closest('[data-it]');
  if(it){const n=+it.dataset.it;sel.has(n)?sel.delete(n):sel.add(n);CG.sfx.tap();storeOpt();paintStart();}
};
$('selAll').onclick=()=>{BOOK.forEach(b=>b.items.forEach(([n])=>{if(ITEMQ[n]&&ITEMQ[n].length)sel.add(n);}));storeOpt();paintStart();};
$('selNone').onclick=()=>{sel.clear();storeOpt();paintStart();};
// ===== 小テスト =====
function pickHtml(selArr,attr){ // 項目えらび(1つか2つ)。小テストと授業用リンクで共用
  let h='';
  for(const b of BOOK){
    if(!LOADED[b.ch]){h+='<div class="bt-ch"><div class="bt-chrow off"><span class="bt-chname">第'+b.ch+'章 '+b.t+'<small>準備中</small></span></div></div>';continue;}
    h+='<div class="bt-ch"><div class="bt-chrow"><span class="bt-chname">第'+b.ch+'章 '+b.t+'</span></div><div class="bt-items">';
    for(const [n,t] of b.items){
      const q=ITEMQ[n]||[];if(!q.length)continue;
      const on=selArr.includes(n),na=q.filter(x=>isAdv(x.id)).length;
      h+='<div class="bt-it" '+attr+'="'+n+'"><span class="bt-ck'+(on?' on':'')+'">'+(on?'✓':'')+'</span>'
        +'<span class="n">'+n+'</span><span class="t">'+esc(t)+'</span><span class="c">基本'+(q.length-na)+'・発展'+na+'</span></div>';
    }
    h+='</div></div>';
  }
  return h;
}
function toggle2(arr,n){const i=arr.indexOf(n);if(i>=0)arr.splice(i,1);else{arr.push(n);if(arr.length>2)arr.shift();}} // 3つ目は古いほうと入れかえ
function paintMini(){
  $('miniTx').innerHTML='えらんだ項目から <b>基本4問+発展2問</b>(6問)。制限時間つき。<br><small>答えの正誤は最後にまとめて出る。時間切れになると、そこで終わり。</small>';
  $('miniTree').innerHTML=pickHtml(miniSel,'data-mi');
  $('miniT').textContent=mmss(miniTime());
}
$('miniTree').onclick=e=>{
  const it=e.target.closest('[data-mi]');if(!it)return;
  toggle2(miniSel,+it.dataset.mi);CG.sfx.tap();storeOpt();paintStart();
};
$('paneMini').querySelector('.bt-time').onclick=e=>{
  const b=e.target.closest('[data-dt]');if(!b||!miniSel.length)return;
  MINIT[miniKey()]=Math.max(30,Math.min(3600,miniTime()+(+b.dataset.dt)));
  CG.sfx.tap();storeOpt();paintStart();
};
// 基本4+発展2。2項目なら各項目から半分ずつ(足りなければもう一方の項目、それでも足りなければもう一方の難度で補う)
function miniPick(dry,list){
  const its=(list||miniSel).filter(n=>ITEMQ[n]&&ITEMQ[n].length);if(!its.length)return [];
  const pools={b:{},a:{}};
  its.forEach(n=>{pools.b[n]=CG.shuffle(ITEMQ[n].filter(q=>!isAdv(q.id)).map(q=>q.id));pools.a[n]=CG.shuffle(ITEMQ[n].filter(q=>isAdv(q.id)).map(q=>q.id));});
  function take(tier,need){
    const out=[],order=CG.shuffle(its.slice());
    const quota={};its.forEach(n=>quota[n]=Math.floor(need/its.length));
    for(let r=need-Math.floor(need/its.length)*its.length,k=0;r>0;r--,k++)quota[order[k]]++;
    its.forEach(n=>{while(quota[n]-->0&&pools[tier][n].length)out.push(pools[tier][n].pop());});
    for(const n of order)while(out.length<need&&pools[tier][n].length)out.push(pools[tier][n].pop());
    return out;
  }
  const B=take('b',4),A=take('a',2);
  const other=(tier,arr,need)=>{for(const n of its)while(arr.length<need&&pools[tier][n].length)arr.push(pools[tier][n].pop());};
  other('a',B,4);other('b',A,2); // 片方が足りないときだけ
  return B.concat(A); // 基本 → 発展の順(基本・発展の中はシャッフル済み)
}
function miniDesc(list){
  return '小テスト: '+(list||miniSel).slice().sort((a,b)=>a-b).map(n=>'項目'+n+' '+itemTitle(n)).join('、');
}
// ===== 授業用リンク(リンクで開いたとき) =====
$('classGo').onclick=()=>{
  if(!CLASS)return;
  const ids=miniPick(false,CLASS.items);if(!ids.length)return;
  startRun(ids,{mini:CLASS.items.slice(),limit:CLASS.t,area:miniDesc(CLASS.items),cls:true});
};
$('classOff').onclick=()=>{
  CLASS=null;try{history.replaceState(null,'',location.pathname);}catch(e){}
  CG.sfx.tap();paintStart();
};
// ===== 授業用リンクをつくる(先生用) =====
let linkSel=[],linkT=MINI_DEF;
function linkUrl(){
  return location.origin+location.pathname+'?mini='+linkSel.slice().sort((a,b)=>a-b).join(',')+'&t='+linkT;
}
function paintLink(){
  $('linkTree').innerHTML=pickHtml(linkSel,'data-li');
  $('linkT').textContent=mmss(linkT);
  const ok=linkSel.length>0;
  $('linkUrl').value=ok?linkUrl():'';
  $('linkUrl').placeholder='項目をえらぶとリンクができる';
  $('linkCopy').disabled=!ok;
  $('linkOpen').classList.toggle('hidden',!ok);
  if(ok)$('linkOpen').href=linkUrl();
  $('linkMsg').textContent=ok?'小テスト: '+linkSel.slice().sort((a,b)=>a-b).map(n=>'項目'+n+' '+itemTitle(n)).join('、')+' ・ 制限時間 '+mmss(linkT):'';
}
$('toLink').onclick=()=>{
  if(!linkSel.length&&miniSel.length){linkSel=miniSel.slice();linkT=miniTime();}
  CG.sfx.tap();show('link');paintLink();
};
$('linkTree').onclick=e=>{const it=e.target.closest('[data-li]');if(!it)return;toggle2(linkSel,+it.dataset.li);CG.sfx.tap();paintLink();};
$('linkTime').onclick=e=>{const b=e.target.closest('[data-dt]');if(!b)return;linkT=Math.max(30,Math.min(3600,linkT+(+b.dataset.dt)));CG.sfx.tap();paintLink();};
$('linkCopy').onclick=()=>{
  const v=$('linkUrl').value;if(!v)return;
  const done=()=>{$('linkMsg').textContent='コピーした。';CG.sfx.ok(0);};
  const manual=()=>{const t=$('linkUrl');t.focus();t.select();
    let ok=false;try{ok=document.execCommand('copy');}catch(e){}
    if(ok)done();else $('linkMsg').textContent='リンクを選択したので、長おし(右クリック)でコピーしてください。';};
  try{if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(v).then(done,manual);else manual();}catch(e){manual();}
};
$('linkBack').onclick=()=>{CG.sfx.tap();show('start');paintStart();};
function startMini(){
  const ids=miniPick();if(!ids.length)return;
  startRun(ids,{mini:miniSel.slice(),limit:miniTime(),area:miniDesc()});
}
$('go').onclick=()=>{
  if(mode==='mini'){startMini();return;}
  const pool=poolIds();if(!pool.length)return;
  const ids=CG.shuffle(pool.slice()).slice(0,count&&count<pool.length?count:pool.length);
  startRun(ids,{mode:mode,n:count,area:areaDesc(ids)});
};
// 取り組んだ分野の表記(見せる用の結果画面)
function areaDesc(ids){
  if(mode==='rand')return 'ランダム(全範囲 '+allIds().length+' 問から)';
  if(mode==='miss')return 'まちがえた問題から('+missIds().length+' 問から)';
  const parts=[];
  for(const b of BOOK){
    const its=b.items.filter(([n])=>ITEMQ[n]&&ITEMQ[n].length);
    const on=its.filter(([n])=>sel.has(n));
    if(!on.length)continue;
    if(on.length===its.length)parts.push('第'+b.ch+'章 '+b.t+'(全項目)');
    else parts.push('第'+b.ch+'章 '+on.map(([n,t])=>'項目'+n+' '+t).join('、'));
  }
  return (parts.length>1?'複数の分野: ':'')+parts.join(' / ');
}
// 年・組・番号・名前。個人情報なので保存しない(ページを開いているあいだだけ)
const WHO={y:'',c:'',n:'',name:''};
function whoText(){ // 空欄は「—」
  const d=v=>v||'—';
  return d(WHO.y)+'年 '+d(WHO.c)+'組 '+d(WHO.n)+'番　'+d(WHO.name);
}
$('toStats').onclick=()=>{CG.sfx.tap();show('stats');paintStats();};

function show(id){
  ['start','play','end','stats','card','link'].forEach(s=>$(s).classList.toggle('hidden',s!==id));
  window.scrollTo(0,0);
}

// ================= 出題 =================
let cur=null; // {q, t0, hid, hidAt, done, read()}
let tick=0;
// 小テストの残り時間(タブが裏に回っても時間は進む)
function drawTimer(){
  if(!run||!run.deadline||run.t1)return;
  const left=Math.max(0,(run.deadline-Date.now())/1000);
  $('tfill').style.width=(left/run.cfg.limit*100)+'%';
  $('tnum').textContent=mmss(Math.ceil(left));
  $('timer').classList.toggle('low',left<=30);
  if(left<=0){clearInterval(tick);timeUp('時間切れ');}
}
// 時間切れ・途中で終わる: 答えていない問題は「未解答」(点数では不正解。正答率・まちがいリストには入れない)
function timeUp(why){
  if(cur&&!cur.done){
    cur.done=true;
    const now=performance.now(),sec=Math.max(0,(now-cur.t0-cur.hid)/1000);
    run.log.push({q:cur.q,ok:false,sec:sec,html:'('+why+'・未解答)',na:true});
    run.i++;
  }
  for(;run.i<run.list.length;run.i++)run.log.push({q:run.list[run.i],ok:false,sec:0,html:'('+why+'・未解答)',na:true});
  if(why==='時間切れ')CG.sfx.ng();
  finish();
}
function startRun(ids,cfg){
  run={list:ids.map(id=>Q[id]),i:0,log:[],cfg:cfg,missBefore:new Set(MISS),marks:new Set(),t0:new Date()};
  CG.save(G+':seen','1');
  clearInterval(tick);
  $('timer').classList.toggle('hidden',!cfg.limit);
  if(cfg.limit){run.deadline=Date.now()+cfg.limit*1000;tick=setInterval(drawTimer,250);drawTimer();}
  CG.sfx.tap();show('play');ask();
}
function ask(){
  const q=run.list[run.i];
  $('qi').textContent=run.i+1;$('qn').textContent=run.list.length;
  $('prog').style.width=(run.i/run.list.length*100)+'%';
  const b=chOf(q._item);
  $('where').innerHTML=esc('第'+b.ch+'章 › '+q._item+' '+itemTitle(q._item))+(run.cfg.limit&&isAdv(q.id)?'<span class="bt-adv">発展</span>':'');
  $('qt').innerHTML=rich(q.q);$('qt').dataset.id=q.id;
  $('fig').innerHTML=q.fig&&FIGS[q.fig]?'<div class="bt-fig">'+FIGS[q.fig]+'</div>':'';
  $('fb').innerHTML='';
  paintMark();
  const A=$('ans');A.innerHTML='';
  cur={q:q,t0:performance.now(),hid:0,hidAt:document.hidden?performance.now():0,done:false};
  if(q.t==='choice')buildChoice(A,q);
  else if(q.t==='multi')buildMulti(A,q);
  else if(q.t==='sort')buildSort(A,q);
  else buildInput(A,q);
  window.scrollTo(0,0);
}
document.addEventListener('visibilitychange',()=>{ // 裏に回っていた時間は数えない
  if(!cur||cur.done)return;
  if(document.hidden)cur.hidAt=performance.now();
  else if(cur.hidAt){cur.hid+=performance.now()-cur.hidAt;cur.hidAt=0;}
});
const fine=window.matchMedia&&matchMedia('(pointer:fine)').matches;

function buildInput(A,q){
  const parts=q.parts||[];
  const one=parts.length===1&&!parts[0].sci;
  const lbw=Math.max(0,...parts.map(p=>(p.lb||'').length)); // ラベルが長いときは幅をそろえる
  let h='';
  parts.forEach((p,i)=>{
    h+='<div class="bt-row">'+(p.lb?'<span class="bt-plb'+(parts.length>1&&lbw>2?' w':'')+'">'+rich(p.lb)+'</span>':(parts.length>1?'<span class="bt-plb">'+(i+1)+'</span>':''));
    const at=' autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="'+(i===parts.length-1?'done':'next')+'"';
    if(p.k==='num'&&p.sci){
      h+='<input class="bt-in" data-p="'+i+'" data-s="m" inputmode="decimal"'+at+' aria-label="仮数">'
        +'<span class="bt-x10">×10</span><button class="bt-sign" data-sg="'+i+'" type="button" aria-label="指数の符号">＋</button>'
        +'<input class="bt-in sm" data-p="'+i+'" data-s="e" inputmode="numeric"'+at+' aria-label="指数">';
    }else{
      const im=p.k==='num'&&!p.sign?' inputmode="decimal"':''; // 酸化数は + − を打つので普通のキーボード
      const ph=p.k==='formula'&&i===0?' placeholder="例: H2O  Cu2+"':'';
      h+='<input class="bt-in" data-p="'+i+'"'+im+ph+at+' aria-label="答え'+(parts.length>1?(i+1):'')+'">';
    }
    if(p.unit)h+='<span class="bt-unit">'+rich(p.unit)+'</span>';
    if(one)h+='<button class="bt-go" id="ok">確定</button>';
    h+='</div>';
    if(p.k==='formula')h+='<div class="bt-prev" data-pv="'+i+'"></div>';
  });
  if(!one)h+='<button class="bt-go wide" id="ok">確定</button>';
  const hs=[];
  if(parts.some(p=>p.k==='formula'))hs.push('化学式は数字をそのまま打てばよい(H2O、Cu2+、SO4 2-)。大文字・小文字は区別する。');
  if(parts.some(p=>p.sign))hs.push('酸化数は +6、−2 のように符号もつける(0 はそのまま)。');
  if(parts.some(p=>p.sci))hs.push('×10 のあとの数(指数)が負のときは ＋ をおして − にする。');
  if(q.anyOrder)hs.push('答える順番は自由。');
  if(hs.length)h+='<div class="bt-hint">'+hs.join('<br>')+'</div>';
  A.innerHTML=h;
  const ins=[...A.querySelectorAll('.bt-in')];
  ins.forEach((el,k)=>{
    el.addEventListener('keydown',e=>{
      if(e.key!=='Enter'||e.isComposing||e.keyCode===229)return;
      e.preventDefault();
      const nx=ins.slice(k+1).find(x=>!x.value.trim());
      if(nx)nx.focus();else submit();
    });
    el.addEventListener('focus',()=>{if(!fine)setTimeout(()=>{try{el.closest('.bt-row').scrollIntoView({block:'center',behavior:'smooth'});}catch(e){}},350);});
    const pv=A.querySelector('[data-pv="'+el.dataset.p+'"]');
    if(pv)el.addEventListener('input',()=>{ // 数字や電荷があるときだけ、下つき・上つきの見た目を出す
      const v=el.value.trim();pv.innerHTML=/[0-9０-９+\-＋－−¹²³⁰-⁹₀-₉]/.test(v)?'→ '+rich('{'+guess(v)+'}'):'';});
  });
  A.querySelectorAll('.bt-sign').forEach(b=>b.onclick=()=>{b.classList.toggle('on');b.textContent=b.classList.contains('on')?'−':'＋';});
  $('ok').onclick=submit;
  if(fine&&ins[0])ins[0].focus();
  cur.read=()=>{
    const vals=parts.map((p,i)=>{
      if(p.k==='num'&&p.sci){
        const m=A.querySelector('[data-p="'+i+'"][data-s="m"]').value.trim(),ex=A.querySelector('[data-p="'+i+'"][data-s="e"]').value.trim();
        if(!m)return {raw:'',v:''};
        const neg=A.querySelector('[data-sg="'+i+'"]').classList.contains('on');
        const e=ex===''?NaN:(neg?-1:1)*Math.abs(parseNum(ex));
        const mv=parseNum(m);
        return {raw:m+'×10^'+(isNaN(e)?'?':e),v:mv*Math.pow(10,e),sci:[m,isNaN(e)?'?':e]};
      }
      const v=A.querySelector('.bt-in[data-p="'+i+'"]').value.trim();return {raw:v,v:v};
    });
    // 判定
    let res;
    if(q.anyOrder)res=matchAny(parts,vals);
    else res=vals.map((x,i)=>x.raw!==''&&partOk(parts[i],x.v));
    const ok=res.every(Boolean);
    const slip=!ok&&!q.anyOrder&&vals.some((x,i)=>!res[i]&&caseSlip(parts[i],x.v));
    const show=vals.map((x,i)=>{
      const p=parts[i];
      let s=x.raw===''?'(無回答)':p.k==='formula'?rich('{'+guess(x.raw)+'}'):x.sci?esc(x.sci[0])+'×10<sup>'+esc(x.sci[1])+'</sup>':esc(x.raw);
      if(x.raw!==''&&p.unit)s+=' '+rich(p.unit);
      return (parts.length>1?(p.lb?rich(p.lb)+' ':(i+1)+'. '):'')+s+(parts.length>1?(res[i]?' ○':' ×'):'');
    }).join(parts.length>1?'<br>':'');
    const okb=$('ok');if(okb)okb.classList.add('hidden');
    ins.forEach(el=>el.disabled=true);A.querySelectorAll('.bt-sign').forEach(b=>b.disabled=true);
    return {ok:ok,raw:vals.map(x=>x.raw).join(' / '),html:(parts.length>1?'<br>':'')+show,tip:slip?'大文字・小文字をたしかめよう':''};
  };
}
// 入力した化学式の見た目(末尾の 2+ / 2- は電荷とみなす)
function guess(v){
  let s=pre(v).replace(/[−‐‑–—ー－]/g,'-').replace(/\s+/g,' ').trim();
  if(/[\^]/.test(s))return s.replace(/[{}]/g,'');
  const m=s.match(/^(.*?[A-Za-z)\]])\s?(\d*[+\-])$/);
  if(m)return m[1].replace(/\s/g,'')+'^'+m[2];
  return s.replace(/\s/g,'');
}
function buildChoice(A,q){
  const opts=CG.shuffle([q.a].concat(q.w||[]));
  A.innerHTML='<div class="bt-opts">'+opts.map((o,i)=>'<button class="bt-opt" data-i="'+i+'">'+rich(o)+'</button>').join('')+'</div>';
  let pickI=-1;
  A.querySelectorAll('.bt-opt').forEach(b=>b.onclick=()=>{if(cur.done)return;pickI=+b.dataset.i;submit();});
  cur.read=()=>{
    const ok=opts[pickI]===q.a;
    A.querySelectorAll('.bt-opt').forEach((b,i)=>{
      b.disabled=true;
      if(opts[i]===q.a)b.classList.add('ok');else if(i===pickI)b.classList.add('ng');
    });
    return {ok:ok,html:rich(opts[pickI])};
  };
}
function buildMulti(A,q){
  const opts=CG.shuffle(q.opts.slice());
  A.innerHTML='<div class="bt-hint" style="margin:0 0 8px">あてはまるものを<b>すべて</b>えらんで「確定」。</div>'
    +'<div class="bt-opts">'+opts.map((o,i)=>'<button class="bt-opt" data-i="'+i+'" aria-pressed="false">'+rich(o)+'</button>').join('')+'</div>'
    +'<button class="bt-go wide" id="ok">確定</button>';
  const on=new Set();
  A.querySelectorAll('.bt-opt').forEach(b=>b.onclick=()=>{
    if(cur.done)return;const i=+b.dataset.i;on.has(i)?on.delete(i):on.add(i);
    b.classList.toggle('sel',on.has(i));b.setAttribute('aria-pressed',String(on.has(i)));CG.sfx.tap();
  });
  $('ok').onclick=submit;
  cur.read=()=>{
    const pick=opts.filter((o,i)=>on.has(i)),ans=new Set(q.ans);
    const ok=pick.length===ans.size&&pick.every(o=>ans.has(o));
    A.querySelectorAll('.bt-opt').forEach((b,i)=>{
      b.disabled=true;b.classList.remove('sel');
      if(ans.has(opts[i]))b.classList.add('ok');else if(on.has(i))b.classList.add('ng');
    });
    $('ok').classList.add('hidden');
    return {ok:ok,html:pick.length?pick.map(rich).join('，'):'(えらばなかった)'};
  };
}
function buildSort(A,q){
  const items=q.items.map((x,i)=>({x:x.x,c:x.c,i:i}));
  const pick=items.map(()=>-1);
  const cols=q.cats.length;
  A.innerHTML='<div class="bt-sort">'+items.map((it,k)=>
    '<div class="bt-sortit"><div class="x">'+rich(it.x)+'</div><div class="bt-seg" style="grid-auto-flow:row;grid-template-columns:repeat('+cols+',1fr)">'
    +q.cats.map((c,j)=>'<button data-k="'+k+'" data-j="'+j+'">'+rich(c)+'</button>').join('')+'</div></div>').join('')+'</div>'
    +'<button class="bt-go wide" id="ok" disabled>確定</button>';
  A.querySelectorAll('.bt-seg button').forEach(b=>b.onclick=()=>{
    if(cur.done)return;const k=+b.dataset.k,j=+b.dataset.j;pick[k]=j;
    A.querySelectorAll('.bt-seg button[data-k="'+k+'"]').forEach(x=>x.classList.toggle('on',+x.dataset.j===j));
    $('ok').disabled=pick.some(x=>x<0);CG.sfx.tap();
  });
  $('ok').onclick=submit;
  cur.read=()=>{
    const ok=items.every((it,k)=>pick[k]===it.c);
    A.querySelectorAll('.bt-seg button').forEach(b=>{
      b.disabled=true;const k=+b.dataset.k,j=+b.dataset.j;
      if(j===items[k].c&&pick[k]!==j)b.style.outline='3px dashed var(--ok)';
    });
    A.querySelectorAll('.bt-sortit').forEach((el,k)=>el.style.background=pick[k]===items[k].c?'#d9f7e9':'#ffe0e3');
    $('ok').classList.add('hidden');
    const html='<br>'+items.map((it,k)=>rich(it.x)+' → '+rich(q.cats[pick[k]])+(pick[k]===it.c?' ○':' ×')).join('<br>');
    return {ok:ok,html:html};
  };
}

function paintMark(){
  const on=run.marks.has(run.i),b=$('mark');
  b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));
  b.textContent=on?'★ 見直しの印つき(はずす)':'☆ 見直しの印をつける';
}
$('mark').onclick=()=>{ // 正誤を見ているあいだも付け外しできる
  if(!run)return;
  run.marks.has(run.i)?run.marks.delete(run.i):run.marks.add(run.i);
  CG.sfx.tap();paintMark();
};
let nextAt=0;
function submit(){
  if(!cur||cur.done)return;
  const r=cur.read();
  cur.done=true;
  const now=performance.now();
  if(cur.hidAt){cur.hid+=now-cur.hidAt;cur.hidAt=0;}
  const sec=Math.max(0,(now-cur.t0-cur.hid)/1000);
  const q=cur.q;
  const x={q:q,ok:r.ok,sec:sec,html:r.html,self:false,raw:r.raw,canSelf:q.t==='in'&&!r.ok,tip:r.tip};
  run.log.push(x);
  // 記録
  const a=REC[q.id]||[0,0];a[0]++;if(r.ok)a[1]++;REC[q.id]=a;
  if(!r.ok)MISS.add(q.id);
  storeRec();
  if(run.cfg.limit){CG.sfx.tap();go();return;} // 小テスト: 正誤は最後にまとめて
  r.ok?CG.sfx.ok(0):CG.sfx.ng();
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  paintFb();
  $('prog').style.width=((run.i+1)/run.list.length*100)+'%';
  nextAt=performance.now()+300;
  setTimeout(()=>{const n=$('next');if(n){if(fine)n.focus({preventScroll:true});
    try{n.scrollIntoView({block:'nearest',behavior:'smooth'});}catch(e){}}},60);
}
// 1問ごとの正誤表示(自己判定で正解に直す/元に戻すと描きなおす)
function paintFb(){
  const k=run.log.length-1,x=run.log[k],q=x.q,last=run.i+1>=run.list.length;
  $('fb').innerHTML='<div class="bt-fb '+(x.ok?'ok':'ng')+(x.self?'':' pop')+'"><span class="mk">'+(x.self?'○ 正解(自己判定)':x.ok?'○ 正解':'× 不正解')+'</span>'
    +'<span class="sec">'+x.sec.toFixed(1)+' 秒</span>'
    +'<div class="bt-kv">'+(x.ok&&!x.self?'':'<div><span class="k">あなた</span>'+x.html+'</div>')
    +(x.tip&&!x.self?'<div class="tip">'+x.tip+'</div>':'')
    +'<div><span class="k">正解</span>'+rich(q.a)+'</div></div>'
    +(q.ex?'<div class="bt-ex">'+rich(q.ex)+'</div>':'')
    +selfBtn(k)
    +'<button class="bt-go wide" id="next">'+(last?'結果を見る':'次へ')+'</button></div>';
  $('next').onclick=()=>{if(performance.now()<nextAt)return;go();};
}
function selfBtn(k){
  const x=run.log[k];if(!x.canSelf)return '';
  return x.self?'<button class="bt-self on" data-self="'+k+'">自己判定を取り消す(不正解にもどす)</button>'
    :'<button class="bt-self" data-self="'+k+'">表現のちがいで合っている → 正解にする</button>';
}
// 自己判定: 点数・正答率・まちがいリストでは正解として扱い、印(自)を残す
function setSelf(k,on){
  const x=run.log[k],id=x.q.id;if(!x.canSelf||x.self===on)return;
  x.self=on;x.ok=on;
  const a=REC[id]||[1,0];a[1]=Math.max(0,Math.min(a[0],a[1]+(on?1:-1)));REC[id]=a;
  const L=SELF[id]||[];
  if(on){MISS.delete(id);if(run.t1&&run.missBefore.has(id))run.drop.add(id);if(x.raw){L.push(x.raw);SELF[id]=L.slice(-10);}}
  else{MISS.add(id);if(run.drop)run.drop.delete(id);const j=L.lastIndexOf(x.raw);if(j>=0)L.splice(j,1);if(L.length)SELF[id]=L;else delete SELF[id];}
  storeRec();saveJ('self',SELF);
}
$('fb').addEventListener('click',e=>{
  const b=e.target.closest('[data-self]');if(!b)return;
  const k=+b.dataset.self;setSelf(k,!run.log[k].self);
  run.log[k].self?CG.sfx.ok(0):CG.sfx.tap();
  paintFb();
});
function go(){
  run.i++;
  if(run.i>=run.list.length)finish();else{if(!run.cfg.limit)CG.sfx.tap();ask();}
}
$('quit').onclick=()=>{
  if(!run)return;
  if(run.cfg.limit){
    if(!confirm('小テストをここで終わりますか？ 答えていない問題は未解答になります。'))return;
    timeUp('途中で終了');return;
  }
  if(!run.log.length){clearInterval(tick);show('start');paintStart();return;}
  if(!confirm('ここで終わって、答えた '+run.log.length+' 問の結果を見ますか？'))return;
  finish();
};

// ================= 結果 =================
const fmtSec=s=>s<60?s.toFixed(1)+'秒':Math.floor(s/60)+'分'+String(Math.round(s%60)).padStart(2,'0')+'秒';
function finish(){
  cur=null;run.t1=new Date();clearInterval(tick);
  run.used=run.cfg.limit?Math.min(run.cfg.limit,(run.t1-run.t0)/1000):0;
  // まちがいリストにあった問題に正解 → 外すかを選ぶ(はじめは「外す」)
  run.drop=new Set();
  run.log.forEach(x=>{if(x.ok&&run.missBefore.has(x.q.id)){run.drop.add(x.q.id);MISS.delete(x.q.id);}});
  storeRec();
  CG.sfx.fin();show('end');
  filt='all';paintEnd();
}
function paintEnd(keepOpen){
  const L=run.log,n=L.length,ok=L.filter(x=>x.ok).length,sum=L.reduce((s,x)=>s+x.sec,0);
  const opened=new Set(keepOpen?[...document.querySelectorAll('#rList .bt-r.open')].map(r=>r.dataset.k):[]);
  $('rOk').textContent=ok;$('rN').textContent=n;
  $('rRate').textContent=n?Math.round(ok/n*100)+'%':'-';
  $('rSum').textContent=fmtSec(sum);$('rAvg').textContent=n?fmtSec(sum/n):'-';
  const rate=n?ok/n:0;
  $('rSay').innerHTML=CG.mascot(rate===1?'全問正解！ 次は別の分野もやってみよう。'
    :rate>=.8?'よくできた。まちがえた問題は、補足を読んでおこう。'
    :rate>=.5?'半分以上できた。時間がかかった問題も見直しておこう。'
    :'まちがえた問題はリストにたまった。「まちがえた問題」モードでくり返そう。');
  const mx=Math.max(1,...L.map(x=>x.sec));
  $('rList').innerHTML=L.map((x,k)=>{
    const q=x.q,inMiss=run.missBefore.has(q.id)&&x.ok,op=opened.has(String(k));
    return '<div class="bt-r'+(x.ok?'':' isng')+(run.marks.has(k)?' ismk':'')+(op?' open':'')+'" data-k="'+k+'"><button class="bt-rh" aria-expanded="'+op+'">'
      +'<span class="no">'+(k+1)+'</span><span class="mk">'+(run.marks.has(k)?'★':'')+'</span><span class="om '+(x.na?'na':x.ok?'ok':'ng')+'"'+(x.self?' title="自己判定で正解"':x.na?' title="未解答"':'')+'>'+(x.self?'自':x.na?'—':x.ok?'○':'×')+'</span>'
      +'<span class="mid"><span class="qq">'+rich(q.q.replace(/\n/g,' '))+'</span>'
      +'<span class="bt-meter"><span class="bt-bar"><i class="'+(x.ok?'ok':'ng')+'" style="width:'+Math.max(2,x.sec/mx*100).toFixed(1)+'%"></i></span>'
      +'<span class="s">'+x.sec.toFixed(1)+'秒</span></span></span><span class="ar">▸</span></button>'
      +'<div class="bt-rd"><div class="bt-where">第'+q._ch+'章 › '+q._item+' '+esc(itemTitle(q._item))+'</div>'
      +'<div class="bt-qt">'+rich(q.q)+'</div>'
      +(q.fig&&FIGS[q.fig]?'<div class="bt-fig">'+FIGS[q.fig]+'</div>':'')
      +'<div class="bt-kv"><div><span class="k">あなた</span>'+x.html+'</div><div><span class="k">正解</span>'+rich(q.a)+'</div></div>'
      +(q.ex?'<div class="bt-ex">'+rich(q.ex)+'</div>':'')
      +(x.self?'<div class="tip" style="margin-top:6px;font-size:12.5px;font-weight:900;color:var(--pink)">○ 自己判定で正解にした問題</div>':'')
      +selfBtn(k)
      +(inMiss?'<label class="bt-keep"><input type="checkbox" data-drop="'+esc(q.id)+'"'+(run.drop.has(q.id)?' checked':'')+'> 正解したので、まちがいリストから外す</label>':'')
      +'</div></div>';
  }).join('')+'<div class="bt-empty hidden" id="rEmpty"></div>';
  paintFilt();
  const nd=L.filter(x=>x.ok&&run.missBefore.has(x.q.id)).length;
  $('missHd').innerHTML=nd?'<div class="bt-misshd">まちがいリストにあった <b class="num">'+nd+'</b> 問に正解した。リストから<b>外した</b>(✓)。'
    +'まだ残したい問題は、その問題をひらいて ✓ をはずす。'
    +'<div class="bt-quick"><button class="bt-mini" data-all="1">ぜんぶ外す</button><button class="bt-mini" data-all="0">ぜんぶ残す</button></div></div>':'';
  $('retry').classList.toggle('hidden',ok===n);
}
let filt='all';
function paintFilt(){
  document.querySelectorAll('#filt button').forEach(b=>b.classList.toggle('on',b.dataset.f===filt));
  let n=0;
  document.querySelectorAll('#rList .bt-r').forEach(r=>{
    const v=filt==='all'||(filt==='ng'&&r.classList.contains('isng'))||(filt==='mk'&&r.classList.contains('ismk'));
    r.classList.toggle('hidden',!v);if(v)n++;
  });
  const em=$('rEmpty');
  if(em){em.classList.toggle('hidden',n>0);em.textContent=filt==='mk'?'見直しの印をつけた問題はない。':'まちがえた問題はない。';}
}
$('filt').onclick=e=>{const b=e.target.closest('button');if(!b)return;filt=b.dataset.f;CG.sfx.tap();paintFilt();};
$('rList').onclick=e=>{
  const sb=e.target.closest('[data-self]');
  if(sb){const k=+sb.dataset.self;setSelf(k,!run.log[k].self);CG.sfx.tap();paintEnd(true);return;}
  const h=e.target.closest('.bt-rh');
  if(h){const r=h.parentNode;r.classList.toggle('open');h.setAttribute('aria-expanded',String(r.classList.contains('open')));}
};
$('rList').onchange=e=>{
  const c=e.target.closest('[data-drop]');if(!c)return;
  setDrop(c.dataset.drop,c.checked);
};
$('missHd').onclick=e=>{
  const b=e.target.closest('[data-all]');if(!b)return;
  const v=b.dataset.all==='1';
  document.querySelectorAll('#rList [data-drop]').forEach(c=>{c.checked=v;setDrop(c.dataset.drop,v);});
  CG.sfx.tap();
};
function setDrop(id,drop){
  if(drop){MISS.delete(id);run.drop.add(id);}else{MISS.add(id);run.drop.delete(id);}
  storeRec();
}
$('again').onclick=()=>{
  const c=run.cfg;
  if(c.mini){const ids=miniPick(false,c.mini);if(ids.length){startRun(ids,Object.assign({},c));return;}}
  if(c.ids){startRun(CG.shuffle(c.ids.slice()),c);return;}
  mode=c.mode;count=c.n;
  const pool=poolIds();
  if(!pool.length){show('start');paintStart();return;}
  startRun(CG.shuffle(pool.slice()).slice(0,count&&count<pool.length?count:pool.length),Object.assign({},c,{area:areaDesc()}));
};
$('retry').onclick=()=>{
  const ids=run.log.filter(x=>!x.ok).map(x=>x.q.id); // 小テストのやり直しは時間制限なし
  if(!ids.length)return;
  startRun(CG.shuffle(ids),{ids:ids,area:'まちがえた問題のやり直し('+(run.cfg.area||'')+')'});
};
// ===== 先生に見せる結果画面 =====
const two=n=>String(n).padStart(2,'0');
const fmtDate=d=>d.getFullYear()+'年'+(d.getMonth()+1)+'月'+d.getDate()+'日 '+two(d.getHours())+':'+two(d.getMinutes());
function paintCard(){
  const L=run.log,n=L.length,ok=L.filter(x=>x.ok).length,w=whoText();
  $('cWho').textContent=w;
  $('cDate').textContent='実施 '+fmtDate(run.t0)+' 〜 '+two(run.t1.getHours())+':'+two(run.t1.getMinutes());
  $('cOk').textContent=ok;$('cN').textContent=n;$('cPct').textContent=(n?Math.round(ok/n*100):0)+'%';
  $('cArea').textContent=run.cfg.area||'';
  if(run.cfg.limit){
    const na=L.filter(x=>x.na).length;
    $('cTime').innerHTML='<span class="k">時間</span><span>制限時間 '+mmss(run.cfg.limit)+' ・ 使った時間 '+mmss(Math.round(run.used))
      +(na?'<br>時間切れ・途中終了で未解答 <b class="num">'+na+'</b> 問(—)':'')+'</span>';
  }
  $('cTime').classList.toggle('hidden',!run.cfg.limit);
  $('cGrid').innerHTML=L.map((x,k)=>'<div class="'+(x.na?'ng na':x.ok?'ok':'ng')+(x.self?' self':'')+'"><span class="i">'+(k+1)+'</span><span class="o">'+(x.na?'—':x.ok?'○':'×')+(x.self?'<small>自</small>':'')+'</span>'
    +'<span class="b">'+esc(x.q.id)+'</span></div>').join('');
  const sf=L.map((x,k)=>x.self?k+1:0).filter(Boolean);
  $('cSelf').innerHTML=sf.length?'<span class="k">自己判定</span><span>自分で正解に直した問題 <b class="num">'+sf.length+'</b> 問(出題順 '+sf.join('、')+')</span>':'';
  $('cSelf').classList.toggle('hidden',!sf.length);
}
function openWho(){
  $('wY').value=WHO.y;$('wC').value=WHO.c;$('wN').value=WHO.n;$('wName').value=WHO.name;
  $('whoForm').classList.remove('hidden');$('cardBody').classList.add('hidden');show('card');
  if(fine)$(WHO.y?'wName':'wY').focus();
}
function openCard(){
  paintCard();$('whoForm').classList.add('hidden');$('cardBody').classList.remove('hidden');show('card');
}
let whoAsked=false; // このページで1回聞いたら、次からはそのまま表示(直すボタンあり)
$('toCard').onclick=()=>{CG.sfx.tap();whoAsked?openCard():openWho();};
$('wOk').onclick=()=>{
  [['wY','y'],['wC','c'],['wN','n'],['wName','name']].forEach(([id,k])=>{WHO[k]=$(id).value.trim();});
  whoAsked=true;CG.sfx.tap();openCard();
};
$('whoForm').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229&&e.target.tagName==='INPUT'){e.preventDefault();$('wOk').click();}});
$('wCancel').onclick=()=>{show('end');};
$('cBack').onclick=()=>{show('end');};
$('cEdit').onclick=openWho;
$('toTop').onclick=()=>{CG.sfx.tap();show('start');paintStart();};

// ================= 分野ごとの正答率 =================
function agg(ids){
  let seen=0,att=0,cor=0,miss=0;
  ids.forEach(id=>{const r=REC[id];if(r&&r[0]){seen++;att+=r[0];cor+=r[1];}if(MISS.has(id))miss++;});
  return {seen,att,cor,miss,n:ids.length};
}
function rateHtml(a){return a.att?Math.round(a.cor/a.att*100)+'%':'—';}
function paintStats(){
  let h='';
  const tot=agg(allIds());
  h+='<div class="bt-kpi"><div>解いた問題<b>'+tot.seen+'<small style="font-size:12px"> / '+tot.n+'</small></b></div>'
    +'<div>正答率<b>'+rateHtml(tot)+'</b></div><div>まちがいリスト<b>'+missIds().length+'</b></div></div>';
  if(!canSave)h+='<div class="bt-warn">この端末では記録を保存できない。このページを開いているあいだの記録だけを表示している。</div>';
  for(const b of BOOK){
    if(!LOADED[b.ch]){h+='<div class="bt-st"><div class="bt-sth">第'+b.ch+'章 '+b.t+'<div class="d">準備中</div></div></div>';continue;}
    const ids=[];b.items.forEach(([n])=>(ITEMQ[n]||[]).forEach(q=>ids.push(q.id)));
    const a=agg(ids);
    h+='<div class="bt-st"><div class="bt-sth">第'+b.ch+'章 '+b.t
      +'<div class="d">解いた '+a.seen+' / '+a.n+' 問 ・ 正答率 '+rateHtml(a)+(a.att?'('+a.att+'回中 '+a.cor+'回)':'')+'</div>'
      +'<div class="bt-bar"><i style="width:'+(a.att?a.cor/a.att*100:0)+'%"></i></div></div>';
    for(const [n,t] of b.items){
      const qs=ITEMQ[n]||[];if(!qs.length)continue;
      const c=agg(qs.map(q=>q.id));
      h+='<div class="bt-str"><div class="t"><span>'+n+' '+esc(t)+'</span><b>'+rateHtml(c)+'</b></div>'
        +'<div class="bt-bar"><i style="width:'+(c.att?c.cor/c.att*100:0)+'%"></i></div>'
        +'<div class="d">解いた '+c.seen+' / '+c.n+' 問'+(c.att?' ・ '+c.att+'回中 '+c.cor+'回正解':'')+(c.miss?' ・ まちがいリスト '+c.miss+'問':'')+'</div></div>';
    }
    h+='</div>';
  }
  $('stBody').innerHTML=h;
}
$('stBack').onclick=()=>{CG.sfx.tap();show('start');paintStart();};
$('stClear').onclick=()=>{
  if(!confirm('この端末に保存した「'+C.title+'」の記録(正答率・まちがいリスト)をすべて消します。よろしいですか？'))return;
  REC={};MISS=new Set();SELF={};
  try{['rec','miss','seen','self'].forEach(k=>localStorage.removeItem(CG.PRE+G+':'+k));}catch(e){}
  paintStats();
};

document.querySelector('.top').appendChild(CG.soundButton());
boot();
})();
