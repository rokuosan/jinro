export type RoleId =
  | "villager"
  | "seer"
  | "medium"
  | "knight"
  | "werewolf"
  | "madman"
  | "fox";

export type FactionId = "village" | "werewolf" | "fox";

export type AlignmentResult = "human" | "werewolf";

export type ParityGroup = "human" | "werewolf" | "excluded";

export type WolfSignal = "stealth" | "claim_seer" | "claim_medium" | "focus_target";

export type RoleCounts = Record<RoleId, number>;

export interface RoleDefinition {
  readonly id: RoleId;
  readonly name: string;
  readonly reading: string;
  readonly shortName: string;
  readonly faction: FactionId;
  readonly parity: ParityGroup;
  readonly divinationResult: AlignmentResult;
  readonly mediumResult: AlignmentResult;
  readonly hasNightAbility: boolean;
  readonly summary: string;
  readonly detailedRules: string;
  readonly beginnerTips: ReadonlyArray<string>;
}

export const ROLE_ORDER: ReadonlyArray<RoleId> = [
  "werewolf",
  "madman",
  "seer",
  "medium",
  "knight",
  "fox",
  "villager",
];

export const FACTION_LABELS: Record<FactionId, string> = {
  village: "村人陣営",
  werewolf: "人狼陣営",
  fox: "妖狐陣営（第三陣営）",
};

export const WOLF_SIGNAL_LABELS: Record<WolfSignal, string> = {
  stealth: "潜伏して市民振る舞い",
  claim_seer: "占い師COで攪乱する",
  claim_medium: "霊媒師COで攪乱する",
  focus_target: "この相手を強めに警戒",
};

export const ROLE_DEFINITIONS: Record<RoleId, RoleDefinition> = {
  villager: {
    id: "villager",
    name: "市民",
    reading: "しみん",
    shortName: "市",
    faction: "village",
    parity: "human",
    divinationResult: "human",
    mediumResult: "human",
    hasNightAbility: false,
    summary: "特殊能力はないが、推理と発言で村を勝利へ導く要。",
    detailedRules:
      "夜の行動はありませんが、他のプレイヤーに役職が悟られないよう「夜の疑念メモ」を1名選んで確定します。占い師・霊媒師・騎士と協力し、すべての人狼を追放することが勝利条件です。",
    beginnerTips: [
      "「誰が怪しいか」だけでなく「誰を信じたいか」も言葉にすると議論が前に進みます。",
      "投票直前に誰に投票したくなるか、序盤から自分の仮説を持っておくと役立ちます。",
    ],
  },
  seer: {
    id: "seer",
    name: "占い師",
    reading: "うらないし",
    shortName: "占",
    faction: "village",
    parity: "human",
    divinationResult: "human",
    mediumResult: "human",
    hasNightAbility: true,
    summary: "毎晩1名を占い、人狼（黒）か人間（白）かを見抜く。",
    detailedRules:
      "夜ごとに生存者1名を占い、「人間（白）」または「人狼（黒）」の結果を得ます。狂人と妖狐を占うと「人間（白）」と表示されますが、妖狐を占った場合は騎士の護衛を貫通して「呪殺」できます。",
    beginnerTips: [
      "偽の占い師（人狼・狂人）が出ても焦らず、自分の占った理由と結果を簡潔に伝えましょう。",
      "黒（人狼）を見つけたタイミングは、議論の流れを見て即COするか隠すかを判断できます。",
    ],
  },
  medium: {
    id: "medium",
    name: "霊媒師",
    reading: "れいばいし",
    shortName: "霊",
    faction: "village",
    parity: "human",
    divinationResult: "human",
    mediumResult: "human",
    hasNightAbility: true,
    summary: "昼に追放された人物が人狼（黒）だったかを知ることができる。",
    detailedRules:
      "昼の投票で追放が行われた日の夜に、その人物が「人間（白）」か「人狼（黒）」だったかを確認できます。狂人と妖狐は「人間（白）」と表示されます。確認と合わせて夜の疑念メモも選択します。",
    beginnerTips: [
      "占い師が2人以上出たとき、追放者の正体を確かめて真贋を見極める重要な役割です。",
      "残り人狼数を数えるための確定情報源として、生き残る価値が高い役職です。",
    ],
  },
  knight: {
    id: "knight",
    name: "騎士",
    reading: "きし",
    shortName: "騎",
    faction: "village",
    parity: "human",
    divinationResult: "human",
    mediumResult: "human",
    hasNightAbility: true,
    summary: "毎晩自分以外の1名を人狼の襲撃から護衛する守護者。",
    detailedRules:
      "毎晩、自分以外の生存者1名を選んで人狼の襲撃から守ります。護衛対象が襲撃された場合は犠牲者なしの朝（GJ / 護衛成功）になります。連続護衛ルールが無効の場合、同じ相手を2晩連続では守れません。妖狐の呪殺は防げません。",
    beginnerTips: [
      "序盤は正体を隠しておくと、人狼が誰を襲うか予測しにくくなり護衛が成功しやすくなります。",
      "占い師や霊媒師など、村にとって重要な人物を守るのが基本です。",
    ],
  },
  werewolf: {
    id: "werewolf",
    name: "人狼",
    reading: "じんろう",
    shortName: "狼",
    faction: "werewolf",
    parity: "werewolf",
    divinationResult: "werewolf",
    mediumResult: "werewolf",
    hasNightAbility: true,
    summary: "仲間の人狼と協力し、夜ごとに村人を襲撃する。",
    detailedRules:
      "人狼同士はお互いの正体を知っています（狂人の正体は分かりません）。夜に複数人いる場合、前の人狼が襲撃候補と作戦シグナルを残し、最後に手番が回る人狼が最終的な襲撃先を決定します。生存している人狼の数が、生き残っている人間（市民・役職・狂人）の数以上になると勝利です（妖狐生存時を除く）。",
    beginnerTips: [
      "村人と同じ目線で「誰が怪しいか」を推理する姿勢を見せると疑われにくくなります。",
      "仲間の人狼との作戦シグナルを確認し、同じ役職に同時に名乗り出ないよう調整しましょう。",
    ],
  },
  madman: {
    id: "madman",
    name: "狂人",
    reading: "きょうじん",
    shortName: "狂",
    faction: "werewolf",
    parity: "human",
    divinationResult: "human",
    mediumResult: "human",
    hasNightAbility: false,
    summary: "人狼側につく人間。占い・霊媒では「白」と判定される。",
    detailedRules:
      "勝利条件は人狼陣営と同じですが、誰が人狼かは知らず、人狼からも正体を知られていません。占い師・霊媒師の判定は「人間（白）」となり、勝敗判定でも人間側として数えられます。",
    beginnerTips: [
      "占い師を騙って偽の白黒を出し、村の議論を混乱させると人狼の助けになります。",
      "自分が追放されても人狼が減らないため、強い容疑を引き受けるのも有効な作戦です。",
    ],
  },
  fox: {
    id: "fox",
    name: "妖狐",
    reading: "ようこ",
    shortName: "狐",
    faction: "fox",
    parity: "excluded",
    divinationResult: "human",
    mediumResult: "human",
    hasNightAbility: false,
    summary: "人狼の襲撃を受け付けず、最後まで生き残れば勝利を乗っ取る。",
    detailedRules:
      "第三陣営です。人狼に襲撃されても死亡しませんが、占い師に占われると「呪殺」されて翌朝死亡します（騎士の護衛も効きません）。勝敗判定の人数カウントには含まれず、村人陣営または人狼陣営が勝利条件を満たした時点で妖狐が生存していれば、妖狐の単独勝利になります。",
    beginnerTips: [
      "占い師の標的にならないよう、目立ちすぎず、かといって極端に潜みすぎない立ち回りが鍵です。",
      "人狼の襲撃で死なないため、犠牲者が出ない朝が続いたときは「妖狐疑惑」に備えましょう。",
    ],
  },
};

export function createEmptyRoleCounts(): RoleCounts {
  return {
    villager: 0,
    seer: 0,
    medium: 0,
    knight: 0,
    werewolf: 0,
    madman: 0,
    fox: 0,
  };
}
