const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let width, height;
function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// ================= ЗВУКОВОЙ ДВИЖОК =================
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;
let soundEnabled = true;

function initAudio() {
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
}

function toggleSound() {
    soundEnabled = !soundEnabled;
    document.getElementById('sound-btn').innerText = soundEnabled ? '🔊' : '🔇';
}

const SFX = {
    jump() {
        if (!soundEnabled) return;
        initAudio();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(160, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(420, audioCtx.currentTime + 0.14);
        gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.14);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.14);
    },
    hit(isHeadshot = false) {
        if (!soundEnabled) return;
        initAudio();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = isHeadshot ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(isHeadshot ? 150 : 190, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(35, audioCtx.currentTime + (isHeadshot ? 0.32 : 0.15));
        gain.gain.setValueAtTime(isHeadshot ? 0.35 : 0.25, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + (isHeadshot ? 0.32 : 0.15));
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + (isHeadshot ? 0.32 : 0.15));
    },
    bounce() {
        if (!soundEnabled) return;
        initAudio();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(90, audioCtx.currentTime + 0.08);
        gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.08);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.08);
    },
    whistle(double = false) {
        if (!soundEnabled) return;
        initAudio();
        const playTone = (startTime, duration) => {
            const osc = audioCtx.createOscillator();
            const lfo = audioCtx.createOscillator();
            const lfoGain = audioCtx.createGain();
            const gain = audioCtx.createGain();

            lfo.frequency.value = 38;
            lfoGain.gain.value = 140;
            lfo.connect(lfoGain);
            lfoGain.connect(osc.frequency);

            osc.type = 'sine';
            osc.frequency.setValueAtTime(2800, startTime);

            gain.gain.setValueAtTime(0.01, startTime);
            gain.gain.linearRampToValueAtTime(0.16, startTime + 0.03);
            gain.gain.setValueAtTime(0.16, startTime + duration - 0.04);
            gain.gain.linearRampToValueAtTime(0.01, startTime + duration);

            osc.connect(gain);
            gain.connect(audioCtx.destination);

            lfo.start(startTime);
            osc.start(startTime);
            lfo.stop(startTime + duration);
            osc.stop(startTime + duration);
        };
        const now = audioCtx.currentTime;
        if (double) {
            playTone(now, 0.14);
            playTone(now + 0.2, 0.28);
        } else {
            playTone(now, 0.35);
        }
    },
    score() {
        if (!soundEnabled) return;
        initAudio();
        const notes = [523.25, 659.25, 783.99];
        notes.forEach((freq, idx) => {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            const start = audioCtx.currentTime + idx * 0.08;
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, start);
            gain.gain.setValueAtTime(0.2, start);
            gain.gain.exponentialRampToValueAtTime(0.01, start + 0.25);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(start);
            osc.stop(start + 0.25);
        });
    },
    win() {
        if (!soundEnabled) return;
        initAudio();
        const notes = [523.25, 659.25, 783.99, 1046.50];
        notes.forEach((freq, idx) => {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            const start = audioCtx.currentTime + idx * 0.11;
            const dur = idx === 3 ? 0.5 : 0.15;
            osc.type = 'square';
            osc.frequency.setValueAtTime(freq, start);
            gain.gain.setValueAtTime(0.14, start);
            gain.gain.exponentialRampToValueAtTime(0.01, start + dur);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(start);
            osc.stop(start + dur);
        });
    }
};

// ================= СОСТОЯНИЕ ИГРЫ =================
let currentGame = '';
let currentMode = '';
let gameActive = false;
let roundEnding = false;
let p1Score = 0;
let p2Score = 0;
let winScore = 5;

let gravity = 0.5;
let players = [];
let ball = null;
let hoops = [];
let goals = [];
let particles = [];
let snowFlakes = [];
let roundModifier = {};
let fieldType = {};
let aiTimer = 0;

const FIELD_TYPES = [
    { id: 'normal', name: 'Стандартная арена', friction: 0.80, bounceMult: 1.0, gravMult: 1.0, floorColor: '#2d6a4f', skyTop: '#1b263b', skyBot: '#415a77' },
    { id: 'ice', name: '❄️ Скользкий лёд', friction: 0.975, bounceMult: 1.05, gravMult: 1.0, floorColor: '#90e0ef', skyTop: '#03045e', skyBot: '#0077b6' },
    { id: 'trampoline', name: '🎪 Батутное поле', friction: 0.82, bounceMult: 1.45, gravMult: 0.95, floorColor: '#7209b7', skyTop: '#240046', skyBot: '#5a189a' },
    { id: 'mud', name: '🟤 Вязкая грязь', friction: 0.55, bounceMult: 0.55, gravMult: 1.08, floorColor: '#582f0e', skyTop: '#333d29', skyBot: '#656d4a' },
    { id: 'space', name: '🚀 Космическая станция', friction: 0.88, bounceMult: 1.15, gravMult: 0.52, floorColor: '#495057', skyTop: '#0b090a', skyBot: '#161a1d' }
];

// ================= МЕНЮ И НАВИГАЦИЯ =================
function showMainMenu() {
    gameActive = false;
    document.getElementById('main-menu').classList.remove('hidden');
    document.getElementById('mode-menu').classList.add('hidden');
    document.getElementById('gameover-menu').classList.add('hidden');
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('touch-zones').classList.add('hidden');
    document.getElementById('modifier-banner').classList.add('hidden');
    document.getElementById('event-banner').classList.add('hidden');
}

function selectGame(game) {
    initAudio();
    currentGame = game;
    document.getElementById('main-menu').classList.add('hidden');
    document.getElementById('mode-menu').classList.remove('hidden');
    
    const title = document.getElementById('selected-game-title');
    const btnContainer = document.getElementById('mode-buttons');
    btnContainer.innerHTML = '';

    if (game === 'basket') {
        title.innerText = '🏀 БАСКЕТБОЛ: РЕЖИМ';
        btnContainer.innerHTML = `
            <button class="blue" onclick="startGame('1p')">1 Игрок (против Бота)</button>
            <button onclick="startGame('2p')">2 Игрока (на одном экране)</button>
            <button class="red" onclick="startGame('crazy')">Безумный Рандом (1P)</button>
        `;
    } else if (game === 'box') {
        title.innerText = '🥊 БОКС: РЕЖИМ';
        btnContainer.innerHTML = `
            <button class="blue" onclick="startGame('1p')">Классика (Нокаут в голову)</button>
            <button onclick="startGame('2p')">2 Игрока (на одном экране)</button>
            <button class="red" onclick="startGame('ironfist')">🦾 Железный кулак (Выстрел)</button>
            <button class="red" onclick="startGame('crazy')">Хаос-Бокс (1P)</button>
        `;
    } else if (game === 'soccer') {
        title.innerText = '⚽ ФУТБОЛ: РЕЖИМ';
        btnContainer.innerHTML = `
            <button class="blue" onclick="startGame('1p')">Матч против Бота (до 5)</button>
            <button class="green" onclick="startGame('2p')">2 Игрока (на одном экране)</button>
            <button class="red" onclick="startGame('golden')">Золотой гол (до 1 гола)</button>
            <button class="red" onclick="startGame('crazy')">Безумный футбол (1P)</button>
        `;
    }
}

function startGame(mode) {
    initAudio();
    currentMode = mode;
    p1Score = 0;
    p2Score = 0;
    winScore = (mode === 'golden') ? 1 : 5;
    updateScoreUI();

    document.getElementById('mode-menu').classList.add('hidden');
    document.getElementById('gameover-menu').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('touch-zones').classList.remove('hidden');
    document.getElementById('modifier-banner').classList.remove('hidden');

    const zLeft = document.getElementById('zone-left');
    const zRight = document.getElementById('zone-right');
    if (currentMode === '2p') {
        zLeft.innerText = 'Игрок 1 (Тап: Вперёд | Свайп: Назад)';
        zRight.innerText = 'Игрок 2 (Тап: Вперёд | Свайп: Назад)';
    } else {
        zLeft.innerText = 'ТАП: ВПЕРЁД | СВАЙП НАЗАД (или левый край): ОТСКОК';
        zRight.innerText = '';
    }

    initRound();
    gameActive = true;
    requestAnimationFrame(gameLoop);
}

function restartMatch() {
    startGame(currentMode);
}

function showEventBanner(text) {
    const banner = document.getElementById('event-banner');
    banner.innerText = text;
    banner.classList.remove('hidden');
    setTimeout(() => {
        banner.classList.add('hidden');
    }, 1100);
}

// ================= ГЕНЕРАЦИЯ РАУНДА И МОДИФИКАТОРОВ =================
function generateModifiers() {
    fieldType = FIELD_TYPES[Math.floor(Math.random() * FIELD_TYPES.length)];

    snowFlakes = [];
    if (fieldType.id === 'ice') {
        for (let i = 0; i < 45; i++) {
            snowFlakes.push({
                x: Math.random() * width,
                y: Math.random() * height,
                r: 2 + Math.random() * 3,
                vy: 1 + Math.random() * 2
            });
        }
    }

    const basketMods = [
        { name: 'Обычный мяч', grav: 0.48, ballSize: 18, hoopRadius: 44, hoopHeight: 0.56, armLen: 46 },
        { name: 'Огромный мяч и огромные кольца!', grav: 0.46, ballSize: 34, hoopRadius: 76, hoopHeight: 0.54, armLen: 48 },
        { name: 'Длинные руки!', grav: 0.48, ballSize: 18, hoopRadius: 46, hoopHeight: 0.56, armLen: 82 },
        { name: 'Широкие кольца!', grav: 0.48, ballSize: 18, hoopRadius: 68, hoopHeight: 0.56, armLen: 48 }
    ];

    const boxMods = [
        { name: 'Классический бой (Удар в голову = Победа)', grav: 0.54, armLen: 56, punchPower: 25, bigHead: false, ironFist: currentMode === 'ironfist' },
        { name: 'Длинные руки!', grav: 0.54, armLen: 95, punchPower: 25, bigHead: false, ironFist: currentMode === 'ironfist' },
        { name: 'Большие головы!', grav: 0.54, armLen: 58, punchPower: 25, bigHead: true, ironFist: currentMode === 'ironfist' },
        { name: '🦾 Реактивные перчатки!', grav: 0.54, armLen: 60, punchPower: 100, bigHead: false, ironFist: true }
    ];

    const soccerMods = [
        { name: 'Классический матч', grav: 0.50, ballSize: 20, ballBounce: 0.80, goalHeight: 135, goalWidth: 55, bigHead: false },
        { name: 'Пляжный мяч и большие ворота!', grav: 0.42, ballSize: 40, ballBounce: 0.88, goalHeight: 205, goalWidth: 75, bigHead: false },
        { name: 'Головастики!', grav: 0.50, ballSize: 20, ballBounce: 0.85, goalHeight: 140, goalWidth: 55, bigHead: true },
        { name: 'Широкие ворота!', grav: 0.50, ballSize: 20, ballBounce: 0.80, goalHeight: 195, goalWidth: 70, bigHead: false }
    ];

    let list = currentGame === 'basket' ? basketMods : (currentGame === 'box' ? boxMods : soccerMods);
    if (currentMode === 'crazy') {
        roundModifier = list[Math.floor(Math.random() * (list.length - 1)) + 1];
    } else {
        roundModifier = list[Math.floor(Math.random() * list.length)];
    }

    gravity = roundModifier.grav * fieldType.gravMult;
    document.getElementById('modifier-banner').innerText = `${fieldType.name} | 🎲 ${roundModifier.name}`;
}

function initRound() {
    roundEnding = false;
    particles = [];
    generateModifiers();
    SFX.whistle(false);

    const floorY = height - 60;

    players = [
        {
            id: 1,
            x: width * 0.28,
            y: floorY - 40,
            vx: 0,
            vy: 0,
            angle: 0,
            vAngle: 0,
            color: '#2ec4b6',
            armAngle: -0.5,
            legAngle: 0,
            isAction: false,
            hp: 100,
            grounded: true,
            facing: 1,
            fistDist: 0,
            fistFlying: false
        },
        {
            id: 2,
            x: width * 0.72,
            y: floorY - 40,
            vx: 0,
            vy: 0,
            angle: 0,
            vAngle: 0,
            color: '#e71d36',
            armAngle: -0.5,
            legAngle: 0,
            isAction: false,
            hp: 100,
            grounded: true,
            facing: -1,
            fistDist: 0,
            fistFlying: false
        }
    ];

    hoops = [];
    goals = [];
    ball = null;

    if (currentGame === 'basket') {
        ball = {
            x: width / 2,
            y: height * 0.22,
            vx: (Math.random() - 0.5) * 4,
            vy: 0,
            r: roundModifier.ballSize,
            rotation: 0,
            owner: null
        };
        const hoopY = height * roundModifier.hoopHeight;
        const r = roundModifier.hoopRadius;
        const boardH = r * 2.1;
        hoops = [
            { x: 35 + r, y: hoopY, r: r, boardX: 25, boardTop: hoopY - boardH * 0.75, boardH: boardH, team: 2 },
            { x: width - 35 - r, y: hoopY, r: r, boardX: width - 35, boardTop: hoopY - boardH * 0.75, boardH: boardH, team: 1 }
        ];
    } else if (currentGame === 'soccer') {
        ball = {
            x: width / 2,
            y: height * 0.25,
            vx: (Math.random() - 0.5) * 5,
            vy: 0,
            r: roundModifier.ballSize,
            rotation: 0,
            bounce: roundModifier.ballBounce
        };
        const gH = roundModifier.goalHeight;
        const gW = roundModifier.goalWidth;
        goals = [
            { x: 0, y: floorY - gH, w: gW, h: gH, team: 2 },
            { x: width - gW, y: floorY - gH, w: gW, h: gH, team: 1 }
        ];
    }
}

// ================= ЧАСТИЦЫ ЭФФЕКТОВ =================
function spawnParticles(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
        particles.push({
            x: x,
            y: y,
            vx: (Math.random() - 0.5) * 10,
            vy: (Math.random() - 0.5) * 10 - 2,
            r: 3 + Math.random() * 4,
            color: color,
            life: 1.0
        });
    }
}

// ================= УПРАВЛЕНИЕ =================
function triggerPlayerAction(playerIndex, isBackwards = false) {
    if (!gameActive || roundEnding) return;
    const p = players[playerIndex];
    const dir = isBackwards ? -p.facing : p.facing;

    SFX.jump();

    if (p.grounded) {
        const jumpPower = (12.0 + Math.random() * 2.5) * (fieldType.id === 'trampoline' ? 1.25 : 1.0);
        p.vy = -jumpPower;
        p.vx = dir * (isBackwards ? 6.5 : (3.0 + Math.random() * 3.5));
        p.vAngle = dir * (0.08 + Math.random() * 0.06);
        p.grounded = false;
        spawnParticles(p.x, p.y + 38, '#ffffff', 6);
    } else {
        p.vx += dir * 2.2;
        p.vAngle += dir * 0.06;
    }

    p.isAction = true;
    setTimeout(() => { p.isAction = false; }, 260);

    if (currentGame === 'box' && roundModifier.ironFist && !p.fistFlying) {
        p.fistFlying = true;
        p.fistDist = roundModifier.armLen;
    }

    if (currentGame === 'basket' && ball && ball.owner === p) {
        ball.owner = null;
        const targetHoop = hoops[p.id === 1 ? 1 : 0];
        const dx = targetHoop.x - p.x;
        const dy = targetHoop.y - p.y;

        if (isBackwards) {
            ball.vx = dx * 0.024;
            ball.vy = (dy * 0.022) - 13.5;
        } else {
            ball.vx = dx * 0.021 + (Math.random() - 0.5) * 1.5;
            ball.vy = (dy * 0.021) - 10.5 - Math.random() * 1.5;
        }
    }

    if (currentGame === 'soccer' && ball) {
        const footX = p.x + p.facing * 28;
        const footY = p.y + 20;
        const dist = Math.hypot(ball.x - footX, ball.y - footY);
        if (dist < ball.r + 48) {
            SFX.hit(false);
            ball.vx = p.facing * (13 + Math.random() * 5);
            ball.vy = -9.5 - Math.random() * 4.5;
            spawnParticles(ball.x, ball.y, '#ffbe0b', 10);
        }
    }
}

let pointerStart = {};
const touchZones = document.getElementById('touch-zones');

touchZones.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    pointerStart[e.pointerId] = { x: e.clientX, y: e.clientY, time: Date.now() };
});

touchZones.addEventListener('pointerup', (e) => {
    e.preventDefault();
    const start = pointerStart[e.pointerId];
    if (!start) return;
    delete pointerStart[e.pointerId];

    const dx = e.clientX - start.x;

    if (currentMode === '2p') {
        if (start.x < width / 2) {
            triggerPlayerAction(0, dx < -25);
        } else {
            triggerPlayerAction(1, dx > 25);
        }
    } else {
        const isBack = (dx < -25) || (Math.abs(dx) < 10 && start.x < width * 0.22);
        triggerPlayerAction(0, isBack);
    }
});

window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyW' || e.code === 'Space') triggerPlayerAction(0, false);
    if (e.code === 'KeyA' || e.code === 'KeyS') triggerPlayerAction(0, true);
    if (currentMode === '2p') {
        if (e.code === 'ArrowUp') triggerPlayerAction(1, false);
        if (e.code === 'ArrowRight' || e.code === 'ArrowDown') triggerPlayerAction(1, true);
    }
});

function updateAI() {
    if (currentMode === '2p' || roundEnding) return;
    aiTimer++;
    if (aiTimer > 30 + Math.random() * 25) {
        aiTimer = 0;
        const ai = players[1];
        const goBack = (ai.x < width * 0.25) || (Math.random() < 0.22);
        triggerPlayerAction(1, goBack);
    }
}

// ================= ИГРОВАЯ ЛОГИКА =================
function gameLoop() {
    if (!gameActive) return;
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

function update() {
    updateAI();
    const floorY = height - 60;

    if (fieldType.id === 'ice') {
        snowFlakes.forEach(s => {
            s.y += s.vy;
            if (s.y > floorY) { s.y = 0; s.x = Math.random() * width; }
        });
    }

    particles.forEach(pt => {
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += 0.25;
        pt.life -= 0.03;
    });
    particles = particles.filter(pt => pt.life > 0);

    players.forEach((p, idx) => {
        p.vy += gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.angle += p.vAngle;

        p.vAngle += -p.angle * 0.055;
        p.vAngle *= 0.9;

        if (p.y + 40 >= floorY) {
            p.y = floorY - 40;
            if (fieldType.id === 'trampoline' && Math.abs(p.vy) > 4) {
                p.vy = -Math.abs(p.vy) * 0.7;
                p.grounded = false;
            } else {
                p.vy = 0;
                p.grounded = true;
            }
            p.vx *= fieldType.friction;
        }

        if (p.x < 35) { p.x = 35; p.vx = Math.abs(p.vx) * 0.6; }
        if (p.x > width - 35) { p.x = width - 35; p.vx = -Math.abs(p.vx) * 0.6; }

        const other = players[idx === 0 ? 1 : 0];
        const distPlayers = Math.hypot(p.x - other.x, p.y - other.y);
        if (distPlayers < 42) {
            const push = (p.x < other.x) ? -4 : 4;
            p.vx += push;
            other.vx -= push;
        }

        const targetArm = p.isAction ? (currentGame === 'basket' ? -2.2 : 0) : -0.5;
        p.armAngle += (targetArm - p.armAngle) * 0.3;

        const targetLeg = (currentGame === 'soccer' && p.isAction) ? -1.1 : 0;
        p.legAngle += (targetLeg - p.legAngle) * 0.35;

        if (p.fistFlying) {
            p.fistDist += 18;
            if (p.fistDist > width * 0.7) {
                p.fistFlying = false;
                p.fistDist = 0;
            }
        }
    });

    if (roundEnding) return;

    // -------- БАСКЕТБОЛ --------
    if (currentGame === 'basket' && ball) {
        if (ball.owner) {
            const p = ball.owner;
            const handX = p.x + Math.cos(p.angle - Math.PI / 2 + p.armAngle * p.facing) * roundModifier.armLen;
            const handY = p.y - 10 + Math.sin(p.angle - Math.PI / 2 + p.armAngle * p.facing) * roundModifier.armLen;
            ball.x = handX;
            ball.y = handY;
            ball.vx = 0;
            ball.vy = 0;
        } else {
            ball.vy += gravity * 0.8;
            ball.x += ball.vx;
            ball.y += ball.vy;
            ball.rotation += ball.vx * 0.04;

            // Отскок от пола
            if (ball.y + ball.r >= floorY) {
                ball.y = floorY - ball.r;
                if (Math.abs(ball.vy) > 2.5) SFX.bounce();
                ball.vy *= -0.78 * fieldType.bounceMult;
                ball.vx *= fieldType.friction;
            }

                if (currentGame === 'basket') {
        ball = {
            x: width / 2,
            y: height * 0.22,
            vx: (Math.random() - 0.5) * 4,
            vy: 0,
            r: roundModifier.ballSize,
            rotation: 0,
            owner: null
        };
        const hoopY = height * roundModifier.hoopHeight;
        const r = roundModifier.hoopRadius;
        const boardTop = 35; // Щит тянется почти до самого верха карты
        const boardH = (hoopY + r * 0.55) - boardTop;
        hoops = new Array(
            { x: 35 + r, y: hoopY, r: r, boardX: 25, boardTop: boardTop, boardH: boardH, team: 2 },
            { x: width - 35 - r, y: hoopY, r: r, boardX: width - 35, boardTop: boardTop, boardH: boardH, team: 1 }
        );
    }

            
            // Проверка аута: только если мяч перелетел за лицевую линию щита выше его верхнего края
            const leftHoop = hoops.at(0);
            const rightHoop = hoops.at(1);
            const overLeftBoard = (ball.x < leftHoop.boardX) && (ball.y + ball.r < leftHoop.boardTop);
            const overRightBoard = (ball.x > rightHoop.boardX + 10) && (ball.y + ball.r < rightHoop.boardTop);

            if (overLeftBoard || overRightBoard) {
                triggerDrawRound('ПЕРЕЛЁТ ЗА ЩИТ! АУТ / НИЧЬЯ!');
                return;
            }

            // Столкновение со щитом (лицевая часть и верхний торец)
            hoops.forEach(h => {
                // Отскок от верхнего края щита
                if (ball.x + ball.r > h.boardX && ball.x - ball.r < h.boardX + 10) {
                    if (ball.y + ball.r >= h.boardTop && ball.y - ball.r < h.boardTop && ball.vy > 0) {
                        ball.y = h.boardTop - ball.r;
                        ball.vy *= -0.7;
                        SFX.bounce();
                    }
                }

                // Отскок от лицевой поверхности щита
                if (ball.y > h.boardTop && ball.y < h.boardTop + h.boardH) {
                    if (h.team === 2 && ball.x - ball.r < h.boardX + 10 && ball.x > h.boardX) {
                        ball.x = h.boardX + 10 + ball.r;
                        ball.vx = Math.abs(ball.vx) * 0.7;
                        SFX.bounce();
                    }
                    if (h.team === 1 && ball.x + ball.r > h.boardX && ball.x < h.boardX + 10) {
                        ball.x = h.boardX - ball.r;
                        ball.vx = -Math.abs(ball.vx) * 0.7;
                        SFX.bounce();
                    }
                }
            });

            // Отскок от боковых стен ниже щита
            if (ball.x - ball.r < 0) {
                ball.x = ball.r;
                ball.vx = Math.abs(ball.vx) * 0.8;
            }
            if (ball.x + ball.r > width) {
                ball.x = width - ball.r;
                ball.vx = -Math.abs(ball.vx) * 0.8;
            }

            // Подбор мяча игроками
            players.forEach(p => {
                if (Math.hypot(ball.x - p.x, ball.y - p.y) < ball.r + 34) {
                    ball.owner = p;
                }
            });

            // Проверка попадания в кольцо сверху вниз
            hoops.forEach(h => {
                const dist = Math.hypot(ball.x - h.x, ball.y - h.y);
                if (dist < h.r * 0.85 && ball.vy > 0) {
                    spawnParticles(h.x, h.y, '#ff9f1c', 22);
                    scorePoint(h.team);
                }
            });
        }
    }


    // -------- БОКС --------
    if (currentGame === 'box') {
        players.forEach((p, idx) => {
            const opponent = players[idx === 0 ? 1 : 0];
            const activeReach = p.fistFlying ? p.fistDist : (p.isAction ? roundModifier.armLen : 0);

            if (activeReach > 0) {
                const punchX = p.x + p.facing * activeReach;
                const punchY = p.y - 18;

                const headR = roundModifier.bigHead ? 28 : 18;
                const headX = opponent.x + Math.sin(opponent.angle) * 32;
                const headY = opponent.y - Math.cos(opponent.angle) * 32;

                if (Math.hypot(punchX - headX, punchY - headY) < headR + 16) {
                    SFX.hit(true);
                    spawnParticles(headX, headY, '#e71d36', 28);
                    opponent.vx = p.facing * 18;
                    opponent.vy = -12;
                    opponent.vAngle = p.facing * 0.5;
                    opponent.hp = 0;
                    showEventBanner('💥 НОКАУТ В ГОЛОВУ!');
                    scorePoint(p.id);
                    return;
                }

                if (p.fistFlying && Math.hypot(punchX - opponent.x, punchY - opponent.y) < 42) {
                    SFX.hit(true);
                    p.fistFlying = false;
                    spawnParticles(opponent.x, opponent.y, '#ffbe0b', 28);
                    opponent.hp = 0;
                    showEventBanner('🦾 ЖЕЛЕЗНЫЙ НОКАУТ!');
                    scorePoint(p.id);
                    return;
                }

                if (p.isAction && Math.hypot(punchX - opponent.x, punchY - opponent.y) < 38) {
                    p.isAction = false;
                    SFX.hit(false);
                    spawnParticles(punchX, punchY, '#ffffff', 10);
                    opponent.hp -= roundModifier.punchPower;
                    opponent.vx = p.facing * 11;
                    opponent.vy = -7;
                    opponent.vAngle = p.facing * 0.25;

                    if (opponent.hp <= 0) {
                        scorePoint(p.id);
                    }
                }
            }
        });
    }

    // -------- ФУТБОЛ --------
    if (currentGame === 'soccer' && ball) {
        // Ограничение максимальной скорости мяча, чтобы он не пролетал сквозь ворота и игроков
        const maxSpeed = 22;
        const currentSpeed = Math.hypot(ball.vx, ball.vy);
        if (currentSpeed > maxSpeed) {
            ball.vx = (ball.vx / currentSpeed) * maxSpeed;
            ball.vy = (ball.vy / currentSpeed) * maxSpeed;
        }

        ball.vy += gravity * 0.85;
        ball.x += ball.vx;
        ball.y += ball.vy;
        ball.rotation += ball.vx * 0.04;

        // 1. Отскок от газона
        if (ball.y + ball.r >= floorY) {
            ball.y = floorY - ball.r;
            if (Math.abs(ball.vy) > 2.5) SFX.bounce();
            ball.vy *= -ball.bounce * fieldType.bounceMult;
            // Защита от бесконечного мелкого подпрыгивания
            if (Math.abs(ball.vy) < 1.2) ball.vy = 0;
            ball.vx *= (fieldType.id === 'ice' ? 0.985 : 0.93);
        }

        // 2. Мягкий отскок от потолка (чтобы мяч не улетал за экран вверх)
        if (ball.y - ball.r < 0) {
            ball.y = ball.r;
            ball.vy = Math.abs(ball.vy) * 0.6;
        }

        const leftGoal = goals.at(0);
        const rightGoal = goals.at(1);

        // 3. Проверка аута: мяч перелетел за боковую линию экрана ВЫШЕ перекладины ворот
        const overLeftGoal = (ball.x + ball.r < 0) && (ball.y < leftGoal.y);
        const overRightGoal = (ball.x - ball.r > width) && (ball.y < rightGoal.y);

        if (overLeftGoal || overRightGoal) {
            triggerDrawRound('ПЕРЕЛЁТ ЗА ВОРОТА! АУТ / НИЧЬЯ!');
            return;
        }

        // 4. Столкновение с каркасом и крышей ворот
        goals.forEach(g => {
            const crossbarX = g.x === 0 ? g.w : g.x;
            const crossbarY = g.y;

            // Отскок от угловой штанги/перекладины
            const distCrossbar = Math.hypot(ball.x - crossbarX, ball.y - crossbarY);
            if (distCrossbar < ball.r + 7) {
                const angle = Math.atan2(ball.y - crossbarY, ball.x - crossbarX);
                ball.x = crossbarX + Math.cos(angle) * (ball.r + 8);
                ball.y = crossbarY + Math.sin(angle) * (ball.r + 8);
                const bounceSpeed = Math.max(6, Math.hypot(ball.vx, ball.vy) * 0.8);
                ball.vx = Math.cos(angle) * bounceSpeed;
                ball.vy = Math.sin(angle) * bounceSpeed;
                SFX.bounce();
            }

            // Отскок от верхней крыши ворот (если мяч падает сверху на сетку)
            if (ball.x + ball.r > g.x && ball.x - ball.r < g.x + g.w) {
                if (ball.y + ball.r >= g.y && ball.y - ball.r < g.y && ball.vy > 0) {
                    ball.y = g.y - ball.r;
                    ball.vy = -Math.abs(ball.vy) * 0.75;
                    SFX.bounce();
                }
            }
        });

        // 5. Столкновение мяча с игроками (головой и корпусом без застревания)
        players.forEach(p => {
            const headR = roundModifier.bigHead ? 28 : 18;
            const headX = p.x + Math.sin(p.angle) * 32;
            const headY = p.y - Math.cos(p.angle) * 32;
            const distHead = Math.hypot(ball.x - headX, ball.y - headY);

            if (distHead < ball.r + headR) {
                const angle = Math.atan2(ball.y - headY, ball.x - headX);
                // Выталкиваем мяч из головы
                ball.x = headX + Math.cos(angle) * (ball.r + headR + 2);
                ball.y = headY + Math.sin(angle) * (ball.r + headR + 2);
                const speed = Math.min(18, Math.hypot(ball.vx, ball.vy) * 0.75 + 9);
                ball.vx = Math.cos(angle) * speed + p.vx * 0.4;
                ball.vy = Math.sin(angle) * speed - 3;
                SFX.hit(false);
            }

            const distBody = Math.hypot(ball.x - p.x, ball.y - p.y);
            if (distBody < ball.r + 24) {
                const angle = Math.atan2(ball.y - p.y, ball.x - p.x);
                // Выталкиваем мяч из корпуса
                ball.x = p.x + Math.cos(angle) * (ball.r + 26);
                ball.y = p.y + Math.sin(angle) * (ball.r + 26);
                ball.vx = Math.cos(angle) * 8 + p.vx * 0.5;
                ball.vy = Math.sin(angle) * 8 - 2;
            }
        });

        // 6. Проверка гола (мяч полностью или центром зашёл в створ ворот ниже перекладины)
        goals.forEach(g => {
            const inLeftGoal = (g.x === 0 && ball.x < g.w - ball.r * 0.3 && ball.y > g.y + 4);
            const inRightGoal = (g.x > 0 && ball.x > g.x + ball.r * 0.3 && ball.y > g.y + 4);
            if (inLeftGoal || inRightGoal) {
                spawnParticles(ball.x, ball.y, '#43aa8b', 25);
                scorePoint(g.team);
            }
        });
    }


// ================= ОТРИСОВКА ГРАФИКИ =================
function draw() {
    const floorY = height - 60;

    const skyGrad = ctx.createLinearGradient(0, 0, 0, floorY);
    skyGrad.addColorStop(0, fieldType.skyTop);
    skyGrad.addColorStop(1, fieldType.skyBot);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, floorY);

    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.beginPath();
    ctx.moveTo(width * 0.2, 0);
    ctx.lineTo(width * 0.05, floorY);
    ctx.lineTo(width * 0.45, floorY);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(width * 0.8, 0);
    ctx.lineTo(width * 0.55, floorY);
    ctx.lineTo(width * 0.95, floorY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(0, floorY - 75, width, 75);

    ctx.fillStyle = fieldType.floorColor;
    ctx.fillRect(0, floorY, width, 60);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(0, floorY, width, 4);

    if (fieldType.id === 'ice') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
        snowFlakes.forEach(s => {
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    if (currentGame === 'basket') {
        hoops.forEach(h => {
            ctx.fillStyle = '#495057';
            ctx.fillRect(h.boardX, h.boardTop + h.boardH * 0.5, 10, floorY - (h.boardTop + h.boardH * 0.5));

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(h.boardX, h.boardTop, 10, h.boardH);
            ctx.strokeStyle = '#e71d36';
            ctx.lineWidth = 2;
            ctx.strokeRect(h.boardX, h.boardTop, 10, h.boardH);

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(h.x - h.r * 0.85, h.y);
            ctx.lineTo(h.x - h.r * 0.55, h.y + h.r * 0.9);
            ctx.lineTo(h.x + h.r * 0.55, h.y + h.r * 0.9);
            ctx.lineTo(h.x + h.r * 0.85, h.y);
            ctx.stroke();

            ctx.strokeStyle = '#ff5400';
            ctx.lineWidth = 7;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(h.x - h.r, h.y);
            ctx.lineTo(h.x + h.r, h.y);
            ctx.stroke();
        });
    }

    if (currentGame === 'soccer') {
        goals.forEach(g => {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
            ctx.fillRect(g.x, g.y, g.w, g.h);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
            ctx.lineWidth = 1.5;
            for (let i = g.y; i < g.y + g.h; i += 16) {
                ctx.beginPath();
                ctx.moveTo(g.x, i);
                ctx.lineTo(g.x + g.w, i);
                ctx.stroke();
            }
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 7;
            ctx.beginPath();
            if (g.x === 0) {
                ctx.moveTo(0, g.y);
                ctx.lineTo(g.w, g.y);
            } else {
                ctx.moveTo(width, g.y);
                ctx.lineTo(g.x, g.y);
            }
            ctx.stroke();
        });
    }

    players.forEach(p => {
        const distToFloor = Math.max(0, floorY - (p.y + 40));
        const shadowScale = Math.max(0.3, 1 - distToFloor / 300);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath();
        ctx.ellipse(p.x, floorY + 2, 24 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);

        if (currentGame === 'box') {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
            ctx.fillRect(-30, -76, 60, 8);
            ctx.fillStyle = p.hp > 35 ? '#2ec4b6' : '#e71d36';
            ctx.fillRect(-30, -76, Math.max(0, (p.hp / 100) * 60), 8);
        }

        ctx.fillStyle = '#141414';
        ctx.fillRect(-10, 22, 8, 18);

        ctx.save();
        ctx.translate(4, 22);
        ctx.rotate(p.legAngle * p.facing);
        ctx.fillStyle = '#141414';
        ctx.fillRect(-4, 0, 8, 18);
        ctx.fillStyle = p.color;
        ctx.fillRect(-4, 14, 13 * p.facing, 6);
        ctx.restore();

        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.roundRect(-16, -20, 32, 44, 6);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p.id, 0, 6);

        const headR = ((currentGame === 'box' || currentGame === 'soccer') && roundModifier.bigHead) ? 26 : 16;
        ctx.fillStyle = '#ffcdb2';
        ctx.beginPath();
        ctx.arc(0, -32, headR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = p.color;
        ctx.fillRect(-headR, -38, headR * 2, 6);

        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.arc(p.facing * (headR * 0.45), -31, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(0, -10);
        ctx.rotate(p.armAngle * p.facing);

        const currentArmLen = p.fistFlying ? p.fistDist : (currentGame === 'soccer' ? 28 : roundModifier.armLen);

        if (p.fistFlying) {
            ctx.strokeStyle = '#adb5bd';
            ctx.lineWidth = 4;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(p.facing * currentArmLen, 0);
            ctx.stroke();
            ctx.setLineDash([]);
        } else {
            ctx.strokeStyle = '#ffcdb2';
            ctx.lineWidth = 9;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(p.facing * currentArmLen, 0);
            ctx.stroke();
        }

        if (currentGame === 'box') {
            ctx.fillStyle = roundModifier.ironFist ? '#adb5bd' : p.color;
            ctx.beginPath();
            ctx.arc(p.facing * currentArmLen, 0, 15, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#111';
            ctx.lineWidth = 2;
            ctx.stroke();
        }
        ctx.restore();
        ctx.restore();
    });

    if ((currentGame === 'basket' || currentGame === 'soccer') && ball) {
        const ballDist = Math.max(0, floorY - (ball.y + ball.r));
        const bShadow = Math.max(0.25, 1 - ballDist / 350);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.ellipse(ball.x, floorY + 2, ball.r * bShadow, 5 * bShadow, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(ball.x, ball.y);
        ctx.rotate(ball.rotation);

        if (currentGame === 'basket') {
            ctx.fillStyle = '#ff7b00';
            ctx.beginPath();
            ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#111';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-ball.r, 0);
            ctx.lineTo(ball.r, 0);
            ctx.moveTo(0, -ball.r);
            ctx.lineTo(0, ball.r);
            ctx.stroke();
        } else {
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#111';
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.fillStyle = '#111';
            ctx.beginPath();
            ctx.arc(0, 0, ball.r * 0.42, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    particles.forEach(pt => {
        ctx.save();
        ctx.globalAlpha = pt.life;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });
}
