# 化学ゲームラボ — プロジェクトガイド

高校化学(化学基礎・化学)の授業用学習ゲーム集。GitHub Pages で公開する完全静的サイト。
作者は高校化学教員。生徒(高校1〜3年)がスマホ/Chromebookで使う。

## 絶対に守るルール

- **公開済みのURLを変えない**。各ゲームのリンクはすでに生徒に配ってある。HTMLのファイル名を変えたり消したりしない。作りを変えるときも同じファイル名のまま中身を入れかえる。
- **外部CDN・ビルドツール・フレームワーク禁止**。読みこんでよいのはこのリポジトリ内のファイルだけ(`common.css` `common.js` `quiz.js` `booktest.css` `booktest.js` `data/*.json` `img/*` `sound/*`)。
  - `booktest.css` / `booktest.js` は本の問題集テスト型の共通本体(basic-chem-test・iochem-test が使う)。
  - `sound/*` は BGM・効果音の音ファイル。OGG と予備の M4A(古い iPhone の Safari は OGG を再生できない)を置く。1つ数百KB以内。
- **見た目と共通部品は共通ファイルに置く**(下の「共通ファイル」)。同じCSSやJSを各HTMLに書き写さない。
  - 手書き型(アクション・3D・手順型)は、共通ファイルを読んだうえで、ゲーム固有の見た目と動きだけを各HTMLの `<style>` `<script>` に書く。
- **localStorage は使ってよい**。ただし用途は自己ベスト・クリア済みの印・まちがえた問題の記録など、**消えても困らないもの**に限る。成績評価の根拠になるものや個人情報は保存しない。
  - 読み書きは必ず `try/catch` で包む。保存できない環境(プライベートブラウズ、共用端末の制限など)でも記録なしで普通に遊べること。
  - キーは `chemgames:<ファイル名>:<項目>` にそろえる(例: `chemgames:formula-tower:best`)。同じ github.io の他のページとぶつからないようにするため。
  - 端末・ブラウザごとの保存で、教師からは見えない。集計や提出には使えない前提で設計する。
  - sessionStorage は使わない。
- Firebase等のバックエンドも使わない(このリポジトリは静的サイト専用)。
- スマホ縦画面(幅375px)で崩れないこと。タッチ操作対応(`touchstart`/`touchmove` は `{passive:false}`)。
- 化学式は `<sub>`/`<sup>` で表記(例: `H<sub>2</sub>O`)。日本語の教科書表記に合わせる(「共有結合の結晶」「物質量」など)。
- 新しいゲームを追加したら **必ず index.html の UNITS 配列にカードを追加**する。

## ファイル構成

```
index.html               … トップページ(単元別のタイル。記録の表示つき)
common.css               … 共通の見た目「ARCADE POP」(配色・パネル・ボタン・HUD・結果画面・一覧)
common.js                … 共通の部品 CG(自己ベスト、効果音、数え上げ、キャラクターの吹き出し など)
quiz.js                  … クイズ型ゲームの本体(data/<名前>.json を読んで動く)
booktest.css / booktest.js … 本の問題集テスト型の共通本体(見た目と動き・採点。ページは設定 BOOKTEST だけを書く。採点の関数は node からも読める)
data/<名前>.json         … クイズ型の題名・説明・ルール・問題
data/basic-chem-500*.json … 化学基礎500選テストの目録(章・項目の名前 toc と読みこむ章 chapters)と章ごとの問題(ファイル名は後で変える予定。basic-chem-test.html の設定 data: の1か所で読む)
data/iochem-600*.json    … 無機化学600選テストの目録と章ごとの問題(同じ書式。40項目×15問、5章)
data/basic-chem-500.README.md … 2冊共通の問題データの書式・判定ルール・検算のしかた
img/gorilla.png          … 説明役のキャラクター(背景透明、320px)
sound/<名前>-bgm.ogg     … BGM(シームレスループ。予備に同じ内容の .m4a)

クイズ型(HTMLは十数行の入れ物。中身は quiz.js と data/ がつくる)
salt-judge.html          … No.32 塩の液性
gas-race.html            … No.51 PV=nRT
colloid-match.html       … No.58 コロイド
le-chatelier.html        … No.66 平衡移動
precipitate-colors.html  … No.73 沈殿の色
detection-match.html     … No.89 有機の検出反応
polymer-quiz.html        … No.91 重合様式
oxidation-number.html    … No.36 酸化数(12択グリッド)

手書き型(common.css / common.js を読む。ゲーム固有の部分は各HTMLの中)
lewis-builder.html       … No.4  分子ビルダー(①原子ごとに4か所へ価電子を置いて電子式を決める(向きは問わない。価電子の数と「まず1個ずつ、5個目から対」を判定) ②確定するとアプリが不対電子を相手の方へ向けて並べ、生徒が不対電子から相手の不対電子へなぞって(タップ→タップも可)線を引く。1本 = 共有電子対1組。同じ原子・点線でつながらない原子・使った電子・非共有電子対からはつなげず、答えの結合の数をこえる線もはじいてヒント。配位結合は非共有電子対を H+ の空きへ ③原子が近づいて分子の電子式が完成(共有/非共有電子対の色分けと数、オクテットの輪)、構造式と切りかえ。基本8・応用7・発展(配位結合 NH4+・H3O+)2の全17問、H2 はゴリラの操作案内つき。データは script id="logic" の先頭、答えはデータから計算。SVG自作。保存は chemgames:lewis-builder:best:<basic|adv|ext> / stars)
crystal-classify.html    … No.6  結晶分類+質問推理
ion-formula.html         … No.10 イオン式・組成式(ion_learning-game由来)
formula-tower.html       … No.11 物質名→化学式(ミニ周期表を押して組立、SVGモンスター。BGM(sound/formula-tower-bgm)をスタート・プレイ中・結果画面ずっと小さめ(gain .22)に流す。上の帯の ♪ で音量パネル(CG.volumePanel。BGM・効果音を別々に、OFF も可。chemgames:formula-tower:vol に保存)。ゲームオーバーと最後の討伐の瞬間は BGM を下げてジングルを聞かせる)
polarity-3d.html         … No.8  3D極性判定(自作3D投影)
lattice-viewer.html      … No.14 結晶格子3D教材(金属4種・CsCl/NaCl/ZnS型・ダイヤモンド、限界半径比スライダー、断面。自作3D投影)
gas-sim.html             … No.50 気体分子運動シミュレータ(理想/実在気体)
partial-pressure.html    … No.52 分圧シミュレーション(2〜3種類の粒子の壁への衝突回数を数え、衝突回数の割合とモル分率をくらべて分圧の法則を見つける。粒子どうしの衝突あり/なし、質量をかえる発展では力積の割合も。2次元、canvas自作)
solubility-ratio.html    … No.55 溶解度は比でとく(左に溶解度から分かる「水100 gの飽和溶液」、右に問題の状況のビーカーを並べ、溶質/水/溶液の3行の表を空欄タップ+テンキーで埋める。分かっている行で比 ×k を決めると全行の矢印が光り、ほかの行に同じ比をかける。1マスごとに正誤と種類別のヒント。温度を変える・水を蒸発させるときは表をもう1つつくり、右の水は「冷やしても同じ」「前の水−蒸発した水」として生徒が入れる。析出量は溶質の差で、正解するとビーカーの底に結晶が沈む。水和物 CuSO4·5H2O は結晶の中身を同じ3行の表(CuSO4/水和水/結晶)で分け、結晶 x g のときは残った液が飽和であることから x の式を解く。全13問・5ステージ、溶解度曲線(SVG自作)つき。データと問題は script id="logic" の先頭、答えはデータから計算。保存は chemgames:solubility-ratio:best / stars)
element-match.html       … No.1  元素記号マッチング(elemental-master-118由来)
element-position.html    … No.2  周期表の位置あて(同上)
stoichiometry.html       … No.18 量的関係を5ステップで解く
excess-reagent.html      … No.19 過不足ある反応(反応前/変化/反応後の表+テンキー)
sig-figs.html            … No.15 有効数字ドリル(10進文字列で正確に丸め)
mol-sprint.html          … No.16 モル換算(次元解析で単位を約分、1〜2段階)
sugar-rhythm.html        … No.93 単糖リズム(Haworth投影式+Web Audio。スタート・結果画面だけ BGM(sound/sugar-rhythm-bgm。CG.bgm を使う)。プレイ中とお手本の再生中は止める。上の帯の ♪ で音量パネル(CG.volumePanel。chemgames:sugar-rhythm:vol。前の chemgames:sugar-rhythm:bgm=0 は BGM OFF として引きつぐ)。リズム音・声・判定音は学習の中心なので効果音は 20% より下げられず OFF もない。共通ミュート chemgames:mute は見ない)
electrolysis.html        … No.40 電気分解の手順ゲーム
hess-cycle.html          … No.60 ヘスの法則 サイクル図(パレットの物質で「箱」をつくって自由に置き、箱から箱へ矢印をひっぱって ΔH をデータのチップ(倍率つき)や x で組み立てる。矢印ごとに判定し、向き・倍率・状態・原子の数のヒント。輪ができたら2つの経路をなぞって x を計算、正解すると箱が縦軸エンタルピーの高さに並びかわるエネルギー図に。生成・燃焼エンタルピーと結合エネルギー(箱は SVG の構造式)の全10問、1〜2問目と8問目は箱の一部を置いた導入。データと問題は script id="logic" の先頭、答えはデータから連立方程式で計算。保存は chemgames:hess-cycle:best / stars)
equilibrium-travel.html  … No.64 太平洋トラベラー(日本⇌アメリカの人の移動で平衡を体感。実戦/シミュレーション/H2+I2/ルシャトリエの4モード。ルシャトリエは H2+I2⇌2HI の平衡に濃度の変化を加え、2つのバランスシート(反応前/変化量/平衡時)・濃度と反応速度のグラフ・2つの平衡の K の比較を出す。全タブに教室表示(body.cls、実戦以外は body.clsx も付く)。canvasグラフ自作)
ph-calc.html             … No.29 pH 計算ドリル(1年 化学基礎: [H+]=1.0×10^-n のとき pH=n / 2年 化学: pH=−log10[H+]、log10 2=0.30・log10 3=0.48 を添える。各レベル4ステージ([H+]・[OH−] から/強酸・強塩基/弱酸・弱塩基と電離度/ミックス)、6問(ミックス8問)。問題を段階(強塩基なら [OH−]→[H+]→pH、弱酸は cα→pH、2価は 価数×c、pH→[H+]→c・α の逆算も)に分けて1段階ずつ判定。濃度は a×10^-n 固定(▲▼か数字キー、正規の形でなければまちがいにせず直させる、有効数字2桁で一致なら正解)、pH は小数第1位で ±0.05。1回まちがえると段階に合うヒント(定義・水のイオン積など)で再挑戦、2回で答えと解き方を見て先へ。ビーカーは canvas 自作でイオン・分子を描き分け、うすめる連続問題(1年 10倍、2年 10倍 か 2倍×2)は右の大きいビーカーへ移して水を加えるアニメ(スキップ可、粒子の数はそのまま)。問題は乱数でつくり、答えはデータから2桁の整数演算で計算(script id="logic"、node で検算できる)。2価は完全電離、酸は pH 6 以下・塩基は 8 以上だけ。保存は chemgames:ph-calc:best:<1|2>-<1〜4> / stars)
ph-target.html           … No.30 pH ねらい撃ち(うすめる・中和・液えらびのカードで目標 pH に合わせるパズル。強酸・強塩基は水の電離をふくめて計算)
organic-duel.html        … No.90 構造決定カードバトル(骨格カード+官能基カードで物質をつくり、18枚の質問カード(検出反応・性質・構造)の答えから当て合う2人対戦。CPU戦3段階と1台での2人対戦。つくれる物質は図鑑の44種。データと正解表は script の先頭)
titration.html           … No.33 ギリギリ滴定(中和点の直前で止める中和滴定。塩酸・酢酸・アンモニア水と2価の硫酸・シュウ酸・水酸化バリウム。赤色が残る予兆、指示薬えらび、滴定曲線をcanvasで自作。pHは電荷のつり合いを数値で解く)
titration-demo.html      … No.34 滴定曲線ラボ(中和滴定の演示用。左に装置、右にグラフ。ビーカー側の溶液と濃度をえらぶと、安全ピペッター付きのホールピペットで 10.0 mL をとる動き(スキップ可)のあと、スタンド・ビュレット(25 mL、液面の拡大鏡で目盛りを読む)・スターラーが出る。ビュレット側の溶液と濃度、指示薬(フェノールフタレイン・メチルオレンジ・メチルレッド・BTB・なし)をえらんで、1滴/0.1 mL/1 mL/連続で滴下。落ちた所に色が出て、まわりと混ざる速さから計算した色で消えたり残ったりする(スターラーを止めると混ざりにくい)。酸・塩基は titration.html と同じ7種で、ビーカー側とビュレット側は酸⇔塩基どちら向きも。弱酸×弱塩基とシュウ酸×水酸化バリウムはえらべず理由を出す。中和点が 2〜25 mL に入る濃度だけえらべる。pH は電荷のつり合いを数値で解く(Ka・Kb は titration.html と同じ)。グラフは pH とイオンの物質量(mmol、ふつう/対数目盛り。H⁺・OH⁻・酸の陰イオン・塩基の陽イオン・電離していない分子・BaSO₄沈殿をチェックで選ぶ)の切りかえ、中和点・半中和点・変色域の目印、前の曲線を3本まで重ねる。教室表示(body.cls)。保存は chemgames:titration-demo:opt(条件と表示の設定)/ seen)
basic-chem-test.html     … No.100 化学基礎500選テスト(入れ物。中身は booktest.css / booktest.js。設定は game:'basic-chem-test'・data:'data/basic-chem-500'・題名・本の名前・基本/発展の境目 advFrom 11 と例外 adv。章・項目の名前は目録 data/basic-chem-500.json の toc。書式と判定ルールは data/basic-chem-500.README.md。記述式(自動採点+自己判定で正解に直せる)と選択式・すべて選べ・分類。分野(章→項目)/ランダム/まちがえた問題、問題数えらび、時間制限なし(1問ごとの時間を計る)。小テスト(項目1〜2つから基本4+発展2の6問、制限時間あり・正誤は最後にまとめて)。授業用リンク basic-chem-test.html?mini=12,13&t=300(項目1〜2つ、t は 30〜3600 秒・省略で300)で開くと、その設定に固定した「授業の小テスト」画面になる(生徒は変えられない。端末の設定は上書きしない。不正な値は無視してふつうの画面)。リンクはスタート画面下の「先生用: 授業用リンクをつくる」で作ってコピーできる。まとめ画面・先生に見せる結果画面(年組番号・名前はページを開いている間だけ。保存しない)・分野ごとの正答率。保存は chemgames:basic-chem-test:rec / miss / self / opt / seen。URL・キー・リンクの形は変えない)
iochem-test.html         … No.101 無機化学600選テスト(basic-chem-test と同じ作りの入れ物。game:'iochem-test'・data:'data/iochem-600'、単元色 brown、各項目 1〜10 基本・11〜15 発展(例外なし)。章は 1:非金属元素(1)=項目1〜8 / 2:非金属元素(2)と気体の製法=9〜17 / 3:気体の検出と典型金属元素=18〜25 / 4:スズ・鉛と遷移元素=26〜32 / 5:金属イオンの分離と無機化学のまとめ=33〜40。目録の chapters にある章だけ読み、0章なら「準備中」。保存は chemgames:iochem-test:*)
```

## 共通ファイル

### 見た目「ARCADE POP」(common.css)

紫の水玉の背景に白いパネル。太い紺のフチ(3px)と、下にずれた段差の影(ぼかさない)。黄色い主ボタン。数字は幅のせまい書体(`.num`)。

```css
--navy:#1c1740(フチ・影・文字); --bg1:#6f5dff; --bg2:#4330d9; --mut:#6b6690;
--yellow:#ffcc00(主ボタン); --pink:#ff4f8b; --ok:#19c37d; --bad:#ff4f5e;
/* 単元色 --u。<body data-u="rose"> で切りかわる:
   teal #10b3c7(物質の構成・物質量) / rose #ff5f93(酸塩基・酸化還元) / blue #3d8bff(気体)
   green #2fbf71(溶液・高分子) / purple #a070ff(平衡) / brown #f08a24(無機・有機) */
```

- 上の帯 `.top`: 丸い「‹」(index.htmlへ) + タイトル + 単元チップ + 音ボタン。
- 画面は start / play / end の3セクション切替(`.hidden` クラス)。
- 主な部品: `.panel` `.btn`(`.white`) `.hud` `.tbar/.tfill` `.q` `.choices/.choice` `.rank` `.score` `.stats` `.mascot/.bubble`。
- スコアは 正解100点+連続ボーナス(コンボ×10, 上限10) が基本形。
- 淡い色・細い枠線・ぼかした影の「白いカード」には戻さない。

### 部品 CG(common.js)

各ページの変数とぶつからないよう、すべて `CG.` の下にある。

- `CG.best(ゲーム名, score, sub)` … 自己ベストを読んで更新。`{ok, prev, first, isNew}` を返す。
- `CG.sfx.tap() / ok(combo) / ng() / tick() / fin()` と `CG.soundButton()`(音のON/OFFは端末に保存)。
- `CG.countUp(el, 数)` … 数え上がる表示。`CG.fmt(数)` … 3桁区切り。
- `CG.mascot(html)` … キャラクターと吹き出しのHTML。
- `CG.$ / CG.shuffle / CG.pick`。
- `CG.bgm({ctx, name, len, vol, fade})` … BGM のループ再生(`sound/<名前>-bgm.ogg`、読めなければ `.m4a`。m4a 先頭の無音はとばす)。呼んだページだけで動き、読みこみ時には何もしない。
  - `ctx` はゲーム側の AudioContext を返す関数(既存の `ac()` を渡す。2つ目を作らない)。`name` は拡張子なしのパス、`len` はループの長さ(秒)、`vol` は音量(効果音より明らかに小さく。目安 .2〜.4)。
  - 返ってきた `bgm` に: `load()`(最初のユーザー操作の中で呼ぶ) / `screen(on, fromTop)`(画面ごとに流すか) / `setOn(on)`(ON/OFF。保存はゲーム側) / `hold(秒)`(一時停止して続きから) / `duck(秒, 倍率)`(ジングルのあいだ音量を下げる) / `playing()` / `state`。
  - `setVol(倍率)` で音量パネルの値をなめらかに反映。
  - タブが裏に回ると止まり、戻ると続きから。読めない・オフラインでも BGM なしで普通に動く。
- `CG.volumePanel({game, bgm:{max}, sfx:{max, min, note}, init, onChange, sample, onOpen})` … BGM と効果音の音量パネル(上の帯の ♪ ボタンから開くポップオーバー)。`.button` を `.top` に足して使う。
  - スライダー 0〜100%。**既定 60% が元の音量(倍率1)**、100% で `max` 倍(BGM は最大でも効果音を潰さない値に)。0 または ♪ ボタンで OFF。`sfx.min` を付けるとそれより下げられず OFF ボタンも効かない(学習の中心の音用)。
  - `onChange({bgm, sfx})` に倍率が来る(作った直後にも1回)。ゲーム側で `bgm.setVol` / `setOn` と効果音のゲインノードに反映する。`sample` は効果音スライダーを離したときの見本音、`onOpen` は開いたとき(ここで `ac()` と `bgm.load()`)。
  - 保存は `chemgames:<game>:vol` に `{bgm,sfx,bgmOn,sfxOn}`。`init` で古い設定を引きつげる。BGM のある2本(formula-tower・sugar-rhythm)が使う。共通の `chemgames:mute` / `CG.soundButton()` は他のゲーム用にそのまま。

### キャラクター

ゴリラ(`img/gorilla.png`)は説明役。スタート画面でゲームの説明、結果画面でひとこと、一覧ページであいさつ。主役にはしない。

## クイズ型ゲームの増やし方(最頻の作業)

1. `data/<名前>.json` をつくる(既存の8本を写して直す)。
   - 共通の項目: `title` `unit` `color`(単元色の名前) `desc` `rules`(配列) `limit`(秒) `cols`(選択肢の列数) `questions`。
   - 問題の形は3通り。どれも `a` は**正解の文字そのもの**。
     - 全問で同じ選択肢: データに `"choices":[…]`、問題は `{"q","a","ex"}`
     - 誤答をそのつど選ぶ: データに `"pool":[…]`、問題は `{"q","a","ex"}`(poolから誤答3つ)
     - 問題ごとの選択肢: 問題は `{"q","a","w":[誤答…],"ex"}`
2. `<名前>.html` をつくる(既存のクイズ型HTMLを写し、`<title>` と `data-game` `data-u` を直すだけ)。
3. `index.html` の UNITS 配列にカード `{no, f, sym, nm, ds, k}` を追加。
4. スマホ幅でスタート→回答→タイムアップまで一通り動作確認。

JSON は `fetch` で読むので、HTMLをダブルクリックで開いた状態(`file://`)では動かない。確認はローカルサーバーか公開サイトで行う。

手書き型(アクション・3D・手順型)を新しく作るときは、`common.css` と `common.js` を読み、上の3セクション構成と部品を使う。
- `<body data-u="単元色">`、上の帯は `<header class="top">`、本文は `<main class="game">`(広い画面が要るときは `main.game{max-width:…}` を足す)。
- ボタンは `.btn`(主)と `.btn.white`(副)。スタート画面の説明は `.mascot` の吹き出しに入れる。
- ゲーム固有の部品も、太い紺のフチ(2〜3px)と下にずれた影にそろえる(各HTMLの「ARCADE POP に合わせる(部品)」を参考に)。
- `common.css` のクラス名(`.bubble` `.unit` `.q` など)と同じ名前をゲーム固有の部品に使わない。ぶつかると見た目がこわれる。

## 問題データの品質基準(化学の正確さ)

- 化学基礎/化学(発展)の範囲を守る。大学範囲の内容を混ぜない。
- 例外事項は必ず解説(`ex`)に書く: H₂O₂のO=−1、NaHのH=−1、NaHCO₃は塩基性、ZnSは白 など。
- 気体定数は R=8.3×10³ Pa·L/(K·mol)、アボガドロ定数は 6.0×10²³/mol、標準状態は 22.4 L/mol。
- 有効数字2桁を基本とする。

## デプロイ(GitHub Pages)

```bash
git add -A && git commit -m "..." && git push
```
リポジトリの Settings → Pages → Branch: main / root で公開。push後1〜2分で反映。
共通ファイル(`common.css` など)を変えたときは、それを読む全ページを確かめてから push する。
