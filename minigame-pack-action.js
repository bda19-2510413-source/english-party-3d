// ==========================================
// 미니게임 팩 1: 액션 & 서바이벌 4종 고퀄리티 에디션
// - 3.4초 시네마틱 카메라 인트로 + READY / START!
// - 걷기/점프/밀치기 애니메이션 + 실제 상대 밀치기 넉백 + 파동 이펙트
// - 게임별 3D 테마 배경(놀이공원/빙하/유령의 집/열대 바다 상어) 완비
// - 전원 탈락 시(1인 파티 포함) 대기 없이 즉시 종료
// ==========================================
window.isActionPackMinigameActive = false;

let actionPackGroup = null;
let currentActionGameType = 'BALLOON_POP';
let actionSubPhase = 'INTRO'; // 'INTRO' | 'PLAY' | 'RESULT'
let actionPhaseTimer = 0;
let actionRoundTimer = 0;
let actionPlayers = {};
let actionShoveWaves = [];
let actionAmbientParticles = [];
let lastActionSyncTime = 0;
let actionSeedRng = 12345;

// 게임별 전용 오브젝트
let balloonsList = [];
let currentBalloonPrompt = null;
let balloonPromptIndex = 0;

let iceTiles = [];
let iceWaveIndex = 0;
let iceWaveState = 'MOVE'; // 'MOVE' | 'DROP'
let iceCurrentQ = null;

let ghostEntities = [];
let currentGhostTargetWord = null;
let ghostTargetLetterIdx = 0;
let ghostSpotlight = null;
let ghostBeamCone = null;

let sharkSteps = [];
let sharkMeshes = [];
let currentSharkQ = null;

const ACTION_GAME_META = {
    BALLOON_POP:   { icon: '🎈', title: 'BALLOON POP',   koTitle: '영어 풍선 터뜨리기', duration: 30.0 },
    ICE_TILE_DROP: { icon: '🧊', title: 'ICE TILE DROP', koTitle: '무너지는 빙판 퀴즈', duration: 35.0 },
    GHOST_HUNT:    { icon: '👻', title: 'GHOST HUNT',    koTitle: '유령의 집 손전등 찾기', duration: 35.0 },
    SHARK_BRIDGE:  { icon: '🦈', title: 'SHARK BRIDGE',  koTitle: '상어 피하기 징검다리', duration: 35.0 }
};

const BALLOON_VOCAB = [
    { ko: '사과', en: 'APPLE', wrong: ['BANANA', 'GRAPE'] },
    { ko: '우주', en: 'SPACE', wrong: ['OCEAN', 'FOREST'] },
    { ko: '용기', en: 'BRAVE', wrong: ['LAZY', 'ANGRY'] },
    { ko: '도서관', en: 'LIBRARY', wrong: ['HOSPITAL', 'AIRPORT'] },
    { ko: '무지개', en: 'RAINBOW', wrong: ['THUNDER', 'SHADOW'] },
    { ko: '과학', en: 'SCIENCE', wrong: ['HISTORY', 'ARTIST'] },
    { ko: '거북이', en: 'TURTLE', wrong: ['RABBIT', 'MONKEY'] },
    { ko: '미래', en: 'FUTURE', wrong: ['PAST', 'MEMORY'] }
];

const ICE_QUIZ_BANK = [
    { q: 'She ___ to school every morning.', opts: ['go', 'goes', 'going', 'gone'], ans: 1 },
    { q: 'I ___ a movie with my friend yesterday.', opts: ['watch', 'watches', 'watched', 'watching'], ans: 2 },
    { q: 'There ___ three books on the desk.', opts: ['is', 'am', 'was', 'are'], ans: 3 },
    { q: 'He is good ___ playing soccer.', opts: ['at', 'on', 'to', 'with'], ans: 0 },
    { q: 'This box is ___ than that one.', opts: ['heavy', 'heavier', 'heaviest', 'more heavy'], ans: 1 }
];

const GHOST_WORDS = [
    { en: 'STAR', ko: '별' },
    { en: 'MOON', ko: '달' },
    { en: 'LAMP', ko: '램프' },
    { en: 'HERO', ko: '영웅' },
    { en: 'BOOK', ko: '책' }
];

const SHARK_SPELLING_BANK = [
    { ko: '방학 / 휴가', left: 'VACATION', right: 'VACASION', ans: 'LEFT' },
    { ko: '수요일', left: 'WENDSDAY', right: 'WEDNESDAY', ans: 'RIGHT' },
    { ko: '아름다운', left: 'BEAUTIFUL', right: 'BEATIFUL', ans: 'LEFT' },
    { ko: '초콜릿', left: 'CHOCLATE', right: 'CHOCOLATE', ans: 'RIGHT' },
    { ko: '코끼리', left: 'ELEPHANT', right: 'ELEFANT', ans: 'LEFT' }
];

function nextSeededRandom() {
    actionSeedRng = (actionSeedRng * 9301 + 49297) % 233280;
    return actionSeedRng / 233280;
}

function makeTextBadgeTexture(text, bgCss, textCss = '#ffffff', fontSize = 56) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bgCss;
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 12;
    ctx.strokeRect(12, 12, 488, 232);
    ctx.fillStyle = textCss;
    ctx.font = `900 ${fontSize}px "Fredoka", "Noto Sans KR", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 128);
    return new THREE.CanvasTexture(canvas);
}

function spawnActionShoveWave(pos, rotY) {
    if (!actionPackGroup) return;
    const waveGroup = new THREE.Group();
    waveGroup.position.copy(pos);
    waveGroup.rotation.y = rotY;
    const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.28, 0.52, 24),
        new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
    );
    waveGroup.add(ring);
    actionPackGroup.add(waveGroup);
    actionShoveWaves.push({ group: waveGroup, mat: ring.material, life: 0.28, maxLife: 0.28 });
}

// ==========================================
// 공통 진입 함수
// ==========================================
window.enterActionPackMinigame = function(gameType, seedNum) {
    if (window.isActionPackMinigameActive) return;
    window.isActionPackMinigameActive = true;
    currentActionGameType = gameType;
    actionSeedRng = Number(seedNum || 24680);

    const phaseMap = {
        BALLOON_POP: 'MINIGAME_BALLOON',
        ICE_TILE_DROP: 'MINIGAME_ICE',
        GHOST_HUNT: 'MINIGAME_GHOST',
        SHARK_BRIDGE: 'MINIGAME_SHARK'
    };
    gamePhase = phaseMap[gameType] || 'MINIGAME_BALLOON';
    actionSubPhase = 'INTRO';
    actionPhaseTimer = 0;
    actionRoundTimer = 0;
    actionShoveWaves = [];
    actionAmbientParticles = [];
    window._actionReadyPlayed = false;

    if (!actionPackGroup) {
        actionPackGroup = new THREE.Group();
        scene.add(actionPackGroup);
    }
    while (actionPackGroup.children.length > 0) {
        actionPackGroup.remove(actionPackGroup.children[0]);
    }
    actionPlayers = {};

    const members = (window.currentRoomInfo && window.currentRoomInfo.members.length > 0)
        ? window.currentRoomInfo.members
        : [{ id: window.myPlayerId || 'local', name: getPlayerNickname(), charType: selectedCharType, colorHex: selectedColorHex, isHost: true }];

    members.forEach((m, idx) => {
        const startX = (idx - (members.length - 1) / 2) * 1.65;
        const startZ = gameType === 'SHARK_BRIDGE' ? 5.6 : 1.8;
        const charObj = new JellyCharacter(
            m.charType || 'chameleon',
            m.colorHex !== undefined ? m.colorHex : 0x2ed573,
            startX,
            startZ,
            m.name || '플레이어',
            actionPackGroup
        );
        charObj.group.rotation.y = Math.PI;
        actionPlayers[m.id] = {
            member: m,
            char: charObj,
            x: startX,
            y: 0,
            z: startZ,
            vx: 0,
            vy: 0,
            vz: 0,
            rotY: Math.PI,
            isGrounded: true,
            walkTime: 0,
            score: 0,
            alive: true,
            stepProgress: 0,
            lastShoveEventId: 0
        };
    });

    // 게임별 고퀄리티 테마 무대 빌드
    if (gameType === 'BALLOON_POP') setupBalloonArena();
    else if (gameType === 'ICE_TILE_DROP') setupIceTileArena();
    else if (gameType === 'GHOST_HUNT') setupGhostHuntArena();
    else if (gameType === 'SHARK_BRIDGE') setupSharkBridgeArena();

    lobbyGroup.visible = false;
    partyRoomGroup.visible = false;
    if (bombGameGroup) bombGameGroup.visible = false;
    if (typeof wallGameGroup !== 'undefined' && wallGameGroup) wallGameGroup.visible = false;
    if (typeof rhythmGameGroup !== 'undefined' && rhythmGameGroup) rhythmGameGroup.visible = false;
    actionPackGroup.visible = true;

    const meta = ACTION_GAME_META[gameType];
    document.getElementById('party-room-hud').classList.add('hidden');
    document.getElementById('party-scoreboard-hud').classList.add('hidden');
    document.getElementById('action-pack-overlay').classList.remove('hidden');
    document.getElementById('action-result-panel').classList.add('hidden');
    document.getElementById('action-game-icon').textContent = meta.icon;
    document.getElementById('action-phase-banner').textContent = `🎬 OPENING: ${meta.koTitle}!`;
    document.getElementById('action-timer-text').textContent = 'INTRO';

    if (window.PartySound) {
        window.PartySound.playSfx('intro_fanfare');
        if (gameType === 'BALLOON_POP' || gameType === 'SHARK_BRIDGE') {
            window.PartySound.startWallBGM();
        } else {
            window.PartySound.startBombBGM();
        }
    }

    renderActionLiveScores();
};

// ==========================================
// 4. 🎈 영어 풍선 터뜨리기 (BALLOON_POP) - 축제 카니발 광장 배경
// ==========================================
function setupBalloonArena() {
    scene.background = new THREE.Color(0x87ceeb);
    scene.fog = new THREE.Fog(0x87ceeb, 42, 120);
    balloonsList = [];
    balloonPromptIndex = 0;

    // 잔디 광장 & 중앙 카니발 매트
    const floor = new THREE.Mesh(
        new THREE.CylinderGeometry(11.5, 12.2, 0.6, 48),
        new THREE.MeshStandardMaterial({ color: 0x7bed9f, roughness: 0.72 })
    );
    floor.position.y = -0.3;
    floor.receiveShadow = true;

    const innerRing = new THREE.Mesh(
        new THREE.CylinderGeometry(8.2, 8.2, 0.06, 48),
        new THREE.MeshStandardMaterial({ color: 0xfff2cc, roughness: 0.8 })
    );
    innerRing.position.y = 0.03;
    innerRing.receiveShadow = true;
    actionPackGroup.add(floor, innerRing);

    // 외곽 펜스 기둥 & 파티 가랜드
    const fenceColors = [0xff4757, 0xffd32a, 0x1e90ff, 0x2ed573];
    for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const px = Math.cos(ang) * 10.8;
        const pz = Math.sin(ang) * 10.8;
        const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.16, 0.2, 1.5, 10),
            new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
        );
        post.position.set(px, 0.75, pz);
        const cap = new THREE.Mesh(
            new THREE.SphereGeometry(0.24, 12, 12),
            new THREE.MeshStandardMaterial({ color: fenceColors[i % fenceColors.length] })
        );
        cap.position.set(px, 1.55, pz);
        actionPackGroup.add(post, cap);
    }

    // 원경 설산 & 구름 & 나무
    [
        { x: -24, z: -34, r: 14, h: 19, color: 0x8ea8db },
        { x: 4,   z: -38, r: 17, h: 24, color: 0x7c98d4 },
        { x: 26,  z: -32, r: 14, h: 18, color: 0x95afe0 }
    ].forEach(m => {
        const mBody = new THREE.Mesh(
            new THREE.ConeGeometry(m.r, m.h, 7),
            new THREE.MeshStandardMaterial({ color: m.color, flatShading: true })
        );
        mBody.position.set(m.x, m.h / 2 - 2, m.z);
        const snow = new THREE.Mesh(
            new THREE.ConeGeometry(m.r * 0.36, m.h * 0.36, 7),
            new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true })
        );
        snow.position.set(m.x, m.h - (m.h * 0.18) - 1.9, m.z);
        actionPackGroup.add(mBody, snow);
    });

    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    [
        { x: -16, y: 12, z: -20 }, { x: 15, y: 14, z: -22 }, { x: 0, y: 15, z: -28 }
    ].forEach(c => {
        const cl = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 1), cloudMat);
        cl.scale.set(1.9, 0.85, 1.1);
        cl.position.set(c.x, c.y, c.z);
        actionPackGroup.add(cl);
    });

    spawnBalloonWave(0);
}

function spawnBalloonWave(idx) {
    balloonsList.forEach(b => actionPackGroup.remove(b.group));
    balloonsList = [];

    const item = BALLOON_VOCAB[idx % BALLOON_VOCAB.length];
    currentBalloonPrompt = item;
    document.getElementById('action-question-title').textContent = `🎈 뜻에 맞는 풍선을 점프/펀치로 터뜨리세요: "${item.ko}"`;
    document.getElementById('action-question-sub').textContent = '정답 풍선 +100점  •  오답 풍선 -30점 (이동: WASD / 점프: Space / 펀치: 좌클릭)';

    const choices = [
        { word: item.en, isCorrect: true, color: 0xff4757 },
        { word: item.wrong[0], isCorrect: false, color: 0x1e90ff },
        { word: item.wrong[1], isCorrect: false, color: 0xffa502 }
    ];
    for (let i = choices.length - 1; i > 0; i--) {
        const j = Math.floor(nextSeededRandom() * (i + 1));
        [choices[i], choices[j]] = [choices[j], choices[i]];
    }

    choices.forEach((c, i) => {
        const bGroup = new THREE.Group();
        const bx = (i - 1) * 4.2;
        const bz = (nextSeededRandom() - 0.5) * 3.2;
        bGroup.position.set(bx, 2.25, bz);

        const sphere = new THREE.Mesh(
            new THREE.SphereGeometry(0.95, 22, 22),
            new THREE.MeshPhysicalMaterial({ color: c.color, roughness: 0.18, clearcoat: 0.95 })
        );
        sphere.scale.set(0.95, 1.16, 0.95);
        sphere.castShadow = true;

        // 풍선 꼭지 & 매달린 실
        const knot = new THREE.Mesh(
            new THREE.ConeGeometry(0.16, 0.22, 8),
            new THREE.MeshStandardMaterial({ color: c.color })
        );
        knot.position.y = -1.12;

        const stringLine = new THREE.Mesh(
            new THREE.CylinderGeometry(0.02, 0.02, 1.25, 6),
            new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        stringLine.position.y = -1.75;

        const labelPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(2.2, 1.05),
            new THREE.MeshBasicMaterial({ map: makeTextBadgeTexture(c.word, 'rgba(20,26,46,0.9)', '#ffffff', 64), transparent: true })
        );
        labelPlane.position.set(0, 1.5, 0);

        bGroup.add(sphere, knot, stringLine, labelPlane);
        actionPackGroup.add(bGroup);
        balloonsList.push({
            group: bGroup,
            baseX: bx,
            baseZ: bz,
            orbitRadius: 1.5 + nextSeededRandom() * 1.4,
            orbitSpeed: (0.85 + nextSeededRandom() * 0.65) * (i % 2 === 0 ? 1 : -1),
            word: c.word,
            isCorrect: c.isCorrect,
            popped: false,
            phase: i * 1.8
        });
    });
}

// ==========================================
// 5. 🧊 무너지는 빙판 퀴즈 (ICE_TILE_DROP) - 북극 빙하 바다 배경
// ==========================================
function setupIceTileArena() {
    scene.background = new THREE.Color(0x54a0ff);
    scene.fog = new THREE.Fog(0x54a0ff, 35, 110);
    iceTiles = [];
    iceWaveIndex = 0;
    iceWaveState = 'MOVE';

    // 수면을 빙판 바로 아래(-0.45)에 배치해 빙산이 바다 위에 자연스럽게 떠 있도록 구성
    const ocean = new THREE.Mesh(
        new THREE.PlaneGeometry(240, 240),
        new THREE.MeshStandardMaterial({ color: 0x0abde3, roughness: 0.25, metalness: 0.15 })
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.45;
    ocean.receiveShadow = true;
    actionPackGroup.add(ocean);

    // 수면 위에 떠 있는 빙산 & 물결 테두리
    [
        { x: -13, z: -11, r: 4.5, h: 6.5 },
        { x: 14,  z: -10, r: 5.0, h: 7.5 },
        { x: -15, z: 5,   r: 3.8, h: 4.8 },
        { x: 15,  z: 6,   r: 4.2, h: 5.2 },
        { x: 0,   z: -18, r: 7.0, h: 9.5 }
    ].forEach(berg => {
        const bGroup = new THREE.Group();
        bGroup.position.set(berg.x, -0.35, berg.z);

        const waterFoam = new THREE.Mesh(
            new THREE.RingGeometry(berg.r * 1.15, berg.r * 1.45, 24),
            new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
        );
        waterFoam.rotation.x = -Math.PI / 2;
        waterFoam.position.y = -0.06;

        const base = new THREE.Mesh(
            new THREE.CylinderGeometry(berg.r, berg.r * 1.25, 0.9, 7),
            new THREE.MeshStandardMaterial({ color: 0xdff9fb, roughness: 0.4 })
        );
        base.position.y = 0.25;

        const peak = new THREE.Mesh(
            new THREE.ConeGeometry(berg.r * 0.75, berg.h, 6),
            new THREE.MeshPhysicalMaterial({ color: 0xc7ecee, roughness: 0.2, clearcoat: 0.8, flatShading: true })
        );
        peak.position.y = 0.5 + berg.h / 2;
        bGroup.add(waterFoam, base, peak);
        actionPackGroup.add(bGroup);
    });

    // 눈송이 파티클
    const snowGeo = new THREE.SphereGeometry(0.08, 6, 6);
    const snowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = 0; i < 45; i++) {
        const flake = new THREE.Mesh(snowGeo, snowMat);
        flake.position.set((Math.random() - 0.5) * 24, Math.random() * 11, (Math.random() - 0.5) * 20);
        flake.userData = { vy: 1.5 + Math.random() * 1.5, phase: Math.random() * Math.PI * 2 };
        actionPackGroup.add(flake);
        actionAmbientParticles.push(flake);
    }

    const coords = [
        { x: -3.2, z: -2.2 },
        { x: 3.2,  z: -2.2 },
        { x: -3.2, z: 2.8 },
        { x: 3.2,  z: 2.8 }
    ];
    coords.forEach((pos, idx) => {
        const tileGroup = new THREE.Group();
        tileGroup.position.set(pos.x, 0, pos.z);

        const slab = new THREE.Mesh(
            new THREE.BoxGeometry(5.2, 0.75, 4.2),
            new THREE.MeshPhysicalMaterial({ color: 0x82ccdd, roughness: 0.16, clearcoat: 0.9 })
        );
        slab.position.y = -0.375;
        slab.receiveShadow = true;

        const rim = new THREE.Mesh(
            new THREE.BoxGeometry(5.32, 0.18, 4.32),
            new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
        );
        rim.position.y = -0.06;

        const sign = new THREE.Mesh(
            new THREE.PlaneGeometry(4.3, 2.2),
            new THREE.MeshBasicMaterial({ map: makeTextBadgeTexture(`OPTION ${idx + 1}`, '#141a2e', '#ffffff', 54) })
        );
        sign.rotation.x = -Math.PI / 2;
        sign.position.y = 0.04;

        tileGroup.add(slab, rim, sign);
        actionPackGroup.add(tileGroup);
        iceTiles.push({
            group: tileGroup,
            sign,
            baseX: pos.x,
            baseZ: pos.z,
            x: pos.x,
            z: pos.z,
            y: 0,
            fallen: false
        });
    });

    loadIceQuizWave(0);
}

function loadIceQuizWave(idx) {
    iceWaveIndex = idx;
    iceWaveState = 'MOVE';
    actionRoundTimer = 0;
    iceCurrentQ = ICE_QUIZ_BANK[idx % ICE_QUIZ_BANK.length];

    document.getElementById('action-question-title').textContent = `🧊 Q${idx + 1}. ${iceCurrentQ.q}`;
    document.getElementById('action-question-sub').textContent = '정답 빙판 위로 올라가세요! 6초 뒤 오답 빙판이 가라앉습니다!';

    iceTiles.forEach((t, i) => {
        t.fallen = false;
        t.y = 0;
        t.group.position.set(t.baseX, 0, t.baseZ);
        t.group.rotation.set(0, 0, 0);
        t.sign.material.map = makeTextBadgeTexture(iceCurrentQ.opts[i], '#141a2e', '#ffd32a', 64);
        t.sign.material.needsUpdate = true;
    });
}

// ==========================================
// 6. 👻 유령의 집 손전등 찾기 (GHOST_HUNT) - 고딕 저택 홀 배경
// ==========================================
function setupGhostHuntArena() {
    scene.background = new THREE.Color(0x0b0c1a);
    scene.fog = new THREE.Fog(0x0b0c1a, 18, 52);
    ghostEntities = [];
    ghostTargetLetterIdx = 0;

    // 저택 나무 바닥 & 중앙 카펫
    const floor = new THREE.Mesh(
        new THREE.BoxGeometry(16, 0.4, 14),
        new THREE.MeshStandardMaterial({ color: 0x3d2c2e, roughness: 0.8 })
    );
    floor.position.y = -0.2;
    floor.receiveShadow = true;

    const rug = new THREE.Mesh(
        new THREE.BoxGeometry(10, 0.04, 8),
        new THREE.MeshStandardMaterial({ color: 0x6f1e51, roughness: 0.9 })
    );
    rug.position.y = 0.02;
    actionPackGroup.add(floor, rug);

    // 저택 뒷벽 & 좌우 벽 + 달빛 창문 + 촛대 기둥
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x2c2c54, roughness: 0.85 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(16.4, 6.5, 0.4), wallMat);
    backWall.position.set(0, 3.25, -7.1);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.5, 14.4), wallMat);
    leftWall.position.set(-8.1, 3.25, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.5, 14.4), wallMat);
    rightWall.position.set(8.1, 3.25, 0);
    actionPackGroup.add(backWall, leftWall, rightWall);

    [-4.2, 4.2].forEach(wx => {
        const winFrame = new THREE.Mesh(
            new THREE.BoxGeometry(2.4, 3.2, 0.15),
            new THREE.MeshStandardMaterial({ color: 0x1e272e })
        );
        winFrame.position.set(wx, 3.4, -6.88);
        const moonPane = new THREE.Mesh(
            new THREE.PlaneGeometry(2.0, 2.8),
            new THREE.MeshBasicMaterial({ color: 0x70a1ff })
        );
        moonPane.position.set(wx, 3.4, -6.79);
        actionPackGroup.add(winFrame, moonPane);
    });

    [
        { x: -7.2, z: -6.2 }, { x: 7.2, z: -6.2 }, { x: -7.2, z: 6.2 }, { x: 7.2, z: 6.2 }
    ].forEach(cp => {
        const stand = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.32, 2.2, 10),
            new THREE.MeshStandardMaterial({ color: 0x2f3542 })
        );
        stand.position.set(cp.x, 1.1, cp.z);

        const flame = new THREE.Mesh(
            new THREE.SphereGeometry(0.24, 10, 10),
            new THREE.MeshBasicMaterial({ color: 0xffa502 })
        );
        flame.position.set(cp.x, 2.35, cp.z);

        const pLight = new THREE.PointLight(0xff9f43, 0.85, 11);
        pLight.position.set(cp.x, 2.6, cp.z);
        actionPackGroup.add(stand, flame, pLight);
    });

    // 플레이어를 따라다니는 손전등 스포트라이트 & 빛 원뿔
    ghostSpotlight = new THREE.PointLight(0xfff2cc, 2.4, 10.5);
    ghostSpotlight.position.set(0, 3.2, 1.8);

    ghostBeamCone = new THREE.Mesh(
        new THREE.ConeGeometry(2.6, 4.2, 24, 1, true),
        new THREE.MeshBasicMaterial({
            color: 0xfff2cc,
            transparent: true,
            opacity: 0.14,
            side: THREE.DoubleSide,
            depthWrite: false
        })
    );
    ghostBeamCone.position.set(0, 2.1, 1.8);
    actionPackGroup.add(ghostSpotlight, ghostBeamCone);

    spawnGhostWordWave(0);
}

function spawnGhostWordWave(wordIdx) {
    ghostEntities.forEach(g => actionPackGroup.remove(g.group));
    ghostEntities = [];
    ghostTargetLetterIdx = 0;

    const wordObj = GHOST_WORDS[wordIdx % GHOST_WORDS.length];
    currentGhostTargetWord = wordObj;
    document.getElementById('action-question-title').textContent = `👻 알파벳 유령을 순서대로 포획하세요: "${wordObj.ko}" (${wordObj.en})`;
    document.getElementById('action-question-sub').textContent = `첫 번째 알파벳 유령 [${wordObj.en[0]}]를 손전등으로 비춰 터치하세요!`;

    wordObj.en.split('').forEach((ch, i) => {
        const gGroup = new THREE.Group();
        const gx = (nextSeededRandom() - 0.5) * 12.0;
        const gz = (nextSeededRandom() - 0.5) * 9.5;
        gGroup.position.set(gx, 0.95, gz);

        // 입체 유령 3D 메시 (반구 머리 + 물결 스커트 + 프릴 + 양팔 + 장난꾸러기 혀 + 빛나는 눈)
        const ghostMat = new THREE.MeshPhysicalMaterial({
            color: 0xf5f6fa,
            emissive: 0x4834d4,
            emissiveIntensity: 0.22,
            transparent: true,
            opacity: 0.88,
            roughness: 0.25
        });

        const headDome = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), ghostMat);
        headDome.position.y = 0.25;

        const skirtBody = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.74, 0.85, 20, 1, true), ghostMat);
        skirtBody.position.y = -0.15;

        for (let f = 0; f < 6; f++) {
            const fAng = (f / 6) * Math.PI * 2;
            const frill = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 8), ghostMat);
            frill.rotation.x = Math.PI;
            frill.position.set(Math.cos(fAng) * 0.52, -0.68, Math.sin(fAng) * 0.52);
            gGroup.add(frill);
        }

        [-1, 1].forEach(side => {
            const arm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), ghostMat);
            arm.scale.set(1.45, 0.65, 0.75);
            arm.position.set(side * 0.76, 0.08, 0.15);
            arm.rotation.z = side * 0.45;
            gGroup.add(arm);
        });

        const tongue = new THREE.Mesh(
            new THREE.SphereGeometry(0.14, 10, 10),
            new THREE.MeshStandardMaterial({ color: 0xff4757, roughness: 0.3 })
        );
        tongue.scale.set(0.9, 1.3, 0.6);
        tongue.position.set(0.06, -0.02, 0.58);

        const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd32a });
        const pupilMat = new THREE.MeshBasicMaterial({ color: 0x141a2e });
        [-0.22, 0.22].forEach(ex => {
            const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), eyeMat);
            eye.position.set(ex, 0.24, 0.54);
            const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), pupilMat);
            pupil.position.set(ex, 0.24, 0.63);
            gGroup.add(eye, pupil);
        });

        const badge = new THREE.Mesh(
            new THREE.PlaneGeometry(1.4, 1.4),
            new THREE.MeshBasicMaterial({ map: makeTextBadgeTexture(ch, '#4834d4', '#ffd32a', 110), transparent: true })
        );
        badge.position.y = 1.45;

        gGroup.add(headDome, skirtBody, tongue, badge);
        actionPackGroup.add(gGroup);
        ghostEntities.push({
            group: gGroup,
            bodyMat: ghostMat,
            letter: ch,
            index: i,
            caught: false,
            vx: (nextSeededRandom() - 0.5) * 4.2,
            vz: (nextSeededRandom() - 0.5) * 4.2,
            phase: i * 1.1,
            phaseOutTimer: 0
        });
    });
}

// ==========================================
// 7. 🦈 상어 피하기 징검다리 (SHARK_BRIDGE) - 열대 바다 & 상어떼 배경
// ==========================================
function setupSharkBridgeArena() {
    scene.background = new THREE.Color(0x54a0ff);
    scene.fog = new THREE.Fog(0x54a0ff, 38, 115);
    sharkSteps = [];
    sharkMeshes = [];

    const sea = new THREE.Mesh(
        new THREE.PlaneGeometry(240, 240),
        new THREE.MeshStandardMaterial({ color: 0x0abde3, roughness: 0.32, metalness: 0.12 })
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -1.6;
    actionPackGroup.add(sea);

    // 좌우 야자수 열대 섬 장식
    [
        { x: -13, z: -3, r: 4.5, treeCol: 0x2ed573 },
        { x: 13,  z: -5, r: 4.8, treeCol: 0x1dd1a1 }
    ].forEach(isl => {
        const islGroup = new THREE.Group();
        islGroup.position.set(isl.x, -1.5, isl.z);

        const sand = new THREE.Mesh(
            new THREE.CylinderGeometry(isl.r * 0.85, isl.r * 1.25, 1.2, 16),
            new THREE.MeshStandardMaterial({ color: 0xf6e58d, roughness: 0.85 })
        );
        sand.position.y = 0.4;

        const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.38, 3.6, 8),
            new THREE.MeshStandardMaterial({ color: 0x845422 })
        );
        trunk.position.y = 2.4;

        const leaves = new THREE.Mesh(
            new THREE.DodecahedronGeometry(1.8, 1),
            new THREE.MeshStandardMaterial({ color: isl.treeCol, roughness: 0.6 })
        );
        leaves.scale.set(1.4, 0.65, 1.4);
        leaves.position.y = 4.3;

        islGroup.add(sand, trunk, leaves);
        actionPackGroup.add(islGroup);
    });

    // 출발 부두 & 결승 보물섬 아치
    const startDock = new THREE.Mesh(
        new THREE.BoxGeometry(9.2, 0.8, 3.2),
        new THREE.MeshStandardMaterial({ color: 0xd1ccc0, roughness: 0.7 })
    );
    startDock.position.set(0, -0.4, 5.5);

    const goalDock = new THREE.Mesh(
        new THREE.BoxGeometry(9.2, 0.8, 3.4),
        new THREE.MeshStandardMaterial({ color: 0xffd32a, roughness: 0.45 })
    );
    goalDock.position.set(0, -0.4, -12.5);

    [-4.1, 4.1].forEach(px => {
        const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.25, 3.2, 10),
            new THREE.MeshStandardMaterial({ color: 0xff4757 })
        );
        post.position.set(px, 1.6, -12.5);
        actionPackGroup.add(post);
    });
    const goalBanner = new THREE.Mesh(
        new THREE.BoxGeometry(8.8, 0.9, 0.35),
        new THREE.MeshBasicMaterial({ map: makeTextBadgeTexture('🏆 GOAL! TREASURE ISLAND 🏆', '#ff4757', '#ffffff', 42) })
    );
    goalBanner.position.set(0, 3.1, -12.5);
    actionPackGroup.add(startDock, goalDock, goalBanner);

    // 수면 위로 삼각형 등지느러미 + 물결 링만 보이도록 배치
    [-1.0, -5.5, -9.5].forEach((sz, idx) => {
        const shark = new THREE.Group();
        shark.position.set(0, -1.58, sz);

        const dorsalFin = new THREE.Mesh(
            new THREE.ConeGeometry(0.55, 1.35, 4),
            new THREE.MeshStandardMaterial({ color: 0x2f3640, roughness: 0.35 })
        );
        dorsalFin.scale.set(1.25, 1.0, 0.32);
        dorsalFin.rotation.z = -0.22;
        dorsalFin.position.set(0, 0.58, 0);

        const rippleRing = new THREE.Mesh(
            new THREE.RingGeometry(0.55, 0.85, 20),
            new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
        );
        rippleRing.rotation.x = -Math.PI / 2;
        rippleRing.position.y = 0.03;

        shark.add(dorsalFin, rippleRing);
        actionPackGroup.add(shark);
        sharkMeshes.push({ group: shark, speed: 2.0 + idx * 0.45, phase: idx * 2.1, range: 6.4 });
    });

    for (let s = 0; s < 5; s++) {
        const qItem = SHARK_SPELLING_BANK[s % SHARK_SPELLING_BANK.length];
        const zPos = 2.4 - s * 2.9;

        const leftPad = new THREE.Mesh(
            new THREE.BoxGeometry(3.6, 0.48, 2.05),
            new THREE.MeshStandardMaterial({ color: 0x1e90ff, roughness: 0.35 })
        );
        leftPad.position.set(-2.3, -0.2, zPos);
        const leftSign = new THREE.Mesh(
            new THREE.PlaneGeometry(3.4, 1.65),
            new THREE.MeshBasicMaterial({ map: makeTextBadgeTexture(qItem.left, '#1e90ff', '#ffffff', 46) })
        );
        leftSign.rotation.x = -Math.PI / 2;
        leftSign.position.y = 0.25;
        leftPad.add(leftSign);

        const rightPad = new THREE.Mesh(
            new THREE.BoxGeometry(3.6, 0.48, 2.05),
            new THREE.MeshStandardMaterial({ color: 0xff4757, roughness: 0.35 })
        );
        rightPad.position.set(2.3, -0.2, zPos);
        const rightSign = new THREE.Mesh(
            new THREE.PlaneGeometry(3.4, 1.65),
            new THREE.MeshBasicMaterial({ map: makeTextBadgeTexture(qItem.right, '#ff4757', '#ffffff', 46) })
        );
        rightSign.rotation.x = -Math.PI / 2;
        rightSign.position.y = 0.25;
        rightPad.add(rightSign);

        actionPackGroup.add(leftPad, rightPad);
        sharkSteps.push({
            stepIdx: s,
            z: zPos,
            qItem,
            leftPad,
            rightPad,
            leftBroken: false,
            rightBroken: false
        });
    }

    currentSharkQ = SHARK_SPELLING_BANK[0];
    document.getElementById('action-question-title').textContent = `🦈 1단계 스펠링 징검다리: "${currentSharkQ.ko}"`;
    document.getElementById('action-question-sub').textContent = '올바른 철자 징검다리 위로 점프해서 전진하세요! 틀리면 부서집니다!';
}

// ==========================================
// 공용 공격/점프/밀치기 액션 & 동기화
// ==========================================
window.handleActionPackLocalAction = function(actionKind) {
    if (!window.isActionPackMinigameActive || actionSubPhase !== 'PLAY') return;
    const myId = window.myPlayerId || 'local';
    const me = actionPlayers[myId];
    if (!me || !me.alive) return;

    if (actionKind === 'JUMP' && me.isGrounded) {
        me.vy = 9.4;
        me.isGrounded = false;
        if (window.PartySound) window.PartySound.playSfx('jump');
    } else if (actionKind === 'SHOVE') {
        me.char.isShoving = false;
        me.char.shove();
        if (window.PartySound) window.PartySound.playSfx('shove');

        const forward = new THREE.Vector3(Math.sin(me.rotY), 0, Math.cos(me.rotY));
        me.vx += forward.x * 4.2;
        me.vz += forward.z * 4.2;
        const wavePos = new THREE.Vector3(me.x, me.y + 0.9, me.z).add(forward.clone().multiplyScalar(0.95));
        spawnActionShoveWave(wavePos, me.rotY);

        let hitTargetId = '';
        let pushVx = 0, pushVz = 0;

        Object.entries(actionPlayers).forEach(([pid, target]) => {
            if (pid === myId || !target.alive) return;
            const dx = target.x - me.x;
            const dz = target.z - me.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 2.35) {
                const nx = dist > 0.01 ? dx / dist : forward.x;
                const nz = dist > 0.01 ? dz / dist : forward.z;
                if (nx * forward.x + nz * forward.z > 0.1) {
                    hitTargetId = pid;
                    pushVx = forward.x * 12.5;
                    pushVz = forward.z * 12.5;
                    target.vx += pushVx;
                    target.vz += pushVz;
                    target.vy = 4.2;
                    target.isGrounded = false;
                }
            }
        });

        if (window.syncActionPackPlayerState && window.currentRoomInfo) {
            window.syncActionPackPlayerState(window.currentRoomInfo.code, {
                x: me.x, y: me.y, z: me.z, rotY: me.rotY,
                score: me.score, alive: me.alive,
                shoveEventId: Date.now(),
                shoveTargetId: hitTargetId,
                shoveVx: pushVx,
                shoveVz: pushVz
            });
        }
    }

    if (currentActionGameType === 'BALLOON_POP') {
        balloonsList.forEach(b => {
            if (b.popped) return;
            const dist = Math.hypot(b.group.position.x - me.x, b.group.position.z - me.z);
            const heightDiff = Math.abs(b.group.position.y - (me.y + 1.2));
            if (dist < 1.95 && heightDiff < 2.0) {
                b.popped = true;
                b.group.visible = false;
                if (b.isCorrect) {
                    me.score += 100;
                    if (window.PartySound) window.PartySound.playSfx('bomb_clear');
                    balloonPromptIndex += 1;
                    setTimeout(() => {
                        if (window.isActionPackMinigameActive && actionSubPhase === 'PLAY') {
                            spawnBalloonWave(balloonPromptIndex);
                        }
                    }, 220);
                } else {
                    me.score = Math.max(0, me.score - 30);
                    if (window.PartySound) window.PartySound.playSfx('wrong');
                }
                renderActionLiveScores();
            }
        });
    }
};

window.onActionPackPlayersUpdated = function(playersState) {
    if (!window.isActionPackMinigameActive || !playersState) return;
    const myId = window.myPlayerId || 'local';
    Object.entries(playersState).forEach(([pid, st]) => {
        const p = actionPlayers[pid];
        if (!p || pid === myId) return;
        if (st.x !== undefined) p.targetX = st.x;
        if (st.y !== undefined) p.targetY = st.y;
        if (st.z !== undefined) p.targetZ = st.z;
        if (st.rotY !== undefined) p.rotY = st.rotY;
        if (st.score !== undefined) p.score = st.score;
        if (st.alive !== undefined) p.alive = st.alive;

        if (st.shoveEventId && st.shoveEventId !== p.lastShoveEventId) {
            p.lastShoveEventId = st.shoveEventId;
            p.char.group.rotation.y = p.rotY;
            p.char.isShoving = false;
            p.char.shove();
            const fwd = new THREE.Vector3(Math.sin(p.rotY), 0, Math.cos(p.rotY));
            spawnActionShoveWave(new THREE.Vector3(p.x, p.y + 0.9, p.z).add(fwd.multiplyScalar(0.95)), p.rotY);

            if (st.shoveTargetId === myId && actionPlayers[myId] && actionPlayers[myId].alive) {
                actionPlayers[myId].vx += (st.shoveVx || 0);
                actionPlayers[myId].vz += (st.shoveVz || 0);
                actionPlayers[myId].vy = 4.2;
                actionPlayers[myId].isGrounded = false;
            }
        }
    });
    renderActionLiveScores();
};

function renderActionLiveScores() {
    const box = document.getElementById('action-live-scores');
    if (!box) return;
    box.innerHTML = '';
    Object.values(actionPlayers).forEach(p => {
        const badge = document.createElement('div');
        badge.className = `glass-panel rounded-full px-3.5 py-1 text-xs font-black flex items-center gap-1.5 shadow ${p.alive ? 'text-slate-800' : 'text-slate-400 line-through'}`;
        badge.innerHTML = `<span>${p.member.emoji || '🎮'} ${p.member.name}</span><span class="text-emerald-600">${p.score}점</span>`;
        box.appendChild(badge);
    });
}

function checkAllPlayersEliminated() {
    const list = Object.values(actionPlayers);
    if (list.length === 0) return false;
    return list.every(p => !p.alive);
}

function finishActionPackResults() {
    if (actionSubPhase === 'RESULT') return;
    actionSubPhase = 'RESULT';
    if (window.PartySound) {
        window.PartySound.stopBGM();
        window.PartySound.playSfx('win');
    }

    const meta = ACTION_GAME_META[currentActionGameType];
    document.getElementById('action-phase-banner').textContent = `🏆 ${meta.koTitle} 최종 결과!`;
    document.getElementById('action-result-title').textContent = `${meta.icon} ${meta.koTitle} 결과!`;

    const sorted = Object.values(actionPlayers).sort((a, b) => {
        if (a.alive !== b.alive) return a.alive ? -1 : 1;
        return b.score - a.score;
    });

    const rankPointTable = [10, 7, 5, 3, 2];
    const awardedPointsMap = {};
    const rankDisplayMap = {};
    const winners = [];

    let currentRank = 1;
    sorted.forEach((p, idx) => {
        if (idx > 0 && (p.alive !== sorted[idx - 1].alive || p.score < sorted[idx - 1].score)) {
            currentRank = idx + 1;
        }
        rankDisplayMap[p.member.id] = currentRank;
        awardedPointsMap[p.member.id] = rankPointTable[currentRank - 1] || 2;
        if (currentRank === 1) winners.push(p.member.name);
    });

    if (typeof window.awardMinigamePoints === 'function') {
        window.awardMinigamePoints(awardedPointsMap);
    }

    const listEl = document.getElementById('action-ranking-list');
    listEl.innerHTML = '';
    sorted.forEach(p => {
        const rNum = rankDisplayMap[p.member.id] || 1;
        const isFirst = rNum === 1;
        const earned = awardedPointsMap[p.member.id] || 0;
        const total = window.getMemberTotalPoints ? window.getMemberTotalPoints(p.member.id) : earned;
        const row = document.createElement('div');
        row.className = `flex items-center justify-between px-4 py-2.5 rounded-2xl border-2 ${isFirst ? 'bg-amber-50 border-amber-400' : 'bg-slate-100 border-slate-200'}`;
        row.innerHTML = `
            <div class="flex items-center gap-2">
                <span class="font-black text-base ${isFirst ? 'text-amber-600' : 'text-slate-500'}">${rNum}등</span>
                <span class="font-black text-slate-800">${p.member.name}</span>
                <span class="text-[11px] font-bold px-2 py-0.5 rounded-full ${p.alive ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'}">
                    ${p.alive ? '🎉 생존' : '💦 탈락'}
                </span>
            </div>
            <div class="text-right">
                <div class="font-black text-indigo-600 text-sm">${p.score}점 <span class="text-emerald-600">(+${earned} PT)</span></div>
                <div class="text-[11px] font-bold text-slate-500">누적 ${total} PT</div>
            </div>
        `;
        listEl.appendChild(row);
    });

    document.getElementById('action-winner-desc').textContent = `👑 ${winners.join(', ')}님이 1위를 차지했습니다!`;
    document.getElementById('action-result-panel').classList.remove('hidden');

    if (window.syncPlayerMinigameFinished && window.currentRoomInfo) {
        window.syncPlayerMinigameFinished(window.currentRoomInfo.code);
    }

    const isHost = !window.currentRoomInfo || window.currentRoomInfo.role === 'HOST';
    const nextBtn = document.getElementById('action-next-round-btn');
    const waitEl = document.getElementById('action-guest-next-wait');
    const totalMembers = window.currentRoomInfo ? window.currentRoomInfo.members.length : 1;
    const isFinalRound = window.currentRoomInfo && (window.currentRoomInfo.currentRound >= window.currentRoomInfo.totalRounds);

    if (isHost) {
        nextBtn.classList.remove('hidden');
        if (totalMembers > 1) {
            nextBtn.disabled = true;
            nextBtn.classList.add('opacity-50', 'cursor-not-allowed');
            nextBtn.textContent = '⏳ 다른 파티원 결과 집계 대기 중...';
        } else {
            nextBtn.disabled = false;
            nextBtn.classList.remove('opacity-50', 'cursor-not-allowed');
            nextBtn.textContent = isFinalRound ? '최종 시상식 이동! 🏆' : '파티 룸으로 돌아가기 🛋️';
        }
        waitEl.classList.add('hidden');
    } else {
        nextBtn.classList.add('hidden');
        waitEl.classList.remove('hidden');
    }
}

function finishActionPackMinigameToRoom() {
    const nextBtn = document.getElementById('action-next-round-btn');
    if (nextBtn && nextBtn.disabled) return;
    window.hasPlayedFirstRound = true;
    const isFinalRound = window.currentRoomInfo && (window.currentRoomInfo.currentRound >= window.currentRoomInfo.totalRounds);

    if (isFinalRound) {
        if (window.syncStartAwardCeremony && window.currentRoomInfo) {
            window.syncStartAwardCeremony(window.currentRoomInfo.code);
        }
        window.exitActionPackMinigameToRoom(true);
        return;
    }

    let nextRound = 2;
    if (window.currentRoomInfo) {
        window.currentRoomInfo.currentRound = (window.currentRoomInfo.currentRound || 1) + 1;
        nextRound = window.currentRoomInfo.currentRound;
    }
    if (window.syncReturnToPartyRoom && window.currentRoomInfo) {
        window.syncReturnToPartyRoom(window.currentRoomInfo.code, nextRound);
    }
    window.exitActionPackMinigameToRoom(false);
}

window.exitActionPackMinigameToRoom = function(goToCeremony = false) {
    window.hasPlayedFirstRound = true;
    window.isActionPackMinigameActive = false;
    if (window.PartySound) window.PartySound.stopBGM();
    document.getElementById('action-pack-overlay').classList.add('hidden');
    if (actionPackGroup) actionPackGroup.visible = false;
    if (goToCeremony && typeof window.enterAwardCeremony === 'function') {
        window.enterAwardCeremony();
    } else {
        startPartySequence();
    }
};

// ==========================================
// 캐릭터 걷기/점프/밀치기 애니메이션 업데이트 헬퍼
// ==========================================
function animateActionPackCharacter(p, dt, elapsed, isMoving) {
    const ch = p.char;
    if (ch.isShoving) {
        ch.shoveTimer -= dt;
        const progress = 1 - Math.max(0, ch.shoveTimer / 0.34);
        const punchCurve = Math.sin(progress * Math.PI);
        ch.bodyPivot.rotation.x = punchCurve * 0.42;
        ch.bodyPivot.position.z = punchCurve * 0.24;
        ch.leftArm.rotation.x = -punchCurve * 1.45;
        ch.rightArm.rotation.x = -punchCurve * 1.45;
        ch.leftArm.rotation.z = 0.4 - punchCurve * 0.35;
        ch.rightArm.rotation.z = -0.4 + punchCurve * 0.35;
        ch.leftArm.position.z = 0.05 + punchCurve * 0.38;
        ch.rightArm.position.z = 0.05 + punchCurve * 0.38;
        ch.bodyPivot.scale.set(1 - punchCurve * 0.12, 1 - punchCurve * 0.08, 1 + punchCurve * 0.22);

        if (ch.shoveTimer <= 0) {
            ch.isShoving = false;
            ch.bodyPivot.rotation.x = 0;
            ch.bodyPivot.position.z = 0;
            ch.leftArm.rotation.x = 0;
            ch.rightArm.rotation.x = 0;
            ch.leftArm.rotation.z = 0.4;
            ch.rightArm.rotation.z = -0.4;
            ch.leftArm.position.z = 0.05;
            ch.rightArm.position.z = 0.05;
            ch.bodyPivot.scale.set(1, 1, 1);
        }
    } else if (!p.alive) {
        ch.leftArm.rotation.z = 2.5;
        ch.rightArm.rotation.z = -2.5;
        ch.group.rotation.x += 5.5 * dt;
    } else if (!p.isGrounded || p.y > 0.06) {
        // 공중 점프 포즈
        ch.bodyPivot.scale.set(0.92, 1.12, 0.92);
        ch.leftArm.rotation.z = 1.9;
        ch.rightArm.rotation.z = -1.9;
    } else if (isMoving) {
        p.walkTime += dt * 15;
        const bounce = Math.abs(Math.sin(p.walkTime));
        ch.bodyPivot.position.y = bounce * 0.15;
        ch.bodyPivot.scale.set(1 + bounce * 0.08, 1 - bounce * 0.1, 1 + bounce * 0.08);
        ch.leftLeg.position.z = Math.sin(p.walkTime) * 0.22;
        ch.rightLeg.position.z = -Math.sin(p.walkTime) * 0.22;
        ch.leftArm.rotation.x = -Math.sin(p.walkTime) * 0.55;
        ch.rightArm.rotation.x = Math.sin(p.walkTime) * 0.55;
        ch.leftArm.rotation.z = 0.4;
        ch.rightArm.rotation.z = -0.4;
    } else {
        const idleWave = Math.sin(elapsed * 3.5 + p.x) * 0.035;
        ch.bodyPivot.position.y = idleWave;
        ch.bodyPivot.scale.set(1 - idleWave, 1 + idleWave, 1 - idleWave);
        ch.leftLeg.position.z = 0;
        ch.rightLeg.position.z = 0;
        ch.leftArm.rotation.x = 0;
        ch.rightArm.rotation.x = 0;
        ch.leftArm.rotation.z = 0.4;
        ch.rightArm.rotation.z = -0.4;
    }
}

// ==========================================
// 프레임 업데이트 & 렌더링 루프
// ==========================================
window.updateAndRenderActionPackMinigame = function(dt, elapsed) {
    actionPhaseTimer += dt;
    actionRoundTimer += dt;

    const meta = ACTION_GAME_META[currentActionGameType];

    // 밀치기 파동 이펙트 업데이트
    for (let i = actionShoveWaves.length - 1; i >= 0; i--) {
        const eff = actionShoveWaves[i];
        eff.life -= dt;
        if (eff.life <= 0) {
            actionPackGroup.remove(eff.group);
            actionShoveWaves.splice(i, 1);
        } else {
            const ratio = 1 - eff.life / eff.maxLife;
            eff.group.scale.setScalar(1 + ratio * 2.3);
            eff.mat.opacity = (1 - ratio) * 0.92;
        }
    }

    // 빙판 눈송이 등 환경 파티클
    actionAmbientParticles.forEach(p => {
        p.position.y -= p.userData.vy * dt;
        p.position.x += Math.sin(elapsed * 2 + p.userData.phase) * 0.5 * dt;
        if (p.position.y < -3.5) p.position.y = 10.5;
    });

    // 상어떼 유영 애니메이션
    sharkMeshes.forEach(sh => {
        const x = Math.sin(elapsed * sh.speed + sh.phase) * sh.range;
        const dir = Math.cos(elapsed * sh.speed + sh.phase);
        sh.group.position.x = x;
        sh.group.rotation.y = dir >= 0 ? 0 : Math.PI;
    });

    // ------------------------------------------
    // 1. 시네마틱 오프닝 인트로 (3.4초)
    // ------------------------------------------
    if (actionSubPhase === 'INTRO') {
        const introT = Math.min(1, actionPhaseTimer / 3.4);
        const orbit = (1 - introT) * 1.15;

        if (currentActionGameType === 'SHARK_BRIDGE') {
            camera.position.set(
                Math.sin(orbit) * 8.5,
                5.5 + introT * 2.2,
                -6.0 + introT * 19.5
            );
            camera.lookAt(0, 0.4, -2.5);
        } else {
            camera.position.set(
                Math.sin(orbit) * 11.5,
                6.2 + introT * 3.3,
                Math.cos(orbit) * 13.8
            );
            camera.lookAt(0, 1.0, -0.5);
        }

        Object.values(actionPlayers).forEach(p => animateActionPackCharacter(p, dt, elapsed, false));

        if (actionPhaseTimer >= 2.1 && !window._actionReadyPlayed) {
            window._actionReadyPlayed = true;
            document.getElementById('action-phase-banner').textContent = '✨ READY...';
            if (typeof window.showMinigameCountdown === 'function') window.showMinigameCountdown('READY...');
            if (window.PartySound) window.PartySound.playSfx('ready');
        }
        if (actionPhaseTimer >= 3.4) {
            window._actionReadyPlayed = false;
            actionSubPhase = 'PLAY';
            actionPhaseTimer = 0;
            actionRoundTimer = 0;
            document.getElementById('action-phase-banner').textContent = `${meta.icon} ${meta.koTitle} 진행 중!`;
            if (typeof window.showMinigameCountdown === 'function') window.showMinigameCountdown(`START! ${meta.icon}`);
            if (window.PartySound) window.PartySound.playSfx('start');
        }
        renderer.render(scene, camera);
        return;
    }

    // ------------------------------------------
    // 2. 메인 플레이 루프
    // ------------------------------------------
    if (actionSubPhase === 'PLAY') {
        const rem = Math.max(0, meta.duration - actionPhaseTimer);
        document.getElementById('action-timer-text').textContent = rem.toFixed(1);

        const myId = window.myPlayerId || 'local';
        const me = actionPlayers[myId];
        let localMoving = false;

        if (me && me.alive) {
            let mx = 0, mz = 0;
            if (keys.left) mx -= 1;
            if (keys.right) mx += 1;
            if (keys.up) mz -= 1;
            if (keys.down) mz += 1;
            const len = Math.hypot(mx, mz);
            if (len > 0) {
                localMoving = true;
                mx /= len; mz /= len;
                me.x += mx * 6.5 * dt;
                me.z += mz * 6.5 * dt;
                me.rotY = Math.atan2(mx, mz);
            }

            // 밀치기 넉백 물리 적용
            me.x += me.vx * dt;
            me.z += me.vz * dt;
            me.vx *= Math.pow(0.04, dt);
            me.vz *= Math.pow(0.04, dt);

            // 중력 & 착지
            me.vy -= 22 * dt;
            me.y += me.vy * dt;
            if (me.y <= 0 && me.alive) {
                me.y = 0;
                me.vy = 0;
                me.isGrounded = true;
            }

            me.x = Math.max(-7.2, Math.min(7.2, me.x));
            me.z = Math.max(-13.0, Math.min(6.8, me.z));
        }

        // 게임별 전용 판정 로직
        if (currentActionGameType === 'BALLOON_POP') {
            balloonsList.forEach(b => {
                if (b.popped) return;
                const angle = elapsed * b.orbitSpeed + b.phase;
                b.group.position.x = b.baseX + Math.cos(angle) * b.orbitRadius;
                b.group.position.z = b.baseZ + Math.sin(angle) * b.orbitRadius;
                b.group.position.y = 2.25 + Math.sin(elapsed * 3.5 + b.phase) * 0.42;
                if (me && me.alive) {
                    const dist = Math.hypot(b.group.position.x - me.x, b.group.position.z - me.z);
                    if (dist < 1.6 && me.y > 0.35) {
                        window.handleActionPackLocalAction('JUMP');
                    }
                }
            });
        } else if (currentActionGameType === 'ICE_TILE_DROP') {
            if (iceWaveState === 'MOVE') {
                const waveRem = Math.max(0, 6.0 - actionRoundTimer);
                document.getElementById('action-question-sub').textContent = `정답 빙판으로 이동하세요! (${waveRem.toFixed(1)}초 후 붕괴 / 좌클릭 밀치기!)`;

                // 붕괴 직전 1.5초 오답 빙판 흔들림 예고
                if (waveRem < 1.5) {
                    const ansIdx = iceCurrentQ.ans;
                    iceTiles.forEach((t, i) => {
                        if (i !== ansIdx) {
                            t.group.position.x = t.baseX + Math.sin(elapsed * 45) * 0.08;
                        }
                    });
                }

                if (actionRoundTimer >= 6.0) {
                    iceWaveState = 'DROP';
                    actionRoundTimer = 0;
                    const ansIdx = iceCurrentQ.ans;
                    iceTiles.forEach((t, i) => {
                        t.group.position.x = t.baseX;
                        if (i !== ansIdx) t.fallen = true;
                    });
                    if (window.PartySound) window.PartySound.playSfx('wall_break');

                    if (me && me.alive) {
                        const ansTile = iceTiles[ansIdx];
                        const onAns = Math.abs(me.x - ansTile.baseX) < 2.75 && Math.abs(me.z - ansTile.baseZ) < 2.25;
                        if (onAns) {
                            me.score += 100;
                            renderActionLiveScores();
                        } else {
                            me.alive = false;
                            if (window.PartySound) window.PartySound.playSfx('fall');
                            renderActionLiveScores();
                        }
                    }
                }
            } else {
                iceTiles.forEach(t => {
                    if (t.fallen) {
                        t.y -= 8.0 * dt;
                        t.group.position.y = t.y;
                        t.group.rotation.z += 0.6 * dt;
                    }
                });
                if (actionRoundTimer >= 2.0) {
                    if (checkAllPlayersEliminated() || iceWaveIndex + 1 >= ICE_QUIZ_BANK.length) {
                        finishActionPackResults();
                        return;
                    } else {
                        loadIceQuizWave(iceWaveIndex + 1);
                    }
                }
            }
        } else if (currentActionGameType === 'GHOST_HUNT') {
            if (ghostSpotlight && me) {
                ghostSpotlight.position.set(me.x, 3.2, me.z);
            }
            if (ghostBeamCone && me) {
                ghostBeamCone.position.set(me.x, 2.1, me.z);
            }
            ghostEntities.forEach(g => {
                if (g.caught) return;
                g.group.position.x += g.vx * dt;
                g.group.position.z += g.vz * dt;
                g.group.position.y = 0.95 + Math.sin(elapsed * 4 + g.phase) * 0.22;
                g.group.rotation.y = Math.atan2(g.vx, g.vz);

                // 벽 통과(Phase-through) 기믹: 방 외곽 벽을 뚫고 반대편 벽에서 불쑥 나타남!
                const wallLimitX = 8.4;
                const wallLimitZ = 7.4;
                const nearWall = Math.abs(g.group.position.x) > 7.1 || Math.abs(g.group.position.z) > 6.1;
                if (nearWall) {
                    g.bodyMat.opacity = 0.35;
                } else {
                    g.bodyMat.opacity = 0.88;
                }

                if (g.group.position.x > wallLimitX) g.group.position.x = -wallLimitX;
                else if (g.group.position.x < -wallLimitX) g.group.position.x = wallLimitX;

                if (g.group.position.z > wallLimitZ) g.group.position.z = -wallLimitZ;
                else if (g.group.position.z < -wallLimitZ) g.group.position.z = wallLimitZ;

                if (me && me.alive) {
                    const dist = Math.hypot(g.group.position.x - me.x, g.group.position.z - me.z);
                    if (dist < 1.4 && g.index === ghostTargetLetterIdx) {
                        g.caught = true;
                        g.group.visible = false;
                        me.score += 50;
                        ghostTargetLetterIdx += 1;
                        if (window.PartySound) window.PartySound.playSfx('bomb_clear');
                        renderActionLiveScores();

                        if (ghostTargetLetterIdx >= currentGhostTargetWord.en.length) {
                            me.score += 100;
                            renderActionLiveScores();
                            const nextIdx = (GHOST_WORDS.indexOf(currentGhostTargetWord) + 1) % GHOST_WORDS.length;
                            spawnGhostWordWave(nextIdx);
                        } else {
                            const nextCh = currentGhostTargetWord.en[ghostTargetLetterIdx];
                            document.getElementById('action-question-sub').textContent = `다음 알파벳 유령 [${nextCh}]를 찾아 터치하세요!`;
                        }
                    }
                }
            });
        } else if (currentActionGameType === 'SHARK_BRIDGE') {
            if (me && me.alive) {
                // 결승 보물섬(z <= -11.0) 도착 시 즉시 클리어
                if (me.z <= -11.0) {
                    me.score += 150;
                    renderActionLiveScores();
                    finishActionPackResults();
                    return;
                }

                // 징검다리 간 바다 틈새 추락 체크 (출발 부두 z > 3.9, 결승 부두 z < -10.8 제외)
                if (me.z <= 3.9 && me.z >= -10.8 && me.y <= 0.08) {
                    let onValidPad = false;
                    sharkSteps.forEach(st => {
                        if (Math.abs(me.z - st.z) < 1.15) {
                            const isLeft = me.x < -0.35 && me.x > -4.2;
                            const isRight = me.x > 0.35 && me.x < 4.2;
                            if (isLeft || isRight) {
                                const isCorrect = (isLeft && st.qItem.ans === 'LEFT') || (isRight && st.qItem.ans === 'RIGHT');
                                if (isCorrect) {
                                    onValidPad = true;
                                    if (me.stepProgress <= st.stepIdx) {
                                        me.stepProgress = st.stepIdx + 1;
                                        me.score += 80;
                                        if (window.PartySound) window.PartySound.playSfx('bomb_clear');
                                        renderActionLiveScores();
                                        if (me.stepProgress < sharkSteps.length) {
                                            const nextQ = sharkSteps[me.stepProgress].qItem;
                                            document.getElementById('action-question-title').textContent = `🦈 ${me.stepProgress + 1}단계 스펠링 징검다리: "${nextQ.ko}"`;
                                        } else {
                                            document.getElementById('action-question-title').textContent = '🏆 마지막 점프! 앞쪽 황금 보물섬으로 뛰어내리세요!';
                                        }
                                    }
                                } else {
                                    if (isLeft) { st.leftBroken = true; st.leftPad.visible = false; }
                                    else { st.rightBroken = true; st.rightPad.visible = false; }
                                }
                            }
                        }
                    });

                    if (!onValidPad) {
                        me.alive = false;
                        if (window.PartySound) window.PartySound.playSfx('fall');
                        renderActionLiveScores();
                    }
                }
            }
        }

        // 캐릭터 동기화, 위치 및 걷기/점프/밀치기 모션 반영
        Object.entries(actionPlayers).forEach(([pid, p]) => {
            let isMoving = false;
            if (pid === myId) {
                isMoving = localMoving;
                if (!p.alive) {
                    p.y -= 9.5 * dt;
                }
                if (window.syncActionPackPlayerState && window.currentRoomInfo && elapsed - lastActionSyncTime > 0.08) {
                    lastActionSyncTime = elapsed;
                    window.syncActionPackPlayerState(window.currentRoomInfo.code, {
                        x: p.x, y: p.y, z: p.z, rotY: p.rotY, score: p.score, alive: p.alive
                    });
                }
            } else {
                const dx = (p.targetX !== undefined ? p.targetX : p.x) - p.x;
                const dz = (p.targetZ !== undefined ? p.targetZ : p.z) - p.z;
                isMoving = Math.hypot(dx, dz) > 0.04;
                if (p.targetX !== undefined) p.x += dx * 10 * dt;
                if (p.targetY !== undefined) p.y += (p.targetY - p.y) * 10 * dt;
                if (p.targetZ !== undefined) p.z += dz * 10 * dt;
            }
            p.char.group.position.set(p.x, p.y, p.z);
            p.char.group.rotation.y = p.rotY;
            animateActionPackCharacter(p, dt, elapsed, isMoving);
        });

        // 전원 탈락 시(1인 파티에서 1명 죽었을 때 포함) 즉시 종료!
        if (checkAllPlayersEliminated()) {
            setTimeout(() => {
                if (window.isActionPackMinigameActive && actionSubPhase === 'PLAY') {
                    finishActionPackResults();
                }
            }, 450);
            return;
        }

        if (rem <= 0) {
            finishActionPackResults();
        }
    }

    if (currentActionGameType === 'SHARK_BRIDGE' && actionPlayers[window.myPlayerId || 'local']) {
        const me = actionPlayers[window.myPlayerId || 'local'];
        const camZ = Math.max(-4.5, me.z + 8.5);
        camera.position.lerp(new THREE.Vector3(0, 7.2, camZ), 4 * dt);
        camera.lookAt(0, 0.4, camZ - 12.5);
    } else {
        camera.position.lerp(new THREE.Vector3(0, 9.5, 13.8), 4 * dt);
        camera.lookAt(0, 0.8, -0.5);
    }

    renderer.render(scene, camera);
};
