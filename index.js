// 아래로 (araero) v1.0.10 - 실리태번 맨 아래로 이동 버튼 확장

const MODULE = 'araero';

const DEFAULTS = {
    enabled: true,
    foldSettings: false,  // 설정 접이식 칸 열림 여부
    foldIcon: false,      // 아이콘 꾸미기 접이식 칸 열림 여부
    place: 'right',       // left | center | right
    move: 'smooth',       // smooth | instant
    gap: 8,               // 위아래 여백 (0~48px)
    offsetX: 0,           // 좌우 여백 (-48~48px) — 0 기준 대칭 이동
    threshold: 120,       // 버튼 표시 거리 (40~400px)
    autoHide: 0,          // 자동 숨김 (0 = 끄기, 1~10초)
    kind: 'default',      // default | emoji | image
    preset: 'angles-down',
    emoji: '',
    img: '',
    size: 35,             // 24~64px
    shape: 'circle',      // circle | rounded | none
    iconColor: '',        // '' = 테마 색 따라가기
    bgColor: '',
    borderColor: '',
    opacity: 90,          // 10~100%
};

const SETTINGS_KEYS = ['place', 'move', 'gap', 'offsetX', 'threshold', 'autoHide'];
const ICON_KEYS = ['kind', 'preset', 'emoji', 'img', 'size', 'shape', 'iconColor', 'bgColor', 'borderColor', 'opacity'];
const PRESETS = ['chevron-down', 'angles-down', 'arrow-down', 'arrow-down-long', 'down-long'];
const PLACES = ['left', 'center', 'right'];
const MOVES = ['smooth', 'instant'];
const KINDS = ['default', 'emoji', 'image'];
const SHAPES = ['circle', 'rounded', 'none'];
const COLOR_VARS = {
    iconColor: '--SmartThemeBodyColor',
    bgColor: '--SmartThemeBlurTintColor',
    borderColor: '--SmartThemeBorderColor',
};

const EDGE = 8;
const STEP = 1;
const MIN_SIZE = 24, MAX_SIZE = 64;
const MIN_GAP = 0, MAX_GAP = 48;
const MIN_OFFSET = -48, MAX_OFFSET = 48;
const MIN_THRESHOLD = 40, MAX_THRESHOLD = 400;
const MIN_AUTOHIDE = 0, MAX_AUTOHIDE = 10;
const MIN_OPACITY = 10, MAX_OPACITY = 100;
const IDLE_HIDDEN = 'ara-idle-hidden';
const RESIZE_QUIET_MS = 250;   // #chat 높이가 바뀐 직후 브라우저가 쏘는 자동 scroll 무시 시간
const SEND_HOLD_MS = 400;      // 내 메시지 전송 직후 자동 스크롤이 끝나기 전까지 버튼을 깨우지 않는 시간
const WAKE_HOLD_MS = 500;      // 스크롤로 깨운 직후 update 가 같은 전환을 다시 숨기지 않게 하는 시간
const NUM_LIMITS = {
    gap: [MIN_GAP, MAX_GAP],
    offsetX: [MIN_OFFSET, MAX_OFFSET],
    threshold: [MIN_THRESHOLD, MAX_THRESHOLD],
    autoHide: [MIN_AUTOHIDE, MAX_AUTOHIDE],
    size: [MIN_SIZE, MAX_SIZE],
    opacity: [MIN_OPACITY, MAX_OPACITY],
};
const UPLOAD_MAX_PX = 128;
const EMOJI_MAX_GRAPHEMES = 4;

let rafId = 0;
let followRaf = 0;
let brokenImg = '';       // 로드에 실패한 이미지 주소 (기본 화살표로 대신 표시)
let scrollBoundEl = null;
let roChat = null;
let roForm = null;
let moChat = null;
let moSheld = null;
let moForm = null;
let autoHideTimer = 0;    // 자동 숨김 예약 타이머
let hoverBtn = false;     // PC 마우스가 버튼 위에 머무는 동안 자동 숨김을 멈춘다
let lastClientHeight = -1; // #chat 높이 (입력창·키보드로 바뀌었는지 비교)
let lastScrollHeight = -1; // #chat 내용 높이 (새 메시지로 늘어났는지 비교)
let lastScrollTop = -1;    // 사용자가 실제로 스크롤했는지 비교
let lastResizeAt = 0;      // #chat 높이가 마지막으로 바뀐 시각
let lastWakeAt = 0;        // 스크롤로 마지막에 깨운 시각
let lastUserSendAt = 0;    // 내 메시지를 보낸 시각 (MESSAGE_SENT)
let userSendTimer = 0;     // 내 메시지 전송 직후 다시 판정할 예약
let initialShowPending = false; // 채팅을 처음 열었을 때는 한 번 보여 준다
const colorOpen = { iconColor: false, bgColor: false, borderColor: false };

/* ---------------- 공통 ---------------- */

const ctx = () => (typeof SillyTavern !== 'undefined' && typeof SillyTavern.getContext === 'function' ? SillyTavern.getContext() : {});
const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const safeColor = c => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '');
const safeSrc = u => {
    const s = String(u ?? '').trim();
    if (!s || /[\u0000-\u001f\u007f]/.test(s)) return '';
    if (/^https?:\/\//i.test(s) || /^data:image\//i.test(s)) return s;
    if (/^[\/\\]{2}/.test(s) || s[0] === '\\') return '';     // //호스트, /\호스트 차단
    if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return '';           // javascript:, vbscript:, data:text/html 등 차단
    return s;                                                  // ./a.png, user/images/a.png, ../img/a.webp, /path
};
const hex2rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = (r, g, b) => '#' + [r, g, b].map(v => Math.min(255, Math.max(0, Math.round(Number(v) || 0))).toString(16).padStart(2, '0')).join('');
const clampInt = (v, min, max, def) => {
    if (v === null || v === undefined || v === '') return def;
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

function splitGraphemes(str) {
    const text = String(str ?? '');
    if (!text) return [];
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
        try {
            const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
            return Array.from(seg.segment(text), part => part.segment);
        } catch { /* 아래 폴백 */ }
    }
    // Segmenter가 없는 구형 브라우저: ZWJ 조합·변형 선택자·피부색·국기 깃발을 한 글자로 묶는다
    const out = [];
    const isRI = n => n >= 0x1f1e6 && n <= 0x1f1ff;
    for (const c of Array.from(text)) {
        const cp = c.codePointAt(0);
        const prev = out.length ? out[out.length - 1] : '';
        const prevCp = prev ? prev.codePointAt(0) : 0;
        const extend = c === '\u200d' || c === '\ufe0e' || c === '\ufe0f' || c === '\u20e3' || (cp >= 0x1f3fb && cp <= 0x1f3ff);
        const riPair = isRI(cp) && Array.from(prev).length === 1 && isRI(prevCp);
        if (out.length && (extend || prev.endsWith('\u200d') || riPair)) out[out.length - 1] += c;
        else out.push(c);
    }
    return out;
}
const capEmoji = v => (typeof v === 'string' ? splitGraphemes(v).slice(0, EMOJI_MAX_GRAPHEMES).join('') : '');

function norm(s) {
    s.enabled = typeof s.enabled === 'boolean' ? s.enabled : DEFAULTS.enabled;
    s.foldSettings = !!s.foldSettings;
    s.foldIcon = !!s.foldIcon;
    s.place = PLACES.includes(s.place) ? s.place : DEFAULTS.place;
    s.move = MOVES.includes(s.move) ? s.move : DEFAULTS.move;
    s.gap = clampInt(s.gap, MIN_GAP, MAX_GAP, DEFAULTS.gap);
    // 옛 저장값(sideGap·centerOffset)은 걷어내고 새 좌우 여백 offsetX 하나로 합친다
    delete s.sideGap;
    delete s.centerOffset;
    s.offsetX = clampInt(s.offsetX, MIN_OFFSET, MAX_OFFSET, DEFAULTS.offsetX);
    s.threshold = clampInt(s.threshold, MIN_THRESHOLD, MAX_THRESHOLD, DEFAULTS.threshold);
    s.autoHide = clampInt(s.autoHide, MIN_AUTOHIDE, MAX_AUTOHIDE, DEFAULTS.autoHide);
    s.kind = KINDS.includes(s.kind) ? s.kind : DEFAULTS.kind;
    // 옛 저장값(angle-down·arrows-down-to-line)은 기본 아이콘 angles-down 으로
    if (s.preset === 'angle-down' || s.preset === 'arrows-down-to-line') s.preset = 'angles-down';
    s.preset = PRESETS.includes(s.preset) ? s.preset : DEFAULTS.preset;
    s.emoji = capEmoji(s.emoji);
    s.img = typeof s.img === 'string' ? s.img : '';
    s.size = clampInt(s.size, MIN_SIZE, MAX_SIZE, DEFAULTS.size);
    s.shape = SHAPES.includes(s.shape) ? s.shape : DEFAULTS.shape;
    s.iconColor = safeColor(s.iconColor);
    s.bgColor = safeColor(s.bgColor);
    s.borderColor = safeColor(s.borderColor);
    s.opacity = clampInt(s.opacity, MIN_OPACITY, MAX_OPACITY, DEFAULTS.opacity);
    return s;
}

function S() {
    const c = ctx();
    if (!c.extensionSettings) c.extensionSettings = {};
    const es = c.extensionSettings;
    if (!es[MODULE] || typeof es[MODULE] !== 'object') es[MODULE] = {};
    return norm(es[MODULE]);
}

function save() {
    try { ctx().saveSettingsDebounced?.(); } catch { /* 무시 */ }
}

function getRoot() { return document.getElementById('araero_drawer'); }
function getChat() { return document.getElementById('chat'); }
function getForm() { return document.getElementById('form_sheld'); }

function themeRGB(cssVar) {
    const el = document.createElement('span');
    el.style.color = `var(${cssVar})`;
    document.body.appendChild(el);
    const m = getComputedStyle(el).color.match(/\d+(\.\d+)?/g);
    el.remove();
    return m && m.length >= 3 ? m.slice(0, 3).map(n => Math.round(Number(n))) : [200, 200, 200];
}

/* ---------------- 버튼 모양 ---------------- */

function iconInner() {
    const s = S();
    if (s.kind === 'emoji' && s.emoji) return `<span class="ara-emo">${esc(s.emoji)}</span>`;
    if (s.kind === 'image' && safeSrc(s.img) && s.img !== brokenImg) {
        return `<img class="ara-img" src="${esc(s.img)}" alt="" draggable="false">`;
    }
    return `<i class="fa-solid fa-${s.preset}" aria-hidden="true"></i>`;
}

function applyAppearance(el) {
    const s = S();
    el.dataset.shape = s.shape;
    el.style.setProperty('--ara-size', `${s.size}px`);
    el.style.setProperty('--ara-opacity', String(s.opacity / 100));
    el.style.color = s.iconColor || '';          // 빈 값이면 CSS의 테마 변수를 그대로 쓴다
    el.style.background = s.bgColor || '';
    el.style.borderColor = s.borderColor || '';
    const icon = el.querySelector('.ara-icon');
    if (icon) icon.innerHTML = iconInner();
}

function refreshButton() {
    const btn = document.getElementById('araero_btn');
    if (btn) applyAppearance(btn);
    const prev = document.querySelector('.ara-preview-btn');
    if (prev) applyAppearance(prev);
    scheduleUpdate();
}

/* ---------------- 위치·표시 ---------------- */

function scheduleUpdate() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
        rafId = 0;
        update();
    });
}

// 서랍·전환처럼 여러 프레임에 걸쳐 움직이는 경우 두 프레임 뒤 한 번 더 따라간다
function scheduleUpdateSoon() {
    scheduleUpdate();
    if (followRaf) cancelAnimationFrame(followRaf);
    followRaf = requestAnimationFrame(() => {
        followRaf = requestAnimationFrame(() => {
            followRaf = 0;
            scheduleUpdate();
        });
    });
}

function chatVisible(chat) {
    if (!chat || chat.getClientRects().length === 0) return false;
    const sheld = document.getElementById('sheld');
    if (sheld && (sheld.classList.contains('closed') || sheld.getClientRects().length === 0)) return false;
    if (chat.clientHeight <= 0 || chat.clientWidth <= 0) return false;
    const r = chat.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    return r.right > 0 && r.bottom > 0 && r.left < window.innerWidth && r.top < window.innerHeight;
}

function positionButton(btn, chat) {
    const s = S();
    const form = getForm();
    let rect = null;
    if (form && form.getClientRects().length) {
        const r = form.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) rect = r;
    }
    if (!rect && chat) {
        const r = chat.getBoundingClientRect();
        if (r.width > 0) rect = r;
    }
    if (!rect) return;

    const size = s.size;
    const vv = window.visualViewport;
    const viewLeft = vv ? vv.offsetLeft : 0;
    const viewTop = vv ? vv.offsetTop : 0;
    const viewW = vv ? vv.width : window.innerWidth;
    const viewH = vv ? vv.height : window.innerHeight;

    // 위치별 기준 자리(offsetX 0)에서 출발해, 슬라이더 방향 그대로(음수=왼쪽, 양수=오른쪽) 좌우로 옮긴다
    let base;
    if (s.place === 'left') base = rect.left + 20;
    else if (s.place === 'center') base = rect.left + (rect.width - size) / 2;
    else base = rect.right - size - 20;
    const left = Math.max(viewLeft, Math.min(base + s.offsetX, viewLeft + viewW - size));

    // 입력창 위로 띄우되, 키보드가 올라와 보이는 영역이 줄어도 버튼은 화면 안에 남긴다
    let top = rect.top - s.gap - size;
    top = Math.max(viewTop + EDGE, Math.min(top, viewTop + viewH - size - EDGE));

    btn.style.left = `${Math.round(left)}px`;
    btn.style.top = `${Math.round(top)}px`;
}

function setShown(btn, show) {
    if (btn.classList.contains('is-show') === show) return;
    btn.classList.toggle('is-show', show);
    btn.setAttribute('aria-hidden', show ? 'false' : 'true');
    btn.tabIndex = show ? 0 : -1;
}

function clearIdleTimer() {
    if (autoHideTimer) { clearTimeout(autoHideTimer); autoHideTimer = 0; }
}

// 버튼이 보이는 상태(스크롤 거리 > 임계값)일 때만 유휴 타이머를 시작한다
function startIdleTimer() {
    clearIdleTimer();
    const btn = document.getElementById('araero_btn');
    if (!btn) return;
    const s = S();
    if (!s.enabled || s.autoHide <= 0) return;
    if (hoverBtn || !btn.classList.contains('is-show')) return;
    autoHideTimer = setTimeout(() => {
        autoHideTimer = 0;
        const b = document.getElementById('araero_btn');
        const cur = S();
        if (!b || cur.autoHide <= 0 || hoverBtn || !b.classList.contains('is-show')) return;
        b.classList.add(IDLE_HIDDEN);
    }, s.autoHide * 1000);
}

// 깨우기: 활성 상태이고 스크롤 거리가 임계값 밖일 때만 숨김을 풀고 타이머를 새로 시작한다
function wakeIdle() {
    const btn = document.getElementById('araero_btn');
    if (!btn) return;
    const s = S();
    const chat = getChat();
    if (!s.enabled || !chat || s.autoHide <= 0) return;
    const dist = chat.scrollHeight - chat.scrollTop - chat.clientHeight;
    if (dist < s.threshold) return;
    lastWakeAt = Date.now();
    btn.classList.remove(IDLE_HIDDEN);
    startIdleTimer();
}

function onChatScroll() {
    const chat = getChat();
    if (!chat) { scheduleUpdate(); return; }
    const ch = chat.clientHeight, sh = chat.scrollHeight, st = chat.scrollTop;
    if (ch !== lastClientHeight) {
        // 입력창·키보드로 #chat 높이가 바뀐 직후 브라우저가 자동으로 쏘는 scroll: 깨우지 않는다
        lastClientHeight = ch;
        lastScrollHeight = sh;
        lastScrollTop = st;
        lastResizeAt = Date.now();
        scheduleUpdate();
        return;
    }
    if (Date.now() - lastResizeAt < RESIZE_QUIET_MS) {
        // 크기 변화 직후 scrollTop 만 보정된 것: 깨우지 않는다
        lastScrollTop = st;
        scheduleUpdate();
        return;
    }
    if (Math.abs(st - lastScrollTop) >= 1) {
        lastScrollTop = st;
        wakeIdle();
    }
    scheduleUpdate();
}

// #chat 높이(입력창·키보드) 변화: 크기 변화 시각을 기록하고 바뀐 높이를 기준으로 삼는다 (깨우지 않음)
function onChatResize() {
    const chat = getChat();
    if (chat) {
        lastResizeAt = Date.now();
        const ch = chat.clientHeight;
        if (ch !== lastClientHeight) {
            lastClientHeight = ch;
            lastScrollHeight = chat.scrollHeight;
            lastScrollTop = chat.scrollTop;
        }
    }
    scheduleUpdate();
}

// 채팅창 탭/클릭: 손을 떼는 click 시점에만 깨운다
// (pointerdown·touchstart 에서 먼저 깨우면 같은 탭의 click 이 깨어난 버튼에 닿아 바로 맨 아래로 이동해 버린다)
function onChatClick() {
    wakeIdle();
}

function onChatPointerMove(e) {
    // PC 마우스 이동만 깨운다 (터치 이동은 무시)
    if (e.pointerType === 'mouse') wakeIdle();
}

// 설정에서 자동 숨김 값을 바꿨을 때 바로 반영한다
function onAutoHideSettingChanged() {
    const s = S();
    const btn = document.getElementById('araero_btn');
    if (!btn) return;
    if (s.autoHide <= 0) {
        clearIdleTimer();
        btn.classList.remove(IDLE_HIDDEN);
        return;
    }
    if (btn.classList.contains('is-show') && !btn.classList.contains(IDLE_HIDDEN) && !hoverBtn) startIdleTimer();
}

function update() {
    const btn = document.getElementById('araero_btn');
    if (!btn) return;
    const s = S();
    const chat = getChat();
    const visible = !!(s.enabled && chat && chatVisible(chat));
    let show = false;
    let ch = 0, sh = 0;
    if (chat) {
        ch = chat.clientHeight;
        sh = chat.scrollHeight;
        if (visible) show = (sh - chat.scrollTop - ch) >= s.threshold;
    }
    if (chat) positionButton(btn, chat);
    const wasShown = btn.classList.contains('is-show');
    setShown(btn, show);
    if (!show) {
        // 임계값 안쪽·꺼짐·채팅 숨김: 자동 숨김을 기다리지 않고 바로 숨기고 예약도 지운다
        clearIdleTimer();
        btn.classList.remove(IDLE_HIDDEN);
        if (visible) initialShowPending = false;
        if (chat) { lastClientHeight = ch; lastScrollHeight = sh; }
        return;
    }
    const now = Date.now();
    const sendHold = (now - lastUserSendAt) < SEND_HOLD_MS;
    const rawGrew = lastScrollHeight < 0 || sh > lastScrollHeight;
    // 내 메시지를 보낸 직후(자동 스크롤 전) 내용이 늘어도 깨우지 않는다 — AI 메시지(MESSAGE_RECEIVED)는 그대로 깨운다
    const grew = rawGrew && !sendHold;
    const justWoken = (now - lastWakeAt) < WAKE_HOLD_MS;
    if (!wasShown) {
        if (s.autoHide <= 0 || grew || initialShowPending || justWoken) {
            // 숨겨져 있던 버튼이 새 메시지·실제 스크롤·첫 표시로 다시 필요해진 순간: 깨우고 타이머 시작
            btn.classList.remove(IDLE_HIDDEN);
            startIdleTimer();
        } else {
            // 입력창·키보드로 #chat 높이만 줄어 거리가 벌어진 경우: 새 메시지도 사용자 스크롤도 아니므로 깨우지 않는다
            clearIdleTimer();
            btn.classList.add(IDLE_HIDDEN);
        }
    } else if (s.autoHide <= 0) {
        clearIdleTimer();
        btn.classList.remove(IDLE_HIDDEN);
    } else if (grew) {
        // 새 메시지·내용 증가: 숨겨져 있던 버튼도 깨우고 타이머를 새로 시작한다
        btn.classList.remove(IDLE_HIDDEN);
        startIdleTimer();
    } else if (initialShowPending && btn.classList.contains(IDLE_HIDDEN)) {
        btn.classList.remove(IDLE_HIDDEN);
        startIdleTimer();
    } else if (!autoHideTimer && !btn.classList.contains(IDLE_HIDDEN) && !hoverBtn) {
        startIdleTimer();
    }
    initialShowPending = false;
    lastWakeAt = 0;
    if (chat) {
        lastClientHeight = ch;
        if (!(sendHold && rawGrew)) lastScrollHeight = sh;
    }
    if (sendHold && rawGrew && !userSendTimer) {
        // 자동 스크롤이 끝난 뒤(또는 자동 스크롤이 꺼져 있으면 그대로일 때) 다시 판정한다
        userSendTimer = setTimeout(() => {
            userSendTimer = 0;
            scheduleUpdate();
        }, Math.max(0, SEND_HOLD_MS - (now - lastUserSendAt)) + 20);
    }
}

function onButtonClick() {
    const chat = getChat();
    if (!chat) return;
    const s = S();
    if (s.move === 'smooth' && typeof chat.scrollTo === 'function') {
        chat.scrollTo({ top: chat.scrollHeight, behavior: 'smooth' });
    } else {
        chat.scrollTop = chat.scrollHeight;
    }
    scheduleUpdate();
}

function ensureButton() {
    if (document.getElementById('araero_btn')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'araero_btn';
    btn.className = 'araero-btn';
    btn.setAttribute('aria-label', '맨 아래로 이동');
    btn.setAttribute('aria-hidden', 'true');
    btn.title = '맨 아래로';
    btn.tabIndex = -1;
    btn.innerHTML = '<span class="ara-icon"></span>';
    btn.addEventListener('click', onButtonClick);
    // PC: 버튼 위에 마우스를 올리고 있는 동안은 자동 숨김을 멈춘다
    btn.addEventListener('mouseenter', () => {
        hoverBtn = true;
        clearIdleTimer();
    });
    btn.addEventListener('mouseleave', () => {
        hoverBtn = false;
        const b = document.getElementById('araero_btn');
        if (b && b.classList.contains('is-show') && !b.classList.contains(IDLE_HIDDEN)) startIdleTimer();
    });
    document.body.appendChild(btn);
}

/* ---------------- 감시 ---------------- */

function onImageError(e) {
    const t = e.target;
    if (!(t instanceof HTMLImageElement) || !t.classList.contains('ara-img')) return;
    const src = t.getAttribute('src') || '';
    if (!src) return;
    brokenImg = src;
    refreshButton();
}

function bindObservers() {
    const chat = getChat();
    const form = getForm();
    const sheld = document.getElementById('sheld');
    clearIdleTimer();
    if (userSendTimer) { clearTimeout(userSendTimer); userSendTimer = 0; }
    hoverBtn = false;
    lastUserSendAt = 0;
    lastWakeAt = 0;
    lastResizeAt = 0;
    initialShowPending = true;
    lastClientHeight = chat ? chat.clientHeight : -1;
    lastScrollHeight = -1;
    lastScrollTop = chat ? chat.scrollTop : -1;
    document.getElementById('araero_btn')?.classList.remove(IDLE_HIDDEN);
    if (roChat) { roChat.disconnect(); roChat = null; }
    if (roForm) { roForm.disconnect(); roForm = null; }
    if (moChat) { moChat.disconnect(); moChat = null; }
    if (moSheld) { moSheld.disconnect(); moSheld = null; }
    if (moForm) { moForm.disconnect(); moForm = null; }

    if (typeof ResizeObserver === 'function') {
        if (chat) { roChat = new ResizeObserver(onChatResize); roChat.observe(chat); }
        if (form) { roForm = new ResizeObserver(scheduleUpdate); roForm.observe(form); }
    }
    if (chat && typeof MutationObserver === 'function') {
        moChat = new MutationObserver(scheduleUpdate);
        moChat.observe(chat, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: ['src', 'style', 'class', 'hidden'],
        });
    }
    // 크기 변화 없이 class/style만 바뀌어 좌표가 밀리는 경우 (서랍·테마 전환)
    if (typeof MutationObserver === 'function') {
        if (sheld) {
            moSheld = new MutationObserver(scheduleUpdateSoon);
            moSheld.observe(sheld, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
        }
        if (form) {
            moForm = new MutationObserver(scheduleUpdateSoon);
            moForm.observe(form, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
        }
    }
    // 채팅 요소가 바뀌면 예전 요소에 붙였던 리스너를 모두 떼고 새 요소에 다시 붙인다
    if (scrollBoundEl && scrollBoundEl !== chat) {
        scrollBoundEl.removeEventListener('scroll', onChatScroll);
        scrollBoundEl.removeEventListener('click', onChatClick);
        scrollBoundEl.removeEventListener('pointermove', onChatPointerMove);
        scrollBoundEl = null;
    }
    if (chat && chat !== scrollBoundEl) {
        chat.addEventListener('scroll', onChatScroll, { passive: true });
        chat.addEventListener('click', onChatClick, { passive: true });
        chat.addEventListener('pointermove', onChatPointerMove, { passive: true });
        scrollBoundEl = chat;
    }
}

function bindEvents() {
    try {
        const c = ctx();
        const es = c.eventSource;
        const et = c.event_types || c.eventTypes || {};
        if (!es || typeof es.on !== 'function') return;
        const add = (name, fn) => {
            const ev = et[name];
            if (ev !== undefined && ev !== null) es.on(ev, fn);
        };
        add('CHAT_CHANGED', () => { bindObservers(); scheduleUpdate(); });
        // 내 메시지 전송 직후: 자동 스크롤이 끝나기 전까지 scrollHeight 증가로 버튼이 깜빡이지 않게 기록만 남긴다
        add('MESSAGE_SENT', () => { lastUserSendAt = Date.now(); scheduleUpdate(); });
        for (const name of [
            'MESSAGE_RECEIVED', 'MESSAGE_DELETED', 'MESSAGE_SWIPED', 'MESSAGE_UPDATED', 'MESSAGE_EDITED',
            'CHARACTER_MESSAGE_RENDERED', 'USER_MESSAGE_RENDERED', 'MORE_MESSAGES_LOADED',
            'GENERATION_STARTED', 'GENERATION_ENDED', 'GENERATION_STOPPED', 'STREAM_TOKEN_RECEIVED',
        ]) add(name, scheduleUpdate);
    } catch { /* 무시 */ }
}

/* ---------------- 설정 화면 ---------------- */

function buildDrawer() {
    if (getRoot()) return;
    const host = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (!host) return;
    const s = S();
    const wrap = document.createElement('div');
    wrap.id = 'araero_drawer';
    wrap.className = 'extension_container araero-settings';
    wrap.innerHTML = `<div class="inline-drawer">
      <div class="inline-drawer-toggle inline-drawer-header"><b><i class="fa-solid fa-angles-down"></i> 아래로</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
      <div class="inline-drawer-content"><div class="ara-body">
        <div class="ara-row">
          <label for="ara_enabled">활성화</label>
          <div class="ara-ctrl"><label class="ara-switch"><input id="ara_enabled" type="checkbox" data-ara="enabled"><span class="ara-switch-ui"></span></label></div>
        </div>

        <details class="ara-fold" data-fold="settings"${s.foldSettings ? ' open' : ''}>
          <summary><i class="fa-solid fa-chevron-right ara-fold-arrow"></i><span>설정</span></summary>
          <div class="ara-fold-body">
            <div class="ara-row ara-row-stack">
              <label>위치</label>
              <div class="ara-ctrl"><div class="ara-seg" role="group" aria-label="위치">
                <button type="button" class="ara-seg-btn" data-ara="place" data-value="left">왼쪽</button>
                <button type="button" class="ara-seg-btn" data-ara="place" data-value="center">가운데</button>
                <button type="button" class="ara-seg-btn" data-ara="place" data-value="right">오른쪽</button>
              </div></div>
            </div>
            <div class="ara-row ara-row-stack">
              <label>이동 방식</label>
              <div class="ara-ctrl"><div class="ara-seg" role="group" aria-label="이동 방식">
                <button type="button" class="ara-seg-btn" data-ara="move" data-value="smooth">부드럽게</button>
                <button type="button" class="ara-seg-btn" data-ara="move" data-value="instant">빠르게</button>
              </div></div>
            </div>
            <div class="ara-row ara-numrow">
              <div class="ara-numhead">
                <label for="ara_gap">위아래 여백</label>
                <span class="ara-val" data-val="gap"></span>
              </div>
              <div class="ara-numctrl">
                <button type="button" class="ara-btn ara-step-btn" data-ara="num-dec" data-num="gap" aria-label="위아래 여백 줄이기"><i class="fa-solid fa-minus"></i></button>
                <input id="ara_gap" type="range" class="ara-range" min="0" max="48" step="1" data-ara="gap">
                <button type="button" class="ara-btn ara-step-btn" data-ara="num-inc" data-num="gap" aria-label="위아래 여백 늘리기"><i class="fa-solid fa-plus"></i></button>
              </div>
            </div>
            <div class="ara-row ara-numrow">
              <div class="ara-numhead">
                <label for="ara_offset_x">좌우 여백</label>
                <span class="ara-val" data-val="offsetX"></span>
              </div>
              <div class="ara-numctrl">
                <button type="button" class="ara-btn ara-step-btn" data-ara="num-dec" data-num="offsetX" aria-label="좌우 여백 줄이기"><i class="fa-solid fa-minus"></i></button>
                <input id="ara_offset_x" type="range" class="ara-range" min="-48" max="48" step="1" data-ara="offsetX">
                <button type="button" class="ara-btn ara-step-btn" data-ara="num-inc" data-num="offsetX" aria-label="좌우 여백 늘리기"><i class="fa-solid fa-plus"></i></button>
              </div>
            </div>
            <div class="ara-row ara-numrow">
              <div class="ara-numhead">
                <label for="ara_threshold">버튼 표시 거리</label>
                <span class="ara-val" data-val="threshold"></span>
              </div>
              <div class="ara-numctrl">
                <button type="button" class="ara-btn ara-step-btn" data-ara="num-dec" data-num="threshold" aria-label="버튼 표시 거리 줄이기"><i class="fa-solid fa-minus"></i></button>
                <input id="ara_threshold" type="range" class="ara-range" min="40" max="400" step="1" data-ara="threshold">
                <button type="button" class="ara-btn ara-step-btn" data-ara="num-inc" data-num="threshold" aria-label="버튼 표시 거리 늘리기"><i class="fa-solid fa-plus"></i></button>
              </div>
            </div>
            <div class="ara-row ara-numrow">
              <div class="ara-numhead">
                <label for="ara_auto_hide">자동 숨김</label>
                <span class="ara-val" data-val="autoHide"></span>
              </div>
              <div class="ara-numctrl">
                <button type="button" class="ara-btn ara-step-btn" data-ara="num-dec" data-num="autoHide" aria-label="자동 숨김 감소"><i class="fa-solid fa-minus"></i></button>
                <input id="ara_auto_hide" type="range" class="ara-range" min="0" max="10" step="1" data-ara="autoHide" aria-label="자동 숨김">
                <button type="button" class="ara-btn ara-step-btn" data-ara="num-inc" data-num="autoHide" aria-label="자동 숨김 증가"><i class="fa-solid fa-plus"></i></button>
              </div>
            </div>
            <button type="button" class="ara-btn ara-wide ara-reset-settings" data-ara="reset-settings">기본값 복원</button>
          </div>
        </details>

        <details class="ara-fold" data-fold="icon"${s.foldIcon ? ' open' : ''}>
          <summary><i class="fa-solid fa-chevron-right ara-fold-arrow"></i><span>아이콘 꾸미기</span></summary>
          <div class="ara-fold-body">
            <div class="ara-preview"><button type="button" class="araero-btn ara-preview-btn" tabindex="-1" aria-hidden="true"><span class="ara-icon"></span></button></div>
            <div class="ara-row ara-row-stack">
              <label>종류</label>
              <div class="ara-ctrl"><div class="ara-seg" role="group" aria-label="종류">
                <button type="button" class="ara-seg-btn" data-ara="kind" data-value="default">기본</button>
                <button type="button" class="ara-seg-btn" data-ara="kind" data-value="emoji">이모지</button>
                <button type="button" class="ara-seg-btn" data-ara="kind" data-value="image">이미지</button>
              </div></div>
            </div>
            <div class="ara-kind-body"></div>
            <div class="ara-row ara-numrow">
              <div class="ara-numhead">
                <label for="ara_size">크기 (px)</label>
                <span class="ara-val" data-val="size"></span>
              </div>
              <div class="ara-numctrl">
                <button type="button" class="ara-btn ara-step-btn" data-ara="num-dec" data-num="size" aria-label="크기 줄이기"><i class="fa-solid fa-minus"></i></button>
                <input id="ara_size" type="range" class="ara-range" min="24" max="64" step="1" data-ara="size">
                <button type="button" class="ara-btn ara-step-btn" data-ara="num-inc" data-num="size" aria-label="크기 늘리기"><i class="fa-solid fa-plus"></i></button>
              </div>
            </div>
            <div class="ara-row ara-row-stack">
              <label>테두리 모양</label>
              <div class="ara-ctrl"><div class="ara-seg" role="group" aria-label="테두리 모양">
                <button type="button" class="ara-seg-btn" data-ara="shape" data-value="circle">원</button>
                <button type="button" class="ara-seg-btn" data-ara="shape" data-value="rounded">둥근 네모</button>
                <button type="button" class="ara-seg-btn" data-ara="shape" data-value="none">없음</button>
              </div></div>
            </div>
            <div class="ara-colors"></div>
            <div class="ara-row ara-numrow">
              <div class="ara-numhead">
                <label for="ara_opacity">불투명도</label>
                <span class="ara-val" data-val="opacity"></span>
              </div>
              <div class="ara-numctrl">
                <button type="button" class="ara-btn ara-step-btn" data-ara="num-dec" data-num="opacity" aria-label="불투명도 줄이기"><i class="fa-solid fa-minus"></i></button>
                <input id="ara_opacity" type="range" class="ara-range" min="10" max="100" step="1" data-ara="opacity">
                <button type="button" class="ara-btn ara-step-btn" data-ara="num-inc" data-num="opacity" aria-label="불투명도 늘리기"><i class="fa-solid fa-plus"></i></button>
              </div>
            </div>
            <button type="button" class="ara-btn ara-wide ara-reset-icon" data-ara="reset-icon">기본값 복원</button>
          </div>
        </details>
      </div></div>
    </div>`;
    host.appendChild(wrap);

    const body = wrap.querySelector('.ara-body');
    body.addEventListener('click', onDrawerClick);
    body.addEventListener('input', onDrawerInput);
    body.addEventListener('change', onDrawerChange);
    body.addEventListener('focusout', (e) => {
        const t = e.target;
        if (t?.dataset?.ara === 'rgbnum' && t.isConnected) commitRgbNum(t);
    });
    body.addEventListener('toggle', (e) => {
        const d = e.target;
        if (!d || d.tagName !== 'DETAILS') return;
        if (d.dataset.color) { colorOpen[d.dataset.color] = d.open; return; }
        // 설정·아이콘 꾸미기 접이식은 열림/닫힘을 저장해 다시 열어도 그대로 둔다
        const key = d.dataset.fold === 'settings' ? 'foldSettings' : d.dataset.fold === 'icon' ? 'foldIcon' : '';
        if (!key) return;
        const s = S();
        if (s[key] !== d.open) { s[key] = d.open; save(); }
    }, true);
}

function colorRowHtml(key, label) {
    const s = S();
    const val = s[key];
    const [r, g, b] = val ? hex2rgb(val) : themeRGB(COLOR_VARS[key]);
    const ch = ['r', 'g', 'b'].map((c, i) => {
        const label2 = `aria-label="${label} ${'RGB'[i]}"`;
        return `<div class="ara-chrow"><b>${'RGB'[i]}</b><input type="range" min="0" max="255" step="1" class="ara-rng ara-rng-${c}" data-ara="rgb" data-key="${key}" data-ch="${c}" value="${[r, g, b][i]}" ${label2}><input type="number" inputmode="numeric" min="0" max="255" class="text_pole ara-rgb" data-ara="rgbnum" data-key="${key}" data-ch="${c}" value="${[r, g, b][i]}" ${label2}></div>`;
    }).join('');
    // 컬러 이모지 안내는 아이콘 색 접이식 칸 안, RGB 줄 위에만 둔다 (기본·이미지 탭에는 없음)
    const note = key === 'iconColor' && s.kind === 'emoji' ? '<div class="ara-note">컬러 이모지는 색이 적용되지 않아요.</div>' : '';
    return `<details class="ara-colorfold" data-color="${key}"${colorOpen[key] ? ' open' : ''}><summary><span class="ara-swatch" style="background:${rgb2hex(r, g, b)}"></span><span class="ara-color-label">${label}</span><span class="ara-color-state">${val ? `RGB ${r}, ${g}, ${b}` : '기본색'}</span></summary><div class="ara-colorrow">${note}${ch}<div class="ara-colortop"><button type="button" class="ara-btn ara-reset-color" data-ara="color-reset" data-key="${key}"><span>${val ? '기본색으로' : '기본색 사용 중'}</span></button></div></div></details>`;
}

function renderColors() {
    const host = getRoot()?.querySelector('.ara-colors');
    if (!host) return;
    const s = S();
    let html = '';
    if (s.kind !== 'image') {
        html += colorRowHtml('iconColor', '아이콘 색');
    }
    html += colorRowHtml('bgColor', '배경 색');
    if (s.shape !== 'none') html += colorRowHtml('borderColor', '테두리 색');
    host.innerHTML = html;
}

function updateColorRow(key, resetInputs) {
    const s = S();
    const row = document.querySelector(`.ara-colors details[data-color="${key}"]`);
    if (!row) return;
    const val = s[key];
    const [r, g, b] = val ? hex2rgb(val) : themeRGB(COLOR_VARS[key]);
    const sw = row.querySelector('.ara-swatch');
    if (sw) sw.style.background = rgb2hex(r, g, b);
    const state = row.querySelector('.ara-color-state');
    if (state) state.textContent = val ? `RGB ${r}, ${g}, ${b}` : '기본색';
    const resetLabel = row.querySelector('[data-ara="color-reset"] span');
    if (resetLabel) resetLabel.textContent = val ? '기본색으로' : '기본색 사용 중';
    if (resetInputs) {
        const vals = { r: r, g: g, b: b };
        row.querySelectorAll('[data-ch]').forEach(inp => { inp.value = String(vals[inp.dataset.ch]); });
    }
}

function renderKindBody() {
    const host = getRoot()?.querySelector('.ara-kind-body');
    if (!host) return;
    const s = S();
    if (s.kind === 'default') {
        host.innerHTML = `<div class="ara-presets" role="group" aria-label="기본 아이콘">${PRESETS.map(p =>
            `<button type="button" class="ara-btn ara-preset${p === s.preset ? ' is-on' : ''}" data-ara="preset" data-value="${p}" aria-label="${p}"><i class="fa-solid fa-${p}" aria-hidden="true"></i></button>`).join('')}</div>`;
    } else if (s.kind === 'emoji') {
        host.innerHTML = `<input type="text" class="text_pole ara-input" data-ara="emoji" maxlength="64" placeholder="이모지 · 특수문자 입력" value="${esc(s.emoji)}">`;
    } else {
        const isData = String(s.img).startsWith('data:');
        host.innerHTML = `<input type="text" class="text_pole ara-input" data-ara="img" placeholder="이미지 주소 (https://...)" value="${isData ? '' : esc(s.img)}">
          <button type="button" class="ara-btn ara-upload" data-ara="upload">기기에서 이미지 올리기</button>
          <input type="file" accept="image/*" class="ara-file" data-ara="file" style="display:none">`;
    }
}

function syncUI() {
    const root = getRoot();
    if (!root) return;
    const s = S();
    const enabled = root.querySelector('input[data-ara="enabled"]');
    if (enabled) enabled.checked = !!s.enabled;

    const setFold = (name, open) => {
        const el = root.querySelector(`details.ara-fold[data-fold="${name}"]`);
        if (el && el.open !== !!open) el.open = !!open;
    };
    setFold('settings', s.foldSettings);
    setFold('icon', s.foldIcon);

    root.querySelectorAll('.ara-seg-btn').forEach(b => {
        const on = s[b.dataset.ara] === b.dataset.value;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const setRange = (name, v) => {
        const el = root.querySelector(`input[type="range"][data-ara="${name}"]`);
        if (el) el.value = String(v);
    };
    setRange('gap', s.gap);
    setRange('offsetX', s.offsetX);
    setRange('threshold', s.threshold);
    setRange('autoHide', s.autoHide);
    setRange('size', s.size);
    setRange('opacity', s.opacity);

    root.querySelectorAll('.ara-preset').forEach(b => {
        const on = b.dataset.value === s.preset;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    updateBadges();
}

function updateBadges() {
    const root = getRoot();
    if (!root) return;
    const s = S();
    const put = (k, text) => {
        const el = root.querySelector(`[data-val="${k}"]`);
        if (el) el.textContent = text;
    };
    put('gap', `${s.gap}px`);
    put('offsetX', `${s.offsetX > 0 ? '+' : ''}${s.offsetX}px`);
    put('threshold', `${s.threshold}px`);
    put('autoHide', s.autoHide === 0 ? '끄기' : `${s.autoHide}초`);
    put('opacity', `${s.opacity}%`);
    put('size', `${s.size}px`);
}

const colorChannelIndex = ch => ({ r: 0, g: 1, b: 2 }[ch]);

function onColorChange(t) {
    const row = t.closest('details[data-color]');
    if (!row) return;
    const key = row.dataset.color;
    if (!(key in COLOR_VARS)) return;
    const idx = colorChannelIndex(t.dataset.ch);
    if (idx === undefined) return;
    const raw = String(t.value ?? '').trim();
    // 숫자칸이 비었거나 아직 숫자가 아니면 확정 전이므로 건드리지 않는다
    if (t.dataset.ara === 'rgbnum' && (raw === '' || !Number.isFinite(Number(raw)))) return;
    const n = Math.round(Number(raw));
    if (!Number.isFinite(n)) return;
    const s = S();
    const cur = s[key] ? hex2rgb(s[key]) : themeRGB(COLOR_VARS[key]);
    cur[idx] = Math.min(255, Math.max(0, n));
    s[key] = rgb2hex(cur[0], cur[1], cur[2]);
    save();
    row.querySelectorAll(`[data-ch="${t.dataset.ch}"]`).forEach(inp => { if (inp !== t) inp.value = String(cur[idx]); });
    updateColorRow(key, false);
    refreshButton();
}

// 숫자칸 확정(change/blur): 0~255로 자르고 칸 표시까지 맞춘다. 빈칸이면 저장값으로 되돌린다
function commitRgbNum(t) {
    const row = t.closest('details[data-color]');
    if (!row) return;
    const key = row.dataset.color;
    if (!(key in COLOR_VARS)) return;
    const idx = colorChannelIndex(t.dataset.ch);
    if (idx === undefined) return;
    const s = S();
    const raw = String(t.value ?? '').trim();
    const num = raw === '' ? NaN : Number(raw);
    if (!Number.isFinite(num)) {
        const cur = s[key] ? hex2rgb(s[key]) : themeRGB(COLOR_VARS[key]);
        row.querySelectorAll(`[data-ch="${t.dataset.ch}"]`).forEach(inp => { inp.value = String(cur[idx]); });
        return;
    }
    const n = Math.min(255, Math.max(0, Math.round(num)));
    const cur = s[key] ? hex2rgb(s[key]) : themeRGB(COLOR_VARS[key]);
    if (n === cur[idx]) {
        row.querySelectorAll(`[data-ch="${t.dataset.ch}"]`).forEach(inp => { inp.value = String(n); });
        return;
    }
    cur[idx] = n;
    s[key] = rgb2hex(cur[0], cur[1], cur[2]);
    save();
    row.querySelectorAll(`[data-ch="${t.dataset.ch}"]`).forEach(inp => { inp.value = String(n); });
    updateColorRow(key, false);
    refreshButton();
}

function onDrawerInput(e) {
    const t = e.target;
    const a = t?.dataset?.ara;
    if (!a || !t.isConnected) return;
    const s = S();
    switch (a) {
        case 'gap':
            s.gap = clampInt(t.value, MIN_GAP, MAX_GAP, DEFAULTS.gap);
            save(); updateBadges(); scheduleUpdate();
            break;
        case 'offsetX':
            s.offsetX = clampInt(t.value, MIN_OFFSET, MAX_OFFSET, DEFAULTS.offsetX);
            save(); updateBadges(); scheduleUpdate();
            break;
        case 'threshold':
            s.threshold = clampInt(t.value, MIN_THRESHOLD, MAX_THRESHOLD, DEFAULTS.threshold);
            save(); updateBadges(); scheduleUpdate();
            break;
        case 'autoHide':
            s.autoHide = clampInt(t.value, MIN_AUTOHIDE, MAX_AUTOHIDE, DEFAULTS.autoHide);
            save(); updateBadges(); onAutoHideSettingChanged();
            break;
        case 'size':
            s.size = clampInt(t.value, MIN_SIZE, MAX_SIZE, DEFAULTS.size);
            save(); updateBadges(); refreshButton();
            break;
        case 'opacity':
            s.opacity = clampInt(t.value, MIN_OPACITY, MAX_OPACITY, DEFAULTS.opacity);
            save(); updateBadges(); refreshButton();
            break;
        case 'emoji': {
            const capped = capEmoji(t.value);
            s.emoji = capped;
            if (t.value !== capped && !e.isComposing) t.value = capped;
            save(); refreshButton();
            break;
        }
        case 'img':
            s.img = t.value.trim();
            brokenImg = '';
            save(); refreshButton();
            break;
        case 'rgb':
        case 'rgbnum':
            onColorChange(t);
            break;
        default:
            break;
    }
}

function onDrawerChange(e) {
    const t = e.target;
    const a = t?.dataset?.ara;
    if (a === 'enabled') {
        const s = S();
        s.enabled = !!t.checked;
        save();
        scheduleUpdate();
    } else if (a === 'rgbnum') {
        commitRgbNum(t);
    } else if (a === 'file') {
        const file = t.files && t.files[0];
        if (file) handleFile(file);
        setTimeout(() => { t.value = ''; }, 0);
    }
}

function onDrawerClick(e) {
    const b = e.target.closest?.('[data-ara]');
    if (!b) return;
    const a = b.dataset.ara;
    const s = S();
    switch (a) {
        case 'place':
        case 'move':
        case 'kind':
        case 'preset':
        case 'shape':
            s[a] = b.dataset.value;
            if (a === 'kind') { brokenImg = ''; renderKindBody(); renderColors(); }
            if (a === 'shape') renderColors();
            save();
            syncUI();
            refreshButton();
            break;
        case 'num-dec':
        case 'num-inc': {
            const key = b.dataset.num;
            const lim = NUM_LIMITS[key];
            if (!lim) break;
            s[key] = clampInt(s[key] + (a === 'num-inc' ? STEP : -STEP), lim[0], lim[1], DEFAULTS[key]);
            save();
            syncUI();
            refreshButton();
            if (key === 'autoHide') onAutoHideSettingChanged();
            break;
        }
        case 'color-reset': {
            const key = b.dataset.key;
            if (key in colorOpen) {
                s[key] = '';
                save();
                updateColorRow(key, true);
                refreshButton();
            }
            break;
        }
        case 'upload': {
            const file = getRoot()?.querySelector('input[data-ara="file"]');
            if (file) file.click();
            break;
        }
        case 'reset-settings':
            restoreSettingsDefaults();
            break;
        case 'reset-icon':
            restoreIconDefaults();
            break;
        default:
            break;
    }
}

// 기본값 복원은 각 접이식 칸 안의 항목만 되돌린다 (활성화 스위치와 다른 칸은 그대로)
function restoreSettingsDefaults() {
    const s = S();
    for (const key of SETTINGS_KEYS) s[key] = DEFAULTS[key];
    save();
    syncUI();
    scheduleUpdate();
    onAutoHideSettingChanged();
}

function restoreIconDefaults() {
    const s = S();
    for (const key of ICON_KEYS) s[key] = DEFAULTS[key];
    brokenImg = '';
    colorOpen.iconColor = colorOpen.bgColor = colorOpen.borderColor = false;
    save();
    renderKindBody();
    renderColors();
    syncUI();
    refreshButton();
}

/* ---------------- 이미지 업로드 ---------------- */

function resizeImageFile(file) {
    return new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onerror = reject;
        fr.onload = () => {
            const img = new Image();
            img.onerror = reject;
            img.onload = () => {
                try {
                    const iw = img.naturalWidth || UPLOAD_MAX_PX;
                    const ih = img.naturalHeight || UPLOAD_MAX_PX;
                    const r = Math.min(1, UPLOAD_MAX_PX / Math.max(iw, ih));
                    const cv = document.createElement('canvas');
                    cv.width = Math.max(1, Math.round(iw * r));
                    cv.height = Math.max(1, Math.round(ih * r));
                    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
                    resolve(cv.toDataURL('image/png'));
                } catch (err) {
                    reject(err);
                }
            };
            img.src = fr.result;
        };
        fr.readAsDataURL(file);
    });
}

function toastWarning(msg) {
    try { window.toastr?.warning?.(msg); } catch { /* 무시 */ }
}

function handleFile(file) {
    if (!file || !/^image\//i.test(file.type || '')) return;
    resizeImageFile(file).then(dataUrl => {
        if (!dataUrl) return;
        const s = S();
        s.kind = 'image';
        s.img = dataUrl;
        brokenImg = '';
        save();
        renderKindBody();
        renderColors();
        syncUI();
        refreshButton();
    }).catch(() => { toastWarning('이미지를 불러오지 못했어요.'); });
}

/* ---------------- 시작 ---------------- */

function ensureDrawer(tries = 0) {
    buildDrawer();
    const root = getRoot();
    if (!root) {
        if (tries < 20) setTimeout(() => ensureDrawer(tries + 1), 500);
        return;
    }
    renderKindBody();
    renderColors();
    syncUI();
    refreshButton();
}

function init() {
    ensureButton();
    ensureDrawer();
    bindObservers();
    bindEvents();

    window.addEventListener('resize', scheduleUpdate, { passive: true });
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', scheduleUpdate, { passive: true });
        window.visualViewport.addEventListener('scroll', scheduleUpdate, { passive: true });
    }
    // 서랍·패널 전환: 크기 변화 없이 위치만 바뀌는 경우까지 따라간다
    document.addEventListener('transitionend', (e) => {
        const t = e.target;
        if (t instanceof Element && t.closest?.('#sheld, #form_sheld, #chat, #top-bar, #top-settings-holder, .drawer-content')) scheduleUpdateSoon();
    }, true);
    document.addEventListener('click', (e) => {
        const t = e.target;
        if (t instanceof Element && t.closest?.('#top-bar, #top-settings-holder, #left-nav-panel, #right-nav-panel')) scheduleUpdateSoon();
    }, true);
    document.addEventListener('error', onImageError, true);
    document.addEventListener('load', (e) => {
        const t = e.target;
        if (t instanceof HTMLImageElement && t.closest?.('#chat')) scheduleUpdate();
    }, true);

    refreshButton();
}

function ready(fn) {
    if (typeof jQuery === 'function') jQuery(fn);
    else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
}

ready(() => {
    if (window.__araeroReady) return;
    window.__araeroReady = true;
    init();
});
