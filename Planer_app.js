/**
 * Planer_app.js - V4.8.5 RECOVERY PRO
 * Full functionality restored + Surgical Inline Builders.
 */

const NAMEDAYS = {
    "04-13": ["Przemysław", "Ida", "Hermenekilda"],
    "04-14": ["Julian", "Berenika", "Walerian"],
    "04-15": ["Anastazja", "Bazyli", "Olimpia", "Sylwester"],
    "04-16": ["Benedykt", "Bernadeta", "Julia", "Ksenia"],
    "04-17": ["Robert", "Jakub", "Józef", "Stefan"],
    "04-18": ["Alicja", "Barbara", "Bogusław", "Gościsław"],
    "04-19": ["Leon", "Konrada", "Włodzimierz"],
    "04-20": ["Agnieszka", "Amalia", "Czesław", "Teodor"],
    "04-21": ["Bartosz", "Feliks", "Konrad"]
};

const ACTIVITY_ICONS = {
    meeting: "🤝", phone: "📞", email: "📧", report: "📝", other: "⚙️", wellness: "☕"
};

class PlannerApp {
    constructor() {
        console.log("%c V4.8.5 FULL RECOVERY ACTIVE ", "background: #8da294; color: white; padding: 6px; border-radius: 6px; font-weight: bold;");
        try {
            this.optimizer = new PlannerOptimizer();
            this.tasks = JSON.parse(localStorage.getItem('planner_tasks')) || [];
            this.settings = JSON.parse(localStorage.getItem('planner_settings')) || {
                theme: "sage", workStart: "08:00", workEnd: "16:00", coffeeCount: 0
            };
            this.currentDate = new Date();
            this.currentView = 'week';
            this.editingDocs = [];
            this.editingParticipants = [];
            
            this.init();
        } catch (e) { console.error("Constructor Error:", e); }
    }

    init() {
        try {
            this.setupEventListeners();
            this.startHeroClock();
            this.render();
        } catch (e) { console.error("Init Error:", e); }
    }

    // --- Safety Helpers ---
    safeGet(id) { return document.getElementById(id); }
    safeBind(id, ev, fn) {
        const el = this.safeGet(id);
        if (el) el.addEventListener(ev, fn);
    }

    // --- Core Logic ---
    startHeroClock() {
        const el = this.safeGet('hero-clock');
        const tick = () => { if(el) el.textContent = new Date().toLocaleTimeString('pl-PL'); };
        tick(); setInterval(tick, 1000);
    }

    saveSettings() { localStorage.setItem('planner_settings', JSON.stringify(this.settings)); this.render(); }
    saveTasks() { localStorage.setItem('planner_tasks', JSON.stringify(this.tasks)); this.render(); }

    render() {
        this.renderHeader();
        this.updateNavHighlight();
        this.hideAllViews();
        this.renderCoffeeCounter();

        if (this.currentView === 'today') {
            const v = this.safeGet('day-view'); if(v) v.classList.remove('hidden');
            this.renderDayTimeline();
        } else if (this.currentView === 'week') {
            const v = this.safeGet('week-view'); if(v) v.classList.remove('hidden');
            const l = this.safeGet('logistics-dashboard'); if(l) l.classList.remove('hidden');
            this.renderWeekMap();
            this.renderLogisticsSummary();
        } else if (this.currentView === 'month') {
            const v = this.safeGet('month-view'); if(v) v.classList.remove('hidden');
            this.renderMonthView();
        }
        this.updateHeaderScore();
    }

    renderCoffeeCounter() {
        const row = this.safeGet('coffee-counter-row');
        if(!row) return; row.innerHTML = '';
        const count = this.settings.coffeeCount || 0;
        for(let i=0; i < count; i++) {
            const icon = document.createElement('span'); icon.className = 'mini-coffee'; icon.textContent = '☕';
            row.appendChild(icon);
        }
        
        const btn = this.safeGet('add-coffee-btn');
        if(btn) btn.classList.toggle('over-caffeinated', count >= 5);
    }

    addCoffee() {
        this.settings.coffeeCount = (this.settings.coffeeCount || 0) + 1;
        const now = new Date();
        const timeStr = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
        this.addTask({
            id: Date.now(), name: "Kawa ☕", activity: "other", category: "private",
            type: "fixed", start: timeStr, duration: 5, date: now.toISOString().split('T')[0],
            isWellness: true, completed: true
        });
        this.saveSettings();
    }

    hideAllViews() {
        ['day-view','week-view','month-view','logistics-dashboard'].forEach(id => {
            const el = this.safeGet(id); if(el) el.classList.add('hidden');
        });
    }

    updateNavHighlight() {
        ['today','week','month'].forEach(v => {
            const btn = this.safeGet(`nav-${v}`);
            if(btn) btn.classList.toggle('active', this.currentView === v);
        });
    }

    renderHeader() {
        const d = this.currentDate;
        const dn = this.safeGet('header-day-name'); if(dn) dn.textContent = d.toLocaleDateString('pl-PL', {weekday:'long'});
        const ds = this.safeGet('header-date-str'); if(ds) ds.textContent = d.toLocaleDateString('pl-PL', {day:'2-digit', month:'2-digit', year:'numeric'});
        const meta = this.getDailyMeta(d);
        const hn = this.safeGet('header-namedays'); if(hn) hn.textContent = `Imieniny: ${meta.names.join(', ')}`;
    }

    renderTimelineContainer(container, date, isMini = false) {
        if(!container) return;
        container.innerHTML = '';
        const dateStr = date.toISOString().split('T')[0];
        const res = this.optimizer.optimizeDay(this.getTasksForDate(date), null, this.settings);
        const workStart = parseInt(this.settings.workStart.split(':')[0]);
        const workEnd = parseInt(this.settings.workEnd.split(':')[0]);

        for(let h=0; h<24; h++) {
            const row = document.createElement('div');
            row.className = isMini ? 'week-hour-row' : 'hour-row';
            if(h >= workStart && h < workEnd) row.classList.add('is-work-hour');
            const label = document.createElement('div');
            label.className = isMini ? 'week-hour-label' : 'hour-label';
            label.textContent = isMini ? `${String(h).padStart(2,'0')}` : `${String(h).padStart(2,'0')}:00`;
            const slot = document.createElement('div');
            slot.className = isMini ? 'week-hour-slot' : 'hour-slot';
            slot.id = `${isMini?'w':'d'}-${dateStr}-${h}`;
            slot.onclick = (e) => { if(e.target === slot) this.openAddModal(dateStr, `${String(h).padStart(2,'0')}:00`); };
            row.appendChild(label); row.appendChild(slot);
            container.appendChild(row);
        }

        res.schedule.forEach(item => {
            if(item.type !== 'travel') {
                const hour = parseInt(item.start.split(':')[0]);
                const slot = this.safeGet(`${isMini?'w':'d'}-${dateStr}-${hour}`);
                if(slot) slot.appendChild(isMini ? this.createTaskClue(item) : this.createTaskCard(item));
            }
        });
    }

    renderDayTimeline() {
        const container = this.safeGet('timeline-container');
        this.renderTimelineContainer(container, this.currentDate, false);
        this.scrollToWorkHours();
        const list = this.safeGet('task-list'); if(!list) return;
        list.innerHTML = '';
        this.getTasksForDate(this.currentDate).forEach(t => list.appendChild(this.createTaskCard(t, true)));
    }

    scrollToWorkHours() {
        setTimeout(() => {
            const container = this.safeGet('timeline-container');
            if(!container) return;
            const workStart = parseInt(this.settings.workStart.split(':')[0]);
            const targetRow = container.querySelector(`.hour-row:nth-child(${workStart+1})`);
            if(targetRow) container.scrollTop = targetRow.offsetTop;
        }, 80);
    }

    renderWeekMap() {
        const container = this.safeGet('week-view'); if(!container) return;
        container.innerHTML = '';
        const start = this.getStartOfWeek(this.currentDate);
        for (let i = 0; i < 5; i++) {
            const date = new Date(start); date.setDate(start.getDate() + i);
            const meta = this.getDailyMeta(date);
            const col = document.createElement('div'); col.className = 'week-day-col';
            col.innerHTML = `
                <div class="week-day-header" onclick="app.jumpToDate('${date.toISOString().split('T')[0]}')">
                    <div class="week-day-name">${date.toLocaleDateString('pl-PL', {weekday:'long'})}</div>
                    <div class="week-day-date">${date.toLocaleDateString('pl-PL', {day:'numeric', month:'2-digit'})} • ${meta.names[0].slice(0,10)}</div>
                </div>
                <div class="week-timeline-container"></div>
            `;
            container.appendChild(col);
            this.renderTimelineContainer(col.querySelector('.week-timeline-container'), date, true);
        }
    }

    createTaskClue(task) {
        const el = document.createElement('div'); el.className = `week-task-clue priority-${task.priority} ${task.category === 'private' ? 'task-private' : ''}`;
        const icon = ACTIVITY_ICONS[task.activity] || "🔹";
        el.innerHTML = `<span>${icon}</span><span style="font-weight:500;">${task.name.slice(0, 10)}</span>
            <div class="task-cloud"><strong>${task.name}</strong><br>⏰ ${task.start} (${task.duration}m)<br>📍 ${task.location || 'Brak'}</div>`;
        el.onclick = (e) => { e.stopPropagation(); this.jumpToDate(task.date); };
        return el;
    }
    jumpToDate(dStr) { this.currentDate = new Date(dStr); this.currentView = 'today'; this.render(); }

    renderLogisticsSummary() {
        const start = this.getStartOfWeek(this.currentDate);
        let workMin = 0, travelMin = 0; let costsByType = { fuel:0, meals:0, hotel:0 };
        for(let i=0; i<7; i++) {
            const d = new Date(start); d.setDate(start.getDate()+i);
            const res = this.optimizer.optimizeDay(this.getTasksForDate(d), null, this.settings);
            res.schedule.forEach(t => {
                if(t.isWellness) return;
                if(t.type === 'travel') travelMin += t.duration;
                else {
                    if(t.category === 'work') workMin += (t.duration || 0);
                    if(t.costs) { for(let k in costsByType) costsByType[k] += parseFloat(t.costs[k] || 0); }
                }
            });
        }
        const total = Object.values(costsByType).reduce((a,b)=>a+b, 0);
        const lwh = this.safeGet('log-work-hours'); if(lwh) lwh.textContent = (workMin/60).toFixed(1) + 'h';
        const ltt = this.safeGet('log-travel-time'); if(ltt) ltt.textContent = (travelMin/60).toFixed(1) + 'h';
        const lcs = this.safeGet('log-costs'); if(lcs) lcs.textContent = total.toFixed(0) + ' PLN';
    }

    createTaskCard(task, withDelete = true) {
        const el = document.createElement('div'); el.className = `task-card priority-${task.priority} ${task.category === 'private' ? 'task-private' : ''} ${task.completed ? 'completed' : ''}`;
        let locHtml = task.location ? `<div style="color:var(--accent-secondary); font-size:0.75rem;">📍 ${task.location}</div>` : '';
        let docIcons = (task.docs || []).map(d => d.ready ? '✅' : '📄').join('');
        el.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:start;"><div style="font-weight:600; font-size:0.9rem;">${task.name} <span style="font-size:0.6rem;">${docIcons}</span></div>${withDelete ? '<button class="del" style="border:none; background:none; cursor:pointer;">&times;</button>' : ''}</div>${locHtml}<div style="font-size:0.7rem; color:var(--text-muted); margin-top:4px;">${task.start || ''} (${task.duration}m)</div>`;
        if(withDelete) el.querySelector('.del').onclick=(e)=>{e.stopPropagation(); this.deleteTask(task.id);};
        el.onclick = () => this.toggleTaskStatus(task.id);
        return el;
    }

    renderMonthView() {
        const container = this.safeGet('month-view'); if(!container) return;
        container.innerHTML = '';
        const year = this.currentDate.getFullYear(); const month = this.currentDate.getMonth();
        const days = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd']; days.forEach(d => { const h=document.createElement('div'); h.className='month-day-header'; h.textContent=d; container.appendChild(h); });
        const firstDay = new Date(year, month, 1); const lastDay = new Date(year, month + 1, 0);
        let startShift = (firstDay.getDay() || 7) - 1;
        for(let i=0; i<startShift; i++) container.appendChild(this.createMonthDay(new Date(year, month, i - startShift + 1), true));
        for(let i=1; i<=lastDay.getDate(); i++) container.appendChild(this.createMonthDay(new Date(year, month, i)));
    }

    createMonthDay(date, otherMonth) {
        const el = document.createElement('div'); el.className = 'month-day' + (otherMonth ? ' other-month' : '');
        const dateStr = date.toISOString().split('T')[0]; if(dateStr === new Date().toISOString().split('T')[0]) el.classList.add('today');
        const tasks = this.getTasksForDate(date); let dots = ''; tasks.slice(0, 5).forEach(() => { dots += '<span class="month-task-dot"></span>'; });
        el.innerHTML = `<div class="day-num">${date.getDate()}</div><div class="dots-row">${dots}</div>`;
        el.onclick = () => { this.currentDate = new Date(date); this.currentView = 'today'; this.render(); };
        return el;
    }

    // --- V4.8.5 Inline Builder Logic ---
    toggleInlineField(id) {
        const el = this.safeGet(id);
        if (el) {
            el.classList.toggle('hidden');
            if(!el.classList.contains('hidden')) el.querySelector('input').focus();
        }
    }

    saveInlineDoc() {
        const input = this.safeGet('doc-inline-input');
        if (input && input.value.trim()) {
            this.editingDocs.push({ id: Date.now(), name: input.value.trim(), ready: false, priority: 'wazny' });
            input.value = '';
            this.safeGet('doc-inline-container').classList.add('hidden');
            this.renderBuilders();
        }
    }

    saveInlinePart() {
        const input = this.safeGet('part-inline-input');
        if (input && input.value.trim()) {
            this.editingParticipants.push({ id: Date.now(), name: input.value.trim(), ready: false, priority: 'wazny' });
            input.value = '';
            this.safeGet('part-inline-container').classList.add('hidden');
            this.renderBuilders();
        }
    }

    updateBuilderState(list, id, key, val) {
        const item = list.find(x => x.id === id);
        if (item) { item[key] = val; this.renderBuilders(); }
    }

    renderBuilders() {
        const docList = this.safeGet('documents-list-builder');
        const partList = this.safeGet('participants-list-builder');
        
        const build = (container, data, listName) => {
            if(!container) return;
            container.innerHTML = '';
            data.forEach(item => {
                const row = document.createElement('div');
                row.className = 'doc-builder-row';
                row.innerHTML = `
                    <input type="checkbox" class="doc-checkbox" ${item.ready ? 'checked' : ''}>
                    <span class="doc-name-label">${item.name}</span>
                    <select class="doc-mini-select">
                        <option value="niezbedny" ${item.priority==='niezbedny'?'selected':''}>Niezbędny</option>
                        <option value="wazny" ${item.priority==='wazny'?'selected':''}>Ważny</option>
                        <option value="pomocny" ${item.priority==='pomocny'?'selected':''}>Pomocny</option>
                    </select>
                `;
                row.querySelector('.doc-checkbox').onchange = (e) => this.updateBuilderState(data, item.id, 'ready', e.target.checked);
                row.querySelector('.doc-mini-select').onchange = (e) => this.updateBuilderState(data, item.id, 'priority', e.target.value);
                container.appendChild(row);
            });
        };

        build(docList, this.editingDocs, 'editingDocs');
        build(partList, this.editingParticipants, 'editingParticipants');
    }

    setupEventListeners() {
        this.safeBind('add-task-btn-header', 'click', () => this.openAddModal());
        this.safeBind('add-coffee-btn', 'click', () => this.addCoffee());
        this.safeBind('nav-today', 'click', () => { this.currentView='today'; this.render(); });
        this.safeBind('nav-week', 'click', () => { this.currentView='week'; this.render(); });
        this.safeBind('nav-month', 'click', () => { this.currentView='month'; this.render(); });
        
        this.safeBind('open-settings', 'click', () => this.safeGet('settings-modal').classList.remove('hidden'));
        this.safeBind('close-settings', 'click', () => this.safeGet('settings-modal').classList.add('hidden'));
        this.safeBind('close-modal', 'click', () => this.safeGet('task-modal').classList.add('hidden'));
        
        this.safeBind('prev-day', 'click', () => { this.currentDate.setDate(this.currentDate.getDate()-1); this.render(); });
        this.safeBind('next-day', 'click', () => { this.currentDate.setDate(this.currentDate.getDate()+1); this.render(); });

        // V4.8.5 Surgical Listeners
        this.safeBind('add-doc-btn', 'click', (e) => { e.preventDefault(); this.toggleInlineField('doc-inline-container'); });
        this.safeBind('add-participant-btn', 'click', (e) => { e.preventDefault(); this.toggleInlineField('part-inline-container'); });
        
        this.safeBind('doc-inline-save', 'click', () => this.saveInlineDoc());
        this.safeBind('part-inline-save', 'click', () => this.saveInlinePart());

        this.safeBind('doc-inline-input', 'keypress', (e) => { if(e.key==='Enter'){ e.preventDefault(); this.saveInlineDoc(); }});
        this.safeBind('part-inline-input', 'keypress', (e) => { if(e.key==='Enter'){ e.preventDefault(); this.saveInlinePart(); }});

        const activitySelect = this.safeGet('task-activity');
        if(activitySelect) {
            activitySelect.onchange = (e) => {
                const ms = this.safeGet('meeting-specifics');
                if(ms) ms.classList.toggle('hidden', e.target.value !== 'meeting');
            };
        }

        this.safeBind('toggle-costs-fields', 'change', (e) => {
            const details = this.safeGet('costs-details');
            if(details) details.classList.toggle('hidden', !e.target.checked);
        });

        const taskForm = this.safeGet('task-form');
        if(taskForm) {
            taskForm.onsubmit = (e) => {
                e.preventDefault();
                const f = e.target;
                const catEl = document.querySelector('input[name="task-category-toggle"]:checked');
                this.addTask({
                    id: Date.now(),
                    name: f['task-name'].value,
                    location: f['task-location'] ? f['task-location'].value : "",
                    activity: f['task-activity'].value,
                    category: catEl ? catEl.value : 'work',
                    type: f['task-type'].value,
                    duration: parseInt(f['task-duration'].value),
                    priority: f['task-priority'].value,
                    start: this.normalizeTime(f['task-start'] ? f['task-start'].value : ""),
                    date: this.safeGet('task-date-hidden').value,
                    docs: [...this.editingDocs],
                    participants: [...this.editingParticipants],
                    costs: {
                        fuel: (f['check-fuel'] && f['check-fuel'].checked) ? f['cost-fuel'].value : 0,
                        meals: (f['check-meals'] && f['check-meals'].checked) ? f['cost-meals'].value : 0,
                        hotel: (f['check-hotel'] && f['check-hotel'].checked) ? f['cost-hotel'].value : 0
                    }
                });
                f.reset(); this.editingDocs = []; this.editingParticipants = [];
                this.safeGet('task-modal').classList.add('hidden');
            };
        }
    }

    normalizeTime(t) { if(!t) return ""; if(t.length === 2) return t + ":00"; if(t.endsWith(':')) return t + "00"; return t; }
    getTasksForDate(d) { return this.tasks.filter(t => t.date === d.toISOString().split('T')[0]); }
    getStartOfWeek(d) { const r = new Date(d); const day = r.getDay() || 7; r.setDate(r.getDate() - (day-1)); r.setHours(0,0,0,0); return r; }
    
    openAddModal(dStr, time) {
        this.editingDocs = []; this.editingParticipants = []; this.renderBuilders();
        this.safeGet('task-date-hidden').value = dStr || this.currentDate.toISOString().split('T')[0];
        const tf = this.safeGet('task-form'); if(tf) tf.reset();
        const ts = this.safeGet('task-start'); if(ts) ts.value = time || "";
        this.safeGet('task-modal').classList.remove('hidden');
    }

    addTask(t) { this.tasks.push({completed:false, ...t}); this.saveTasks(); }
    deleteTask(id) { this.tasks = this.tasks.filter(t => t.id != id); this.saveTasks(); }
    toggleTaskStatus(id) { const t=this.tasks.find(x=>x.id==id); if(t) t.completed=!t.completed; this.saveTasks(); }
    updateHeaderScore() { const t=this.getTasksForDate(this.currentDate); const s=this.optimizer.calculateProductivityScore(t); const el=this.safeGet('header-score'); if(el) el.textContent=s+'%'; const circle=this.safeGet('prod-circle'); if(circle) circle.style.background=`conic-gradient(var(--accent-primary) ${s}%, #edf2f0 ${s}%)`; }
    getDailyMeta(d) { const k=`${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; return { names: NAMEDAYS[k] || ["Brak imienin"] }; }
}
document.addEventListener('DOMContentLoaded', () => { window.app = new PlannerApp(); });
