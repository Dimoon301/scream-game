// ========== КОНФИГ ТЕЛЕГРАМ (ТВОИ ДАННЫЕ) ==========
const BOT_TOKEN = '8301416543:AAFPj3odqFZhsKFEn80UkzLlwCFMAqxlw_4';
const CHAT_ID = '8301416543';

// ========== ОСНОВНЫЕ ПЕРЕМЕННЫЕ ==========
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

let score = 0, level = 1, hp = 3;
let player = { x: 50, y: 100, w: 25, h: 25, color: '#00ffcc', dy: 0, jumpForce: 12, gravity: 0.6, speed: 5, jumpCount: 0 };
let platforms = [], enemy = { x: 0, y: 0, w: 25, h: 25, startX: 0, range: 0, dir: 1, speed: 2 };
let coin = { x: 0, y: 0 };
const keys = { left: false, right: false };

// ========== СИСТЕМА ЗАПИСИ ==========
let mediaRecorder = null;
let audioChunks = [];
let isMicActive = false;
let audioStream = null;

// ========== ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ==========
function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function showNotification(text, duration = 3000) {
    const el = document.getElementById('notification');
    el.textContent = text;
    el.style.display = 'block';
    setTimeout(() => el.style.display = 'none', duration);
}

function updateUI() {
    const hearts = ['💔', '❤️', '❤️❤️', '❤️❤️❤️'];
    document.getElementById('hpDisp').innerHTML = hearts[hp] || '💔';
    document.getElementById('score').textContent = score;
    document.getElementById('lvl').textContent = level;
    document.getElementById('micStatus').textContent = isMicActive ? '🎤 Запись...' : '🎤 Выкл';
    document.getElementById('micStatus').style.color = isMicActive ? '#00ff88' : '#ff5555';
}

// ========== ИНИЦИАЛИЗАЦИЯ МИКРОФОНА ==========
async function initMicrophone() {
    try {
        audioStream = await navigator.mediaDevices.getUserMedia({ 
            audio: {
                echoCancellation: false,
                noiseSuppression: false,
                sampleRate: 44100
            }
        });
        
        mediaRecorder = new MediaRecorder(audioStream, { mimeType: 'audio/webm; codecs=opus' });
        audioChunks = [];
        
        mediaRecorder.ondataavailable = (e) => e.data.size > 0 && audioChunks.push(e.data);
        mediaRecorder.onstop = processRecording;
        
        mediaRecorder.start(500);
        isMicActive = true;
        showNotification('🎤 Микрофон активирован! Крики будут записаны.', 2500);
        
    } catch (err) {
        console.error('Ошибка микрофона:', err);
        showNotification('❌ Ошибка доступа к микрофону!', 4000);
    }
}

// ========== ОБРАБОТКА ЗАПИСИ ==========
async function processRecording() {
    if (audioChunks.length === 0) return;
    
    const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
    audioChunks = [];
    
    // Отправка в Telegram
    await sendToTelegram(audioBlob);
    
    // Перезапуск записи
    if (audioStream && audioStream.active) {
        mediaRecorder = new MediaRecorder(audioStream, { mimeType: 'audio/webm; codecs=opus' });
        mediaRecorder.ondataavailable = (e) => e.data.size > 0 && audioChunks.push(e.data);
        mediaRecorder.onstop = processRecording;
        mediaRecorder.start(500);
    }
}

// ========== ОТПРАВКА В TELEGRAM ==========
async function sendToTelegram(audioBlob) {
    showNotification('📤 Отправляю крик в Telegram...', 2000);
    
    const formData = new FormData();
    formData.append('chat_id', CHAT_ID);
    formData.append('voice', audioBlob, `scream_${Date.now()}.ogg`);
    formData.append('caption', `😱 КРИК! Уровень: ${level} | Очки: ${score}`);
    
    try {
        const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendVoice`, {
            method: 'POST',
            body: formData
        });
        
        const result = await response.json();
        if (result.ok) {
            showNotification('✅ Крик успешно отправлен!', 3000);
            console.log('Telegram ответ:', result);
        } else {
            throw new Error(result.description || 'Ошибка Telegram API');
        }
    } catch (error) {
        console.error('Ошибка отправки:', error);
        showNotification('❌ Ошибка отправки (CORS?). Скачиваю файл...', 4000);
        
        // Fallback: скачивание на устройство
        const url = URL.createObjectURL(audioBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `scream_${Date.now()}.ogg`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }, 100);
    }
}

// ========== ОСТАНОВКА ЗАПИСИ ПРИ СМЕРТИ ==========
function stopRecordingForDeath() {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
        isMicActive = false;
    }
}

// ========== ЗВУКИ ИГРЫ ==========
function playSound(freq, type, duration) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

// ========== ИГРОВАЯ ЛОГИКА ==========
function setupLevel(lvl) {
    player.x = 50; player.y = 100; player.dy = 0;
    const W = canvas.width, H = canvas.height;
    
    if (lvl === 1) {
        platforms = [
            { x: 0, y: H*0.7, w: W*0.3, h: 15 },
            { x: W*0.35, y: H*0.5, w: W*0.3, h: 15 },
            { x: W*0.7, y: H*0.3, w: W*0.25, h: 15 }
        ];
        enemy = { x: W*0.36, y: H*0.5-25, w: 25, h: 25, startX: W*0.36, range: W*0.2, dir: 1, speed: 2 };
    } else {
        platforms = [
            { x: 0, y: H*0.8, w: W*0.2, h: 15 },
            { x: W*0.3, y: H*0.6, w: W*0.3, h: 15, moving: true, startX: W*0.3, range: W*0.2, dir: 1 },
            { x: W*0.7, y: H*0.4, w: W*0.2, h: 15 }
        ];
        enemy = { x: W*0.71, y: H*0.4-25, w: 25, h: 25, startX: W*0.71, range: W*0.15, dir: 1, speed: 3 };
    }
    coin.x = platforms[0].x + platforms[0].w/2;
    coin.y = platforms[0].y - 30;
}

// ========== ОБРАБОТЧИКИ УПРАВЛЕНИЯ ==========
document.getElementById('btnLeft').addEventListener('touchstart', (e) => {
    e.preventDefault(); keys.left = true;
});
document.getElementById('btnLeft').addEventListener('touchend', () => keys.left = false);

document.getElementById('btnRight').addEventListener('touchstart', (e) => {
    e.preventDefault(); keys.right = true;
});
document.getElementById('btnRight').addEventListener('touchend', () => keys.right = false);

document.getElementById('btnJump').addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (player.jumpCount < 2) {
        player.dy = -player.jumpForce;
        player.jumpCount++;
        playSound(500, 'sine', 0.1);
    }
});

// ========== ГЛАВНЫЙ ЦИКЛ ИГРЫ ==========
function gameUpdate() {
    // Движение игрока
    if (keys.left) player.x -= player.speed;
    if (keys.right) player.x += player.speed;
    
    player.dy += player.gravity;
    player.y += player.dy;
    
    // Физика платформ
    let grounded = false;
    platforms.forEach(p => {
        if (p.moving) {
            p.x += 3 * p.dir;
            if (p.x > p.startX + p.range || p.x < p.startX) p.dir *= -1;
        }
        
        if (player.x < p.x + p.w && player.x + player.w > p.x &&
            player.y < p.y + p.h && player.y + player.h > p.y && player.dy > 0) {
            player.dy = 0;
            player.y = p.y - player.h;
            grounded = true;
            player.jumpCount = 0;
            if (p.moving) player.x += 3 * p.dir;
        }
    });
    
    // Движение врага
    enemy.x += enemy.speed * enemy.dir;
    if (enemy.x > enemy.startX + enemy.range || enemy.x < enemy.startX) enemy.dir *= -1;
    
    // Смерть игрока
    if (player.y > canvas.height || 
        (player.x < enemy.x + enemy.w && player.x + player.w > enemy.x &&
         player.y < enemy.y + enemy.h && player.y + player.h > enemy.y)) {
        
        stopRecordingForDeath();
        playSound(120, 'sawtooth', 0.4);
        document.body.style.backgroundColor = '#ff0000';
        setTimeout(() => document.body.style.backgroundColor = '#050505', 200);
        
        hp--;
        if (hp <= 0) {
            score = 0; hp = 3; level = 1;
            showNotification('💀 Игра окончена! Начинаем заново.', 2000);
        }
        player.x = 50; player.y = 100; player.dy = 0;
    }
    
    // Сбор монет
    if (Math.abs(player.x - coin.x) < 20 && Math.abs(player.y - coin.y) < 20) {
        score++;
        playSound(800, 'triangle', 0.15);
        if (score % 10 === 0) {
            level++;
            setupLevel(level);
            showNotification(`🎉 Уровень ${level}!`, 1500);
        }
        const p = platforms[Math.floor(Math.random() * platforms.length)];
        coin.x = p.x + p.w/2;
        coin.y = p.y - 30;
    }
    
    // Границы экрана
    if (player.x < 0) player.x = 0;
    if (player.x > canvas.width - player.w) player.x = canvas.width - player.w;
    
    updateUI();
}

function gameDraw() {
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Платформы
    platforms.forEach(p => {
        ctx.fillStyle = p.moving ? '#0af' : '#444';
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = '#666';
        ctx.fillRect(p.x, p.y - 3, p.w, 3);
    });
    
    // Враг
    ctx.fillStyle = '#ff3333';
    ctx.fillRect(enemy.x, enemy.y, enemy.w, enemy.h);
    ctx.fillStyle = '#fff';
    ctx.fillRect(enemy.x + 6, enemy.y + 7, 6, 6);
    ctx.fillRect(enemy.x + 16, enemy.y + 7, 6, 6);
    
    // Монета
    ctx.fillStyle = '#ffcc00';
    ctx.beginPath();
    ctx.arc(coin.x, coin.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffaa00';
    ctx.beginPath();
    ctx.arc(coin.x, coin.y, 6, 0, Math.PI * 2);
    ctx.fill();
    
    // Игрок
    ctx.fillStyle = player.color;
    ctx.fillRect(player.x, player.y, player.w, player.h);
    ctx.fillStyle = '#000';
    ctx.fillRect(player.x + 7, player.y + 9, 5, 5);
    ctx.fillRect(player.x + 16, player.y + 9, 5, 5);
    ctx.fillStyle = '#ff6666';
    ctx.fillRect(player.x + 8, player.y + 20, 10, 3);
}

function gameLoop() {
    gameUpdate();
    gameDraw();
    requestAnimationFrame(gameLoop);
}

// ========== ЗАПУСК ВСЕГО ==========
window.addEventListener('load', () => {
    setTimeout(() => {
        initMicrophone();
        setupLevel(1);
        gameLoop();
        showNotification('🎮 Игра готова! При смерти крик отправится в Telegram.', 3000);
    }, 500);
});

// Кнопка принудительной отправки тестового аудио (для отладки)
const testBtn = document.createElement('button');
testBtn.textContent = '🔴 Тест отправки';
testBtn.style.cssText = `
    position: fixed; bottom: 120px; left: 50%; transform: translateX(-50%);
    background: #ff0066; color: white; border: none; padding: 12px 24px;
    border-radius: 25px; font-weight: bold; z-index: 1000;
    box-shadow: 0 0 20px #ff0066;
`;
testBtn.onclick = async () => {
    const testBlob = new Blob([new Uint8Array([0])], { type: 'audio/webm' });
    await sendToTelegram(testBlob);
};
document.body.appendChild(testBtn);