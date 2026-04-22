// --- Storage ---
const STORAGE_KEY = 'syokuji_sessions';

function loadSessions() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch { return []; }
}

function saveSessions(sessions) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

// --- State ---
let sessions = loadSessions();
let timerInterval = null;
let startTime = null;
let currentViewMonth = new Date();
let timelineChart = null;
let monthlyChart = null;

// --- DOM ---
const mainBtn = document.getElementById('main-btn');
const timerDisplay = document.getElementById('timer-display');
const timerStatus = document.getElementById('timer-status');
const todayTotal = document.getElementById('today-total');

// --- Timer ---
function formatDuration(ms) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600).toString().padStart(2, '0');
  const m = Math.floor((s % 3600) / 60).toString().padStart(2, '0');
  const sec = (s % 60).toString().padStart(2, '0');
  return `${h}:${m}:${sec}`;
}

function formatHHMM(date) {
  return date.toTimeString().slice(0, 5);
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function getTodaySessions() {
  const key = todayKey();
  return sessions.filter(s => s.date === key);
}

function getTodayTotalMin() {
  return Math.round(getTodaySessions().reduce((sum, s) => sum + s.durationMs, 0) / 60000);
}

mainBtn.addEventListener('click', () => {
  if (!timerInterval) {
    // Start
    startTime = Date.now();
    timerInterval = setInterval(() => {
      timerDisplay.textContent = formatDuration(Date.now() - startTime);
    }, 1000);
    mainBtn.textContent = '食事ストップ';
    mainBtn.className = 'btn-stop';
    timerStatus.textContent = '食事中…';
  } else {
    // Stop
    clearInterval(timerInterval);
    timerInterval = null;
    const endTime = Date.now();
    const durationMs = endTime - startTime;

    const session = {
      date: todayKey(),
      start: startTime,
      end: endTime,
      durationMs,
    };
    sessions.push(session);
    saveSessions(sessions);

    timerDisplay.textContent = '00:00:00';
    mainBtn.textContent = '食事スタート';
    mainBtn.className = 'btn-start';
    timerStatus.textContent = '記録しました！';
    setTimeout(() => { timerStatus.textContent = '準備完了'; }, 2000);

    todayTotal.textContent = getTodayTotalMin();
  }
});

// --- Tabs ---
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    const tab = document.getElementById('tab-' + btn.dataset.tab);
    tab.classList.add('active');
    if (btn.dataset.tab === 'today') renderToday();
    if (btn.dataset.tab === 'monthly') renderMonthly();
  });
});

// --- Today Tab ---
function renderToday() {
  const todaySessions = getTodaySessions();

  // Sessions list
  const list = document.getElementById('sessions-list');
  list.innerHTML = '';
  if (todaySessions.length === 0) {
    list.innerHTML = '<p style="color:#aaa;font-size:13px;text-align:center;margin-top:16px;">まだ記録がありません</p>';
  } else {
    todaySessions.forEach(s => {
      const div = document.createElement('div');
      div.className = 'session-item';
      const startStr = formatHHMM(new Date(s.start));
      const endStr = formatHHMM(new Date(s.end));
      const min = Math.round(s.durationMs / 60000);
      div.innerHTML = `<span class="session-time">${startStr} ～ ${endStr}</span><span class="session-duration">${min} 分</span>`;
      list.appendChild(div);
    });
  }

  // Timeline bar chart (24h)
  const ctx = document.getElementById('timeline-chart').getContext('2d');
  if (timelineChart) timelineChart.destroy();

  // Build 48 half-hour slots
  const slots = Array(48).fill(0);
  todaySessions.forEach(s => {
    let t = s.start;
    while (t < s.end) {
      const d = new Date(t);
      const slot = d.getHours() * 2 + (d.getMinutes() >= 30 ? 1 : 0);
      const slotEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(),
        Math.floor(slot / 2), (slot % 2) * 30 + 30).getTime();
      const overlap = Math.min(s.end, slotEnd) - t;
      slots[slot] += overlap / 60000;
      t = slotEnd;
    }
  });

  const labels = Array.from({length: 48}, (_, i) => {
    const h = Math.floor(i / 2);
    const m = i % 2 === 0 ? '00' : '30';
    return i % 4 === 0 ? `${h}:${m}` : '';
  });

  timelineChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        data: slots,
        backgroundColor: '#2d7a4f',
        borderRadius: 2,
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 10 } } },
        y: { title: { display: true, text: '分', font: { size: 11 } }, beginAtZero: true }
      }
    }
  });
}

// --- Monthly Tab ---
function renderMonthly() {
  const y = currentViewMonth.getFullYear();
  const m = currentViewMonth.getMonth();
  document.getElementById('month-label').textContent = `${y}年 ${m + 1}月`;

  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const labels = Array.from({length: daysInMonth}, (_, i) => `${i + 1}`);
  const data = Array.from({length: daysInMonth}, (_, i) => {
    const dateKey = `${y}-${String(m+1).padStart(2,'0')}-${String(i+1).padStart(2,'0')}`;
    const daySessions = sessions.filter(s => s.date === dateKey);
    return Math.round(daySessions.reduce((sum, s) => sum + s.durationMs, 0) / 60000);
  });

  const ctx = document.getElementById('monthly-chart').getContext('2d');
  if (monthlyChart) monthlyChart.destroy();

  monthlyChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: '食事時間（分）',
        data,
        backgroundColor: data.map(v => v > 0 ? '#2d7a4f' : '#e0e0e0'),
        borderRadius: 3,
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 10 } } },
        y: { title: { display: true, text: '分', font: { size: 11 } }, beginAtZero: true }
      }
    }
  });

  // Stats
  const nonZero = data.filter(v => v > 0);
  const avg = nonZero.length ? Math.round(nonZero.reduce((a, b) => a + b, 0) / nonZero.length) : 0;
  const max = nonZero.length ? Math.max(...nonZero) : 0;
  const total = data.reduce((a, b) => a + b, 0);

  document.getElementById('monthly-stats').innerHTML = `
    <div class="stat-card"><div class="stat-label">月合計</div><div class="stat-value">${total}<span class="stat-unit"> 分</span></div></div>
    <div class="stat-card"><div class="stat-label">1日平均</div><div class="stat-value">${avg}<span class="stat-unit"> 分</span></div></div>
    <div class="stat-card"><div class="stat-label">最長の日</div><div class="stat-value">${max}<span class="stat-unit"> 分</span></div></div>
  `;
}

document.getElementById('prev-month').addEventListener('click', () => {
  currentViewMonth.setMonth(currentViewMonth.getMonth() - 1);
  renderMonthly();
});

document.getElementById('next-month').addEventListener('click', () => {
  currentViewMonth.setMonth(currentViewMonth.getMonth() + 1);
  renderMonthly();
});

// --- Init ---
todayTotal.textContent = getTodayTotalMin();
