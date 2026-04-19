// =============================================
// Stock Portfolio Web App
// =============================================

// === Password / Auth ===
const PASS_KEY = 'sp_pass_hash';
const DATA_KEY = 'sp_data';

function simpleHash(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const c = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + c;
        hash |= 0;
    }
    return hash.toString();
}

function isFirstTime() {
    return !localStorage.getItem(PASS_KEY);
}

function handleLogin() {
    const input = document.getElementById('password-input');
    const error = document.getElementById('login-error');
    const pw = input.value.trim();
    if (!pw) { error.textContent = '請輸入密碼'; return; }

    if (isFirstTime()) {
        localStorage.setItem(PASS_KEY, simpleHash(pw));
        enterApp();
    } else {
        if (simpleHash(pw) === localStorage.getItem(PASS_KEY)) {
            enterApp();
        } else {
            error.textContent = '密碼錯誤';
            input.value = '';
        }
    }
}

function enterApp() {
    document.getElementById('login-screen').style.display = 'none';
    document.getElementById('app').style.display = '';
    loadData();
    switchTab('dashboard');
}

function logout() {
    closeSettings();
    document.getElementById('app').style.display = 'none';
    document.getElementById('login-screen').style.display = '';
    document.getElementById('password-input').value = '';
    document.getElementById('login-error').textContent = '';
}

function changePassword() {
    const newPw = prompt('請輸入新密碼：');
    if (newPw && newPw.trim()) {
        localStorage.setItem(PASS_KEY, simpleHash(newPw.trim()));
        alert('密碼已變更');
    }
}

// Init login screen
document.addEventListener('DOMContentLoaded', () => {
    if (isFirstTime()) {
        document.getElementById('first-time-hint').style.display = '';
    }
    document.getElementById('password-input').addEventListener('keydown', e => {
        if (e.key === 'Enter') handleLogin();
    });
});

// === Data Model ===
let data = {
    taiwanStocks: [],
    usStocks: [],
    cashTWD: 0,
    cashUSD: 0,
    usdToTWD: 31.5,
    snapshots: [],
    transactions: [],
    lastRefreshed: null,
};

function loadData() {
    const saved = localStorage.getItem(DATA_KEY);
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            data = { ...data, ...parsed };
        } catch (e) { console.error('Load error', e); }
    }
}

function saveData() {
    localStorage.setItem(DATA_KEY, JSON.stringify(data));
}

function exportData() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `portfolio_${new Date().toISOString().slice(0,10)}.json`;
    a.click(); URL.revokeObjectURL(url);
}

function importData(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const imported = JSON.parse(e.target.result);
            data = { ...data, ...imported };
            saveData();
            switchTab(currentTab);
            alert('匯入成功');
        } catch (err) { alert('匯入失敗：檔案格式錯誤'); }
    };
    reader.readAsText(file);
    closeSettings();
}

function clearAllData() {
    if (confirm('確定要清除所有資料嗎？此操作無法復原。')) {
        localStorage.removeItem(DATA_KEY);
        data = { taiwanStocks: [], usStocks: [], cashTWD: 0, cashUSD: 0, usdToTWD: 31.5, snapshots: [], transactions: [], lastRefreshed: null };
        switchTab(currentTab);
        closeSettings();
    }
}

// === Computed Values ===
function uuid() { return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2); }

function stockCurrentValue(s) { return s.shares * (s.currentPrice || 0); }
function stockTotalCost(s) { return s.shares * s.costBasis; }
function stockPL(s) { return stockCurrentValue(s) - stockTotalCost(s); }
function stockReturnRate(s) { const cost = stockTotalCost(s); return cost > 0 ? (stockPL(s) / cost * 100) : 0; }
function yahooSymbol(s) { return s.market === 'taiwan' ? s.symbol + '.TW' : s.symbol; }

function twTotal() { return data.taiwanStocks.reduce((sum, s) => sum + stockCurrentValue(s), 0); }
function usTotal() { return data.usStocks.reduce((sum, s) => sum + stockCurrentValue(s), 0); }
function usTotalTWD() { return usTotal() * data.usdToTWD; }
function cashUSDinTWD() { return data.cashUSD * data.usdToTWD; }
function totalCashTWD() { return data.cashTWD + cashUSDinTWD(); }
function totalAssets() { return twTotal() + usTotalTWD() + totalCashTWD(); }

function totalCostTWD() {
    return data.taiwanStocks.reduce((s, st) => s + stockTotalCost(st), 0)
         + data.usStocks.reduce((s, st) => s + stockTotalCost(st), 0) * data.usdToTWD;
}
function totalPLTWD() {
    return data.taiwanStocks.reduce((s, st) => s + stockPL(st), 0)
         + data.usStocks.reduce((s, st) => s + stockPL(st), 0) * data.usdToTWD;
}
function totalReturnRate() { const c = totalCostTWD(); return c > 0 ? (totalPLTWD() / c * 100) : 0; }

// === Formatting ===
function fmtCurrency(val, currency = 'TWD') {
    if (currency === 'TWD') return 'NT$' + Math.round(val).toLocaleString();
    return '$' + val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtPct(val) { return (val >= 0 ? '+' : '') + val.toFixed(2) + '%'; }
function fmtDate(d) {
    const dt = new Date(d);
    return `${dt.getFullYear()}/${(dt.getMonth()+1).toString().padStart(2,'0')}/${dt.getDate().toString().padStart(2,'0')} ${dt.getHours().toString().padStart(2,'0')}:${dt.getMinutes().toString().padStart(2,'0')}:${dt.getSeconds().toString().padStart(2,'0')}`;
}
function fmtWan(val) { return (val / 10000).toFixed(1) + '萬'; }
function plClass(val) { return val > 0 ? 'pl-positive' : val < 0 ? 'pl-negative' : 'pl-neutral'; }

// === Color Palette ===
const COLORS = ['#007aff','#34c759','#ff9500','#af52de','#ff2d55','#32ade6','#ffcc00','#00c7be','#5856d6','#5ac8fa','#a2845e','#ff3b30'];

// === Tab Navigation ===
let currentTab = 'dashboard';
let chartInstances = {};

function destroyCharts() {
    Object.values(chartInstances).forEach(c => c.destroy());
    chartInstances = {};
}

function switchTab(tab) {
    currentTab = tab;
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    const titles = { 'dashboard': '資產總覽', 'tw-stocks': '台股', 'us-stocks': '美股', 'cash': '現金管理', 'history': '歷史記錄' };
    document.getElementById('header-title').textContent = titles[tab] || '';
    destroyCharts();
    const content = document.getElementById('content');

    switch (tab) {
        case 'dashboard': renderDashboard(content); break;
        case 'tw-stocks': renderStockList(content, 'taiwan'); break;
        case 'us-stocks': renderStockList(content, 'us'); break;
        case 'cash': renderCash(content); break;
        case 'history': renderHistory(content); break;
    }
}

// === Settings ===
function showSettings() {
    document.getElementById('settings-overlay').style.display = '';
}
function closeSettings(e) {
    if (e && e.target !== document.getElementById('settings-overlay')) return;
    document.getElementById('settings-overlay').style.display = 'none';
}

// === Modal ===
function openModal(title, bodyHTML) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = `<div class="modal-body-inner">${bodyHTML}</div>`;
    document.getElementById('modal-overlay').style.display = '';
}
function closeModal(e) {
    if (e && e.target !== document.getElementById('modal-overlay') && e.target !== document.querySelector('.modal-close')) return;
    document.getElementById('modal-overlay').style.display = 'none';
}

// =============================================
// DASHBOARD
// =============================================
function renderDashboard(el) {
    const ta = totalAssets();
    const pl = totalPLTWD();
    const rr = totalReturnRate();

    let html = '';

    // Total Assets
    html += `<div class="card total-assets-card">
        <div class="card-title">總資產（台幣）</div>
        <div class="card-value">${fmtCurrency(ta)}</div>
    </div>`;

    // Allocation Chart
    const allocSlices = [
        { label: '台股', value: Math.max(twTotal(), 0), color: '#007aff' },
        { label: '美股', value: Math.max(usTotalTWD(), 0), color: '#34c759' },
        { label: '台幣現金', value: Math.max(data.cashTWD, 0), color: '#ff9500' },
        { label: '美金現金', value: Math.max(cashUSDinTWD(), 0), color: '#ffcc00' },
    ].filter(s => s.value > 0);

    const allocTotal = allocSlices.reduce((s, x) => s + x.value, 0);

    html += `<div class="card">
        <div class="card-title">資產配置</div>`;
    if (allocSlices.length === 0) {
        html += `<div class="empty-state">尚無資產資料</div>`;
    } else {
        html += `<div class="chart-container"><canvas id="alloc-chart"></canvas></div>
        <div class="chart-legend">`;
        allocSlices.forEach(s => {
            const pct = allocTotal > 0 ? Math.round(s.value / allocTotal * 100) : 0;
            html += `<div class="legend-item">
                <div class="legend-dot" style="background:${s.color}"></div>
                <span class="legend-label">${s.label}</span>
                <span class="legend-pct">${pct}%</span>
                <span class="legend-value">${fmtCurrency(s.value)}</span>
            </div>`;
        });
        html += `</div>`;
    }
    html += `</div>`;

    // Stock Breakdown — side by side
    html += `<div class="row">`;
    html += renderBreakdownCard('台股', data.taiwanStocks, twTotal(), 'TWD', 'taiwan');
    html += renderBreakdownCard('美股', data.usStocks, usTotal(), 'USD', 'us');
    html += `</div>`;

    // P&L Card
    html += `<div class="card">
        <div style="display:flex;justify-content:space-between;align-items:flex-end">
            <div>
                <div class="card-title">股票總損益（台幣）</div>
                <div class="card-value small ${plClass(pl)}">${pl >= 0 ? '+' : ''}${fmtCurrency(pl)}</div>
            </div>
            <div style="text-align:right">
                <div class="card-title">報酬率</div>
                <div class="card-value small ${plClass(rr)}">${fmtPct(rr)}</div>
            </div>
        </div>
    </div>`;

    // Cash Cards
    html += `<div class="row">
        <div class="card">
            <div class="card-title" style="color:#ff9500">● 台幣現金</div>
            <div class="card-value small">${fmtCurrency(data.cashTWD)}</div>
        </div>
        <div class="card">
            <div class="card-title" style="color:#ffcc00">● 美金現金</div>
            <div class="card-value small">${fmtCurrency(data.cashUSD, 'USD')}</div>
        </div>
    </div>`;

    // Status
    html += `<div class="status-text">`;
    if (data.lastRefreshed) html += `最後更新：${fmtDate(data.lastRefreshed)}<br>`;
    html += `USD/TWD = ${data.usdToTWD.toFixed(4)}</div>`;

    el.innerHTML = html;

    // Render allocation chart
    if (allocSlices.length > 0) {
        setTimeout(() => {
            const ctx = document.getElementById('alloc-chart');
            if (ctx) {
                chartInstances.alloc = new Chart(ctx, {
                    type: 'doughnut',
                    data: {
                        labels: allocSlices.map(s => s.label),
                        datasets: [{ data: allocSlices.map(s => s.value), backgroundColor: allocSlices.map(s => s.color), borderWidth: 2, borderColor: '#fff' }]
                    },
                    options: { responsive: true, plugins: { legend: { display: false } }, cutout: '55%' }
                });
            }
        }, 50);
    }
}

function renderBreakdownCard(title, stocks, total, currency, market) {
    const color = market === 'taiwan' ? '#007aff' : '#34c759';
    let html = `<div class="card">
        <div class="card-title" style="color:${color}">● ${title}</div>
        <div class="card-value small">${fmtCurrency(total, currency)}</div>`;

    const filtered = stocks.filter(s => stockCurrentValue(s) > 0);
    if (filtered.length === 0) {
        html += `<div class="empty-state" style="padding:12px 0">尚無持股</div>`;
    } else {
        const canvasId = `breakdown-${market}`;
        html += `<div class="chart-container" style="max-width:140px;margin:8px auto"><canvas id="${canvasId}"></canvas></div>`;
        html += `<div class="chart-legend">`;
        filtered.forEach((s, i) => {
            const c = COLORS[i % COLORS.length];
            const pl = stockPL(s);
            const rr = stockReturnRate(s);
            const label = s.name ? `${s.symbol} ${s.name}` : s.symbol;
            html += `<div class="legend-item" onclick="showStockDetail('${market}','${s.id}')">
                <div class="legend-dot" style="background:${c}"></div>
                <div style="flex:1;min-width:0">
                    <div style="font-size:11px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${label}</div>
                    <div style="font-size:10px;display:flex;gap:4px">
                        <span style="color:var(--text2)">${fmtCurrency(stockCurrentValue(s), currency)}</span>
                        <span class="${plClass(pl)}">${pl >= 0 ? '+' : ''}${fmtCurrency(pl, currency)} ${fmtPct(rr)}</span>
                    </div>
                </div>
            </div>`;
        });
        html += `</div>`;

        setTimeout(() => {
            const ctx = document.getElementById(canvasId);
            if (ctx) {
                chartInstances[canvasId] = new Chart(ctx, {
                    type: 'doughnut',
                    data: {
                        labels: filtered.map(s => s.symbol),
                        datasets: [{ data: filtered.map(s => stockCurrentValue(s)), backgroundColor: filtered.map((_, i) => COLORS[i % COLORS.length]), borderWidth: 1.5, borderColor: '#fff' }]
                    },
                    options: { responsive: true, plugins: { legend: { display: false } }, cutout: '55%' }
                });
            }
        }, 50);
    }
    html += `</div>`;
    return html;
}

// =============================================
// STOCK LIST
// =============================================
function renderStockList(el, market) {
    const stocks = market === 'taiwan' ? data.taiwanStocks : data.usStocks;
    const currency = market === 'taiwan' ? 'TWD' : 'USD';
    const total = stocks.reduce((s, st) => s + stockCurrentValue(st), 0);
    const totalPL = stocks.reduce((s, st) => s + stockPL(st), 0);

    let html = '';
    if (stocks.length > 0) {
        html += `<div class="card">
            <div class="summary-header">
                <div>
                    <div class="card-title">總市值</div>
                    <div class="summary-total">${fmtCurrency(total, currency)}</div>
                </div>
                <div class="summary-pl ${plClass(totalPL)}">${totalPL >= 0 ? '+' : ''}${fmtCurrency(totalPL, currency)} (${fmtPct(stocks.reduce((s, st) => s + stockTotalCost(st), 0) > 0 ? totalPL / stocks.reduce((s, st) => s + stockTotalCost(st), 0) * 100 : 0)})</div>
            </div>
        </div>`;
    }

    html += `<div class="card">`;
    if (stocks.length === 0) {
        html += `<div class="empty-state">尚無持股，點右下角 + 新增</div>`;
    } else {
        stocks.forEach(s => {
            const pl = stockPL(s);
            const label = s.name ? `${s.symbol} ${s.name}` : s.symbol;
            const changeColor = (s.priceChange || 0) > 0 ? 'pl-negative' : (s.priceChange || 0) < 0 ? 'pl-positive' : 'pl-neutral';
            // Note: Taiwan market convention: red = up, green = down
            const twChangeColor = market === 'taiwan'
                ? ((s.priceChange || 0) > 0 ? 'color:var(--red)' : (s.priceChange || 0) < 0 ? 'color:var(--green)' : '')
                : ((s.priceChange || 0) > 0 ? 'color:var(--green)' : (s.priceChange || 0) < 0 ? 'color:var(--red)' : '');
            html += `<div class="stock-row" onclick="showStockDetail('${market}','${s.id}')">
                <div class="stock-info">
                    <div class="stock-symbol">${label}</div>
                    <div class="stock-name">${s.shares.toFixed(0)} 股 · 成本 ${fmtCurrency(s.costBasis, currency)}</div>
                </div>
                <div class="stock-right">
                    <div class="stock-price">${fmtCurrency(s.currentPrice || 0, currency)}</div>
                    <div class="stock-change" style="${twChangeColor}">${(s.priceChange || 0) >= 0 ? '+' : ''}${(s.priceChange || 0).toFixed(2)} (${(s.priceChangePercent || 0) >= 0 ? '+' : ''}${(s.priceChangePercent || 0).toFixed(2)}%)</div>
                    <div class="stock-pl ${plClass(pl)}">${pl >= 0 ? '+' : ''}${fmtCurrency(pl, currency)}</div>
                </div>
            </div>`;
        });
    }
    html += `</div>`;

    html += `<button class="fab" onclick="showAddStock('${market}')">+</button>`;

    el.innerHTML = html;
}

// === Stock Detail Modal ===
function showStockDetail(market, id) {
    const stocks = market === 'taiwan' ? data.taiwanStocks : data.usStocks;
    const s = stocks.find(st => st.id === id);
    if (!s) return;
    const currency = market === 'taiwan' ? 'TWD' : 'USD';
    const label = s.name ? `${s.symbol} ${s.name}` : s.symbol;
    const pl = stockPL(s);
    const changeColor = market === 'taiwan'
        ? ((s.priceChange || 0) > 0 ? 'color:var(--red)' : (s.priceChange || 0) < 0 ? 'color:var(--green)' : '')
        : ((s.priceChange || 0) > 0 ? 'color:var(--green)' : (s.priceChange || 0) < 0 ? 'color:var(--red)' : '');

    let html = `
        <div class="card-title">本日行情</div>
        <div class="info-row"><span class="info-label">現價</span><span class="info-value">${fmtCurrency(s.currentPrice || 0, currency)}</span></div>
        <div class="info-row"><span class="info-label">漲跌</span><span class="info-value" style="${changeColor}">${(s.priceChange || 0) >= 0 ? '+' : ''}${(s.priceChange || 0).toFixed(2)} (${fmtPct(s.priceChangePercent || 0)})</span></div>

        <div class="card-title mt-12">目前持倉</div>
        <div class="info-row"><span class="info-label">持有股數</span><span class="info-value">${s.shares.toFixed(0)} 股</span></div>
        <div class="info-row"><span class="info-label">成本價</span><span class="info-value">${fmtCurrency(s.costBasis, currency)}</span></div>
        <div class="info-row"><span class="info-label">市值</span><span class="info-value">${fmtCurrency(stockCurrentValue(s), currency)}</span></div>
        <div class="info-row"><span class="info-label">損益</span><span class="info-value ${plClass(pl)}">${pl >= 0 ? '+' : ''}${fmtCurrency(pl, currency)} (${fmtPct(stockReturnRate(s))})</span></div>

        <div class="card-title mt-12">模擬賣出</div>
        <div class="form-group">
            <label class="form-label">賣出後剩餘股數</label>
            <input class="form-input" type="number" id="sell-remain" placeholder="0" min="0" max="${s.shares}" value="">
        </div>
        <div class="form-group">
            <label class="form-label">賣出價格</label>
            <input class="form-input" type="number" id="sell-price" placeholder="0" step="0.01" value="${(s.currentPrice || 0).toFixed(2)}">
        </div>
        <div id="sell-preview" class="mt-8" style="font-size:13px;color:var(--text2)"></div>
        <button class="btn btn-blue mt-8" id="sell-confirm-btn" onclick="confirmSell('${market}','${id}')" disabled>確認賣出</button>
        <div style="display:flex;gap:8px;margin-top:8px">
            <button class="btn btn-orange" style="flex:1" onclick="showEditStock('${market}','${id}')">編輯</button>
            <button class="btn btn-red" style="flex:1" onclick="deleteStock('${market}','${id}')">刪除</button>
        </div>
    `;
    openModal(label, html);

    // Live preview
    const remainInput = document.getElementById('sell-remain');
    const priceInput = document.getElementById('sell-price');
    const preview = document.getElementById('sell-preview');
    const confirmBtn = document.getElementById('sell-confirm-btn');

    function updatePreview() {
        const remain = parseFloat(remainInput.value);
        const price = parseFloat(priceInput.value);
        if (isNaN(remain) || isNaN(price) || remain < 0 || remain > s.shares || price <= 0) {
            preview.textContent = '';
            confirmBtn.disabled = true;
            return;
        }
        const sold = s.shares - remain;
        if (sold <= 0) { preview.textContent = ''; confirmBtn.disabled = true; return; }
        const proceeds = sold * price;
        preview.innerHTML = `賣出 <b>${sold.toFixed(0)}</b> 股，所得 <b class="pl-positive">+${fmtCurrency(proceeds, currency)}</b>`;
        confirmBtn.disabled = false;
    }
    remainInput.addEventListener('input', updatePreview);
    priceInput.addEventListener('input', updatePreview);
}

function confirmSell(market, id) {
    const remain = parseFloat(document.getElementById('sell-remain').value);
    const price = parseFloat(document.getElementById('sell-price').value);
    const stocks = market === 'taiwan' ? data.taiwanStocks : data.usStocks;
    const idx = stocks.findIndex(s => s.id === id);
    if (idx < 0) return;
    const s = stocks[idx];
    const sold = s.shares - remain;
    if (sold <= 0) return;

    // Add cash
    if (market === 'taiwan') data.cashTWD += sold * price;
    else data.cashUSD += sold * price;

    // Transaction
    addTransaction('sell', s.symbol, s.name, market, sold, price);

    // Update or remove
    if (remain <= 0) stocks.splice(idx, 1);
    else stocks[idx].shares = remain;

    saveData();
    closeModal();
    switchTab(currentTab);
}

// === Add Stock Modal ===
function showAddStock(market) {
    const currency = market === 'taiwan' ? 'TWD' : 'USD';
    const html = `
        <div class="form-group">
            <label class="form-label">股票代碼</label>
            <input class="form-input" id="add-symbol" placeholder="${market === 'taiwan' ? '2330' : 'AAPL'}" style="text-transform:uppercase">
        </div>
        <div class="form-group">
            <label class="form-label">股票名稱</label>
            <input class="form-input" id="add-name" placeholder="${market === 'taiwan' ? '台積電' : 'Apple'}">
        </div>
        <div class="form-row">
            <div class="form-group">
                <label class="form-label">股數</label>
                <input class="form-input" id="add-shares" type="number" placeholder="0" min="1">
            </div>
            <div class="form-group">
                <label class="form-label">成本價</label>
                <input class="form-input" id="add-cost" type="number" placeholder="0" step="0.01" min="0">
            </div>
        </div>
        <button class="btn btn-blue" onclick="confirmAddStock('${market}')">新增</button>
    `;
    openModal(`新增${market === 'taiwan' ? '台股' : '美股'}`, html);
}

function confirmAddStock(market) {
    const symbol = document.getElementById('add-symbol').value.trim().toUpperCase();
    const name = document.getElementById('add-name').value.trim();
    const shares = parseFloat(document.getElementById('add-shares').value);
    const cost = parseFloat(document.getElementById('add-cost').value);
    if (!symbol || isNaN(shares) || shares <= 0 || isNaN(cost) || cost < 0) {
        alert('請填寫完整資訊'); return;
    }
    const stock = { id: uuid(), symbol, name, shares, costBasis: cost, market, currentPrice: cost, priceChange: 0, priceChangePercent: 0, lastUpdated: new Date().toISOString() };
    if (market === 'taiwan') data.taiwanStocks.push(stock);
    else data.usStocks.push(stock);
    saveData();
    closeModal();
    switchTab(currentTab);
}

// === Edit Stock ===
function showEditStock(market, id) {
    const stocks = market === 'taiwan' ? data.taiwanStocks : data.usStocks;
    const s = stocks.find(st => st.id === id);
    if (!s) return;
    const html = `
        <div class="form-group">
            <label class="form-label">股票代碼</label>
            <input class="form-input" id="edit-symbol" value="${s.symbol}" style="text-transform:uppercase">
        </div>
        <div class="form-group">
            <label class="form-label">股票名稱</label>
            <input class="form-input" id="edit-name" value="${s.name || ''}">
        </div>
        <div class="form-row">
            <div class="form-group">
                <label class="form-label">股數</label>
                <input class="form-input" id="edit-shares" type="number" value="${s.shares}" min="1">
            </div>
            <div class="form-group">
                <label class="form-label">成本價</label>
                <input class="form-input" id="edit-cost" type="number" value="${s.costBasis}" step="0.01" min="0">
            </div>
        </div>
        <button class="btn btn-blue" onclick="confirmEditStock('${market}','${id}')">儲存</button>
    `;
    openModal('編輯股票', html);
}

function confirmEditStock(market, id) {
    const stocks = market === 'taiwan' ? data.taiwanStocks : data.usStocks;
    const idx = stocks.findIndex(s => s.id === id);
    if (idx < 0) return;
    stocks[idx].symbol = document.getElementById('edit-symbol').value.trim().toUpperCase();
    stocks[idx].name = document.getElementById('edit-name').value.trim();
    stocks[idx].shares = parseFloat(document.getElementById('edit-shares').value) || stocks[idx].shares;
    stocks[idx].costBasis = parseFloat(document.getElementById('edit-cost').value) || stocks[idx].costBasis;
    saveData();
    closeModal();
    switchTab(currentTab);
}

function deleteStock(market, id) {
    if (!confirm('確定刪除這支股票？')) return;
    const stocks = market === 'taiwan' ? data.taiwanStocks : data.usStocks;
    const idx = stocks.findIndex(s => s.id === id);
    if (idx >= 0) stocks.splice(idx, 1);
    saveData();
    closeModal();
    switchTab(currentTab);
}

// =============================================
// CASH
// =============================================
function renderCash(el) {
    let html = `
    <div class="card" style="padding:0">
        <div class="cash-section">
            <div class="cash-label">台幣 TWD</div>
            <div class="cash-value">${fmtCurrency(data.cashTWD)}</div>
            <div class="cash-actions">
                <button class="cash-btn" onclick="showCashAction('deposit','TWD')">匯入</button>
                <button class="cash-btn" onclick="showCashAction('withdraw','TWD')" style="border-color:var(--red);color:var(--red)">匯出</button>
                <button class="cash-btn exchange" onclick="showExchange(true)">換匯→USD</button>
            </div>
        </div>
        <div class="cash-section">
            <div class="cash-label">美金 USD</div>
            <div class="cash-value">${fmtCurrency(data.cashUSD, 'USD')}</div>
            <div class="cash-actions">
                <button class="cash-btn" onclick="showCashAction('deposit','USD')">匯入</button>
                <button class="cash-btn" onclick="showCashAction('withdraw','USD')" style="border-color:var(--red);color:var(--red)">匯出</button>
                <button class="cash-btn exchange" onclick="showExchange(false)">換匯→TWD</button>
            </div>
        </div>
    </div>

    <div class="card">
        <div class="card-title">匯率</div>
        <div class="info-row"><span class="info-label">1 USD</span><span class="info-value">${data.usdToTWD.toFixed(4)} TWD</span></div>
        <div class="info-row"><span class="info-label">總現金（台幣）</span><span class="info-value">${fmtCurrency(totalCashTWD())}</span></div>
    </div>

    <div class="card">
        <div class="card-title">買入股票</div>
        <div class="segment-control">
            <button class="segment-btn active" onclick="this.parentElement.querySelectorAll('.segment-btn').forEach(b=>b.classList.remove('active'));this.classList.add('active');document.getElementById('buy-market').value='taiwan';updateBuyAvailable()">台股</button>
            <button class="segment-btn" onclick="this.parentElement.querySelectorAll('.segment-btn').forEach(b=>b.classList.remove('active'));this.classList.add('active');document.getElementById('buy-market').value='us';updateBuyAvailable()">美股</button>
        </div>
        <input type="hidden" id="buy-market" value="taiwan">
        <div id="buy-available" class="card-title"></div>
        <div class="form-row">
            <div class="form-group"><label class="form-label">代碼</label><input class="form-input" id="buy-symbol" placeholder="2330" style="text-transform:uppercase"></div>
            <div class="form-group"><label class="form-label">名稱</label><input class="form-input" id="buy-name" placeholder="台積電"></div>
        </div>
        <div class="form-row">
            <div class="form-group"><label class="form-label">股數</label><input class="form-input" id="buy-shares" type="number" placeholder="0"></div>
            <div class="form-group"><label class="form-label">價格</label><input class="form-input" id="buy-price" type="number" placeholder="0" step="0.01"></div>
        </div>
        <div id="buy-cost-preview" style="font-size:13px;color:var(--text2);margin:4px 0"></div>
        <button class="btn btn-blue" onclick="confirmBuyStock()">確認買入</button>
    </div>`;

    el.innerHTML = html;
    updateBuyAvailable();

    // Buy preview
    ['buy-shares', 'buy-price'].forEach(id => {
        document.getElementById(id).addEventListener('input', () => {
            const s = parseFloat(document.getElementById('buy-shares').value);
            const p = parseFloat(document.getElementById('buy-price').value);
            const preview = document.getElementById('buy-cost-preview');
            if (!isNaN(s) && !isNaN(p) && s > 0 && p > 0) {
                const market = document.getElementById('buy-market').value;
                const cur = market === 'taiwan' ? 'TWD' : 'USD';
                const avail = market === 'taiwan' ? data.cashTWD : data.cashUSD;
                const cost = s * p;
                preview.innerHTML = `成交金額：<b${cost > avail ? ' style="color:var(--red)"' : ''}>${fmtCurrency(cost, cur)}</b>${cost > avail ? ' <span style="color:var(--red)">現金不足</span>' : ''}`;
            } else {
                preview.textContent = '';
            }
        });
    });
}

function updateBuyAvailable() {
    const market = document.getElementById('buy-market').value;
    const cur = market === 'taiwan' ? 'TWD' : 'USD';
    const avail = market === 'taiwan' ? data.cashTWD : data.cashUSD;
    document.getElementById('buy-available').textContent = `可用：${fmtCurrency(avail, cur)}`;
}

function confirmBuyStock() {
    const market = document.getElementById('buy-market').value;
    const symbol = document.getElementById('buy-symbol').value.trim().toUpperCase();
    const name = document.getElementById('buy-name').value.trim();
    const shares = parseFloat(document.getElementById('buy-shares').value);
    const price = parseFloat(document.getElementById('buy-price').value);
    if (!symbol || isNaN(shares) || shares <= 0 || isNaN(price) || price <= 0) { alert('請填寫完整資訊'); return; }

    const cost = shares * price;
    const stocks = market === 'taiwan' ? data.taiwanStocks : data.usStocks;

    if (market === 'taiwan') {
        if (data.cashTWD < cost) { alert('台幣現金不足'); return; }
        data.cashTWD -= cost;
    } else {
        if (data.cashUSD < cost) { alert('美金現金不足'); return; }
        data.cashUSD -= cost;
    }

    const existing = stocks.findIndex(s => s.symbol === symbol);
    if (existing >= 0) {
        const oldTotal = stocks[existing].shares * stocks[existing].costBasis;
        stocks[existing].shares += shares;
        stocks[existing].costBasis = (oldTotal + cost) / stocks[existing].shares;
    } else {
        stocks.push({ id: uuid(), symbol, name, shares, costBasis: price, market, currentPrice: price, priceChange: 0, priceChangePercent: 0, lastUpdated: new Date().toISOString() });
    }

    addTransaction('buy', symbol, name, market, shares, price);
    saveData();
    switchTab('cash');
}

// === Cash Deposit / Withdraw ===
function showCashAction(action, currency) {
    const isDeposit = action === 'deposit';
    const title = `${isDeposit ? '匯入' : '匯出'} ${currency}`;
    const avail = currency === 'TWD' ? data.cashTWD : data.cashUSD;
    const html = `
        ${!isDeposit ? `<div class="card-title">可用：${fmtCurrency(avail, currency)}</div>` : ''}
        <div class="form-group">
            <label class="form-label">金額</label>
            <input class="form-input" id="cash-amount" type="number" placeholder="0" min="0">
        </div>
        <div class="form-group">
            <label class="form-label">備註（選填）</label>
            <input class="form-input" id="cash-note" placeholder="例：薪資入帳">
        </div>
        <button class="btn ${isDeposit ? 'btn-green' : 'btn-red'}" onclick="confirmCashAction('${action}','${currency}')">確認${isDeposit ? '匯入' : '匯出'}</button>
    `;
    openModal(title, html);
}

function confirmCashAction(action, currency) {
    const amount = parseFloat(document.getElementById('cash-amount').value);
    const note = document.getElementById('cash-note').value.trim();
    if (isNaN(amount) || amount <= 0) { alert('請輸入有效金額'); return; }

    if (action === 'deposit') {
        if (currency === 'TWD') data.cashTWD += amount;
        else data.cashUSD += amount;
        data.transactions.unshift({
            id: uuid(), date: new Date().toISOString(), type: 'deposit',
            symbol: currency, name: '', market: null, shares: 0, price: 0,
            totalAmount: amount, note
        });
    } else {
        if (currency === 'TWD' && data.cashTWD < amount) { alert('餘額不足'); return; }
        if (currency === 'USD' && data.cashUSD < amount) { alert('餘額不足'); return; }
        if (currency === 'TWD') data.cashTWD -= amount;
        else data.cashUSD -= amount;
        data.transactions.unshift({
            id: uuid(), date: new Date().toISOString(), type: 'withdraw',
            symbol: currency, name: '', market: null, shares: 0, price: 0,
            totalAmount: -amount, note
        });
    }
    saveData();
    closeModal();
    switchTab('cash');
}

// === Exchange ===
function showExchange(fromTWD) {
    const srcCur = fromTWD ? 'TWD' : 'USD';
    const dstCur = fromTWD ? 'USD' : 'TWD';
    const avail = fromTWD ? data.cashTWD : data.cashUSD;
    const html = `
        <div class="card-title">${srcCur} → ${dstCur}</div>
        <div class="info-row"><span class="info-label">匯率</span><span class="info-value">1 USD = ${data.usdToTWD.toFixed(4)} TWD</span></div>
        <div class="info-row"><span class="info-label">可用</span><span class="info-value">${fmtCurrency(avail, srcCur)}</span></div>
        <div class="form-group mt-8">
            <label class="form-label">換匯金額（${srcCur}）</label>
            <input class="form-input" id="ex-amount" type="number" placeholder="0" min="0">
        </div>
        <div id="ex-preview" style="font-size:13px;color:var(--text2);margin:4px 0"></div>
        <button class="btn btn-orange" onclick="confirmExchange(${fromTWD})">確認換匯</button>
    `;
    openModal('換匯', html);

    setTimeout(() => {
        document.getElementById('ex-amount').addEventListener('input', () => {
            const amt = parseFloat(document.getElementById('ex-amount').value);
            if (!isNaN(amt) && amt > 0) {
                const result = fromTWD ? amt / data.usdToTWD : amt * data.usdToTWD;
                document.getElementById('ex-preview').innerHTML = `可得：<b>${fmtCurrency(result, dstCur)}</b>`;
            } else {
                document.getElementById('ex-preview').textContent = '';
            }
        });
    }, 50);
}

function confirmExchange(fromTWD) {
    const amt = parseFloat(document.getElementById('ex-amount').value);
    if (isNaN(amt) || amt <= 0) { alert('請輸入有效金額'); return; }
    const rate = data.usdToTWD;
    const now = new Date().toISOString();
    const rateNote = `匯率 1 USD = ${rate.toFixed(4)} TWD`;

    if (fromTWD) {
        if (data.cashTWD < amt) { alert('台幣餘額不足'); return; }
        data.cashTWD -= amt;
        const received = amt / rate;
        data.cashUSD += received;
        // 兩筆紀錄
        data.transactions.unshift({ id: uuid(), date: now, type: 'exchange', symbol: 'USD', name: '', market: null, shares: 0, price: rate, totalAmount: received, note: rateNote });
        data.transactions.unshift({ id: uuid(), date: now, type: 'exchange', symbol: 'TWD', name: '', market: null, shares: 0, price: rate, totalAmount: -amt, note: rateNote });
    } else {
        if (data.cashUSD < amt) { alert('美金餘額不足'); return; }
        data.cashUSD -= amt;
        const received = amt * rate;
        data.cashTWD += received;
        data.transactions.unshift({ id: uuid(), date: now, type: 'exchange', symbol: 'TWD', name: '', market: null, shares: 0, price: rate, totalAmount: received, note: rateNote });
        data.transactions.unshift({ id: uuid(), date: now, type: 'exchange', symbol: 'USD', name: '', market: null, shares: 0, price: rate, totalAmount: -amt, note: rateNote });
    }
    saveData();
    closeModal();
    switchTab('cash');
}

// =============================================
// HISTORY
// =============================================
function renderHistory(el) {
    let html = '';

    // Trend Chart
    if (data.snapshots.length >= 2) {
        html += `<div class="card">
            <div class="card-title">資產走勢</div>
            <div class="trend-chart-container"><canvas id="trend-chart"></canvas></div>
        </div>`;
    }

    // Transactions
    html += `<div class="card">
        <div class="card-title">交易紀錄</div>`;
    if (data.transactions.length === 0) {
        html += `<div class="empty-state">尚無交易紀錄</div>`;
    } else {
        data.transactions.forEach((tx, i) => {
            html += renderTxRow(tx, i);
        });
    }
    html += `</div>`;

    // Snapshots
    html += `<div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <div class="card-title" style="margin:0">快照記錄</div>
            <button class="btn-small" onclick="saveSnapshot()">+ 記錄</button>
        </div>`;
    if (data.snapshots.length === 0) {
        html += `<div class="empty-state">尚無快照</div>`;
    } else {
        data.snapshots.forEach((snap, i) => {
            html += renderSnapRow(snap, i);
        });
    }
    html += `</div>`;

    el.innerHTML = html;

    // Trend chart
    if (data.snapshots.length >= 2) {
        setTimeout(() => {
            const sorted = [...data.snapshots].sort((a, b) => new Date(a.date) - new Date(b.date));
            const ctx = document.getElementById('trend-chart');
            if (ctx) {
                chartInstances.trend = new Chart(ctx, {
                    type: 'line',
                    data: {
                        labels: sorted.map(s => { const d = new Date(s.date); return `${d.getMonth()+1}/${d.getDate()}`; }),
                        datasets: [{
                            data: sorted.map(s => s.totalAssetsTWD),
                            borderColor: '#007aff', backgroundColor: 'rgba(0,122,255,0.08)',
                            fill: true, tension: 0.4, pointRadius: 3, borderWidth: 2
                        }]
                    },
                    options: {
                        responsive: true, maintainAspectRatio: false,
                        plugins: { legend: { display: false } },
                        scales: {
                            y: {
                                ticks: {
                                    callback: v => (v / 10000).toFixed(0) + '萬',
                                    font: { size: 10 }
                                }
                            },
                            x: { ticks: { font: { size: 10 } } }
                        }
                    }
                });
            }
        }, 50);
    }
}

function renderTxRow(tx, index) {
    const typeConfig = {
        buy:      { icon: '🛒', color: '#007aff', label: '買入' },
        sell:     { icon: '💰', color: '#ff3b30', label: '賣出' },
        exchange: { icon: '🔄', color: '#ff9500', label: '換匯' },
        deposit:  { icon: '📥', color: '#34c759', label: '匯入' },
        withdraw: { icon: '📤', color: '#ff3b30', label: '匯出' },
    };
    const cfg = typeConfig[tx.type] || typeConfig.buy;
    const isPositive = tx.totalAmount >= 0;
    const displayCur = (tx.type === 'exchange' || tx.type === 'deposit' || tx.type === 'withdraw') ? tx.symbol : (tx.market === 'taiwan' ? 'TWD' : 'USD');
    const absAmt = Math.abs(tx.totalAmount);
    const sign = isPositive ? '+' : '-';
    const amtStr = displayCur === 'TWD' ? `${sign} NT$${Math.round(absAmt).toLocaleString()}` : `${sign} $${absAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const amtColor = isPositive ? 'var(--green)' : 'var(--red)';

    let detail = '';
    if (tx.type === 'buy' || tx.type === 'sell') {
        const label = tx.name ? `${tx.symbol} ${tx.name}` : tx.symbol;
        detail = `<div style="font-size:14px;font-weight:600">${label}</div>
            <div class="tx-detail">${tx.shares.toFixed(0)} 股 @ ${fmtCurrency(tx.price, displayCur)}</div>`;
    } else if (tx.type === 'exchange' || tx.type === 'deposit' || tx.type === 'withdraw') {
        detail = `<div style="font-size:14px;font-weight:600">${tx.symbol}</div>`;
    }

    return `<div class="tx-row">
        <div class="tx-icon" style="background:${cfg.color}20;color:${cfg.color}">${cfg.icon}</div>
        <div class="tx-info">
            <div><span class="tx-type-badge" style="background:${cfg.color}">${cfg.label}</span></div>
            ${detail}
            ${tx.note ? `<div class="tx-note">${tx.note}</div>` : ''}
            <div class="tx-time">${fmtDate(tx.date)}</div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
            <div class="tx-amount" style="color:${amtColor}">${amtStr}</div>
            <button class="snap-delete" onclick="deleteTx(${index})">刪除</button>
        </div>
    </div>`;
}

function deleteTx(index) {
    if (!confirm('刪除此筆紀錄？')) return;
    data.transactions.splice(index, 1);
    saveData();
    switchTab('history');
}

function renderSnapRow(snap, index) {
    const cashTotal = snap.cashTWD + snap.cashUSD * snap.usdToTWD;
    return `<div class="snap-row">
        <div class="snap-header">
            <span class="snap-date">${fmtDate(snap.date)}</span>
            <div style="display:flex;align-items:center;gap:8px">
                <span class="snap-total">${fmtCurrency(snap.totalAssetsTWD)}</span>
                <button class="snap-delete" onclick="deleteSnap(${index})">✕</button>
            </div>
        </div>
        <div class="snap-breakdown">
            <div class="snap-item"><span class="snap-item-label">台股 </span><span class="snap-item-value">${fmtWan(snap.taiwanStockValue)}</span></div>
            <div class="snap-item"><span class="snap-item-label">美股 </span><span class="snap-item-value">${fmtWan(snap.usStockValueTWD)}</span></div>
            <div class="snap-item"><span class="snap-item-label">現金 </span><span class="snap-item-value">${fmtWan(cashTotal)}</span></div>
        </div>
        ${snap.note ? `<div class="snap-note">${snap.note}</div>` : ''}
    </div>`;
}

function saveSnapshot() {
    const note = prompt('備註（選填）：') || '';
    data.snapshots.unshift({
        id: uuid(),
        date: new Date().toISOString(),
        totalAssetsTWD: totalAssets(),
        taiwanStockValue: twTotal(),
        usStockValueTWD: usTotalTWD(),
        cashTWD: data.cashTWD,
        cashUSD: data.cashUSD,
        usdToTWD: data.usdToTWD,
        note
    });
    saveData();
    switchTab('history');
}

function deleteSnap(index) {
    if (!confirm('刪除此快照？')) return;
    data.snapshots.splice(index, 1);
    saveData();
    switchTab('history');
}

// === Transaction Helper ===
function addTransaction(type, symbol, name, market, shares, price, note = '') {
    data.transactions.unshift({
        id: uuid(),
        date: new Date().toISOString(),
        type,
        symbol,
        name,
        market,
        shares,
        price,
        totalAmount: type === 'sell' ? shares * price : -(shares * price),
        note
    });
}

// =============================================
// API - Stock Prices & Exchange Rate
// =============================================
let isRefreshing = false;

async function refreshPrices() {
    if (isRefreshing) return;
    isRefreshing = true;
    const btn = document.getElementById('refresh-btn');
    btn.classList.add('spinning');

    try {
        // Exchange rate
        try {
            const rateRes = await fetch('https://open.er-api.com/v6/latest/USD');
            const rateData = await rateRes.json();
            if (rateData.rates && rateData.rates.TWD) {
                data.usdToTWD = rateData.rates.TWD;
            }
        } catch (e) { console.warn('Exchange rate fetch failed', e); }

        // Stock prices
        const allStocks = [...data.taiwanStocks, ...data.usStocks];
        if (allStocks.length > 0) {
            const symbols = allStocks.map(s => yahooSymbol(s));
            const results = await fetchQuotes(symbols);

            data.taiwanStocks.forEach(s => {
                const q = results[yahooSymbol(s)];
                if (q) {
                    s.currentPrice = q.price;
                    s.priceChange = q.change;
                    s.priceChangePercent = q.changePercent;
                    s.lastUpdated = new Date().toISOString();
                }
            });
            data.usStocks.forEach(s => {
                const q = results[yahooSymbol(s)];
                if (q) {
                    s.currentPrice = q.price;
                    s.priceChange = q.change;
                    s.priceChangePercent = q.changePercent;
                    s.lastUpdated = new Date().toISOString();
                }
            });
        }

        data.lastRefreshed = new Date().toISOString();
        saveData();
        switchTab(currentTab);
    } catch (e) {
        console.error('Refresh error', e);
        alert('更新失敗，請確認網路連線');
    }

    isRefreshing = false;
    btn.classList.remove('spinning');
}

async function fetchQuotes(symbols) {
    const results = {};
    // Use allorigins proxy to bypass CORS
    const promises = symbols.map(async sym => {
        try {
            const encodedSym = encodeURIComponent(sym);
            const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(`https://query1.finance.yahoo.com/v8/finance/chart/${encodedSym}`)}`;
            const res = await fetch(proxyUrl, { signal: AbortSignal.timeout(15000) });
            const json = await res.json();
            const meta = json?.chart?.result?.[0]?.meta;
            if (meta) {
                const price = meta.regularMarketPrice;
                const prevClose = meta.previousClose || price;
                const change = price - prevClose;
                const changePercent = prevClose > 0 ? (change / prevClose * 100) : 0;
                results[sym] = { price, change, changePercent };
            }
        } catch (e) { console.warn(`Failed to fetch ${sym}`, e); }
    });
    await Promise.all(promises);
    return results;
}
