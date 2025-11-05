// 🎼 Brahms Symphony No.3 – Paper Texture + Click Motion + GUI (final)
// - 종이 텍스처(IMG_0135.jpg) 배경
// - 각 악기 행 클릭 시 음표가 위/아래로 둥둥 (sin 파형)
// - 우측 상단 GUI: Amplitude/Speed, Stop All
// - 섹션 높이 자동 계산으로 겹침 방지
// - staffSpacing 기반 자동 스케일(클레프/조표/박자 크기)

// ---------- 텍스처 ----------
let paperImg;
const USE_PAPER_TEXTURE = true;   // 필요시 false
const PAPER_TINT = 220;           // 0~255 (높을수록 진하게)

// ---------- 레이아웃/타이포 ----------
const margin = { top: 90, left: 60, right: 70, bottom: 70 };
const paperColor = [243, 236, 222];
const ink = [30, 30, 30];

// 오선 간격(줄 간 거리). 행간을 바꾸고 싶으면 ROW_GAP도 함께 조절 권장
const staffSpacing = 7;                 // ← 사용자 요청대로 촘촘
const ROW_GAP = 62;                     // 행간(같은 섹션 내 파트 간 중심 간격)
const SECTION_CLEARANCE = 50;           // 섹션 간 여백(브라켓 하단 이후)
const TITLE_TO_FIRST_STAFF_GAP = 42;    // 섹션 제목 ↔ 첫 오선 여백

const LABEL_SIZE = 16;
const FAMILY_SIZE = 26;

const LABEL_TO_BRACKET_GAP = 16;
const BRACKET_TO_STAFF_GAP = 18;
const MIN_STAFF_WIDTH = 680;

// 음표/모션
const noteSpacing = 34;
const noteSize = 10;
const stemLen = 24;
const BASE_AMPLITUDE_PX = 6;
const BASE_SPEED_HZ = 0.7;

// 조표/클레프/기호
const FLAT = "♭";
const flatLineByClef = { treble:2, alto:2, bass:1 };

// ---------- 데이터 ----------
const instrumentData = [
  { family: "Strings", items: [
      { name: "Violin I", count: 4, clef: "treble" },
      { name: "Violin II", count: 4, clef: "treble" },
      { name: "Viola", count: 4, clef: "alto" },
      { name: "Violoncello", count: 4, clef: "bass" },
      { name: "Double Bass", count: 4, clef: "bass" },
  ]},
  { family: "Woodwinds", items: [
      { name: "Flute", count: 4, clef: "treble" },
      { name: "Oboe", count: 4, clef: "treble" },
      { name: "Clarinet", count: 4, clef: "treble" },
      { name: "Bassoon", count: 4, clef: "bass" },
  ]},
  { family: "Brass", items: [
      { name: "Horn", count: 4, clef: "treble" },
      { name: "Trumpet", count: 4, clef: "treble" },
      { name: "Trombone", count: 2, clef: "bass" },
  ]},
  { family: "Percussion", items: [
      { name: "Timpani", count: 3, clef: "bass" },
  ]},
];

// ---------- 상태 ----------
let labelRightX, bracketX, staffX, staffW;
let rows = [];                       // 이번 프레임용 행(히트박스)
const rowStates = new Map();         // 프레임간 유지(active, phases)
let ampSlider, speedSlider, stopBtn, guiContainer;

// ---------- 프리로드(텍스처) ----------
function preload() {
  // Assets에 올린 파일명과 동일해야 함
  paperImg = loadImage('IMG_0135.jpg');
}

function setup() {
  createCanvas(1000, 1300);
  textFont('Georgia');
  initGUI();
}

function initGUI() {
  guiContainer = createDiv().style('position','absolute')
    .style('right','16px').style('top','16px')
    .style('background','rgba(250,248,242,0.85)')
    .style('border','1px solid #ccc').style('padding','10px 12px')
    .style('border-radius','10px').style('font-family','Georgia, serif')
    .style('box-shadow','0 2px 8px rgba(0,0,0,0.08)');

  createDiv('🎚 Motion').parent(guiContainer)
    .style('font-weight','700').style('margin-bottom','6px');

  createDiv('Amplitude').parent(guiContainer)
    .style('font-size','12px').style('margin','6px 0 2px');
  ampSlider = createSlider(0, 14, BASE_AMPLITUDE_PX, 0.1)
    .parent(guiContainer).style('width','180px');

  createDiv('Speed (Hz)').parent(guiContainer)
    .style('font-size','12px').style('margin','8px 0 2px');
  speedSlider = createSlider(0.1, 2.0, BASE_SPEED_HZ, 0.01)
    .parent(guiContainer).style('width','180px');

  stopBtn = createButton('Stop All').parent(guiContainer)
    .style('margin-top','8px').style('width','100%')
    .mousePressed(() => rowStates.forEach(s => s.active = false));
}

function draw() {
  // 기본 종이색
  background(paperColor);

  // 종이 텍스처 (캔버스 꽉 채우기 + MULTIPLY 블렌드)
  if (USE_PAPER_TEXTURE && paperImg) drawPaperTexture();

  // 가장자리 비네트 & 미세 스페클
  drawPaperVignette();
  drawPaperSpeckles();

  // 헤더
  drawHeaderHierarchy();

  // 공통 가로 좌표
  fill(ink); textSize(LABEL_SIZE); textStyle(NORMAL);
  const globalLabelMaxW = computeGlobalMaxLabelWidth(instrumentData);
  labelRightX = margin.left + globalLabelMaxW;
  bracketX    = labelRightX + LABEL_TO_BRACKET_GAP + 6;
  staffX      = bracketX + BRACKET_TO_STAFF_GAP + 12;
  staffW      = max(MIN_STAFF_WIDTH, width - staffX - margin.right);

  // 본문
  rows = [];
  let cursorY = margin.top + 150;

  for (const family of instrumentData) {
    // 섹션 제목
    fill(ink); textSize(FAMILY_SIZE); textStyle(BOLD); textAlign(LEFT, BASELINE);
    const titleBaselineY = cursorY;
    text(family.family, margin.left, titleBaselineY);

    // 첫/마지막 행 중심
    const n = family.items.length;
    const firstCenterY = titleBaselineY + TITLE_TO_FIRST_STAFF_GAP;
    const lastCenterY  = firstCenterY + ROW_GAP * (n - 1);

    // 브라켓
    const sectionTop = firstCenterY - staffSpacing * 2;
    const sectionBot = lastCenterY  + staffSpacing * 2;
    drawSectionBracket(bracketX, sectionTop, sectionBot);

    // 각 행
    textSize(LABEL_SIZE); textStyle(NORMAL);
    let yCenter = firstCenterY - ROW_GAP;

    for (const item of family.items) {
      yCenter += ROW_GAP;

      // 상태 확보(유지)
      const key = `${family.family}|${item.name}`;
      const state = getOrCreateRowState(key, item.count);

      // 히트박스
      const hitbox = {
        x: margin.left,
        y: yCenter - ROW_GAP / 2,
        w: (width - margin.right) - margin.left,
        h: ROW_GAP
      };
      rows.push({ key, yCenter, hitbox, item });

      // 호버 하이라이트
      if (isMouseIn(hitbox)) {
        noStroke(); fill(0,0,0,20);
        rect(hitbox.x, hitbox.y, hitbox.w, hitbox.h, 6);
      }

      // 라벨
      fill(ink); noStroke(); textAlign(RIGHT, CENTER);
      text(item.name, labelRightX, yCenter);

      // 오선
      drawStaff(staffX, yCenter, staffW);

      // 기호들(크기 자동 스케일)
      let cx = staffX + 6;
      cx = drawClef(item.clef, cx, yCenter);
      cx = drawKeySignature(item.clef, cx + 2, yCenter, 1); // 1♭
      cx = drawTimeSignature(cx + 10, yCenter, "3", "4");

      // 음표 (애니메이션)
      drawAnimatedNotes(cx + 16, yCenter, item.count, state, ampSlider.value(), speedSlider.value());
    }

    cursorY = sectionBot + SECTION_CLEARANCE;
  }
}

// ---------- 상태 맵 ----------
function getOrCreateRowState(key, noteCount) {
  if (!rowStates.has(key)) {
    rowStates.set(key, {
      active: false,
      phases: Array.from({length: noteCount}, () => random(TWO_PI)),
    });
  } else {
    const st = rowStates.get(key);
    if (st.phases.length !== noteCount) {
      st.phases = Array.from({length: noteCount}, () => random(TWO_PI));
    }
  }
  return rowStates.get(key);
}

// 클릭 토글
function mousePressed() {
  for (const r of rows) {
    if (isMouseIn(r.hitbox)) {
      const st = rowStates.get(r.key);
      st.active = !st.active;
      break;
    }
  }
}

// ---------- 유틸 ----------
function isMouseIn(box) {
  return mouseX >= box.x && mouseX <= box.x + box.w &&
         mouseY >= box.y && mouseY <= box.y + box.h;
}

function computeGlobalMaxLabelWidth(data) {
  let maxW = 0;
  for (const family of data) {
    for (const it of family.items) maxW = max(maxW, textWidth(it.name));
  }
  return ceil(maxW);
}

// ---------- 헤더 ----------
function drawHeaderHierarchy() {
  fill(ink);
  textFont('Georgia');

  textAlign(CENTER, BASELINE); textSize(40); textStyle(BOLD);
  const titleY = margin.top - 18;
  text("Symphony No.3 in F major, Op.90", width / 2, titleY);

  textSize(18); textStyle(ITALIC);
  const subtitleY = margin.top + 20;
  text("III. Poco allegretto", width / 2, subtitleY);

  const composerYOffset = 30;
  textAlign(RIGHT, TOP); textSize(16); textStyle(NORMAL);
  text("Johannes Brahms", width - margin.right, subtitleY + composerYOffset);
}

// ---------- 종이 질감 ----------
function drawPaperTexture() {
  push();
  blendMode(MULTIPLY);
  tint(255, PAPER_TINT);
  const s = max(width / paperImg.width, height / paperImg.height);
  const w = paperImg.width * s;
  const h = paperImg.height * s;
  const x = (width - w) / 2;
  const y = (height - h) / 2;
  image(paperImg, x, y, w, h);
  blendMode(BLEND);
  pop();
}
function drawPaperVignette() {
  noStroke();
  for (let i = 0; i < 32; i++) {
    const a = map(i, 0, 31, 12, 0);
    fill(200, 190, 170, a);
    rect(i, i, width - i*2, height - i*2);
  }
}
function drawPaperSpeckles() {
  noStroke();
  const n = floor((width * height) / 2200);
  for (let i = 0; i < n; i++) {
    fill(185, 175, 155, random(12, 22));
    circle(random(width), random(height), random(0.6, 1.6));
  }
}

// ---------- 악보 요소 (staffSpacing 기반 자동 스케일) ----------
function drawStaff(x, yCenter, w) {
  stroke(ink); strokeWeight(1);
  for (let i = 0; i < 5; i++) {
    const y = yCenter + (i - 2) * staffSpacing;
    line(x, y, x + w, y);
  }
  // 시작 이중 굵은 바라인
  strokeWeight(2.0);
  line(x - 10, yCenter - 2*staffSpacing, x - 10, yCenter + 2*staffSpacing);
  strokeWeight(1.2);
  line(x - 6,  yCenter - 2*staffSpacing, x - 6,  yCenter + 2*staffSpacing);
}

function drawSectionBracket(x, yTop, yBottom) {
  stroke(ink); strokeWeight(1.2);
  line(x + 6, yTop, x + 6, yBottom);
  noFill(); strokeWeight(1.6);
  const mid = (yTop + yBottom) / 2;
  bezier(x, yTop, x-18, yTop+12, x-18, mid-12, x, mid);
  bezier(x, mid, x-18, mid+12, x-18, yBottom-12, x, yBottom);
}

function drawClef(clef, x, yCenter) {
  // 14px일 때 treble≈38, alto/bass≈36이었음 → staffSpacing 비례
  const size = (clef === "treble") ? staffSpacing * 2.7
              : (clef === "alto") ? staffSpacing * 2.57
              : staffSpacing * 2.57;
  const yOff = (clef === "treble") ? -2 : (clef === "alto") ? -1 : 1;

  push();
  fill(ink); noStroke(); textAlign(LEFT, CENTER); textSize(40);
  const glyph = { treble:"𝄞", alto:"𝄡", bass:"𝄢" }[clef] || "𝄞";
  text(glyph, x, yCenter + yOff);
  pop();
  return x + 28;
}

function drawKeySignature(clef, x, yCenter, flats=1) {
  const fs = staffSpacing * 1.3; // 14→18px 정도
  push();
  fill(ink); noStroke(); textAlign(LEFT, CENTER); textSize(25);
  const flatLine = flatLineByClef[clef] ?? 2;
  for (let i = 0; i < flats; i++) {
    const y = yCenter + (flatLine - 2) * staffSpacing;
    text(FLAT, x + i*12, y + 1);
  }
  pop();
  return x + flats*12 + 6;
}

function drawTimeSignature(x, yCenter, top="3", bottom="4") {
  const fs = staffSpacing * 1.3; // 14→18px 정도
  push();
  fill(ink); noStroke(); textAlign(LEFT, CENTER); textSize(18);
  text(top, x, yCenter - staffSpacing*0.9);
  text(bottom, x, yCenter + staffSpacing*0.9);
  pop();
  return x + 16;
}

const pitchPattern = [0,1,2,1,3,4,2,0];
function drawAnimatedNotes(xStart, yCenter, count, state, amplitudePx, hz) {
  const t = millis() / 1000.0;
  const omega = TWO_PI * hz;
  stroke(ink); fill(ink);

  for (let i = 0; i < count; i++) {
    const x = xStart + i * noteSpacing;
    const pat = pitchPattern[i % pitchPattern.length];
    let yOnStaff = yCenter + (pat - 2) * staffSpacing;

    if (state.active) {
      const phase = state.phases[i % state.phases.length];
      yOnStaff += sin(omega * t + phase) * amplitudePx;
    }

    // 음표 머리
    push();
    translate(x, yOnStaff);
    rotate(radians(-15));
    ellipse(0, 0, noteSize * 1.2, noteSize);
    pop();

    // 꼬리
    const stemUp = pat >= 2;
    const stemX = x + (stemUp ? noteSize*0.5 : -noteSize*0.5);
    const stemY1 = yOnStaff;
    const stemY2 = stemY1 + (stemUp ? -stemLen : stemLen);
    line(stemX, stemY1, stemX, stemY2);
  }
}
