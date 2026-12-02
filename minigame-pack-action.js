// ==========================================
// 미니게임 팩 1: 액션 & 서바이벌 4종 (총 7종 라인업 확장!)
// 4. 🎈 영어 풍선 터뜨리기 (BALLOON_POP)
// 5. 🧊 무너지는 빙판 퀴즈 (ICE_TILE_DROP)
// 6. 👻 유령의 집 손전등 찾기 (GHOST_HUNT)
// 7. 🦈 상어 피하기 징검다리 (SHARK_BRIDGE)
// ==========================================
window.isActionPackMinigameActive = false;

let actionPackGroup = null;
let currentActionGameType = 'BALLOON_POP';
let actionSubPhase = 'INTRO'; // 'INTRO' | 'PLAY' | 'RESULT'
let actionPhaseTimer = 0;
let actionRoundTimer = 0;
let actionPlayers = {};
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

let sharkSteps = [];
let sharkFinMesh = null;
let sharkStepIndex = 0;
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
        const startX = (idx - (members.length - 1) / 2) * 1.8;
        const startZ = gameType === 'SHARK_BRIDGE' ? 5.5 : 1.5;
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
            score: 0,
            alive: true,
            stepProgress: 0
        };
    });

    // 게임별 무대 빌드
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
    document.getElementById('action-timer-text').textContent = meta.duration.toFixed(1);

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
// 4. 🎈 영어 풍선 터뜨리기 (BALLOON_POP)
// ==========================================
function setupBalloonArena() {
    scene.background = new THREE.Color(0x87ceeb);
    scene.fog = new THREE.Fog(0x87ceeb, 35, 100);
    balloonsList = [];
    balloonPromptIndex = 0;

    const floor = new THREE.Mesh(
        new THREE.CylinderGeometry(11, 11.5, 0.5, 36),
        new THREE.MeshStandardMaterial({ color: 0x7bed9f, roughness: 0.7 })
    );
    floor.position.y = -0.25;
    floor.receiveShadow = true;
    actionPackGroup.add(floor);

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
    // 셔플
    for (let i = choices.length - 1; i > 0; i--) {
        const j = Math.floor(nextSeededRandom() * (i + 1));
        [choices[i], choices[j]] = [choices[j], choices[i]];
    }

    choices.forEach((c, i) => {
        const bGroup = new THREE.Group();
        const bx = (i - 1) * 4.2;
        const bz = (nextSeededRandom() - 0.5) * 3.5;
        bGroup.position.set(bx, 2.3, bz);

        const sphere = new THREE.Mesh(
            new THREE.SphereGeometry(0.95, 20, 20),
            new THREE.MeshPhysicalMaterial({ color: c.color, roughness: 0.2, clearcoat: 0.9 })
        );
        sphere.scale.set(0.95, 1.15, 0.95);

        const labelPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(2.1, 1.05),
            new THREE.MeshBasicMaterial({ map: makeTextBadgeTexture(c.word, 'rgba(20,26,46,0.88)', '#ffffff', 64), transparent: true })
        );
        labelPlane.position.set(0, 1.45, 0);

        bGroup.add(sphere, labelPlane);
        actionPackGroup.add(bGroup);
        balloonsList.push({
            group: bGroup,
            word: c.word,
            isCorrect: c.isCorrect,
            popped: false,
            phase: i * 1.3
        });
    });
}

// ==========================================
// 5. 🧊 무너지는 빙판 퀴즈 (ICE_TILE_DROP)
// ==========================================
function setupIceTileArena() {
    scene.background = new THREE.Color(0x0a3d62);
    scene.fog = new THREE.Fog(0x0a3d62, 30, 90);
    iceTiles = [];
    iceWaveIndex = 0;
    iceWaveState = 'MOVE';

    const ocean = new THREE.Mesh(
        new THREE.PlaneGeometry(180, 180),
        new THREE.MeshStandardMaterial({ color: 0x1e3799, roughness: 0.3 })
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -4.5;
    actionPackGroup.add(ocean);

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
            new THREE.BoxGeometry(5.2, 0.7, 4.2),
            new THREE.MeshPhysicalMaterial({ color: 0x82ccdd, roughness: 0.18, clearcoat: 0.85 })
        );
        slab.position.y = -0.35;

        const sign = new THREE.Mesh(
            new THREE.PlaneGeometry(4.2, 2.1),
            new THREE.MeshBasicMaterial({ map: makeTextBadgeTexture(`OPTION ${idx + 1}`, '#141a2e', '#ffffff', 54) })
        );
        sign.rotation.x = -Math.PI / 2;
        sign.position.y = 0.02;

        tileGroup.add(slab, sign);
        actionPackGroup.add(tileGroup);
        iceTiles.push({
            group: tileGroup,
            sign,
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
        t.group.position.y = 0;
        t.sign.material.map = makeTextBadgeTexture(iceCurrentQ.opts[i], '#141a2e', '#ffd32a', 64);
        t.sign.material.needsUpdate = true;
    });
}

// ==========================================
// 6. 👻 유령의 집 손전등 찾기 (GHOST_HUNT)
// ==========================================
function setupGhostHuntArena() {
    scene.background = new THREE.Color(0x090a14);
    scene.fog = new THREE.Fog(0x090a14, 14, 42);
    ghostEntities = [];
    ghostTargetLetterIdx = 0;

    const floor = new THREE.Mesh(
        new THREE.BoxGeometry(16, 0.4, 14),
        new THREE.MeshStandardMaterial({ color: 0x2c2c54, roughness: 0.85 })
    );
    floor.position.y = -0.2;
    actionPackGroup.add(floor);

    ghostSpotlight = new THREE.PointLight(0xfff200, 2.6, 8.5);
    ghostSpotlight.position.set(0, 3.0, 0);
    actionPackGroup.add(ghostSpotlight);

    spawnGhostWordWave(0);
}

function spawnGhostWordWave(idx) {
    ghostEntities.forEach(g => actionPackGroup.remove(g.group));
    ghostEntities = [];
    ghostTargetLetterIdx = 0;

    const wObj = GHOST_WORDS[idx % GHOST_WORDS.length];
    currentGhostTargetWord = wObj;
    document.getElementById('action-question-title').textContent = `👻 영단어 유령 포획: "${wObj.ko}" (${wObj.en})`;
    document.getElementById('action-question-sub').textContent = `손전등을 비춰 [${wObj.en[0]}] 알파벳 유령부터 순서대로 터치하세요!`;

    wObj.en.split('').forEach((ch, i) => {
        const gGroup = new THREE.Group();
        const gx = (nextSeededRandom() - 0.5) * 11;
        const gz = (nextSeededRandom() - 0.5) * 9;
        gGroup.position.set(gx, 0.9, gz);

        const body = new THREE.Mesh(
            new THREE.SphereGeometry(0.65, 16, 16),
            new THREE.MeshStandardMaterial({ color: 0xf5f6fa, transparent: true, opacity: 0.85 })
        );
        const badge = new THREE.Mesh(
            new THREE.PlaneGeometry(1.4, 1.4),
            new THREE.MeshBasicMaterial({ map: makeTextBadgeTexture(ch, '#4834d4', '#ffd32a', 110), transparent: true })
        );
        badge.position.y = 1.15;

        gGroup.add(body, badge);
        actionPackGroup.add(gGroup);
        ghostEntities.push({
            group: gGroup,
            letter: ch,
            index: i,
            caught: false,
            vx: (nextSeededRandom() - 0.5) * 3.5,
            vz: (nextSeededRandom() - 0.5) * 3.5
        });
    });
}

// ==========================================
// 7. 🦈 상어 피하기 징검다리 (SHARK_BRIDGE)
// ==========================================
function setupSharkBridgeArena() {
    scene.background = new THREE.Color(0x38ada9);
    scene.fog = new THREE.Fog(0x38ada9, 32, 95);
    sharkSteps = [];
    sharkStepIndex = 0;

    const sea = new THREE.Mesh(
        new THREE.PlaneGeometry(200, 200),
        new THREE.MeshStandardMaterial({ color: 0x079992, roughness: 0.35 })
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -2.2;
    actionPackGroup.add(sea);

    const startDock = new THREE.Mesh(
        new THREE.BoxGeometry(9, 0.8, 3.2),
        new THREE.MeshStandardMaterial({ color: 0xd1ccc0 })
    );
    startDock.position.set(0, -0.4, 5.5);

    const goalDock = new THREE.Mesh(
        new THREE.BoxGeometry(9, 0.8, 3.2),
        new THREE.MeshStandardMaterial({ color: 0xffd32a })
    );
    goalDock.position.set(0, -0.4, -12.5);
    actionPackGroup.add(startDock, goalDock);

    sharkFinMesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.55, 1.35, 5),
        new THREE.MeshStandardMaterial({ color: 0x2f3542 })
    );
    sharkFinMesh.position.set(0, -1.7, -3);
    actionPackGroup.add(sharkFinMesh);

    for (let s = 0; s < 5; s++) {
        const qItem = SHARK_SPELLING_BANK[s % SHARK_SPELLING_BANK.length];
        const zPos = 2.4 - s * 2.9;

        const leftPad = new THREE.Mesh(
            new THREE.BoxGeometry(3.6, 0.45, 2.0),
            new THREE.MeshStandardMaterial({ color: 0x1e90ff })
        );
        leftPad.position.set(-2.3, -0.2, zPos);
        const leftSign = new THREE.Mesh(
            new THREE.PlaneGeometry(3.4, 1.6),
            new THREE.MeshBasicMaterial({ map: makeTextBadgeTexture(qItem.left, '#1e90ff', '#ffffff', 46) })
        );
        leftSign.rotation.x = -Math.PI / 2;
        leftSign.position.y = 0.24;
        leftPad.add(leftSign);

        const rightPad = new THREE.Mesh(
            new THREE.BoxGeometry(3.6, 0.45, 2.0),
            new THREE.MeshStandardMaterial({ color: 0xff4757 })
        );
        rightPad.position.set(2.3, -0.2, zPos);
        const rightSign = new THREE.Mesh(
            new THREE.PlaneGeometry(3.4, 1.6),
            new THREE.MeshBasicMaterial({ map: makeTextBadgeTexture(qItem.right, '#ff4757', '#ffffff', 46) })
        );
        rightSign.rotation.x = -Math.PI / 2;
        rightSign.position.y = 0.24;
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
// 공용 공격/점프 액션 & 동기화
// ==========================================
window.handleActionPackLocalAction = function(actionKind) {
    if (!window.isActionPackMinigameActive || actionSubPhase !== 'PLAY') return;
    const myId = window.myPlayerId || 'local';
    const me = actionPlayers[myId];
    if (!me || !me.alive) return;

    if (actionKind === 'JUMP' && me.isGrounded) {
        me.vy = 9.2;
        me.isGrounded = false;
        if (window.PartySound) window.PartySound.playSfx('jump');
    } else if (actionKind === 'SHOVE') {
        me.char.isShoving = false;
        me.char.shove();
        if (window.PartySound) window.PartySound.playSfx('shove');
    }

    if (currentActionGameType === 'BALLOON_POP') {
        balloonsList.forEach(b => {
            if (b.popped) return;
            const dist = Math.hypot(b.group.position.x - me.x, b.group.position.z - me.z);
            const heightDiff = Math.abs(b.group.position.y - (me.y + 1.2));
            if (dist < 1.85 && heightDiff < 1.9) {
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
            </div>
            <div class="text-right">
                <div class="font-black text-indigo-600 text-sm">${p.score}점 <span class="text-emerald-600">(+${earned} PT)</span></div>
                <div class="text-[11px] font-bold text-slate-500">누적 ${total} PT</div>
            </div>
        `;
        listEl.appendChild(row);
    });

    document.getElementById('action-winner-desc').textContent = `👑 ${winners.join(', ')}님이 우승했습니다!`;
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
// 프레임 업데이트 & 렌더링 루프
// ==========================================
window.updateAndRenderActionPackMinigame = function(dt, elapsed) {
    actionPhaseTimer += dt;
    actionRoundTimer += dt;

    const meta = ACTION_GAME_META[currentActionGameType];

    if (actionSubPhase === 'INTRO') {
        if (actionPhaseTimer >= 2.0 && !window._actionReadyPlayed) {
            window._actionReadyPlayed = true;
            document.getElementById('action-phase-banner').textContent = '✨ READY...';
            if (typeof window.showMinigameCountdown === 'function') window.showMinigameCountdown('READY...');
            if (window.PartySound) window.PartySound.playSfx('ready');
        }
        if (actionPhaseTimer >= 3.2) {
            window._actionReadyPlayed = false;
            actionSubPhase = 'PLAY';
            actionPhaseTimer = 0;
            actionRoundTimer = 0;
            document.getElementById('action-phase-banner').textContent = `${meta.icon} ${meta.koTitle} 진행 중!`;
            if (typeof window.showMinigameCountdown === 'function') window.showMinigameCountdown(`START! ${meta.icon}`);
            if (window.PartySound) window.PartySound.playSfx('start');
        }
        camera.position.lerp(new THREE.Vector3(0, 8.5, 13.5), 4 * dt);
        camera.lookAt(0, 1.2, -1);
        renderer.render(scene, camera);
        return;
    }

    if (actionSubPhase === 'PLAY') {
        const rem = Math.max(0, meta.duration - actionPhaseTimer);
        document.getElementById('action-timer-text').textContent = rem.toFixed(1);

        const myId = window.myPlayerId || 'local';
        const me = actionPlayers[myId];

        if (me && me.alive) {
            let mx = 0, mz = 0;
            if (keys.left) mx -= 1;
            if (keys.right) mx += 1;
            if (keys.up) mz -= 1;
            if (keys.down) mz += 1;
            const len = Math.hypot(mx, mz);
            if (len > 0) {
                mx /= len; mz /= len;
                me.x += mx * 6.5 * dt;
                me.z += mz * 6.5 * dt;
                me.rotY = Math.atan2(mx, mz);
            }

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
                b.group.position.y = 2.2 + Math.sin(elapsed * 3.2 + b.phase) * 0.45;
                if (me && me.alive) {
                    const dist = Math.hypot(b.group.position.x - me.x, b.group.position.z - me.z);
                    if (dist < 1.45 && me.y > 0.35) {
                        window.handleActionPackLocalAction('JUMP');
                    }
                }
            });
        } else if (currentActionGameType === 'ICE_TILE_DROP') {
            if (iceWaveState === 'MOVE') {
                const waveRem = Math.max(0, 6.0 - actionRoundTimer);
                document.getElementById('action-question-sub').textContent = `정답 빙판으로 이동하세요! (${waveRem.toFixed(1)}초 후 붕괴)`;
                if (actionRoundTimer >= 6.0) {
                    iceWaveState = 'DROP';
                    actionRoundTimer = 0;
                    const ansIdx = iceCurrentQ.ans;
                    iceTiles.forEach((t, i) => {
                        if (i !== ansIdx) {
                            t.fallen = true;
                        }
                    });
                    if (window.PartySound) window.PartySound.playSfx('wall_break');

                    if (me && me.alive) {
                        const ansTile = iceTiles[ansIdx];
                        const onAns = Math.abs(me.x - ansTile.x) < 2.7 && Math.abs(me.z - ansTile.z) < 2.2;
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
                        t.y -= 7.5 * dt;
                        t.group.position.y = t.y;
                    }
                });
                if (actionRoundTimer >= 2.2) {
                    const aliveCnt = Object.values(actionPlayers).filter(p => p.alive).length;
                    if (aliveCnt === 0 || iceWaveIndex + 1 >= ICE_QUIZ_BANK.length) {
                        finishActionPackResults();
                    } else {
                        loadIceQuizWave(iceWaveIndex + 1);
                    }
                }
            }
        } else if (currentActionGameType === 'GHOST_HUNT') {
            if (ghostSpotlight && me) {
                ghostSpotlight.position.set(me.x, 3.2, me.z);
            }
            ghostEntities.forEach(g => {
                if (g.caught) return;
                g.group.position.x += g.vx * dt;
                g.group.position.z += g.vz * dt;
                if (Math.abs(g.group.position.x) > 6.5) g.vx *= -1;
                if (Math.abs(g.group.position.z) > 5.5) g.vz *= -1;

                if (me && me.alive) {
                    const dist = Math.hypot(g.group.position.x - me.x, g.group.position.z - me.z);
                    if (dist < 1.35 && g.index === ghostTargetLetterIdx) {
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
            if (sharkFinMesh) {
                sharkFinMesh.position.x = Math.sin(elapsed * 2.4) * 5.5;
                sharkFinMesh.rotation.y = Math.cos(elapsed * 2.4) > 0 ? Math.PI / 2 : -Math.PI / 2;
            }
            if (me && me.alive) {
                sharkSteps.forEach(st => {
                    if (Math.abs(me.z - st.z) < 1.05 && me.y <= 0.15) {
                        const isLeft = me.x < 0;
                        const isCorrect = (isLeft && st.qItem.ans === 'LEFT') || (!isLeft && st.qItem.ans === 'RIGHT');
                        if (isCorrect) {
                            if (me.stepProgress <= st.stepIdx) {
                                me.stepProgress = st.stepIdx + 1;
                                me.score += 80;
                                if (window.PartySound) window.PartySound.playSfx('bomb_clear');
                                renderActionLiveScores();
                                if (me.stepProgress < sharkSteps.length) {
                                    const nextQ = sharkSteps[me.stepProgress].qItem;
                                    document.getElementById('action-question-title').textContent = `🦈 ${me.stepProgress + 1}단계 스펠링 징검다리: "${nextQ.ko}"`;
                                } else {
                                    me.score += 150;
                                    renderActionLiveScores();
                                    finishActionPackResults();
                                }
                            }
                        } else {
                            if (isLeft) { st.leftBroken = true; st.leftPad.visible = false; }
                            else { st.rightBroken = true; st.rightPad.visible = false; }
                            me.alive = false;
                            if (window.PartySound) window.PartySound.playSfx('fall');
                            renderActionLiveScores();
                        }
                    }
                });
            }
        }

        // 캐릭터 동기화 및 위치 반영
        Object.entries(actionPlayers).forEach(([pid, p]) => {
            if (pid === myId) {
                if (!p.alive) {
                    p.y -= 12 * dt;
                }
                if (window.syncActionPackPlayerState && window.currentRoomInfo && elapsed - lastActionSyncTime > 0.08) {
                    lastActionSyncTime = elapsed;
                    window.syncActionPackPlayerState(window.currentRoomInfo.code, {
                        x: p.x, y: p.y, z: p.z, rotY: p.rotY, score: p.score, alive: p.alive
                    });
                }
            } else {
                if (p.targetX !== undefined) p.x += (p.targetX - p.x) * 10 * dt;
                if (p.targetY !== undefined) p.y += (p.targetY - p.y) * 10 * dt;
                if (p.targetZ !== undefined) p.z += (p.targetZ - p.z) * 10 * dt;
            }
            p.char.group.position.set(p.x, p.y, p.z);
            p.char.group.rotation.y = p.rotY;
        });

        if (rem <= 0) {
            finishActionPackResults();
        }
    }

    if (currentActionGameType === 'SHARK_BRIDGE' && actionPlayers[window.myPlayerId || 'local']) {
        const me = actionPlayers[window.myPlayerId || 'local'];
        camera.position.lerp(new THREE.Vector3(0, 7.2, me.z + 8.5), 4 * dt);
        camera.lookAt(0, 0.5, me.z - 4.0);
    } else {
        camera.position.lerp(new THREE.Vector3(0, 9.5, 13.8), 4 * dt);
        camera.lookAt(0, 0.8, -0.5);
    }

    renderer.render(scene, camera);
};