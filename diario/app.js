/* Diário de dieta e treino — app de uma página, sem dependências.
   Os dados ficam no próprio aparelho (localStorage). Use Ajustes > Exportar para backup. */
(() => {
'use strict';

const STORE_KEY = 'diario-dieta-v1';
const DEFAULT_MEALS = [
  {id: 'cafe', name: 'Café da manhã'},
  {id: 'lanche1', name: 'Lanche da manhã'},
  {id: 'almoco', name: 'Almoço'},
  {id: 'lanche2', name: 'Lanche da tarde'},
  {id: 'jantar', name: 'Jantar'},
  {id: 'ceia', name: 'Ceia'},
];
const CARDIO_TYPES = ['Esteira (caminhada)', 'Corrida', 'Bicicleta', 'Elíptico', 'Escada', 'Natação', 'Remo', 'Pular corda', 'Caminhada na rua'];
const GYM_TYPES = ['Inferiores', 'Superiores', 'Legs', 'Pull', 'Push', 'Full body', 'Outro'];
const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/* ---------- utilidades ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const r0 = n => Math.round(n);
const r1 = n => Math.round(n * 10) / 10;
const fmt1 = n => r1(n).toLocaleString('pt-BR', {maximumFractionDigits: 1});
const fmt0 = n => r0(n).toLocaleString('pt-BR');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const now = () => Date.now();
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const dec = v => v == null ? '' : String(v).replace('.', ',');
const slug = s => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
const todayISO = () => iso(new Date());
const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 86400000);
const prettyDate = s => {
  const d = parseISO(s);
  const diff = daysBetween(todayISO(), s);
  const base = `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  if (diff === 0) return `Hoje · ${base}`;
  if (diff === -1) return `Ontem · ${base}`;
  if (diff === 1) return `Amanhã · ${base}`;
  return d.getFullYear() !== new Date().getFullYear() ? `${base} ${d.getFullYear()}` : base;
};
const shortDate = s => { const d = parseISO(s); return `${d.getDate()}/${String(d.getMonth() + 1).padStart(2, '0')}`; };

/* ---------- estado ---------- */
function defaultState() {
  return {
    v: 1,
    foods: {},   // alimentos próprios ou editados (id -> alimento)
    days: {},    // 'AAAA-MM-DD' -> dia
    plan: {u: 0, meals: {}},  // id da refeição -> [itens], cada item com opções (1ª = prescrita)
    settings: {
      u: 0,
      ppk: 2,
      meals: DEFAULT_MEALS,
      split: {1: 'Inferiores', 2: 'Superiores', 3: '', 4: 'Legs', 5: 'Pull', 6: 'Push', 0: ''},
      splitStart: '2027-01-04',
      deloads: ['2027-02-08', '2027-03-15', '2027-04-19', '2027-05-24', '2027-06-28', '2027-08-02', '2027-09-06', '2027-10-11', '2027-11-15', '2027-12-20'],
    },
  };
}
let S;
try { S = JSON.parse(localStorage.getItem(STORE_KEY)) || defaultState(); } catch { S = defaultState(); }
S = Object.assign(defaultState(), S);
S.settings = Object.assign(defaultState().settings, S.settings);

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); }
  catch (e) { toast('Não consegui salvar no aparelho: ' + e.message); }
}

const BASE = {};
for (const f of window.BASE_FOODS) {
  const id = 'b:' + slug(f.n);
  BASE[id] = {id, n: f.n, k: f.k, p: f.p, c: f.c, g: f.g, u: f.u || null, un: f.un || '', base: true};
}
const food = id => (S.foods[id] && !S.foods[id].del ? S.foods[id] : null) || BASE[id] || null;
const allFoods = () => {
  const out = {...BASE};
  for (const [id, f] of Object.entries(S.foods)) { if (f.del) delete out[id]; else out[id] = f; }
  return Object.values(out).sort((a, b) => a.n.localeCompare(b.n, 'pt-BR'));
};

// Carrega o plano do nutricionista (plano-nutri.js) como refeições e itens do plano.
function applyNutriPlan(force) {
  const P = window.PLANO_NUTRI;
  if (!P) return false;
  if (!force && (S.presetV || 0) >= P.versao) return false;
  const hasOwnPlan = Object.values(S.plan.meals).some(a => a.length);
  if (!force && hasOwnPlan && !S.presetV) { S.presetV = P.versao; save(); return false; }
  const used = new Set(Object.values(S.days).flatMap(d => Object.entries(d.meals || {}).filter(([, a]) => a.length).map(([k]) => k)));
  const ids = new Set(P.refeicoes.map(r => r.id));
  S.settings.meals = [...P.refeicoes.map(r => ({id: r.id, name: r.name})), ...S.settings.meals.filter(m => used.has(m.id) && !ids.has(m.id))];
  S.plan.meals = {};
  const fid = n => { const id = 'b:' + slug(n); return food(id) ? id : (allFoods().find(f => f.n === n) || {}).id; };
  for (const r of P.refeicoes) {
    S.plan.meals[r.id] = r.itens.map(([n, q, subs = []], i) => ({
      id: `${r.id}-${i}`,
      opts: [[n, q], ...subs].map(([sn, sq]) => ({f: fid(sn), q: sq})).filter(o => o.f),
    })).filter(it => it.opts.length);
  }
  S.plan.u = now(); S.settings.u = now(); S.presetV = P.versao;
  save();
  return true;
}
applyNutriPlan(false);

const blankDay = () => ({meals: {}, cardio: [], u: 0});
const getDay = date => S.days[date] || blankDay();
function editDay(date, fn) {
  const d = S.days[date] || (S.days[date] = blankDay());
  fn(d);
  d.u = now();
  save();
}

// macros de uma quantidade de alimento (valores por 100 g)
const macrosOf = (f, q) => ({k: f.k * q / 100, p: f.p * q / 100, c: f.c * q / 100, g: f.g * q / 100});
const addM = (a, b) => ({k: a.k + b.k, p: a.p + b.p, c: a.c + b.c, g: a.g + b.g});
const ZERO = {k: 0, p: 0, c: 0, g: 0};
const entryMacros = e => macrosOf(e, e.q);
const mealTotal = (day, mid) => (day.meals[mid] || []).reduce((t, e) => addM(t, entryMacros(e)), ZERO);
const dayTotal = day => Object.values(day.meals || {}).flat().reduce((t, e) => addM(t, entryMacros(e)), ZERO);
const dayHasFood = day => Object.values(day.meals || {}).some(a => a.length);

function weightFor(date) {
  const ds = Object.keys(S.days).filter(d => S.days[d].w).sort();
  if (!ds.length) return null;
  let best = null;
  for (const d of ds) { if (d <= date) best = d; }
  const d = best || ds[0];
  return {w: S.days[d].w, date: d};
}
const proteinGoal = date => { const w = weightFor(date); return w ? {goal: w.w * S.settings.ppk, ...w} : null; };

function plannedTraining(date) {
  const st = S.settings;
  if (!st.splitStart || date < st.splitStart) return null;
  const label = st.split[parseISO(date).getDay()] || '';
  const deload = (st.deloads || []).some(d => date >= d && daysBetween(d, date) < 7);
  return {label, deload};
}

/* ---------- comparação de substituições ---------- */
function rateSwap(ref, cand) {
  const dk = ref.k > 0 ? Math.abs(cand.k - ref.k) / ref.k : (cand.k > 0 ? 1 : 0);
  // macro que mais contribui com energia na opção prescrita
  const e = {p: ref.p * 4, c: ref.c * 4, g: ref.g * 9};
  const main = Object.keys(e).sort((a, b) => e[b] - e[a])[0];
  const dm = Math.abs(cand[main] - ref[main]);
  const dmRel = ref[main] > 0 ? dm / ref[main] : 0;
  const mainOk = dm <= 3 || dmRel <= 0.15;
  const mainMeh = dm <= 6 || dmRel <= 0.3;
  if (dk <= 0.12 && mainOk) return {cls: 'good', txt: '✓ Boa troca'};
  if (dk <= 0.25 && mainMeh) return {cls: 'warn', txt: '≈ Razoável'};
  return {cls: 'bad', txt: '! Bem diferente'};
}
function deltaText(ref, cand) {
  const part = (lab, a, b, unit = 'g') => {
    const d = b - a;
    const v = unit === '' ? r0(d) : r1(d);
    if (Math.abs(d) < (unit === '' ? 5 : 0.5)) return `${lab} =`;
    return `${lab} ${d > 0 ? '+' : '−'}${unit === '' ? fmt0(Math.abs(v)) : fmt1(Math.abs(v))}${unit}`;
  };
  return [part('kcal', ref.k, cand.k, ''), part('P', ref.p, cand.p), part('C', ref.c, cand.c), part('G', ref.g, cand.g)].join(' · ');
}

/* ---------- navegação ---------- */
let cur = {tab: 'dia', date: todayISO(), range: 90, filter: localStorage.getItem('diario-filtro') || 'all', calMonth: null};
const view = $('#view');

function setDate(d) {
  cur.date = d;
  render();
}
function render() {
  $('#date-text').textContent = prettyDate(cur.date);
  $('#today-btn').hidden = cur.date === todayISO();
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === cur.tab));
  $('.datebar').style.display = cur.tab === 'dia' ? '' : 'none';
  const showFilter = cur.tab === 'dia' || cur.tab === 'evolucao';
  $('#filter').style.display = showFilter ? '' : 'none';
  $('.top').style.display = showFilter ? '' : 'none';
  document.querySelectorAll('#filter button').forEach(b => b.classList.toggle('on', b.dataset.filter === cur.filter));
  ({dia: renderDay, plano: renderPlan, evolucao: renderProgress, alimentos: renderFoods, ajustes: renderSettings})[cur.tab]();
}

const hasDiet = d => !!d && (dayHasFood(d) || d.w != null || d.bfN != null || d.bfS != null);
const hasTraining = d => !!d && (d.gym === true || (d.cardio || []).length > 0);

/* ---------- calendário ---------- */
function openCalendar() {
  cur.calMonth = cur.calMonth || cur.date.slice(0, 7);
  drawCalendar();
}
function drawCalendar() {
  const [y, mo] = cur.calMonth.split('-').map(Number);
  const first = new Date(y, mo - 1, 1);
  const lead = (first.getDay() + 6) % 7; // semana começa na segunda
  const nDays = new Date(y, mo, 0).getDate();
  const t = todayISO();
  const MES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<span></span>';
  let nD = 0, nT = 0;
  for (let d = 1; d <= nDays; d++) {
    const ds = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const day = S.days[ds];
    const dd = cur.filter !== 'treino' && hasDiet(day), tt = cur.filter !== 'dieta' && hasTraining(day);
    if (dd) nD++; if (tt) nT++;
    cells += `<button class="cd ${dd ? 'diet' : ''} ${ds === cur.date ? 'sel' : ''} ${ds === t ? 'today' : ''}" data-action="cal-pick" data-d="${ds}">${d}${tt ? '<i></i>' : ''}</button>`;
  }
  openSheet(`<div class="cal-head"><button class="icon-btn" data-action="cal-nav" data-n="-1" aria-label="Mês anterior">‹</button>
    <h2>${MES[mo - 1]} ${y}</h2><button class="icon-btn" data-action="cal-nav" data-n="1" aria-label="Próximo mês">›</button></div>
    <div class="month">${['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map(x => `<span class="h">${x}</span>`).join('')}${cells}</div>
    <div class="legend" style="margin-top:12px">${cur.filter !== 'treino' ? '<span><i class="lg-diet"></i>dieta registrada</span>' : ''}${cur.filter !== 'dieta' ? '<span><i class="lg-train"></i>treino</span>' : ''}</div>
    <div class="small muted">${cur.filter !== 'treino' ? `${nD} ${nD === 1 ? 'dia' : 'dias'} com dieta` : ''}${cur.filter === 'all' ? ' · ' : ''}${cur.filter !== 'dieta' ? `${nT} ${nT === 1 ? 'dia' : 'dias'} com treino` : ''} neste mês</div>
    <div class="row" style="margin-top:12px"><button class="btn" data-action="close-sheet">Fechar</button><div class="spacer"></div><button class="btn soft" data-action="cal-pick" data-d="${t}">Ir para hoje</button></div>`);
}

/* ---------- aba Dia ---------- */
function planMealTotal(mid) {
  return (S.plan.meals[mid] || []).reduce((t, it) => { const f = food(it.opts[0]?.f); return f ? addM(t, macrosOf(f, it.opts[0].q)) : t; }, ZERO);
}
// faixa de ±10% conta como "na meta"
function status(val, target) {
  const pct = target ? val / target * 100 : 0;
  return {pct, cls: pct < 90 ? 'under' : pct <= 110 ? 'ok' : 'over'};
}
function statusChip(val, target, unit, round) {
  const {cls} = status(val, target);
  const d = val - target, f = round ? fmt0 : fmt1;
  const txt = cls === 'ok' ? 'na meta' : d < 0 ? `faltam ${f(-d)}${unit}` : `+${f(d)}${unit} acima`;
  return `<span class="chip-s ${cls}">${txt}</span>`;
}
function pbar(label, val, target, unit, key, round, compact) {
  if (!target) return '';
  const {pct, cls} = status(val, target);
  const SCALE = 130, f = round ? fmt0 : fmt1;
  const d = val - target;
  const stxt = cls === 'ok' ? '✓' : d < 0 ? `−${f(-d)}` : `+${f(d)}`;
  return `<div class="pb ${cls} ${compact ? 'compact' : ''}">
    <div class="pb-h"><span class="pb-l"><i class="dot ${key}"></i>${label}</span><span class="pb-v">${f(val)} / ${f(target)}${unit} <b>${stxt}</b></span></div>
    <div class="pb-t"><span style="width:${Math.min(pct, SCALE) / SCALE * 100}%"></span><i style="left:${100 / SCALE * 100}%"></i></div></div>`;
}
function renderDay() {
  const showD = cur.filter !== 'treino', showT = cur.filter !== 'dieta';
  const date = cur.date;
  const day = getDay(date);
  const tot = dayTotal(day);
  const pg = proteinGoal(date);
  const pct = pg ? tot.p / pg.goal * 100 : 0;
  const ek = tot.p * 4 + tot.c * 4 + tot.g * 9 || 1;

  const planDay = S.settings.meals.reduce((t, m) => addM(t, planMealTotal(m.id)), ZERO);
  const hasPlan = planDay.k > 0;

  let html = '';
  if (showD) html += `
  <section class="card summary">
    <div class="summary-top">
      <div><div class="eyebrow">Total do dia</div><div class="hero">${fmt0(tot.k)}<small>${hasPlan ? `/ ${fmt0(planDay.k)} kcal` : 'kcal'}</small></div></div>
      <div class="spacer"></div>
      ${hasPlan ? statusChip(tot.k, planDay.k, ' kcal', true) : ''}
    </div>
    ${hasPlan ? `<div class="pbs">
      ${pbar('Calorias', tot.k, planDay.k, ' kcal', 'k', true)}
      ${pbar('Proteína', tot.p, planDay.p, ' g', 'p')}
      ${pbar('Carboidrato', tot.c, planDay.c, ' g', 'c')}
      ${pbar('Gordura', tot.g, planDay.g, ' g', 'g')}
    </div><div class="small muted" style="margin-top:8px">Comparado com o plano do nutricionista. O traço marca 100%.</div>` : `
    <div class="macros">
      <div class="macro"><div class="lab"><i class="dot p"></i>Proteína</div><div class="val">${fmt1(tot.p)} g</div></div>
      <div class="macro"><div class="lab"><i class="dot c"></i>Carboidrato</div><div class="val">${fmt1(tot.c)} g</div></div>
      <div class="macro"><div class="lab"><i class="dot g"></i>Gordura</div><div class="val">${fmt1(tot.g)} g</div></div>
    </div>`}
    <div class="goal">
      ${pg ? `
        <div class="goal-head"><span>Meta de proteína <span class="muted small">(${fmt1(S.settings.ppk)} g/kg × ${fmt1(pg.w)} kg)</span></span><b>${r0(pct)}%</b></div>
        <div class="bar ${pct >= 100 ? 'done' : ''}"><span style="width:${Math.min(100, pct)}%"></span></div>
        <div class="small muted" style="margin-top:4px">${fmt1(tot.p)} de ${fmt0(pg.goal)} g${pct >= 100 ? ' · meta batida ✓' : ` · faltam ${fmt1(pg.goal - tot.p)} g`}</div>`
      : `<div class="small muted">Registre seu peso abaixo para calcular a meta de proteína (${fmt1(S.settings.ppk)} g por kg).</div>`}
    </div>
  </section>`;

  if (showD) for (const m of S.settings.meals) {
    const items = day.meals[m.id] || [];
    const mt = mealTotal(day, m.id);
    const planItems = (S.plan.meals[m.id] || []).filter(it => it.opts.length && food(it.opts[0].f));
    const pending = planItems.filter(it => !items.some(e => e.pl === it.id));
    const pt = planMealTotal(m.id);
    // ordem: itens do plano (comidos ou não) e depois extras
    const rows = [];
    for (const it of planItems) {
      const e = items.find(x => x.pl === it.id);
      rows.push(e ? {e, it} : {it});
    }
    for (const e of items) if (!planItems.some(it => it.id === e.pl)) rows.push({e});
    html += `<section class="meal">
      <div class="meal-title"><h2>${esc(m.name)}</h2>${pt.k ? statusChip(mt.k, pt.k, ' kcal', true) : (items.length ? `<span class="chip-s">${fmt0(mt.k)} kcal</span>` : '')}</div>
      ${pt.k ? `<div class="card meal-bars">
        ${pbar('kcal', mt.k, pt.k, '', 'k', true, true)}
        ${pbar('P', mt.p, pt.p, ' g', 'p', false, true)}
        ${pbar('C', mt.c, pt.c, ' g', 'c', false, true)}
        ${pbar('G', mt.g, pt.g, ' g', 'g', false, true)}
      </div>` : ''}
      ${rows.map(({e, it}) => {
        const nSubs = it ? it.opts.length - 1 : 0;
        if (e) {
          const em = entryMacros(e);
          const swapped = e.pl && e.oi !== 0;
          return `<div class="food done">
            <div class="food-main" data-action="edit-entry" data-meal="${m.id}" data-id="${e.id}">
              <b>${esc(e.n)}${swapped ? '<span class="swap-tag">troca</span>' : ''}</b>
              <div class="food-q">${fmt0(e.q)} g · ${fmt0(em.k)} kcal</div>
              <div class="food-m">P ${fmt1(em.p)} · C ${fmt1(em.c)} · G ${fmt1(em.g)}</div>
              ${nSubs ? `<span class="pill">⇆ Ver opções de substituição</span>` : ''}
            </div>
            <button class="check on" data-action="uneat" data-meal="${m.id}" data-id="${e.id}" aria-label="Desmarcar ${esc(e.n)}">✓</button>
          </div>`;
        }
        const f = food(it.opts[0].f), pm = macrosOf(f, it.opts[0].q);
        return `<div class="food">
          <div class="food-main" data-action="pending-sheet" data-meal="${m.id}" data-item="${it.id}">
            <b>${esc(f.n)}</b>
            <div class="food-q">${fmt0(it.opts[0].q)} g · ${fmt0(pm.k)} kcal</div>
            <div class="food-m">P ${fmt1(pm.p)} · C ${fmt1(pm.c)} · G ${fmt1(pm.g)}</div>
            ${nSubs ? `<span class="pill">⇆ Ver opções de substituição</span>` : ''}
          </div>
          <button class="check" data-action="eat-item" data-meal="${m.id}" data-item="${it.id}" aria-label="Marcar ${esc(f.n)} como comido"></button>
        </div>`;
      }).join('')}
      <div class="meal-actions">
        ${pending.length > 1 ? `<button class="btn green sm" data-action="eat-all" data-meal="${m.id}">✓ Comi tudo</button>` : ''}
        <button class="btn soft sm" data-action="add-food" data-meal="${m.id}">+ Outro alimento</button>
      </div>
    </section>`;
  }

  // Corpo
  if (showD) html += `<div class="section-title">Corpo</div>
  <section class="card">
    <div class="grid3">
      <div class="field"><label for="f-w">Peso (kg)</label><input class="input" id="f-w" inputmode="decimal" data-field="w" value="${dec(day.w)}" placeholder="${weightFor(date) ? fmt1(weightFor(date).w) : '—'}"></div>
      <div class="field"><label for="f-fn">% gordura nutri</label><input class="input" id="f-fn" inputmode="decimal" data-field="bfN" value="${dec(day.bfN)}" placeholder="—"></div>
      <div class="field"><label for="f-fs">% gordura eu</label><input class="input" id="f-fs" inputmode="decimal" data-field="bfS" value="${dec(day.bfS)}" placeholder="—"></div>
    </div>
    <div class="small muted" style="margin-top:8px">Os dois percentuais são independentes: preencha um, o outro ou os dois.</div>
  </section>`;

  // Treino
  const pt = plannedTraining(date);
  const cardio = day.cardio || [];
  const cmin = cardio.reduce((s, c) => s + (c.min || 0), 0);
  if (showT) html += `<div class="section-title">Treino</div>
  <section class="card">
    <h2>Musculação ${pt ? `<span class="sub">Previsto: ${pt.label ? esc(pt.label) : 'descanso'}${pt.deload ? ' · semana de deload' : ''}</span>` : ''}</h2>
    <div class="row wrap">
      <div class="seg" role="group" aria-label="Treinou musculação?">
        <button class="${day.gym === true ? 'on yes' : ''}" data-action="gym" data-v="1">Treinei</button>
        <button class="${day.gym === false ? 'on' : ''}" data-action="gym" data-v="0">Não treinei</button>
      </div>
      ${day.gym ? `<select class="input" style="width:auto;flex:1" data-field="gymT" aria-label="Tipo de treino">
        <option value="">Tipo…</option>${GYM_TYPES.map(t => `<option ${day.gymT === t ? 'selected' : ''}>${t}</option>`).join('')}</select>` : ''}
    </div>
    <h3>Aeróbico ${cmin ? `· ${cmin} min` : ''}</h3>
    ${cardio.length ? `<ul class="cardio-list">${cardio.map(c => `<li><span style="flex:1">${esc(c.t)}</span><b>${c.min} min</b><button class="x-btn" data-action="del-cardio" data-id="${c.id}" aria-label="Remover">×</button></li>`).join('')}</ul>` : ''}
    <div class="row" style="margin-top:8px">
      <input class="input" id="c-type" list="cardio-types" placeholder="Exercício" style="flex:2">
      <input class="input" id="c-min" inputmode="numeric" placeholder="min" style="flex:1;min-width:60px">
      <button class="btn primary" data-action="add-cardio">+</button>
    </div>
    <datalist id="cardio-types">${cardioTypes().map(t => `<option value="${esc(t)}">`).join('')}</datalist>
  </section>`;

  view.innerHTML = html;
}

function cardioTypes() {
  const used = Object.values(S.days).flatMap(d => (d.cardio || []).map(c => c.t));
  return [...new Set([...used, ...CARDIO_TYPES])];
}

/* ---------- seletor de alimento (folha) ---------- */
function openSheet(html) {
  $('#toast').classList.remove('show');
  $('#sheet-body').innerHTML = html;
  $('#sheet').hidden = false;
  $('#sheet-backdrop').hidden = false;
}
function closeSheet() {
  $('#sheet').hidden = true;
  $('#sheet-backdrop').hidden = true;
  $('#sheet-body').innerHTML = '';
  sheetCtx = null;
}
let sheetCtx = null;

function recentFoods() {
  const seen = [];
  const dates = Object.keys(S.days).sort().reverse().slice(0, 30);
  for (const d of dates) for (const arr of Object.values(S.days[d].meals || {})) for (const e of arr) {
    if (!seen.includes(e.f) && food(e.f)) seen.push(e.f);
  }
  return seen.slice(0, 12).map(food);
}

// abre a busca; onPick(foodId, gramas) é chamado ao confirmar
function pickFood(title, onPick, opts = {}) {
  sheetCtx = {onPick, ref: opts.ref || null};
  openSheet(`<h2>${esc(title)}</h2>
    <input class="input" id="food-q" placeholder="Buscar alimento… (ex.: frango, arroz)" autocomplete="off">
    <ul class="search-list" id="food-results"></ul>
    <div class="row" style="margin-top:10px"><button class="linkish" data-action="new-food-inline">+ Criar alimento novo</button></div>`);
  const q = $('#food-q');
  const draw = () => {
    const t = norm(q.value.trim());
    let list;
    if (!t) list = recentFoods().length ? recentFoods() : allFoods();
    else {
      const words = t.split(/\s+/);
      list = allFoods().filter(f => words.every(w => norm(f.n).includes(w)))
        .sort((a, b) => norm(a.n).indexOf(words[0]) - norm(b.n).indexOf(words[0]));
    }
    $('#food-results').innerHTML = (!t && recentFoods().length ? '<li class="muted small" style="cursor:default">Recentes</li>' : '') +
      (list.length ? list.slice(0, 60).map(f => `<li data-action="pick-food" data-id="${esc(f.id)}"><span class="nm">${esc(f.n)}${f.base ? '' : '<span class="tag">meu</span>'}</span><span class="mac">${fmt0(f.k)} kcal · P ${fmt1(f.p)} /100 g</span></li>`).join('')
        : `<li class="muted" style="cursor:default">Nada encontrado. Crie um alimento novo abaixo.</li>`);
  };
  q.addEventListener('input', draw);
  draw();
  setTimeout(() => q.focus(), 50);
}

function quantityStep(foodId, initialQ) {
  const f = food(foodId);
  if (!f) return;
  sheetCtx.foodId = foodId;
  const q0 = initialQ ?? (f.u || 100);
  openSheet(`<h2>${esc(f.n)}</h2>
    <div class="small muted">Por 100 g: ${fmt0(f.k)} kcal · P ${fmt1(f.p)} g · C ${fmt1(f.c)} g · G ${fmt1(f.g)} g</div>
    <div class="field" style="margin-top:12px"><label for="qty">Quantidade (g)</label>
      <input class="input" id="qty" inputmode="decimal" value="${q0}"></div>
    ${f.u ? `<div class="unit-btns">${[0.5, 1, 2, 3].map(n => `<button class="btn sm" data-action="set-qty" data-q="${f.u * n}">${n.toLocaleString('pt-BR')} ${esc(f.un || 'porção')}</button>`).join('')}</div>` : ''}
    <div class="preview" id="qty-prev"></div>
    <div id="qty-cmp"></div>
    <div class="row"><button class="btn" data-action="back-to-search">Voltar</button><div class="spacer"></div>
    <button class="btn primary" data-action="confirm-qty">${esc(sheetCtx.confirmLabel || 'Adicionar')}</button></div>`);
  const inp = $('#qty');
  const upd = () => {
    const q = num(inp.value) || 0;
    const m = macrosOf(f, q);
    $('#qty-prev').innerHTML = `<div><b>${fmt0(m.k)}</b><span>kcal</span></div><div><b>${fmt1(m.p)}</b><span>proteína</span></div><div><b>${fmt1(m.c)}</b><span>carbo</span></div><div><b>${fmt1(m.g)}</b><span>gordura</span></div>`;
    if (sheetCtx.ref) {
      const rt = rateSwap(sheetCtx.ref.m, m);
      $('#qty-cmp').innerHTML = `<div class="small" style="margin:-4px 0 12px">Comparado a ${esc(sheetCtx.ref.label)}: <span class="rate ${rt.cls}">${rt.txt}</span><br><span class="delta">${deltaText(sheetCtx.ref.m, m)}</span></div>`;
    }
  };
  inp.addEventListener('input', upd);
  upd();
  setTimeout(() => { inp.focus(); inp.select(); }, 50);
}

function newFoodForm(prefill = {}, onSaved) {
  sheetCtx = Object.assign(sheetCtx || {}, {onFoodSaved: onSaved, editingId: prefill.id || null});
  const v = k => prefill[k] ?? '';
  openSheet(`<h2>${prefill.id ? 'Editar alimento' : 'Novo alimento'}</h2>
    <div class="field"><label for="nf-n">Nome</label><input class="input" id="nf-n" value="${esc(v('n'))}" placeholder="ex.: Iogurte proteico marca X"></div>
    <div class="small muted" style="margin:12px 0 6px">Valores por <b>100 g</b> (no rótulo, use a coluna de 100 g ou converta a porção).</div>
    <div class="grid4">
      <div class="field"><label for="nf-p">Proteína</label><input class="input" id="nf-p" inputmode="decimal" value="${v('p')}"></div>
      <div class="field"><label for="nf-c">Carbo</label><input class="input" id="nf-c" inputmode="decimal" value="${v('c')}"></div>
      <div class="field"><label for="nf-g">Gordura</label><input class="input" id="nf-g" inputmode="decimal" value="${v('g')}"></div>
      <div class="field"><label for="nf-k">kcal</label><input class="input" id="nf-k" inputmode="decimal" value="${v('k')}" placeholder="auto"></div>
    </div>
    <div class="grid2" style="margin-top:10px">
      <div class="field"><label for="nf-u">1 porção tem (g) <span class="muted">opcional</span></label><input class="input" id="nf-u" inputmode="decimal" value="${v('u')}"></div>
      <div class="field"><label for="nf-un">Nome da porção</label><input class="input" id="nf-un" value="${esc(v('un'))}" placeholder="unidade, fatia…"></div>
    </div>
    <div class="row" style="margin-top:14px">
      ${prefill.id ? `<button class="btn danger" data-action="delete-food" data-id="${esc(prefill.id)}">${BASE[prefill.id] ? 'Restaurar original' : 'Excluir'}</button>` : '<button class="btn" data-action="close-sheet">Cancelar</button>'}
      <div class="spacer"></div><button class="btn primary" data-action="save-food">Salvar</button></div>`);
  setTimeout(() => $('#nf-n').focus(), 50);
}

function saveFoodFromForm() {
  const n = $('#nf-n').value.trim();
  const p = num($('#nf-p').value) ?? 0, c = num($('#nf-c').value) ?? 0, g = num($('#nf-g').value) ?? 0;
  let k = num($('#nf-k').value);
  if (!n) { toast('Dê um nome ao alimento'); return; }
  if (k == null) k = p * 4 + c * 4 + g * 9;
  const id = sheetCtx.editingId || 'c:' + uid();
  S.foods[id] = {id, n, k: r1(k), p, c, g, u: num($('#nf-u').value), un: $('#nf-un').value.trim(), u_: now()};
  save();
  const cb = sheetCtx.onFoodSaved;
  toast('Alimento salvo');
  if (cb) cb(id); else { closeSheet(); render(); }
}

/* ---------- entradas do diário ---------- */
function makeEntry(foodId, q, extra = {}) {
  const f = food(foodId);
  return {id: uid(), f: foodId, n: f.n, k: f.k, p: f.p, c: f.c, g: f.g, q, ...extra};
}
function findPlanItem(mealId, itemId) { return (S.plan.meals[mealId] || []).find(i => i.id === itemId); }

function planOptsHtml(pi, currentOi, action) {
  const refF = food(pi.opts[0].f);
  const refM = refF ? macrosOf(refF, pi.opts[0].q) : ZERO;
  return pi.opts.map((o, i) => {
    const f = food(o.f);
    if (!f) return '';
    const om = macrosOf(f, o.q);
    const rt = i === 0 ? null : rateSwap(refM, om);
    return `<button class="opt ${currentOi === i ? 'current' : ''}" data-action="${action}" data-oi="${i}">
      <div class="top-l"><b>${esc(f.n)} · ${fmt0(o.q)} g</b>${i === 0 ? '<span class="chip">prescrito</span>' : `<span class="rate ${rt.cls}">${rt.txt}</span>`}</div>
      <div class="delta">${fmt0(om.k)} kcal · P ${fmt1(om.p)} · C ${fmt1(om.c)} · G ${fmt1(om.g)}${i ? `<br>${deltaText(refM, om)}` : ''}</div></button>`;
  }).join('');
}

function pendingSheet(mealId, itemId) {
  const pi = findPlanItem(mealId, itemId);
  if (!pi) return;
  sheetCtx = {mealId, itemId};
  const f0 = food(pi.opts[0].f);
  openSheet(`<h2>${esc(f0 ? f0.n : 'Item do plano')}</h2>
    <div class="small muted" style="margin-bottom:10px">${pi.opts.length > 1 ? 'Escolha o que você comeu. As substituições são comparadas com a opção prescrita.' : 'Sem substituições cadastradas para este item.'}</div>
    ${planOptsHtml(pi, -1, 'eat-opt')}
    <div class="row" style="margin-top:6px"><button class="btn" data-action="close-sheet">Fechar</button><div class="spacer"></div>
    <button class="btn" data-action="eat-other">Comi outra coisa</button></div>`);
}

function editEntrySheet(mealId, entryId) {
  const day = getDay(cur.date);
  const e = (day.meals[mealId] || []).find(x => x.id === entryId);
  if (!e) return;
  sheetCtx = {mealId, entryId};
  const pi = e.pl ? findPlanItem(mealId, e.pl) : null;
  const m = entryMacros(e);
  let swaps = '';
  if (pi && pi.opts.length > 1) {
    swaps = `<h3 style="margin-top:18px">Substituições do plano</h3>
      <div class="small muted" style="margin-bottom:8px">Comparadas com a opção prescrita.</div>` + planOptsHtml(pi, e.oi, 'swap-to');
  }
  openSheet(`<h2>${esc(e.n)}</h2>
    <div class="field"><label for="qty">Quantidade (g)</label><input class="input" id="qty" inputmode="decimal" value="${e.q}"></div>
    <div class="preview" id="qty-prev"></div>
    ${swaps}
    <div class="row" style="margin-top:12px"><button class="btn danger" data-action="del-entry">Remover</button>
    <div class="spacer"></div><button class="btn" data-action="close-sheet">Fechar</button><button class="btn primary" data-action="save-entry">Salvar</button></div>`);
  const upd = () => {
    const mm = macrosOf(e, num($('#qty').value) || 0);
    $('#qty-prev').innerHTML = `<div><b>${fmt0(mm.k)}</b><span>kcal</span></div><div><b>${fmt1(mm.p)}</b><span>proteína</span></div><div><b>${fmt1(mm.c)}</b><span>carbo</span></div><div><b>${fmt1(mm.g)}</b><span>gordura</span></div>`;
  };
  $('#qty').addEventListener('input', upd);
  upd();
}

/* ---------- aba Plano ---------- */
function renderPlan() {
  let html = `<section class="card"><h2>Plano alimentar</h2>
    <div class="small muted">Cadastre aqui o que o nutricionista passou. Em cada item, a primeira opção é a prescrita e as outras são as substituições.
    No dia, os itens do plano já aparecem em cada refeição: marque o círculo quando comer, ou toque no nome para escolher uma substituição e ver se os macros batem.</div></section>`;
  for (const m of S.settings.meals) {
    const items = S.plan.meals[m.id] || [];
    let tot = ZERO;
    for (const it of items) { const f = food(it.opts[0]?.f); if (f) tot = addM(tot, macrosOf(f, it.opts[0].q)); }
    html += `<section class="card"><div class="meal-head"><h2>${esc(m.name)}</h2>
      ${items.length ? `<div class="meal-tot"><b>${fmt0(tot.k)} kcal</b><br>P ${fmt1(tot.p)} · C ${fmt1(tot.c)} · G ${fmt1(tot.g)}</div>` : ''}</div>`;
    for (const it of items) {
      const ref = it.opts[0] && food(it.opts[0].f) ? macrosOf(food(it.opts[0].f), it.opts[0].q) : null;
      html += `<div class="plan-item">` + it.opts.map((o, i) => {
        const f = food(o.f);
        if (!f) return `<div class="plan-opt ${i ? 'sub' : ''}"><span class="nm muted">(alimento apagado)</span><button class="x-btn" data-action="plan-del-opt" data-meal="${m.id}" data-item="${it.id}" data-oi="${i}">×</button></div>`;
        const om = macrosOf(f, o.q);
        const rt = i && ref ? rateSwap(ref, om) : null;
        return `<div class="plan-opt ${i ? 'sub' : ''}">
          <div class="nm"><b>${esc(f.n)}</b> · ${fmt0(o.q)} g<br><span class="delta">${fmt0(om.k)} kcal · P ${fmt1(om.p)} · C ${fmt1(om.c)} · G ${fmt1(om.g)}</span></div>
          ${rt ? `<span class="rate ${rt.cls}" title="${esc(deltaText(ref, om))}">${rt.txt}</span>` : ''}
          <button class="x-btn" data-action="plan-del-opt" data-meal="${m.id}" data-item="${it.id}" data-oi="${i}" aria-label="Remover">×</button></div>`;
      }).join('') + `<button class="linkish small" data-action="plan-add-sub" data-meal="${m.id}" data-item="${it.id}">+ substituição</button></div>`;
    }
    html += `<div class="meal-actions"><button class="btn soft sm" data-action="plan-add-item" data-meal="${m.id}">+ Item</button></div></section>`;
  }
  view.innerHTML = html;
}

/* ---------- aba Evolução ---------- */
function rangeStart() {
  if (!cur.range) return '0000-00-00';
  return addDays(todayISO(), -cur.range + 1);
}
function seriesOf(field, start) {
  return Object.keys(S.days).filter(d => d >= start && S.days[d][field] != null).sort().map(d => ({x: d, y: S.days[d][field]}));
}

// gráfico de linhas em SVG com tooltip
function lineChart(id, series, opts = {}) {
  const W = 380, H = 200, L = 36, R = 44, T = 12, B = 24;
  const pts = series.flatMap(s => s.pts);
  if (!pts.length) return `<div class="empty">${opts.empty || 'Sem dados no período.'}</div>`;
  const xs = pts.map(p => parseISO(p.x).getTime());
  let x0 = Math.min(...xs), x1 = Math.max(...xs);
  if (x0 === x1) { x0 -= 86400000 * 3; x1 += 86400000 * 3; }
  let y0 = Math.min(...pts.map(p => p.y)), y1 = Math.max(...pts.map(p => p.y));
  const pad = Math.max((y1 - y0) * 0.15, opts.minPad || 0.5);
  y0 -= pad; y1 += pad;
  const sx = t => L + (t - x0) / (x1 - x0) * (W - L - R);
  const sy = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const ticks = 4;
  let g = '<g class="grid axis">';
  for (let i = 0; i <= ticks; i++) {
    const v = y0 + (y1 - y0) * i / ticks, y = sy(v);
    g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}"/><text x="${L - 6}" y="${y + 4}" text-anchor="end">${fmt1(v)}</text>`;
  }
  const nx = Math.min(5, new Set(pts.map(p => p.x)).size);
  for (let i = 0; i < nx; i++) {
    const t = x0 + (x1 - x0) * (nx === 1 ? 0.5 : i / (nx - 1));
    g += `<text x="${sx(t)}" y="${H - 6}" text-anchor="middle">${shortDate(iso(new Date(t)))}</text>`;
  }
  g += '</g>';
  let marks = '';
  for (const s of series) {
    if (!s.pts.length) continue;
    const P = s.pts.map(p => [sx(parseISO(p.x).getTime()), sy(p.y)]);
    marks += `<polyline fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${P.map(p => p.join(',')).join(' ')}"/>`;
    marks += P.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${s.color}" stroke="var(--card)" stroke-width="2"/>`).join('');
    const last = s.pts[s.pts.length - 1], lp = P[P.length - 1];
    marks += `<text class="lbl" x="${lp[0] + 8}" y="${lp[1] + 4}">${fmt1(last.y)}${opts.unit || ''}</text>`;
  }
  const legend = series.length > 1 ? `<div class="legend">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>` : '';
  chartData[id] = {series, sx, sy, W, L, R, unit: opts.unit || ''};
  return `${legend}<div class="chart" data-chart="${id}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || '')}">${g}${marks}
    <line class="hover-line" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="var(--muted)" stroke-width="1" visibility="hidden"/>
    <rect x="${L}" y="0" width="${W - L - R}" height="${H}" fill="transparent" class="hit"/></svg></div>`;
}
const chartData = {};
function bindCharts() {
  document.querySelectorAll('.chart[data-chart]').forEach(el => {
    const cd = chartData[el.dataset.chart];
    if (!cd) return;
    const svg = el.querySelector('svg');
    const line = el.querySelector('.hover-line');
    let tip = null;
    const move = ev => {
      const r = svg.getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width * cd.W;
      let best = null;
      for (const s of cd.series) for (const p of s.pts) {
        const px = cd.sx(parseISO(p.x).getTime());
        if (!best || Math.abs(px - x) < Math.abs(best.px - x)) best = {px, x: p.x};
      }
      if (!best) return;
      const vals = cd.series.map(s => { const p = s.pts.find(q => q.x === best.x); return p ? `${cd.series.length > 1 ? esc(s.name) + ': ' : ''}<b>${fmt1(p.y)}${cd.unit}</b>` : null; }).filter(Boolean);
      line.setAttribute('x1', best.px); line.setAttribute('x2', best.px); line.setAttribute('visibility', 'visible');
      if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; el.appendChild(tip); }
      tip.innerHTML = `${shortDate(best.x)}<br>${vals.join('<br>')}`;
      tip.style.left = (best.px / cd.W * r.width) + 'px';
      tip.style.top = '20px';
    };
    const leave = () => { line.setAttribute('visibility', 'hidden'); tip?.remove(); tip = null; };
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerdown', move);
    svg.addEventListener('pointerleave', leave);
  });
}

function proteinBars(start) {
  const end = todayISO();
  const n = Math.min(daysBetween(start < '2000' ? end : start, end) + 1, 60);
  const days = [];
  for (let i = n - 1; i >= 0; i--) days.push(addDays(end, -i));
  const vals = days.map(d => {
    const day = S.days[d];
    if (!day || !dayHasFood(day)) return {d, v: null};
    const pg = proteinGoal(d);
    return {d, v: pg ? dayTotal(day).p / pg.goal * 100 : null, p: dayTotal(day).p};
  });
  if (!vals.some(v => v.v != null)) return '<div class="empty">Registre refeições e peso para ver a meta de proteína por dia.</div>';
  const W = 380, H = 150, L = 36, T = 10, B = 20, R = 6;
  const maxV = Math.max(120, ...vals.map(v => v.v || 0));
  const bw = (W - L - R) / n;
  const sy = v => T + (1 - v / maxV) * (H - T - B);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Proteína em % da meta por dia"><g class="grid axis">`;
  for (const v of [0, 50, 100]) s += `<line x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}"/><text x="${L - 5}" y="${sy(v) + 4}" text-anchor="end">${v}%</text>`;
  s += '</g>';
  vals.forEach((v, i) => {
    if (v.v == null) return;
    const x = L + i * bw + 1, h = Math.max(2, sy(0) - sy(v.v)), w = Math.max(2, bw - 2);
    s += `<rect x="${x}" y="${sy(0) - h}" width="${w}" height="${h}" rx="${Math.min(4, w / 2)}" fill="${v.v >= 100 ? 'var(--good)' : 'var(--prot)'}"><title>${shortDate(v.d)}: ${r0(v.v)}% (${fmt1(v.p)} g)</title></rect>`;
  });
  s += `<g class="ref"><line x1="${L}" x2="${W - R}" y1="${sy(100)}" y2="${sy(100)}"/></g>`;
  s += `<g class="axis"><text x="${L}" y="${H - 5}">${shortDate(days[0])}</text><text x="${W - R}" y="${H - 5}" text-anchor="end">${shortDate(days[n - 1])}</text></g></svg>`;
  return `<div class="chart">${s}</div><div class="legend" style="margin-top:6px"><span><i style="background:var(--good)"></i>meta batida</span><span><i style="background:var(--prot)"></i>abaixo da meta</span></div>`;
}

function trainingCalendar(weeks = 8) {
  const t = todayISO();
  const dow = (parseISO(t).getDay() + 6) % 7; // segunda = 0
  const monday = addDays(t, -dow);
  let html = '<div class="cal"><span></span>' + ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map(x => `<span class="h">${x}</span>`).join('');
  for (let w = weeks - 1; w >= 0; w--) {
    const ws = addDays(monday, -7 * w);
    html += `<span class="wk">${shortDate(ws)}</span>`;
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i);
      const day = S.days[d];
      const cmin = (day?.cardio || []).reduce((s, c) => s + c.min, 0);
      const tip = `${shortDate(d)}${day?.gym ? ' · musculação' + (day.gymT ? ' (' + day.gymT + ')' : '') : ''}${cmin ? ` · aeróbico ${cmin} min` : ''}`;
      html += `<button class="c ${d > t ? 'off' : ''} ${day?.gym ? 'gym' : ''} ${d === t ? 'today' : ''}" title="${esc(tip)}" data-action="goto-day" data-d="${d}">${parseISO(d).getDate()}${cmin ? '<i class="cd"></i>' : ''}</button>`;
    }
  }
  return html + '</div><div class="legend" style="margin-top:8px"><span><i style="background:var(--prot);height:10px;width:10px;border-radius:3px"></i>musculação</span><span><i style="background:var(--carb);height:6px;width:6px;border-radius:50%"></i>aeróbico</span></div>';
}

function renderProgress() {
  const start = rangeStart();
  const wSeries = seriesOf('w', start);
  const fN = seriesOf('bfN', start), fS = seriesOf('bfS', start);
  // resumo de treino: últimos 7 e 28 dias
  const t = todayISO();
  const span = n => { let gym = 0, cmin = 0; for (let i = 0; i < n; i++) { const d = S.days[addDays(t, -i)]; if (d?.gym) gym++; cmin += (d?.cardio || []).reduce((s, c) => s + c.min, 0); } return {gym, cmin}; };
  const s7 = span(7), s28 = span(28);
  let avgP = null; { const ds = []; for (let i = 0; i < 7; i++) { const d = S.days[addDays(t, -i)]; if (d && dayHasFood(d)) ds.push(dayTotal(d)); } if (ds.length) avgP = {p: ds.reduce((s, x) => s + x.p, 0) / ds.length, k: ds.reduce((s, x) => s + x.k, 0) / ds.length, n: ds.length}; }

  const rangeBtns = [[30, '30 dias'], [90, '90 dias'], [365, '1 ano'], [0, 'Tudo']].map(([v, l]) => `<button class="${cur.range === v ? 'on' : ''}" data-action="range" data-v="${v}">${l}</button>`).join('');
  const showD = cur.filter !== 'treino', showT = cur.filter !== 'dieta';
  let html = `<div class="range">${rangeBtns}</div>
  <section class="card"><h2>Últimos 7 dias</h2><div class="stats">
    ${showT ? `<div class="stat"><b>${s7.gym}</b><span>treinos de musculação</span></div>
    <div class="stat"><b>${s7.cmin}</b><span>min de aeróbico</span></div>` : ''}
    ${showD ? `<div class="stat"><b>${avgP ? fmt0(avgP.p) + ' g' : '—'}</b><span>proteína média/dia${avgP ? ` (${avgP.n} d)` : ''}</span></div>
    ${!showT ? `<div class="stat"><b>${avgP ? fmt0(avgP.k) : '—'}</b><span>kcal média/dia</span></div>` : ''}` : ''}
  </div>${showT ? `<div class="small muted" style="margin-top:8px">Últimos 28 dias: ${s28.gym} treinos · ${s28.cmin} min de aeróbico</div>` : ''}</section>`;
  if (showD) html += `
  <section class="card"><h2>Peso <span class="sub">kg</span></h2>${lineChart('w', [{name: 'Peso', color: 'var(--series-1)', pts: wSeries}], {unit: '', label: 'Peso ao longo do tempo', empty: 'Registre o peso na aba Dia.'})}</section>
  <section class="card"><h2>Gordura corporal <span class="sub">%</span></h2>${lineChart('bf', [{name: 'Nutricionista', color: 'var(--series-1)', pts: fN}, {name: 'Eu mesmo', color: 'var(--series-2)', pts: fS}], {unit: '%', label: 'Percentual de gordura', empty: 'Registre o % de gordura na aba Dia.', minPad: 0.3})}</section>
  <section class="card"><h2>Proteína vs. meta <span class="sub">por dia</span></h2>${proteinBars(cur.range ? start : addDays(t, -59))}</section>
`;
  if (showT) html += `<section class="card"><h2>Treinos <span class="sub">últimas 8 semanas</span></h2>${trainingCalendar()}</section>`;
  html += `
  <section class="card"><h2>Histórico <span class="sub">toque para abrir o dia</span></h2>${historyTable(start)}</section>`;
  view.innerHTML = html;
  bindCharts();
}

function historyTable(start) {
  const ds = Object.keys(S.days).filter(d => d >= start && d <= todayISO()).sort().reverse().filter(d => {
    const x = S.days[d]; return dayHasFood(x) || x.w || x.bfN || x.bfS || x.gym != null || (x.cardio || []).length;
  }).slice(0, 120);
  if (!ds.length) return '<div class="empty">Nada registrado ainda.</div>';
  const sd = cur.filter !== 'treino', st = cur.filter !== 'dieta';
  const rows = ds.filter(d => cur.filter === 'all' || (sd ? hasDiet(S.days[d]) : hasTraining(S.days[d])));
  if (!rows.length) return '<div class="empty">Nada registrado nesse filtro.</div>';
  return `<div class="hist-wrap"><table class="hist"><thead><tr><th>Dia</th>${sd ? '<th>kcal</th><th>Prot.</th><th>% meta</th><th>Peso</th>' : ''}${st ? '<th>Musc.</th><th>Aerób.</th>' : ''}</tr></thead><tbody>${rows.map(d => {
    const x = S.days[d], tot = dayTotal(x), pg = proteinGoal(d), has = dayHasFood(x);
    const cmin = (x.cardio || []).reduce((s, c) => s + c.min, 0);
    return `<tr class="click" data-action="goto-day" data-d="${d}"><td>${WEEKDAYS[parseISO(d).getDay()]} ${shortDate(d)}</td>${sd ? `<td>${has ? fmt0(tot.k) : '—'}</td><td>${has ? fmt0(tot.p) : '—'}</td><td>${has && pg ? r0(tot.p / pg.goal * 100) + '%' : '—'}</td><td>${x.w ? fmt1(x.w) : ''}</td>` : ''}${st ? `<td>${x.gym ? (x.gymT ? esc(x.gymT) : '✓') : x.gym === false ? '–' : ''}</td><td>${cmin ? cmin + "'" : ''}</td>` : ''}</tr>`;
  }).join('')}</tbody></table></div>`;
}

/* ---------- aba Alimentos ---------- */
let foodFilter = '';
function renderFoods() {
  view.innerHTML = `<section class="card"><h2>Alimentos <span class="sub">valores por 100 g</span></h2>
    <div class="row"><input class="input" id="foods-q" placeholder="Buscar…" value="${esc(foodFilter)}"><button class="btn primary" data-action="new-food">+ Novo</button></div>
    <ul class="search-list" id="foods-list" style="max-height:none"></ul>
    <div class="small muted" style="margin-top:10px">A base vem da Tabela TACO (com alguns itens da USDA). Toque num alimento para corrigir os valores ou cadastre os seus, como produtos de marca.</div></section>`;
  const draw = () => {
    const t = norm(foodFilter.trim());
    const list = allFoods().filter(f => !t || t.split(/\s+/).every(w => norm(f.n).includes(w)));
    $('#foods-list').innerHTML = list.map(f => `<li data-action="edit-food" data-id="${esc(f.id)}"><span class="nm">${esc(f.n)}${f.base ? '' : '<span class="tag">' + (BASE[f.id] ? 'editado' : 'meu') + '</span>'}</span><span class="mac">${fmt0(f.k)} kcal · P ${fmt1(f.p)} · C ${fmt1(f.c)} · G ${fmt1(f.g)}</span></li>`).join('');
  };
  $('#foods-q').addEventListener('input', e => { foodFilter = e.target.value; draw(); });
  draw();
}

/* ---------- aba Ajustes ---------- */
function renderSettings() {
  const st = S.settings;
  view.innerHTML = `<section class="card"><h2>Meta de proteína</h2>
    <div class="row"><div class="field"><label for="s-ppk">Gramas por kg de peso</label><input class="input" id="s-ppk" inputmode="decimal" value="${st.ppk}"></div></div>
    <div class="small muted" style="margin-top:6px">A meta do dia usa o peso mais recente registrado até aquela data.</div></section>
  <section class="card"><h2>Plano do nutricionista</h2>
    <div class="small muted" style="margin-bottom:10px">Recarrega as refeições e os itens do plano que veio no app. Substitui o que estiver na aba Plano.</div>
    <button class="btn" data-action="reload-plan">Recarregar plano</button></section>
  <section class="card"><h2>Refeições</h2>
    ${st.meals.map((m, i) => `<div class="row" style="margin-bottom:6px"><input class="input" data-meal-name="${i}" value="${esc(m.name)}"><button class="x-btn" data-action="del-meal" data-i="${i}" aria-label="Remover refeição">×</button></div>`).join('')}
    <button class="linkish" data-action="add-meal">+ Refeição</button></section>
  <section class="card"><h2>Divisão de treino</h2>
    <div class="small muted" style="margin-bottom:8px">Aparece como “Previsto” no dia. Deixe vazio nos dias de descanso.</div>
    <div class="grid2">${[1, 2, 3, 4, 5, 6, 0].map(d => `<div class="field"><label>${WEEKDAYS[d]}</label><input class="input" data-split="${d}" value="${esc(st.split[d] || '')}" placeholder="descanso"></div>`).join('')}</div>
    <div class="grid2" style="margin-top:10px"><div class="field"><label for="s-start">Vale a partir de</label><input class="input" type="date" id="s-start" value="${st.splitStart || ''}"></div></div>
    <div class="field" style="margin-top:10px"><label for="s-del">Início das semanas de deload (datas separadas por vírgula)</label><textarea class="input" id="s-del" rows="2">${esc((st.deloads || []).map(shortDateFull).join(', '))}</textarea></div>
  </section>
  <section class="card"><h2>Backup</h2>
    <div class="small muted" style="margin-bottom:10px">Os dados ficam salvos neste aparelho. Exporte de vez em quando para não perder nada, e use o mesmo arquivo para passar para outro aparelho.</div>
    <div class="row wrap"><button class="btn primary" data-action="export">Exportar dados</button>
    <label class="btn">Importar arquivo<input type="file" id="import-file" accept="application/json,.json" hidden></label></div>
    <div class="small muted" style="margin-top:10px">${Object.keys(S.days).length} dias registrados · ${Object.keys(S.foods).length} alimentos próprios</div>
  </section>`;
}
const shortDateFull = s => { const d = parseISO(s); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; };
function parseBrDate(s) {
  const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (m) { let y = m[3] ? +m[3] : new Date().getFullYear(); if (y < 100) y += 2000; return iso(new Date(y, +m[2] - 1, +m[1])); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s.trim())) return s.trim();
  return null;
}

function exportData() {
  const blob = new Blob([JSON.stringify(S, null, 1)], {type: 'application/json'});
  const name = `diario-dieta-${todayISO()}.json`;
  const file = new File([blob], name, {type: 'application/json'});
  if (navigator.canShare && navigator.canShare({files: [file]})) {
    navigator.share({files: [file], title: 'Backup do diário'}).catch(() => {});
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function importData(text) {
  let inc;
  try { inc = JSON.parse(text); } catch { toast('Arquivo inválido'); return; }
  if (!inc || !inc.days) { toast('Esse arquivo não parece um backup do diário'); return; }
  let n = 0;
  for (const [d, day] of Object.entries(inc.days)) {
    if (!S.days[d] || (day.u || 0) > (S.days[d].u || 0)) { S.days[d] = day; n++; }
  }
  for (const [id, f] of Object.entries(inc.foods || {})) {
    if (!S.foods[id] || (f.u_ || 0) > (S.foods[id].u_ || 0)) S.foods[id] = f;
  }
  if (inc.plan && (inc.plan.u || 0) > (S.plan.u || 0)) S.plan = inc.plan;
  if (inc.settings && (inc.settings.u || 0) > (S.settings.u || 0)) S.settings = Object.assign(defaultState().settings, inc.settings);
  save();
  toast(`Importado: ${n} dias atualizados`);
  render();
}

/* ---------- toast ---------- */
let toastTimer;
function toast(msg, undo) {
  const t = $('#toast');
  t.innerHTML = esc(msg) + (undo ? '<button id="undo-btn">Desfazer</button>' : '');
  t.classList.add('show');
  if (undo) $('#undo-btn').onclick = () => { undo(); t.classList.remove('show'); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), undo ? 5000 : 2200);
}

/* ---------- eventos ---------- */
document.addEventListener('click', ev => {
  const fBtn = ev.target.closest('#filter button');
  if (fBtn) { cur.filter = fBtn.dataset.filter; localStorage.setItem('diario-filtro', cur.filter); render(); return; }
  const tabBtn = ev.target.closest('.tabs button');
  if (tabBtn) { cur.tab = tabBtn.dataset.tab; window.scrollTo(0, 0); render(); return; }
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  const date = cur.date;
  switch (a) {
    case 'prev-day': setDate(addDays(date, -1)); break;
    case 'next-day': setDate(addDays(date, 1)); break;
    case 'today': setDate(todayISO()); break;
    case 'open-cal': cur.calMonth = cur.date.slice(0, 7); openCalendar(); break;
    case 'cal-nav': { const [y, m] = cur.calMonth.split('-').map(Number); const d = new Date(y, m - 1 + +el.dataset.n, 1); cur.calMonth = iso(d).slice(0, 7); drawCalendar(); break; }
    case 'cal-pick': closeSheet(); cur.tab = 'dia'; setDate(el.dataset.d); break;
    case 'goto-day': cur.tab = 'dia'; window.scrollTo(0, 0); setDate(el.dataset.d); break;

    case 'add-food': {
      const mealId = el.dataset.meal;
      const mname = S.settings.meals.find(m => m.id === mealId)?.name || '';
      pickFood(`Adicionar em ${mname}`, (fid, q) => {
        editDay(date, d => { (d.meals[mealId] ||= []).push(makeEntry(fid, q)); });
        closeSheet(); render();
        toast(`${food(fid).n} adicionado`);
      });
      sheetCtx.confirmLabel = 'Adicionar';
      break;
    }
    case 'pick-food': quantityStep(el.dataset.id); break;
    case 'set-qty': $('#qty').value = r1(+el.dataset.q); $('#qty').dispatchEvent(new Event('input')); break;
    case 'back-to-search': { const c = sheetCtx; pickFood('Buscar alimento', c.onPick, {ref: c.ref}); sheetCtx.confirmLabel = c.confirmLabel; break; }
    case 'confirm-qty': {
      const q = num($('#qty').value);
      if (!q || q <= 0) { toast('Informe a quantidade em gramas'); return; }
      sheetCtx.onPick(sheetCtx.foodId, q);
      break;
    }
    case 'new-food-inline': {
      const c = sheetCtx;
      newFoodForm({n: $('#food-q')?.value || ''}, id => { sheetCtx = c; quantityStep(id); });
      break;
    }
    case 'new-food': sheetCtx = {}; newFoodForm({}, null); break;
    case 'edit-food': { const f = food(el.dataset.id); sheetCtx = {}; newFoodForm({...f}, null); break; }
    case 'save-food': saveFoodFromForm(); break;
    case 'delete-food': {
      const id = el.dataset.id;
      if (BASE[id]) delete S.foods[id]; else S.foods[id] = {id, del: true, u_: now()};
      save(); closeSheet(); render(); toast(BASE[id] ? 'Valores originais restaurados' : 'Alimento excluído');
      break;
    }
    case 'close-sheet': closeSheet(); break;

    case 'edit-entry': editEntrySheet(el.dataset.meal, el.dataset.id); break;
    case 'save-entry': {
      const q = num($('#qty').value);
      if (!q || q <= 0) { toast('Informe a quantidade'); return; }
      const {mealId, entryId} = sheetCtx;
      editDay(date, d => { const e = d.meals[mealId].find(x => x.id === entryId); if (e) e.q = q; });
      closeSheet(); render();
      break;
    }
    case 'del-entry': {
      const {mealId, entryId} = sheetCtx;
      const day = getDay(date);
      const idx = day.meals[mealId].findIndex(x => x.id === entryId);
      const removed = day.meals[mealId][idx];
      editDay(date, d => d.meals[mealId].splice(idx, 1));
      closeSheet(); render();
      toast(`${removed.n} removido`, () => { editDay(date, d => (d.meals[mealId] ||= []).splice(idx, 0, removed)); render(); });
      break;
    }
    case 'swap-to': {
      const {mealId, entryId} = sheetCtx;
      const oi = +el.dataset.oi;
      editDay(date, d => {
        const arr = d.meals[mealId];
        const i = arr.findIndex(x => x.id === entryId);
        const pi = findPlanItem(mealId, arr[i].pl);
        const o = pi.opts[oi];
        if (!food(o.f)) return;
        arr[i] = makeEntry(o.f, o.q, {pl: pi.id, oi});
      });
      closeSheet(); render();
      toast('Substituição aplicada');
      break;
    }
    case 'eat-all': {
      const mealId = el.dataset.meal;
      const items = (S.plan.meals[mealId] || []).filter(it => it.opts[0] && food(it.opts[0].f));
      editDay(date, d => {
        const arr = (d.meals[mealId] ||= []);
        for (const it of items) if (!arr.some(e => e.pl === it.id)) arr.push(makeEntry(it.opts[0].f, it.opts[0].q, {pl: it.id, oi: 0}));
      });
      render();
      toast('Refeição marcada. Toque num alimento para trocar ou ajustar.');
      break;
    }
    case 'eat-item': {
      const it = findPlanItem(el.dataset.meal, el.dataset.item);
      editDay(date, d => (d.meals[el.dataset.meal] ||= []).push(makeEntry(it.opts[0].f, it.opts[0].q, {pl: it.id, oi: 0})));
      render();
      break;
    }
    case 'uneat': {
      const mealId = el.dataset.meal;
      editDay(date, d => { d.meals[mealId] = (d.meals[mealId] || []).filter(x => x.id !== el.dataset.id); });
      render();
      break;
    }
    case 'pending-sheet': pendingSheet(el.dataset.meal, el.dataset.item); break;
    case 'eat-opt': {
      const {mealId, itemId} = sheetCtx;
      const it = findPlanItem(mealId, itemId), o = it.opts[+el.dataset.oi];
      editDay(date, d => (d.meals[mealId] ||= []).push(makeEntry(o.f, o.q, {pl: it.id, oi: +el.dataset.oi})));
      closeSheet(); render();
      break;
    }
    case 'eat-other': {
      const {mealId, itemId} = sheetCtx;
      const it = findPlanItem(mealId, itemId), f0 = food(it.opts[0].f);
      pickFood('O que você comeu no lugar?', (fid, q) => {
        editDay(date, d => (d.meals[mealId] ||= []).push(makeEntry(fid, q, {pl: it.id, oi: -1})));
        closeSheet(); render();
      }, {ref: {m: macrosOf(f0, it.opts[0].q), label: `${f0.n} ${fmt0(it.opts[0].q)} g`}});
      sheetCtx.confirmLabel = 'Adicionar';
      break;
    }
    case 'reload-plan': applyNutriPlan(true); render(); toast('Plano do nutricionista recarregado'); break;

    case 'gym': {
      const v = el.dataset.v === '1';
      editDay(date, d => {
        if (d.gym === v) { delete d.gym; delete d.gymT; return; }
        d.gym = v;
        if (v && !d.gymT) { const pt = plannedTraining(date); if (pt?.label) d.gymT = GYM_TYPES.includes(pt.label) ? pt.label : 'Outro'; }
        if (!v) delete d.gymT;
      });
      render();
      break;
    }
    case 'add-cardio': {
      const t = $('#c-type').value.trim(), m = num($('#c-min').value);
      if (!t) { toast('Diga qual exercício'); $('#c-type').focus(); return; }
      if (!m || m <= 0) { toast('Informe os minutos'); $('#c-min').focus(); return; }
      editDay(date, d => (d.cardio ||= []).push({id: uid(), t, min: r0(m)}));
      render();
      break;
    }
    case 'del-cardio': editDay(date, d => { d.cardio = d.cardio.filter(c => c.id !== el.dataset.id); }); render(); break;

    case 'plan-add-item': {
      const mealId = el.dataset.meal;
      pickFood('Item do plano (opção prescrita)', (fid, q) => {
        (S.plan.meals[mealId] ||= []).push({id: uid(), opts: [{f: fid, q}]});
        S.plan.u = now(); save(); closeSheet(); render();
      });
      sheetCtx.confirmLabel = 'Adicionar ao plano';
      break;
    }
    case 'plan-add-sub': {
      const it = findPlanItem(el.dataset.meal, el.dataset.item);
      const f0 = food(it.opts[0].f);
      pickFood('Substituição', (fid, q) => {
        it.opts.push({f: fid, q});
        S.plan.u = now(); save(); closeSheet(); render();
      }, {ref: f0 ? {m: macrosOf(f0, it.opts[0].q), label: `${f0.n} ${fmt0(it.opts[0].q)} g`} : null});
      sheetCtx.confirmLabel = 'Adicionar substituição';
      break;
    }
    case 'plan-del-opt': {
      const arr = S.plan.meals[el.dataset.meal];
      const it = arr.find(i => i.id === el.dataset.item);
      it.opts.splice(+el.dataset.oi, 1);
      if (!it.opts.length) arr.splice(arr.indexOf(it), 1);
      S.plan.u = now(); save(); render();
      break;
    }

    case 'range': cur.range = +el.dataset.v; render(); break;
    case 'export': exportData(); break;
    case 'add-meal': S.settings.meals.push({id: 'm' + uid(), name: 'Nova refeição'}); S.settings.u = now(); save(); render(); break;
    case 'del-meal': {
      const i = +el.dataset.i;
      const removed = S.settings.meals.splice(i, 1)[0];
      S.settings.u = now(); save(); render();
      toast(`${removed.name} removida`, () => { S.settings.meals.splice(i, 0, removed); save(); render(); });
      break;
    }
  }
});

$('#sheet-backdrop').addEventListener('click', closeSheet);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet();
  if (e.key === 'Enter' && e.target.id === 'qty') $('[data-action="confirm-qty"], [data-action="save-entry"]')?.click();
  if (e.key === 'Enter' && (e.target.id === 'c-min' || e.target.id === 'c-type')) $('[data-action="add-cardio"]')?.click();
});

// campos que salvam ao sair (peso, gordura, tipo de treino, ajustes)
document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.dataset.field) {
    const f = t.dataset.field;
    if (f === 'gymT') { editDay(cur.date, d => { d.gymT = t.value; }); return; }
    const v = num(t.value);
    editDay(cur.date, d => { if (v == null) delete d[f]; else d[f] = v; });
    if (f === 'w') render();
    toast(v == null ? 'Removido' : 'Salvo');
    return;
  }
  if (t.id === 'import-file' && t.files[0]) { t.files[0].text().then(importData); return; }
  if (t.id === 's-ppk') { const v = num(t.value); if (v) { S.settings.ppk = v; S.settings.u = now(); save(); toast('Meta atualizada'); } return; }
  if (t.dataset.mealName != null) { S.settings.meals[+t.dataset.mealName].name = t.value.trim() || 'Refeição'; S.settings.u = now(); save(); return; }
  if (t.dataset.split != null) { S.settings.split[t.dataset.split] = t.value.trim(); S.settings.u = now(); save(); return; }
  if (t.id === 's-start') { S.settings.splitStart = t.value; S.settings.u = now(); save(); return; }
  if (t.id === 's-del') {
    const ds = t.value.split(/[,;\n]+/).map(parseBrDate).filter(Boolean).sort();
    S.settings.deloads = ds; S.settings.u = now(); save(); toast(`${ds.length} semanas de deload salvas`); return;
  }
});

// volta para hoje quando o app reabre num outro dia
let lastToday = todayISO();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && todayISO() !== lastToday) {
    if (cur.date === lastToday) cur.date = todayISO();
    lastToday = todayISO();
    render();
  }
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

render();
})();
