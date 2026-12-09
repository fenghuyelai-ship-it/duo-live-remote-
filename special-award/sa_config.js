// DUO Live!! 特殊賞（遠隔版）：設定
// ここに書くのは、公開してよいものだけ（DUO名・監督名・賞の名前と配点・枠の位置）。
// 絵（立ち絵・ロゴ）はここにもリポジトリにも置かない。採点する端末で読み込む（sa_pack.js）。
window.SA_CONFIG = {
  version: 1,
  stage: { w: 1920, h: 1080 },
  // 試合画面の枠（duo_live_match_frame.html）と同じ配置
  game: { x: 240, y: 104, w: 1440, h: 810 },
  duoP: { home: { x: 40, y: 308, w: 160, h: 130 }, visitor: { x: 1720, y: 308, w: 160, h: 130 } },
  cutSec: 5, correctSec: 2,   // cutSec は既定の秒数。採点ページの「表示する時間」で、通常の加点・チャレンジ・賞ごとに選べる
  // 通常の加点（赤リボン）の既定の秒数。元の道具は3.1秒だったので、3秒にしてある。teamSuffix は DUO名のうしろに付ける言葉
  awardSec: 3, teamSuffix: 'チーム',

  // 今大会の4組。color は仮の色（DUOごとのデザインを作るときに差し替える）
  duos: [
    { id: 'shikasagi', name: '鹿鷺',       color: '#2f5d46', members: ['kisagi', 'tarot'] },
    { id: 'mugicha',   name: '麦茶',       color: '#c98a1b', members: ['ochaba', 'nanatsumugi'] },
    { id: 'sanakanata',name: 'さなかなた', color: '#7a5a8c', members: ['maya', 'kanata'] },
    { id: 'amayayama', name: '雨谷山',     color: '#5b6b7a', members: ['nakataniyama', 'rainy'] }
  ],
  people: {
    kisagi: 'キサギ', tarot: 'タロットワーカー', ochaba: '落茶葉', nanatsumugi: 'ナナツムギ',
    maya: '最仲摩耶', kanata: '巽彼方', nakataniyama: '中谷山', rainy: 'レイニー'
  },

  // 演出（立ち絵の補正は「監督 × 演出」ごとに持つ）
  // frames：立ち絵の枠。画面全体（1920×1080）での位置。who＝self1/self2（そのDUOの1人目・2人目）、
  //         atk1/atk2（攻撃側）、def1/def2（守備側）。mirror:true の枠は左右を逆にして置く。
  // head／feet：そろえるための目安の線（枠の高さに対する割合。0＝上の端、1＝下の端）
  // いまの枠の位置は仮。DUOごとのデザインを作るときに動かす。補正は枠に対する割合で持つので、枠を動かしても補正は残る。
  slots: [
    { id: 'attack',  label: 'ATTACK',  ja: 'アタック宣言',
      frames: [ { who: 'self2', x: 500, y: 374, w: 280, h: 540 }, { who: 'self1', x: 270, y: 314, w: 320, h: 600 } ] },
    { id: 'defence', label: 'DEFENCE', ja: 'ディフェンス宣言',
      frames: [ { who: 'self2', x: 500, y: 374, w: 280, h: 540 }, { who: 'self1', x: 270, y: 314, w: 320, h: 600 } ] },
    { id: 'wild',    label: 'WILD',    ja: 'ワイルド宣言',
      frames: [ { who: 'self2', x: 500, y: 374, w: 280, h: 540 }, { who: 'self1', x: 270, y: 314, w: 320, h: 600 } ] },
    { id: 'success', label: 'SUCCESS', ja: 'チャレンジ成功',
      frames: [ { who: 'self2', x: 500, y: 374, w: 280, h: 540 }, { who: 'self1', x: 270, y: 314, w: 320, h: 600 } ] },
    { id: 'turning', label: 'TURNING POINT', ja: 'ターニング発生',
      frames: [ { who: 'atk2', x: 500, y: 374, w: 280, h: 540 }, { who: 'atk1', x: 270, y: 314, w: 320, h: 600 },
                { who: 'def2', x: 1140, y: 374, w: 280, h: 540, mirror: true }, { who: 'def1', x: 1330, y: 314, w: 320, h: 600, mirror: true } ] },
    { id: 'turning_ok', label: 'TURNING POINT', ja: 'ターニング成功',
      frames: [ { who: 'self2', x: 500, y: 374, w: 280, h: 540 }, { who: 'self1', x: 270, y: 314, w: 320, h: 600 } ] }
  ],
  guide: { head: 0.08, feet: 1 },

  // 賞（レギュレーション暫定版 2026-10-30 第8・9章。配信画面セットの config.json と同じ）
  // cutin：演出の id。無ければ通常の加点。threshold：規定数。maxPerGame：1試合の上限
  awards: [
    { id: 'hr', label: 'ホームラン', points: 4, threshold: 1, group: '試合中' },
    { id: 'double', label: '二塁打', points: 1, threshold: 1, group: '試合中' },
    { id: 'triple', label: 'スリーベース', points: 2, threshold: 1, group: '試合中' },
    { id: 'steal', label: '盗塁', points: 1, threshold: 1, group: '試合中', maxPerGame: 5, note: '1試合5ptまで' },
    { id: 'strikeout', label: '奪三振', points: 1, threshold: 3, group: '試合中', note: 'DUO合計3個で1pt' },
    { id: 'assist', label: '補殺', points: 2, threshold: 1, group: '試合中', note: '盗塁阻止・外野からの送球でアウト' },
    { id: 'fineplay', label: 'ファインプレー', points: 2, threshold: 1, group: '試合中' },
    { id: 'pinch_hit', label: '代打成功', points: 5, threshold: 1, group: '試合中', note: '安打・得点・出塁のどれかで成功' },
    { id: 'sayonara_hr', label: 'サヨナラHR', points: 5, threshold: 1, group: '試合中', note: 'HRボタンは押さない（4＋1）' },
    { id: 'gyakuten_sayonara_hr', label: '逆転サヨナラHR', points: 6, threshold: 1, group: '試合中', note: 'HRボタンは押さない（4＋2）' },
    { id: 'sayonara_hit', label: 'サヨナラ安打', points: 2, threshold: 1, group: '試合中', note: '本塁打を除く' },
    { id: 'attack_call', label: 'アタック宣言', points: 0, threshold: 1, group: 'チャレンジ', cutin: 'attack', maxPerGame: 1, note: 'カットインのみ（1試合1回）' },
    { id: 'defence_call', label: 'ディフェンス宣言', points: 0, threshold: 1, group: 'チャレンジ', cutin: 'defence', maxPerGame: 1, note: 'カットインのみ（1試合1回）' },
    { id: 'wild_call', label: 'ワイルド宣言', points: 0, threshold: 1, group: 'チャレンジ', cutin: 'wild', maxPerGame: 1, note: 'カットインのみ（1試合1回）' },
    { id: 'turning_call', label: 'ターニング発生', points: 0, threshold: 1, group: 'チャレンジ', cutin: 'turning', maxPerGame: 1, note: '同じ回にアタックとディフェンスが重なったら押す' },
    { id: 'challenge_ok', label: 'チャレンジ成功', points: 10, threshold: 1, group: 'チャレンジ', cutin: 'success' },
    { id: 'turning_point', label: 'ターニング成功', points: 20, threshold: 1, group: 'チャレンジ', cutin: 'turning_ok', note: '通常成功の10ptとは合算しない' },
    { id: 'moda', label: '猛打賞', points: 5, threshold: 1, group: '試合後', note: '同一選手が1試合3安打' },
    { id: 'idaten', label: '韋駄天賞', points: 1, threshold: 1, group: '試合後', note: '同一選手が1試合3盗塁以上' },
    { id: 'okawari', label: 'おかわり賞', points: 2, threshold: 1, group: '試合後', note: '同一選手が1試合2HR以上' },
    { id: 'double_lariat', label: 'ダブルラリアット賞', points: 1, threshold: 1, group: '試合後', note: '同一選手が全打席三振' },
    { id: 'hikeshi', label: '火消賞', points: 5, threshold: 1, group: '試合後', note: '得点圏でリリーフしその回を無失点' },
    { id: 'zassou', label: '雑草魂', points: 10, threshold: 1, group: '試合後', note: 'モブ出身投手が先発5回以上で勝利投手' },
    { id: 'qs', label: 'QS達成', points: 1, threshold: 1, group: '試合後' },
    { id: 'hqs', label: 'HQS達成', points: 1, threshold: 1, group: '試合後', note: 'QSボタンも押す（さらに＋1）' },
    { id: 'complete_win', label: '完投勝利', points: 1, threshold: 1, group: '試合後' },
    { id: 'hold', label: 'ホールド成功', points: 10, threshold: 1, group: '試合後' },
    { id: 'save', label: 'セーブ成功', points: 10, threshold: 1, group: '試合後' }
  ]
};
