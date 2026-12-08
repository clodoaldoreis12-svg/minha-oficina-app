/* Romão's Car – Controle da oficina
   Um único arquivo de lógica. Dois "backends" com a mesma interface:
   - Firebase (nuvem, login por e-mail/senha, regras de acesso no servidor)
   - Demonstração (localStorage, para testar sem configurar nada) */

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brl = n => (+n || 0).toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
const num = (n, d = 1) => (+n || 0).toLocaleString('pt-BR', {maximumFractionDigits:d, minimumFractionDigits:0});
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [a, b, c] = String(s).split('-').map(Number); return new Date(a, b - 1, c); };
const today = () => ymd(new Date());
const dbr = s => s ? parse(s).toLocaleDateString('pt-BR', {day:'2-digit', month:'2-digit', year:'2-digit'}) : '—';
const ddm = s => s ? parse(s).toLocaleDateString('pt-BR', {day:'2-digit', month:'2-digit'}) : '—';
const diffDias = (a, b) => Math.max(0, Math.round((parse(b) - parse(a)) / 864e5));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

const TIPOS_PADRAO = ['Troca de óleo e filtros','Freios','Suspensão','Motor','Elétrica','Injeção eletrônica','Embreagem','Câmbio','Arrefecimento','Alinhamento e balanceamento','Ar-condicionado','Revisão geral','Diagnóstico / scanner','Escapamento','Direção','Outro'];
const CHK_PADRAO = ['Estepe','Macaco','Chave de roda','Triângulo','Documento','Rádio / multimídia','Tapetes','Calotas'];
const ST = [['orcamento','Orçamento','w'],['aprovado','Aprovado',''],['andamento','Em serviço',''],['peca','Aguardando peça','w'],['pronto','Pronto','ok'],['entregue','Entregue','g'],['cancelado','Cancelado','g']];
const stNome = k => (ST.find(x => x[0] === k) || ST[0])[1];
const stCls = k => (ST.find(x => x[0] === k) || ST[0])[2];
const aberta = o => o.st !== 'entregue' && o.st !== 'cancelado';

/* ============================ helpers de UI ============================ */
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 2800); }
const flash = (el, t, bad) => { el.textContent = t; el.style.color = bad ? 'var(--red)' : ''; clearTimeout(el._t); el._t = setTimeout(() => el.textContent = '', 3500); };
function confirmar(texto, ok = 'Confirmar') {
  return new Promise(res => {
    const d = $('#dlg'); $('#dlg-t').textContent = texto; $('#dlg-ok').textContent = ok;
    const fim = v => { d.close(); res(v); };
    $('#dlg-ok').onclick = () => fim(true); $('#dlg-no').onclick = () => fim(false);
    try { d.showModal(); } catch (e) { res(true); }
  });
}
const ERROS = {
  'auth/invalid-credential':'E-mail ou senha incorretos.','auth/wrong-password':'E-mail ou senha incorretos.','auth/user-not-found':'E-mail ou senha incorretos.',
  'auth/invalid-email':'E-mail inválido.','auth/email-already-in-use':'Já existe um usuário com esse e-mail.','auth/weak-password':'A senha precisa ter pelo menos 6 caracteres.',
  'auth/too-many-requests':'Muitas tentativas. Espere alguns minutos.','auth/network-request-failed':'Sem internet. Verifique a conexão.',
  'permission-denied':'Sem permissão para isso.','auth/requires-recent-login':'Entre de novo e repita a operação.'
};
const msgErro = e => ERROS[e?.code] || e?.message || 'Algo deu errado.';

/* ============================ BACKEND: DEMO ============================ */
function DemoBackend() {
  const K = 'romaoscar-local-v1', KS = 'romaoscar-local-sess';
  let S, authCb = () => {}, dataCb = null, me = null;
  const salvar = () => { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) {} };
  const hash = async t => { try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('romao:' + t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch (e) { return 'p:' + t; } };
  const emitir = () => {
    if (!dataCb || !me) return;
    const adm = me.perfil === 'admin';
    const os = {}; for (const [k, v] of Object.entries(S.os)) if (adm || v.resp === me.uid) os[k] = v;
    const us = {}; for (const [k, v] of Object.entries(S.usuarios)) if (adm || k === me.uid) { const {hash: _h, ...r} = v; us[k] = r; }
    dataCb({os, despesas: adm ? {...S.despesas} : {}, usuarios: us, config: {...S.config}});
  };
  function vazio() {
    S = {usuarios: {}, os: {}, despesas: {}, config: {nome: "Romão's Car", tipos: TIPOS_PADRAO, chk: CHK_PADRAO, termo: ''}, cont: 0};
    salvar();
  }
  const perfilDe = id => { const u = S.usuarios[id]; if (!u) return null; const {hash: _h, ...r} = u; return {uid: id, ...r}; };
  return {
    modo: 'demo',
    async init() { try { localStorage.removeItem('romaoscar-demo-v1'); localStorage.removeItem('romaoscar-demo-sess'); S = JSON.parse(localStorage.getItem(K) || 'null'); } catch (e) { S = null; } if (!S) vazio(); },
    semUsuarios() { return !Object.keys(S.usuarios).length; },
    onAuth(cb) { authCb = cb; let s = null; try { s = localStorage.getItem(KS); } catch (e) {} me = s && S.usuarios[s]?.ativo ? perfilDe(s) : null; cb(me); },
    async login(email, senha) {
      const h = await hash(senha); const e = email.trim().toLowerCase();
      const id = Object.keys(S.usuarios).find(k => S.usuarios[k].email.toLowerCase() === e);
      if (!id || S.usuarios[id].hash !== h) throw {code: 'auth/invalid-credential'};
      if (!S.usuarios[id].ativo) throw {message: 'Seu acesso está bloqueado. Fale com o administrador.'};
      try { localStorage.setItem(KS, id); } catch (er) {} me = perfilDe(id); authCb(me);
    },
    async logout() { try { localStorage.removeItem(KS); } catch (e) {} me = null; dataCb = null; authCb(null); },
    async resetSenha() { throw {message: 'Sem a nuvem ligada não há envio de e-mail. Peça ao administrador para cadastrar uma nova senha para você.'}; },
    async criarAdmin(nome, email, senha) {
      if (Object.keys(S.usuarios).length) throw {message: 'Já existe um administrador. Peça a ele para cadastrar você.'};
      if ((senha || '').length < 6) throw {code: 'auth/weak-password'};
      const e = email.trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(e)) throw {code: 'auth/invalid-email'};
      const id = 'u_' + uid(); S.usuarios[id] = {nome, email: e, perfil: 'admin', pct: 0, ativo: true, hash: await hash(senha)}; salvar();
      try { localStorage.setItem(KS, id); } catch (er) {} me = perfilDe(id); authCb(me);
    },
    async trocarSenha(atual, nova) { if (S.usuarios[me.uid].hash !== await hash(atual)) throw {message: 'Senha atual incorreta.'}; S.usuarios[me.uid].hash = await hash(nova); salvar(); },
    subscribe(u, cb) { dataCb = cb; emitir(); return () => { dataCb = null; }; },
    async nextNum() { S.cont = (S.cont || 0) + 1; salvar(); return S.cont; },
    async saveOS(id, o) { S.os[id] = o; salvar(); emitir(); },
    async delOS(id) { delete S.os[id]; salvar(); emitir(); },
    async saveDesp(id, d) { S.despesas[id] = d; salvar(); emitir(); },
    async delDesp(id) { delete S.despesas[id]; salvar(); emitir(); },
    async saveConfig(c) { S.config = {...S.config, ...c}; salvar(); emitir(); },
    async saveUser(id, d) { S.usuarios[id] = {...S.usuarios[id], ...d}; salvar(); emitir(); },
    async createUser(d) {
      const e = d.email.trim().toLowerCase();
      if (Object.values(S.usuarios).some(u => u.email.toLowerCase() === e)) throw {code: 'auth/email-already-in-use'};
      if ((d.senha || '').length < 6) throw {code: 'auth/weak-password'};
      const {senha, ...r} = d; S.usuarios['u_' + uid()] = {...r, email: e, hash: await hash(senha)}; salvar(); emitir();
    },
    async resetUserSenha() { throw {message: 'Sem a nuvem ligada não há envio de e-mail.'}; },
    async importAll(data) { S.os = data.os || {}; S.despesas = data.despesas || {}; if (data.config) S.config = data.config; S.cont = Math.max(0, ...Object.values(S.os).map(o => +o.num || 0)); salvar(); emitir(); },
    async apagarDemo() { try { localStorage.removeItem(K); localStorage.removeItem(KS); } catch (e) {} }
  };
}

/* ============================ BACKEND: FIREBASE ============================ */
async function FirebaseBackend(cfg) {
  const V = '10.12.2', base = `https://www.gstatic.com/firebasejs/${V}/`;
  const [FA, A, F] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
  const app = FA.initializeApp(cfg);
  const auth = A.getAuth(app);
  let db;
  try { db = F.initializeFirestore(app, {localCache: F.persistentLocalCache({tabManager: F.persistentMultipleTabManager()})}); }
  catch (e) { db = F.getFirestore(app); }
  let authCb = () => {}, segurar = false;
  const doc = (...p) => F.doc(db, ...p);
  async function perfil(u) {
    const s = await F.getDoc(doc('usuarios', u.uid));
    if (!s.exists()) return {erro: 'Seu usuário não tem perfil cadastrado. Peça ao administrador para cadastrá-lo.'};
    const d = s.data();
    if (d.ativo === false) { await A.signOut(auth); return {erro: 'Seu acesso está bloqueado. Fale com o administrador.'}; }
    return {uid: u.uid, email: u.email, ...d};
  }
  const col2obj = snap => { const o = {}; snap.docs.forEach(d => o[d.id] = d.data()); return o; };
  return {
    modo: 'firebase',
    async init() {},
    onAuth(cb) {
      authCb = cb;
      A.onAuthStateChanged(auth, async u => { if (segurar) return; if (!u) return cb(null); try { cb(await perfil(u)); } catch (e) { cb({erro: msgErro(e)}); } });
    },
    async login(email, senha) { await A.signInWithEmailAndPassword(auth, email.trim(), senha); },
    async logout() { await A.signOut(auth); },
    async resetSenha(email) { await A.sendPasswordResetEmail(auth, email.trim()); },
    async criarAdmin(nome, email, senha) {
      segurar = true;
      try {
        const cred = await A.createUserWithEmailAndPassword(auth, email.trim(), senha);
        const b = F.writeBatch(db);
        b.set(doc('usuarios', cred.user.uid), {nome, email: email.trim().toLowerCase(), perfil: 'admin', pct: 0, ativo: true});
        b.set(doc('config', 'geral'), {nome: "Romão's Car", tipos: TIPOS_PADRAO, chk: CHK_PADRAO, termo: ''});
        try { await b.commit(); }
        catch (e) { await cred.user.delete().catch(() => {}); throw {message: 'Já existe um administrador. Peça a ele para cadastrar você.'}; }
        segurar = false; authCb(await perfil(cred.user));
      } finally { segurar = false; }
    },
    async trocarSenha(atual, nova) {
      const u = auth.currentUser;
      await A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, atual));
      await A.updatePassword(u, nova);
    },
    subscribe(me, cb) {
      const un = [], adm = me.perfil === 'admin';
      const err = e => cb({erro: msgErro(e)});
      const qOS = adm ? F.collection(db, 'os') : F.query(F.collection(db, 'os'), F.where('resp', '==', me.uid));
      un.push(F.onSnapshot(qOS, {includeMetadataChanges: true}, s => cb({os: col2obj(s), offline: s.metadata.fromCache}), err));
      un.push(F.onSnapshot(doc('config', 'geral'), s => cb({config: s.exists() ? s.data() : {}}), err));
      if (adm) {
        un.push(F.onSnapshot(F.collection(db, 'despesas'), s => cb({despesas: col2obj(s)}), err));
        un.push(F.onSnapshot(F.collection(db, 'usuarios'), s => cb({usuarios: col2obj(s)}), err));
      } else {
        un.push(F.onSnapshot(doc('usuarios', me.uid), s => cb({usuarios: s.exists() ? {[me.uid]: s.data()} : {}}), err));
      }
      return () => un.forEach(f => f());
    },
    async nextNum() {
      try {
        return await F.runTransaction(db, async t => {
          const r = doc('contador', 'os'); const s = await t.get(r);
          const n = (s.exists() ? s.data().n : 0) + 1; t.set(r, {n}); return n;
        });
      } catch (e) { return +String(Date.now()).slice(-6); }
    },
    async saveOS(id, o) { await F.setDoc(doc('os', id), o); },
    async delOS(id) { await F.deleteDoc(doc('os', id)); },
    async saveDesp(id, d) { await F.setDoc(doc('despesas', id), d); },
    async delDesp(id) { await F.deleteDoc(doc('despesas', id)); },
    async saveConfig(c) { await F.setDoc(doc('config', 'geral'), c, {merge: true}); },
    async saveUser(id, d) { await F.setDoc(doc('usuarios', id), d, {merge: true}); },
    async createUser(d) {
      const sec = FA.initializeApp(cfg, 'sec' + Date.now());
      try {
        const sa = A.getAuth(sec);
        const cred = await A.createUserWithEmailAndPassword(sa, d.email.trim(), d.senha);
        const {senha, ...r} = d;
        await F.setDoc(doc('usuarios', cred.user.uid), {...r, email: d.email.trim().toLowerCase()});
        await A.signOut(sa);
      } finally { await FA.deleteApp(sec).catch(() => {}); }
    },
    async resetUserSenha(email) { await A.sendPasswordResetEmail(auth, email); },
    async importAll(data) {
      const ops = [];
      for (const [k, v] of Object.entries(data.os || {})) ops.push(['os', k, v]);
      for (const [k, v] of Object.entries(data.despesas || {})) ops.push(['despesas', k, v]);
      if (data.config) ops.push(['config', 'geral', data.config]);
      for (let i = 0; i < ops.length; i += 400) {
        const b = F.writeBatch(db); ops.slice(i, i + 400).forEach(([c, k, v]) => b.set(doc(c, k), v)); await b.commit();
      }
      const mx = Math.max(0, ...Object.values(data.os || {}).map(o => +o.num || 0));
      await F.setDoc(doc('contador', 'os'), {n: mx}, {merge: true});
    }
  };
}

/* ============================ ESTADO ============================ */
let B, ME = null, ADM = false, unsub = null;
const D = {os: {}, despesas: {}, usuarios: {}, config: {}};
const cfg = () => ({nome: "Romão's Car", tipos: TIPOS_PADRAO, chk: CHK_PADRAO, termo: '', ...D.config});
const tipos = () => (cfg().tipos?.length ? cfg().tipos : TIPOS_PADRAO);
const nomeU = id => D.usuarios[id]?.nome || (id === ME?.uid ? ME.nome : '(sem nome)');
const mo = o => (o.serv || []).reduce((t, s) => t + (+s.valor || 0), 0);
const pc = o => (o.pecas || []).reduce((t, p) => t + (+p.valor || 0) * (+p.qtd || 1), 0);
const total = o => mo(o) + pc(o) - (+o.desc || 0);
const comissao = o => mo(o) * (+o.pct || 0) / 100;
const diasOS = o => diffDias(o.ent, o.sai || today());

/* ============================ PERÍODOS ============================ */
const MES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const P = {painel: {per: 'dia', ref: new Date()}, rel: {per: 'mes', ref: new Date()}};
function range(k) {
  const p = P[k], d = new Date(p.ref.getFullYear(), p.ref.getMonth(), p.ref.getDate());
  if (p.per === 'dia') return [d, d, d.toLocaleDateString('pt-BR', {weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric'})];
  if (p.per === 'sem') { const w = (d.getDay() + 6) % 7; const a = addDays(d, -w), b = addDays(a, 6); const f = x => pad(x.getDate()) + '/' + pad(x.getMonth() + 1); return [a, b, f(a) + ' a ' + f(b)]; }
  if (p.per === 'mes') return [new Date(d.getFullYear(), d.getMonth(), 1), new Date(d.getFullYear(), d.getMonth() + 1, 0), MES[d.getMonth()] + ' de ' + d.getFullYear()];
  if (p.per === 'ano') return [new Date(d.getFullYear(), 0, 1), new Date(d.getFullYear(), 11, 31), String(d.getFullYear())];
  const a = p.de ? parse(p.de) : addDays(new Date(), -29), b = p.ate ? parse(p.ate) : new Date();
  return a <= b ? [a, b, dbr(ymd(a)) + ' a ' + dbr(ymd(b))] : [b, a, dbr(ymd(b)) + ' a ' + dbr(ymd(a))];
}
function mover(k, n) {
  const p = P[k];
  if (p.per === 'dia') p.ref = addDays(p.ref, n);
  else if (p.per === 'sem') p.ref = addDays(p.ref, 7 * n);
  else if (p.per === 'mes') p.ref = new Date(p.ref.getFullYear(), p.ref.getMonth() + n, 1);
  else if (p.per === 'ano') p.ref = new Date(p.ref.getFullYear() + n, 0, 1);
  renderAll();
}
$$('.prev').forEach(b => b.onclick = () => mover(b.dataset.k, -1));
$$('.next').forEach(b => b.onclick = () => mover(b.dataset.k, 1));
$$('.per').forEach(seg => seg.onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const k = seg.dataset.k;
  P[k].per = b.dataset.p; P[k].ref = new Date();
  seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  if (k === 'rel') {
    const c = P.rel.per === 'per'; $('#r-custom').classList.toggle('on', c); $('#r-nav').hidden = c;
    if (c && !$('#r-de').value) { $('#r-de').value = ymd(addDays(new Date(), -29)); $('#r-ate').value = today(); P.rel.de = $('#r-de').value; P.rel.ate = $('#r-ate').value; }
  }
  renderAll();
});
['#r-de', '#r-ate'].forEach(s => $(s).addEventListener('change', () => { P.rel.de = $('#r-de').value; P.rel.ate = $('#r-ate').value; renderAll(); }));

/* ============================ NAVEGAÇÃO ============================ */
let viewAtual = 'painel';
function go(v) {
  if (v === 'nova' && viewAtual !== 'nova' && !editId) resetOS();
  viewAtual = v;
  $$('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + v));
  $$('#tabs button').forEach(x => x.classList.toggle('on', x.dataset.v === v || (v === 'nova' && x.dataset.v === 'nova')));
  try { sessionStorage.setItem('romao-view', v); } catch (e) {}
  scrollTo(0, 0);
  if (v === 'rel') renderRel();
}
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.v === 'nova') { editId = null; resetOS(); } go(b.dataset.v); };

/* ============================ RENDER GERAL ============================ */
function renderAll() {
  $('#h-nome').textContent = cfg().nome || "Romão's Car";
  renderPainel(); renderLista(); renderDesp(); renderUsers(); renderMais();
  fillSelects();
  if (viewAtual === 'rel') renderRel();
}

/* ---------- Painel ---------- */
function entreguesEm(a, b) { const A = ymd(a), Bq = ymd(b); return Object.entries(D.os).filter(([, o]) => o.st === 'entregue' && o.sai >= A && o.sai <= Bq); }
function renderPainel() {
  const [a, b, label] = range('painel'); $('#p-label').textContent = label;
  const lst = entreguesEm(a, b);
  const fat = lst.reduce((t, [, o]) => t + total(o), 0);
  const eq = lst.reduce((t, [, o]) => t + comissao(o), 0);
  const A = ymd(a), Bq = ymd(b);
  const des = Object.values(D.despesas).filter(x => x.data >= A && x.data <= Bq).reduce((t, x) => t + (+x.valor || 0), 0);
  const patio = Object.entries(D.os).filter(([, o]) => aberta(o)).sort((x, y) => x[1].ent.localeCompare(y[1].ent));
  if (ADM) {
    const l = fat - eq - des;
    $('#p-hero-l').textContent = 'Lucro da oficina no período'; $('#p-hero').textContent = brl(l); $('#p-hero').classList.toggle('neg', l < 0);
    $('#p-kp').innerHTML = `<div><span>Faturamento</span><b>${brl(fat)}</b></div><div><span>Equipe</span><b>${brl(eq)}</b></div><div><span>Despesas</span><b>${brl(des)}</b></div>`;
  } else {
    $('#p-hero-l').textContent = 'Sua comissão no período'; $('#p-hero').textContent = brl(eq); $('#p-hero').classList.remove('neg');
    $('#p-kp').innerHTML = `<div><span>OS entregues</span><b>${lst.length}</b></div><div><span>Mão de obra</span><b>${brl(lst.reduce((t, [, o]) => t + mo(o), 0))}</b></div><div><span>Na oficina</span><b>${patio.length}</b></div>`;
  }
  $('#p-patio').innerHTML = patio.length ? patio.map(([id, o]) => {
    const d = diasOS(o), late = o.prev && o.prev < today();
    return `<button class="item row" data-os="${esc(id)}"><div class="days${late ? ' late' : ''}">${d}<small>${d === 1 ? 'dia' : 'dias'}</small></div><div style="flex:1"><div class="n"><span class="pl">${esc(o.placa || 'S/ PLACA')}</span> ${esc(o.modelo)}</div><div class="s">OS ${esc(o.num || '—')} · ${esc(o.cli || 'sem cliente')}${ADM ? ' · ' + esc(nomeU(o.resp)) : ''}</div><div class="s">Entrou ${ddm(o.ent)}${o.prev ? ' · previsão ' + ddm(o.prev) : ''}${late ? ' <span class="tag">atrasado</span>' : ''}</div></div><span class="tag ${stCls(o.st)}">${esc(stNome(o.st))}</span></button>`;
  }).join('') : '<div class="empty">Nenhum carro na oficina agora.</div>';

  const pm = {}; lst.forEach(([, o]) => { const k = o.resp || '-'; pm[k] = pm[k] || {n: 0, v: 0, mo: 0}; pm[k].n++; pm[k].v += comissao(o); pm[k].mo += mo(o); });
  const pl = Object.entries(pm).sort((x, y) => y[1].v - x[1].v), mx = Math.max(1, ...pl.map(([, x]) => x.v));
  $('#p-eq-t').textContent = ADM ? 'Quanto fica para cada um' : 'Sua produção';
  $('#p-equipe').innerHTML = pl.length ? pl.map(([k, x]) => `<div class="row"><div style="flex:1"><div class="n">${esc(nomeU(k))}</div><div class="s">${x.n} OS · mão de obra ${brl(x.mo)}</div><div class="bar"><i style="width:${(x.v / mx * 100).toFixed(1)}%"></i></div></div><div class="v">${brl(x.v)}</div></div>`).join('') +
    (ADM ? `<div class="row"><div><div class="n">Oficina</div><div class="s">mão de obra restante + peças − descontos, antes das despesas</div></div><div class="v">${brl(fat - eq)}</div></div>` : '')
    : '<div class="empty">Nenhuma OS entregue neste período.</div>';

  const tp = {}; lst.forEach(([, o]) => (o.serv || []).forEach(s => { const k = s.tipo || 'Outro'; tp[k] = tp[k] || {n: 0, v: 0}; tp[k].n++; tp[k].v += +s.valor || 0; }));
  const tl = Object.entries(tp).sort((x, y) => y[1].v - x[1].v), tm = Math.max(1, ...tl.map(([, x]) => x.v));
  $('#p-tipos').innerHTML = tl.length ? tl.map(([k, x]) => `<div class="row"><div style="flex:1"><div class="n">${esc(k)}</div><div class="s">${x.n}× · mão de obra</div><div class="bar"><i style="width:${(x.v / tm * 100).toFixed(1)}%"></i></div></div><div class="v">${brl(x.v)}</div></div>`).join('') : '<div class="empty">Nada por aqui ainda.</div>';

  const rec = Object.entries(D.os).filter(([, o]) => o.st === 'entregue' && o.pag === 'A receber').sort((x, y) => x[1].sai.localeCompare(y[1].sai));
  const recT = rec.reduce((t, [, o]) => t + total(o), 0);
  $('#p-receber').innerHTML = rec.length ? `<div class="row"><div class="n">${rec.length} OS em aberto</div><div class="v neg">${brl(recT)}</div></div>` + rec.slice(-8).reverse().map(([id, o]) => `<button class="item row" data-os="${esc(id)}"><div><div class="n">${esc(o.cli || o.placa)}</div><div class="s">OS ${esc(o.num)} · ${esc(o.placa)} · entregue ${ddm(o.sai)}</div></div><div class="v neg">${brl(total(o))}</div></button>`).join('') + (rec.length > 8 ? `<div class="empty">Mostrando as 8 mais recentes. Filtre por “A receber” nos Relatórios para ver todas.</div>` : '') : '<div class="empty">Nada a receber.</div>';
}
document.addEventListener('click', e => { const b = e.target.closest('[data-os]'); if (b) abrirOS(b.dataset.os); });

/* ---------- Lista de OS ---------- */
let filtroOS = 'abertas';
$('#os-f').onclick = e => { const b = e.target.closest('button'); if (!b) return; filtroOS = b.dataset.f; $$('#os-f button').forEach(x => x.classList.toggle('on', x === b)); renderLista(); };
$('#os-q').addEventListener('input', () => renderLista());
function renderLista() {
  const q = $('#os-q').value.trim().toLowerCase();
  let l = Object.entries(D.os);
  if (filtroOS === 'abertas') l = l.filter(([, o]) => aberta(o) && o.st !== 'pronto');
  else if (filtroOS === 'prontas') l = l.filter(([, o]) => o.st === 'pronto');
  else if (filtroOS === 'entregues') l = l.filter(([, o]) => o.st === 'entregue');
  if (q) l = l.filter(([, o]) => [o.placa, o.cli, o.modelo, String(o.num), o.tel].join(' ').toLowerCase().includes(q));
  l.sort((x, y) => (y[1].sai || y[1].ent).localeCompare(x[1].sai || x[1].ent) || (+y[1].num || 0) - (+x[1].num || 0));
  const max = 200, mais = l.length > max;
  $('#os-list').innerHTML = l.length ? l.slice(0, max).map(([id, o]) => {
    const d = diasOS(o);
    return `<button class="item" data-os="${esc(id)}"><div class="days">${d}<small>${o.sai ? 'dias' : 'dias até hoje'}</small></div><div><div class="n"><span class="pl">${esc(o.placa || 'S/ PLACA')}</span> ${esc(o.modelo)} <span class="tag ${stCls(o.st)}">${esc(stNome(o.st))}</span></div><div class="s">OS ${esc(o.num || '—')} · ${esc(o.cli || 'sem cliente')}${ADM ? ' · ' + esc(nomeU(o.resp)) : ''}</div><div class="s">Entrada ${dbr(o.ent)}${o.sai ? ' · saída ' + dbr(o.sai) : ''} · ${esc((o.serv || []).map(s => s.tipo).join(', ') || 'sem serviço')}</div></div><div class="v">${brl(total(o))}</div></button>`;
  }).join('') + (mais ? `<div class="empty">Mostrando ${max} de ${l.length}. Use a busca para achar as outras.</div>` : '') : '<div class="empty">Nenhuma OS aqui.</div>';
}

/* ---------- Formulário de OS ---------- */
let editId = null, stAtual = 'orcamento';
const fo = $('#fo');
function lnServ(s = {}) {
  const d = document.createElement('div'); d.className = 'ln sv';
  d.innerHTML = `<select class="tp" aria-label="Tipo de serviço">${tipos().map(t => `<option>${esc(t)}</option>`).join('')}</select><input class="ds" placeholder="Descrição (opcional)" aria-label="Descrição"><input class="vl" type="number" inputmode="decimal" step="0.01" min="0" placeholder="R$" aria-label="Valor da mão de obra"><button type="button" aria-label="Remover serviço">×</button>`;
  const sel = d.querySelector('.tp');
  if (s.tipo && !tipos().includes(s.tipo)) sel.insertAdjacentHTML('beforeend', `<option>${esc(s.tipo)}</option>`);
  if (s.tipo) sel.value = s.tipo;
  d.querySelector('.ds').value = s.desc || ''; d.querySelector('.vl').value = s.valor ?? '';
  $('#o-serv').appendChild(d); return d;
}
function lnPeca(p = {}) {
  const d = document.createElement('div'); d.className = 'ln pc';
  d.innerHTML = `<input class="pn" placeholder="Nome da peça" aria-label="Nome da peça"><input class="pq" type="number" inputmode="numeric" min="1" step="1" aria-label="Quantidade" placeholder="Qtd"><input class="pv" type="number" inputmode="decimal" step="0.01" min="0" placeholder="R$ un." aria-label="Valor unitário"><button type="button" aria-label="Remover peça">×</button>`;
  d.querySelector('.pn').value = p.nome || ''; d.querySelector('.pq').value = p.qtd ?? 1; d.querySelector('.pv').value = p.valor ?? '';
  $('#o-pecas').appendChild(d); return d;
}
const coletaServ = () => $$('#o-serv .sv').map(r => ({tipo: r.querySelector('.tp').value, desc: r.querySelector('.ds').value.trim(), valor: +r.querySelector('.vl').value || 0}));
const coletaPecas = () => $$('#o-pecas .pc').map(r => ({nome: r.querySelector('.pn').value.trim(), qtd: +r.querySelector('.pq').value || 1, valor: +r.querySelector('.pv').value || 0})).filter(x => x.nome || x.valor);
$('#o-serv-add').onclick = () => lnServ().querySelector('.vl').focus();
$('#o-pc-add').onclick = () => lnPeca().querySelector('.pn').focus();
['#o-serv', '#o-pecas'].forEach(s => { $(s).addEventListener('input', calcOS); $(s).addEventListener('change', calcOS); $(s).addEventListener('click', e => { const b = e.target.closest('button'); if (b) { b.parentElement.remove(); calcOS(); } }); });
['#o-pct', '#o-desc', '#o-ent', '#o-sai'].forEach(s => $(s).addEventListener('input', calcOS));
function calcOS() {
  const o = {serv: coletaServ(), pecas: coletaPecas(), desc: +$('#o-desc').value || 0, pct: +$('#o-pct').value || 0};
  $('#c-mo').textContent = brl(mo(o)); $('#c-pc').textContent = brl(pc(o)); $('#c-ds').textContent = '− ' + brl(o.desc);
  $('#c-tot').textContent = brl(total(o)); $('#c-mec').textContent = brl(comissao(o)); $('#c-of').textContent = brl(total(o) - comissao(o));
  const e = $('#o-ent').value; if (e) { const d = diffDias(e, $('#o-sai').value || today()); $('#c-dias').textContent = d + (d === 1 ? ' dia' : ' dias') + ($('#o-sai').value ? '' : ' (até hoje)'); } else $('#c-dias').textContent = '—';
}
function renderStFlow() { $('#o-st').innerHTML = ST.map(([k, n]) => `<button type="button" data-st="${k}" class="${k === stAtual ? 'on' : ''}">${n}</button>`).join(''); }
$('#o-st').onclick = e => {
  const b = e.target.closest('[data-st]'); if (!b) return; stAtual = b.dataset.st; renderStFlow();
  if (stAtual === 'entregue' && !$('#o-sai').value) $('#o-sai').value = today();
  if (stAtual !== 'entregue' && stAtual !== 'cancelado') $('#o-sai').value = '';
  calcOS();
};
function renderChk(sel = []) {
  const itens = [...new Set([...(cfg().chk?.length ? cfg().chk : CHK_PADRAO), ...sel])];
  $('#o-chk').innerHTML = itens.map(t => `<label><input type="checkbox" value="${esc(t)}"${sel.includes(t) ? ' checked' : ''}> ${esc(t)}</label>`).join('');
}
function fillSelects() {
  const us = Object.entries(D.usuarios).filter(([, u]) => u.ativo !== false).sort((x, y) => (x[1].nome || '').localeCompare(y[1].nome || ''));
  const cur = $('#o-resp').value;
  if (ADM) {
    $('#o-resp').innerHTML = '<option value="">Selecione…</option>' + us.map(([id, u]) => `<option value="${esc(id)}">${esc(u.nome)}${u.perfil === 'admin' ? ' (adm.)' : ''}</option>`).join('');
    if (cur && !D.usuarios[cur]) $('#o-resp').insertAdjacentHTML('beforeend', `<option value="${esc(cur)}">(removido)</option>`);
    $('#o-resp').value = cur; $('#o-resp').disabled = false;
  } else if (ME) {
    $('#o-resp').innerHTML = `<option value="${esc(ME.uid)}">${esc(ME.nome)}</option>`; $('#o-resp').disabled = true;
  }
  const rc = $('#r-cat').value;
  $('#r-cat').innerHTML = '<option value="">Todas</option>' + [...new Set([...tipos(), ...Object.values(D.os).flatMap(o => (o.serv || []).map(s => s.tipo))])].filter(Boolean).map(t => `<option>${esc(t)}</option>`).join('');
  $('#r-cat').value = rc;
  const rm = $('#r-mec').value;
  $('#r-mec').innerHTML = '<option value="">Todos</option>' + Object.entries(D.usuarios).map(([id, u]) => `<option value="${esc(id)}">${esc(u.nome)}</option>`).join('');
  $('#r-mec').value = rm;
}
$('#o-resp').addEventListener('change', () => { const u = D.usuarios[$('#o-resp').value]; if (u && u.pct != null && u.pct !== '') { $('#o-pct').value = u.pct; calcOS(); } });
$('#o-placa').addEventListener('input', () => {
  const p = $('#o-placa').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); $('#o-placa').value = p;
  const h = Object.entries(D.os).filter(([id, o]) => id !== editId && o.placa === p).sort((x, y) => y[1].ent.localeCompare(x[1].ent));
  if (p.length < 7 || !h.length) { $('#o-hist').innerHTML = ''; return; }
  const u = h[0][1];
  $('#o-hist').innerHTML = `<div class="hist"><b>Já veio ${h.length} ${h.length > 1 ? 'vezes' : 'vez'}.</b> Última: ${dbr(u.ent)} — ${esc((u.serv || []).map(s => s.tipo).join(', '))} (${brl(total(u))}), km ${esc(u.km || '—')}.<br><button type="button" class="btn ghost sm" id="o-hist-fill">Preencher veículo e cliente</button></div>`;
  $('#o-hist-fill').onclick = () => { $('#o-modelo').value = u.modelo || ''; $('#o-ano').value = u.ano || ''; $('#o-cor').value = u.cor || ''; $('#o-cli').value = u.cli || ''; $('#o-tel').value = u.tel || ''; };
});
function resetOS() {
  fo.reset(); editId = null; stAtual = 'orcamento'; renderStFlow();
  $('#o-num').value = 'automático'; $('#o-ent').value = today(); $('#o-serv').innerHTML = ''; $('#o-pecas').innerHTML = ''; $('#o-hist').innerHTML = '';
  lnServ(); renderChk(); fillSelects();
  if (!ADM && ME) { $('#o-resp').value = ME.uid; $('#o-pct').value = D.usuarios[ME.uid]?.pct ?? ME.pct ?? ''; }
  $('#f-title').textContent = 'Nova ordem de serviço';
  $('#o-del').hidden = $('#o-print').hidden = $('#o-wa').hidden = true; $('#o-baixa').hidden = false;
  calcOS();
}
function abrirOS(id) {
  const o = D.os[id]; if (!o) return;
  resetOS(); editId = id; stAtual = o.st || 'orcamento'; renderStFlow();
  $('#o-num').value = o.num || ''; $('#o-ent').value = o.ent || ''; $('#o-prev').value = o.prev || ''; $('#o-sai').value = o.sai || '';
  $('#o-placa').value = o.placa || ''; $('#o-modelo').value = o.modelo || ''; $('#o-ano').value = o.ano || ''; $('#o-cor').value = o.cor || ''; $('#o-km').value = o.km || '';
  $('#o-cli').value = o.cli || ''; $('#o-tel').value = o.tel || ''; $('#o-relato').value = o.relato || ''; $('#o-comb').value = o.comb || ''; $('#o-avar').value = o.avar || ''; $('#o-diag').value = o.diag || '';
  renderChk(o.chk || []);
  $('#o-serv').innerHTML = ''; (o.serv?.length ? o.serv : [{}]).forEach(lnServ);
  $('#o-pecas').innerHTML = ''; (o.pecas || []).forEach(lnPeca);
  fillSelects(); if (ADM) { if (o.resp && !D.usuarios[o.resp]) $('#o-resp').insertAdjacentHTML('beforeend', `<option value="${esc(o.resp)}">(removido)</option>`); $('#o-resp').value = o.resp || ''; }
  $('#o-pct').value = o.pct ?? ''; $('#o-desc').value = o.desc || ''; $('#o-pag').value = o.pag || 'Pix'; $('#o-obs').value = o.obs || '';
  $('#f-title').textContent = `OS nº ${o.num || ''} · ${o.placa || ''}`;
  $('#o-del').hidden = !ADM; $('#o-print').hidden = false; $('#o-baixa').hidden = o.st === 'entregue';
  const wa = waLink(o); $('#o-wa').hidden = !wa; if (wa) $('#o-wa').href = wa;
  calcOS(); go('nova');
}
function coletaOS() {
  const old = editId ? D.os[editId] : null;
  return {
    num: old?.num || null, ent: $('#o-ent').value, prev: $('#o-prev').value, sai: (stAtual === 'entregue' || stAtual === 'cancelado') ? ($('#o-sai').value || today()) : '', st: stAtual,
    placa: $('#o-placa').value.trim().toUpperCase(), modelo: $('#o-modelo').value.trim(), ano: $('#o-ano').value.trim(), cor: $('#o-cor').value.trim(), km: $('#o-km').value.trim(),
    cli: $('#o-cli').value.trim(), tel: $('#o-tel').value.trim(), relato: $('#o-relato').value.trim(), comb: $('#o-comb').value,
    chk: $$('#o-chk input:checked').map(x => x.value), avar: $('#o-avar').value.trim(), diag: $('#o-diag').value.trim(),
    serv: coletaServ().filter(s => s.valor || s.desc || $$('#o-serv .sv').length === 1), pecas: coletaPecas(),
    resp: ADM ? $('#o-resp').value : ME.uid, pct: +$('#o-pct').value || 0, desc: +$('#o-desc').value || 0, pag: $('#o-pag').value, obs: $('#o-obs').value.trim(),
    criadoPor: old?.criadoPor || ME.uid, ts: old?.ts || new Date().toISOString(), upd: new Date().toISOString()
  };
}
let salvando = false;
async function salvarOS(baixa) {
  if (salvando) return;
  if (baixa) { stAtual = 'entregue'; if (!$('#o-sai').value) $('#o-sai').value = today(); renderStFlow(); }
  const o = coletaOS();
  if (!o.placa) return flash($('#o-msg'), 'Informe a placa.', true);
  if (!o.ent) return flash($('#o-msg'), 'Informe a data de entrada.', true);
  if (!o.resp) return flash($('#o-msg'), 'Escolha o mecânico responsável.', true);
  if (o.sai && o.sai < o.ent) return flash($('#o-msg'), 'A saída não pode ser antes da entrada.', true);
  salvando = true;
  try {
    const id = editId || uid();
    if (!o.num) o.num = await B.nextNum();
    await B.saveOS(id, o);
    const era = !!editId;
    toast(baixa ? `OS ${o.num} baixada — ${diffDias(o.ent, o.sai)} dia(s) na oficina ✓` : (era ? 'OS atualizada ✓' : `OS ${o.num} aberta ✓`));
    editId = null; resetOS(); go(baixa || era ? 'os' : 'painel');
  } catch (e) { flash($('#o-msg'), msgErro(e), true); }
  finally { salvando = false; }
}
fo.onsubmit = e => { e.preventDefault(); salvarOS(false); };
$('#o-baixa').onclick = async () => { if (await confirmar('Dar baixa nesta OS? Ela fica como entregue com a data de saída de hoje (ou a que você informou).', 'Dar baixa')) salvarOS(true); };
$('#o-cancel').onclick = () => { editId = null; resetOS(); go('os'); };
$('#o-del').onclick = async () => { if (!editId || !await confirmar('Excluir esta OS de vez? Não dá para desfazer.', 'Excluir')) return; try { await B.delOS(editId); toast('OS excluída'); editId = null; resetOS(); go('os'); } catch (e) { flash($('#o-msg'), msgErro(e), true); } };
function waLink(o) {
  let t = String(o.tel || '').replace(/\D/g, ''); if (t.length < 10) return '';
  if (!t.startsWith('55') || t.length <= 11) t = '55' + t;
  const linhas = [`Olá${o.cli ? ' ' + o.cli.split(' ')[0] : ''}! Aqui é da ${cfg().nome}.`, `OS nº ${o.num} — ${o.modelo || ''} ${o.placa}`.trim(), `Situação: ${stNome(o.st)}`];
  (o.serv || []).forEach(s => linhas.push(`• ${s.tipo}${s.desc ? ' – ' + s.desc : ''}: ${brl(s.valor)}`));
  if ((o.pecas || []).length) linhas.push(`• Peças: ${brl(pc(o))}`);
  if (+o.desc) linhas.push(`• Desconto: −${brl(o.desc)}`);
  linhas.push(`Total: ${brl(total(o))}`);
  if (o.st === 'pronto') linhas.push('Seu carro está pronto para retirada!');
  return 'https://wa.me/' + t + '?text=' + encodeURIComponent(linhas.join('\n'));
}
$('#o-print').onclick = () => {
  const o = editId ? {...D.os[editId], ...coletaOS()} : coletaOS(), c = cfg();
  $('#print').innerHTML = `<div class="ph"><img src="logo.jpg" alt=""><div><h1>${esc(c.nome)}</h1><div>${esc([c.end, c.tel, c.doc].filter(Boolean).join(' · '))}</div></div><div style="margin-left:auto;text-align:right"><h1>OS nº ${esc(o.num || '')}</h1><div>${esc(stNome(o.st))}</div></div></div>
  <div class="g"><div><b>Cliente:</b> ${esc(o.cli)}</div><div><b>Telefone:</b> ${esc(o.tel)}</div><div><b>Veículo:</b> ${esc(o.modelo)} ${esc(o.ano)} ${esc(o.cor)}</div><div><b>Placa:</b> ${esc(o.placa)} · <b>Km:</b> ${esc(o.km)}</div>
  <div><b>Entrada:</b> ${dbr(o.ent)}</div><div><b>Saída:</b> ${dbr(o.sai)} ${o.sai ? '(' + diffDias(o.ent, o.sai) + ' dias)' : ''}</div><div><b>Combustível:</b> ${esc(o.comb || '—')}</div><div><b>Mecânico:</b> ${esc(nomeU(o.resp))}</div></div>
  ${o.relato ? `<p><b>Relato do cliente:</b> ${esc(o.relato)}</p>` : ''}${o.diag ? `<p><b>Diagnóstico:</b> ${esc(o.diag)}</p>` : ''}
  <p><b>Itens na entrada:</b> ${esc((o.chk || []).join(', ') || '—')}${o.avar ? ` · <b>Avarias:</b> ${esc(o.avar)}` : ''}</p>
  <table><tr><th>Serviço</th><th>Descrição</th><th class="r">Valor</th></tr>${(o.serv || []).map(s => `<tr><td>${esc(s.tipo)}</td><td>${esc(s.desc)}</td><td class="r">${brl(s.valor)}</td></tr>`).join('')}</table><br>
  ${(o.pecas || []).length ? `<table><tr><th>Peça</th><th class="r">Qtd</th><th class="r">Unit.</th><th class="r">Total</th></tr>${o.pecas.map(p => `<tr><td>${esc(p.nome)}</td><td class="r">${esc(p.qtd)}</td><td class="r">${brl(p.valor)}</td><td class="r">${brl(p.valor * p.qtd)}</td></tr>`).join('')}</table><br>` : ''}
  <table><tr><td>Mão de obra</td><td class="r">${brl(mo(o))}</td></tr><tr><td>Peças</td><td class="r">${brl(pc(o))}</td></tr>${+o.desc ? `<tr><td>Desconto</td><td class="r">− ${brl(o.desc)}</td></tr>` : ''}<tr><th>TOTAL</th><th class="r">${brl(total(o))}</th></tr><tr><td>Pagamento</td><td class="r">${esc(o.pag)}</td></tr></table>
  ${o.obs ? `<p><b>Observações:</b> ${esc(o.obs)}</p>` : ''}${c.termo ? `<p style="font-size:11px">${esc(c.termo)}</p>` : ''}
  <div class="sig"><div>Assinatura do cliente</div><div>${esc(c.nome)}</div></div>`;
  try { if (window.AndroidApp) window.AndroidApp.imprimir(); else window.print(); } catch (e) { toast('A impressão não está disponível nesta janela.'); }
};

/* ============================ RELATÓRIOS ============================ */
['#r-cat', '#r-mec', '#r-pag'].forEach(s => $(s).addEventListener('change', renderRel));
const charts = {};
function corVar(v) { const e = document.createElement('i'); e.style.color = `var(${v})`; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c; }
function chartCor() { return {mut: corVar('--mut') || '#888', line: corVar('--line') || '#ddd', card: corVar('--card') || '#fff'}; }
function desenhar(id, conf) {
  if (charts[id]) { charts[id].destroy(); delete charts[id]; }
  const cv = document.getElementById(id);
  if (!cv) return;
  if (!window.Chart) { cv.parentElement.innerHTML = '<div class="empty">Gráfico indisponível sem internet.</div>'; return; }
  charts[id] = new Chart(cv, conf);
}
function dadosRel() {
  const [a, b, label] = range('rel'); const A = ymd(a), Bq = ymd(b);
  const cat = $('#r-cat').value, mec = ADM ? $('#r-mec').value : ME.uid, pag = $('#r-pag').value;
  const lin = [];
  for (const [id, o] of Object.entries(D.os)) {
    if (o.st !== 'entregue' || !o.sai || o.sai < A || o.sai > Bq) continue;
    if (mec && o.resp !== mec) continue; if (pag && o.pag !== pag) continue;
    const sv = (o.serv || []).filter(s => !cat || s.tipo === cat);
    if (cat && !sv.length) continue;
    const moT = mo(o), moC = sv.reduce((t, s) => t + (+s.valor || 0), 0);
    const share = cat ? (moT > 0 ? moC / moT : 0) : 1;
    const pcs = pc(o) * share, ds = (+o.desc || 0) * share;
    lin.push({id, o, sv, mo: moC, pc: pcs, ds, fat: moC + pcs - ds, com: moC * (+o.pct || 0) / 100, dias: diffDias(o.ent, o.sai)});
  }
  return {a, b, label, cat, lin};
}
function renderRel() {
  if (!ME) return;
  const {a, b, label, lin} = dadosRel();
  $('#r-label').textContent = label;
  const fim = b > new Date() ? new Date() : b;
  const nDias = Math.max(1, diffDias(ymd(a), ymd(fim)) + 1);
  const nOS = lin.length, nServ = lin.reduce((t, x) => t + x.sv.length, 0);
  const fat = lin.reduce((t, x) => t + x.fat, 0), com = lin.reduce((t, x) => t + x.com, 0);
  const moT = lin.reduce((t, x) => t + x.mo, 0), pcT = lin.reduce((t, x) => t + x.pc, 0);
  const dMed = nOS ? lin.reduce((t, x) => t + x.dias, 0) / nOS : 0, dMax = nOS ? Math.max(...lin.map(x => x.dias)) : 0;
  const porS = n => nDias >= 7 ? n / nDias * 7 : null, porM = n => nDias >= 28 ? n / nDias * 30.4375 : null;
  const k = (l, v, dark) => `<div class="kpi${dark ? ' dark' : ''}"><span>${l}</span><b>${v}</b></div>`;
  const ou = (v, f) => v == null ? '—' : f(v);
  $('#r-kpis').innerHTML = [
    k(ADM ? 'Faturamento' : 'Faturamento das suas OS', brl(fat), true),
    !ADM ? k('Sua comissão', brl(com), true) : k('Comissões da equipe', brl(com)),
    k('OS entregues', nOS), k('Serviços realizados', nServ),
    k('Ticket médio por OS', brl(nOS ? fat / nOS : 0)), k('Média por serviço', brl(nServ ? (moT + pcT) / nServ : 0)),
    k('Serviços por dia', num(nServ / nDias)), k('Serviços por semana', ou(porS(nServ), num)), k('Serviços por mês', ou(porM(nServ), num)),
    k('Faturamento por dia', brl(fat / nDias)), k('Faturamento por semana', ou(porS(fat), brl)), k('Faturamento por mês', ou(porM(fat), brl)),
    k('Média de dias na oficina', num(dMed) + (dMed === 1 ? ' dia' : ' dias')), k('Maior permanência', dMax + (dMax === 1 ? ' dia' : ' dias')),
    k('Mão de obra', brl(moT)), k('Peças', brl(pcT)),
    k('Carros na oficina agora', Object.values(D.os).filter(o => aberta(o) && (ADM ? (!$('#r-mec').value || o.resp === $('#r-mec').value) : true)).length)
  ].join('');
  $('#r-kpis').insertAdjacentHTML('beforeend', `<p class="hint" style="grid-column:1/-1">Médias calculadas sobre ${nDias} dia${nDias > 1 ? 's' : ''} corridos${b > new Date() ? ' (até hoje)' : ''}. “—” quando o período é menor que uma semana ou um mês.</p>`);

  const cc = chartCor();
  if (window.Chart) { Chart.defaults.animation = {duration: 250}; Chart.defaults.color = cc.mut; Chart.defaults.font.family = 'Saira, system-ui, sans-serif'; Chart.defaults.borderColor = cc.line; }
  const moeda = v => 'R$ ' + (+v).toLocaleString('pt-BR', {maximumFractionDigits: 0});

  // tempo
  const gran = nDias <= 31 ? 'dia' : nDias <= 180 ? 'sem' : 'mes';
  const keyOf = s => { const d = parse(s); if (gran === 'dia') return s; if (gran === 'mes') return s.slice(0, 7); const w = (d.getDay() + 6) % 7; return ymd(addDays(d, -w)); };
  const bk = new Map();
  for (let d = new Date(a); d <= fim; d = addDays(d, 1)) { const kk = keyOf(ymd(d)); if (!bk.has(kk)) bk.set(kk, {f: 0, n: 0}); }
  lin.forEach(x => { const kk = keyOf(x.o.sai); const r = bk.get(kk) || {f: 0, n: 0}; r.f += x.fat; r.n += x.sv.length; bk.set(kk, r); });
  const lbl = [...bk.keys()].map(s => gran === 'mes' ? MES[+s.slice(5, 7) - 1].slice(0, 3) + '/' + s.slice(2, 4) : (gran === 'sem' ? 'sem ' : '') + ddm(s));
  desenhar('ch-tempo', {data: {labels: lbl, datasets: [
    {type: 'bar', label: 'Faturamento', data: [...bk.values()].map(r => r.f), backgroundColor: '#d7141e', borderRadius: 4, yAxisID: 'y'},
    {type: 'line', label: 'Serviços', data: [...bk.values()].map(r => r.n), borderColor: '#9a9ba3', backgroundColor: '#9a9ba3', tension: .3, pointRadius: 2, yAxisID: 'y1'}]},
    options: {maintainAspectRatio: false, interaction: {mode: 'index', intersect: false}, plugins: {legend: {position: 'bottom'}, tooltip: {callbacks: {label: c => c.dataset.yAxisID === 'y' ? 'Faturamento: ' + brl(c.raw) : 'Serviços: ' + c.raw}}},
      scales: {y: {ticks: {callback: moeda}, grid: {color: cc.line}}, y1: {position: 'right', grid: {display: false}, ticks: {precision: 0}}, x: {grid: {display: false}, ticks: {maxRotation: 0, autoSkip: true}}}}});

  // tipo
  const tp = {};
  lin.forEach(x => {
    const moO = x.mo || 1;
    x.sv.forEach(s => { const kk = s.tipo || 'Outro'; const r = tp[kk] = tp[kk] || {n: 0, f: 0, mo: 0, d: 0, os: new Set()};
      const parte = x.mo > 0 ? (+s.valor || 0) / moO : 1 / x.sv.length;
      r.n++; r.mo += +s.valor || 0; r.f += x.fat * parte; if (!r.os.has(x.id)) { r.os.add(x.id); r.d += x.dias; } });
  });
  const tl = Object.entries(tp).sort((x, y) => y[1].f - x[1].f);
  desenhar('ch-tipo', {type: 'bar', data: {labels: tl.map(([kk]) => kk), datasets: [{label: 'Faturamento', data: tl.map(([, r]) => r.f), backgroundColor: '#d7141e', borderRadius: 4}, {label: 'Quantidade', data: tl.map(([, r]) => r.n), backgroundColor: '#9a9ba3', borderRadius: 4, xAxisID: 'x1'}]},
    options: {indexAxis: 'y', maintainAspectRatio: false, plugins: {legend: {position: 'bottom'}, tooltip: {callbacks: {label: c => c.dataset.label === 'Faturamento' ? 'Faturamento: ' + brl(c.raw) : 'Quantidade: ' + c.raw}}},
      scales: {x: {ticks: {callback: moeda}, grid: {color: cc.line}}, x1: {position: 'top', grid: {display: false}, ticks: {precision: 0}}, y: {grid: {display: false}, ticks: {callback(v) { const s = this.getLabelForValue(v); return s.length > 18 ? s.slice(0, 17) + '…' : s; }}}}}});

  // dias
  const faixas = [['Mesmo dia', 0, 0], ['1 dia', 1, 1], ['2–3', 2, 3], ['4–7', 4, 7], ['8–15', 8, 15], ['16+', 16, 1e9]];
  desenhar('ch-dias', {type: 'bar', data: {labels: faixas.map(f => f[0]), datasets: [{label: 'OS', data: faixas.map(f => lin.filter(x => x.dias >= f[1] && x.dias <= f[2]).length), backgroundColor: ['#9a9ba3', '#9a9ba3', '#c9555b', '#d7141e', '#a10d15', '#6b070c'], borderRadius: 4}]},
    options: {maintainAspectRatio: false, plugins: {legend: {display: false}}, scales: {y: {ticks: {precision: 0}, grid: {color: cc.line}}, x: {grid: {display: false}}}}});
  const dt = tl.map(([kk, r]) => [kk, r.d / r.os.size]).sort((x, y) => y[1] - x[1]);
  const dmx = Math.max(1, ...dt.map(x => x[1]));
  $('#r-dias-tipo').innerHTML = dt.length ? '<h3>Média de dias por tipo</h3>' + dt.map(([kk, v]) => `<div class="row"><div style="flex:1"><div class="n">${esc(kk)}</div><div class="bar"><i style="width:${(v / dmx * 100).toFixed(1)}%"></i></div></div><div class="v">${num(v)} d</div></div>`).join('') : '';

  // pagamento
  const pg = {}; lin.forEach(x => { pg[x.o.pag] = (pg[x.o.pag] || 0) + x.fat; });
  const pl = Object.entries(pg).sort((x, y) => y[1] - x[1]);
  desenhar('ch-pag', {type: 'doughnut', data: {labels: pl.map(x => x[0]), datasets: [{data: pl.map(x => x[1]), backgroundColor: ['#d7141e', '#0c0c0e', '#9a9ba3', '#6b070c', '#e8858a', '#4a4a52'], borderColor: cc.card, borderWidth: 2}]},
    options: {maintainAspectRatio: false, cutout: '58%', plugins: {legend: {position: 'right'}, tooltip: {callbacks: {label: c => `${c.label}: ${brl(c.raw)} (${fat ? Math.round(c.raw / fat * 100) : 0}%)`}}}}});

  // tabelas
  $('#r-tab-tipo').innerHTML = `<tr><th>Tipo</th><th class="r">Qtd</th><th class="r">Faturamento</th><th class="r">Média/serviço</th><th class="r">% do total</th><th class="r">Dias médios</th></tr>` +
    (tl.length ? tl.map(([kk, r]) => `<tr><td>${esc(kk)}</td><td class="r">${r.n}</td><td class="r">${brl(r.f)}</td><td class="r">${brl(r.f / r.n)}</td><td class="r">${fat ? num(r.f / fat * 100) : 0}%</td><td class="r">${num(r.d / r.os.size)}</td></tr>`).join('') : '<tr><td colspan="6" class="empty">Sem OS entregues no período.</td></tr>');
  const pm = {}; lin.forEach(x => { const r = pm[x.o.resp] = pm[x.o.resp] || {os: 0, s: 0, mo: 0, c: 0, f: 0}; r.os++; r.s += x.sv.length; r.mo += x.mo; r.c += x.com; r.f += x.fat; });
  $('#r-tab-mec').innerHTML = `<tr><th>Mecânico</th><th class="r">OS</th><th class="r">Serviços</th><th class="r">Mão de obra</th><th class="r">Comissão</th><th class="r">Faturamento</th></tr>` +
    (Object.keys(pm).length ? Object.entries(pm).sort((x, y) => y[1].f - x[1].f).map(([id, r]) => `<tr><td>${esc(nomeU(id))}</td><td class="r">${r.os}</td><td class="r">${r.s}</td><td class="r">${brl(r.mo)}</td><td class="r">${brl(r.c)}</td><td class="r">${brl(r.f)}</td></tr>`).join('') : '<tr><td colspan="6" class="empty">—</td></tr>');
  const ord = [...lin].sort((x, y) => y.o.sai.localeCompare(x.o.sai));
  relLinhas = ord;
  $('#r-tab-os').innerHTML = `<tr><th>Nº</th><th>Placa</th><th>Cliente</th><th>Entrada</th><th>Saída</th><th class="r">Dias</th><th>Serviços</th>${ADM ? '<th>Mecânico</th>' : ''}<th class="r">Valor</th></tr>` +
    (ord.length ? ord.slice(0, 300).map(x => `<tr data-os="${esc(x.id)}" style="cursor:pointer"><td>${esc(x.o.num)}</td><td>${esc(x.o.placa)}</td><td>${esc(x.o.cli)}</td><td>${dbr(x.o.ent)}</td><td>${dbr(x.o.sai)}</td><td class="r">${x.dias}</td><td>${esc(x.sv.map(s => s.tipo).join(', '))}</td>${ADM ? `<td>${esc(nomeU(x.o.resp))}</td>` : ''}<td class="r">${brl(x.fat)}</td></tr>`).join('') : `<tr><td colspan="9" class="empty">Sem OS entregues no período.</td></tr>`);
}
let relLinhas = [];
$('#r-csv').onclick = async () => {
  const t = [['Nº', 'Placa', 'Cliente', 'Modelo', 'Entrada', 'Saída', 'Dias', 'Serviços', 'Mecânico', 'Mão de obra', 'Peças', 'Desconto', 'Valor', 'Pagamento'].join('\t'),
    ...relLinhas.map(x => [x.o.num, x.o.placa, x.o.cli, x.o.modelo, dbr(x.o.ent), dbr(x.o.sai), x.dias, x.sv.map(s => s.tipo).join(', '), nomeU(x.o.resp), x.mo.toFixed(2).replace('.', ','), x.pc.toFixed(2).replace('.', ','), x.ds.toFixed(2).replace('.', ','), x.fat.toFixed(2).replace('.', ','), x.o.pag].map(v => String(v ?? '').replace(/\t|\n/g, ' ')).join('\t'))].join('\n');
  try { await navigator.clipboard.writeText(t); flash($('#r-msg'), 'Copiado! Cole no Excel ou Planilhas.'); } catch (e) { flash($('#r-msg'), 'Não foi possível copiar aqui.', true); }
};

/* ============================ DESPESAS ============================ */
let editD = null, dRef = new Date();
const fd = $('#fd');
function resetD() { fd.reset(); editD = null; $('#d-data').value = today(); $('#d-title').textContent = 'Lançar despesa'; $('#d-cancel').hidden = $('#d-del').hidden = true; }
function renderDesp() {
  if (!ADM) return;
  const a = new Date(dRef.getFullYear(), dRef.getMonth(), 1), b = new Date(dRef.getFullYear(), dRef.getMonth() + 1, 0); const A = ymd(a), Bq = ymd(b);
  $('#d-label').textContent = MES[a.getMonth()] + ' de ' + a.getFullYear();
  const l = Object.entries(D.despesas).filter(([, x]) => x.data >= A && x.data <= Bq).sort((x, y) => y[1].data.localeCompare(x[1].data));
  const t = l.reduce((s, [, x]) => s + (+x.valor || 0), 0);
  $('#d-list').innerHTML = l.length ? l.map(([id, x]) => `<button class="item row" data-d="${esc(id)}"><div><div class="n">${esc(x.cat)}</div><div class="s">${ddm(x.data)}${x.desc ? ' · ' + esc(x.desc) : ''}</div></div><div class="v neg">− ${brl(x.valor)}</div></button>`).join('') + `<div class="row"><div class="n">Total do mês</div><div class="v neg">− ${brl(t)}</div></div>` : '<div class="empty">Nenhuma despesa neste mês.</div>';
}
$('#d-prev').onclick = () => { dRef = new Date(dRef.getFullYear(), dRef.getMonth() - 1, 1); renderDesp(); };
$('#d-next').onclick = () => { dRef = new Date(dRef.getFullYear(), dRef.getMonth() + 1, 1); renderDesp(); };
fd.onsubmit = async e => {
  e.preventDefault(); const id = editD || uid(), old = D.despesas[id];
  try { await B.saveDesp(id, {data: $('#d-data').value, valor: +$('#d-val').value || 0, cat: $('#d-cat').value, desc: $('#d-desc').value.trim(), ts: old?.ts || new Date().toISOString()}); const w = !!editD; resetD(); flash($('#d-msg'), w ? 'Despesa atualizada ✓' : 'Despesa salva ✓'); }
  catch (er) { flash($('#d-msg'), msgErro(er), true); }
};
$('#d-cancel').onclick = resetD;
$('#d-del').onclick = async () => { if (editD && await confirmar('Excluir esta despesa?', 'Excluir')) { try { await B.delDesp(editD); resetD(); } catch (e) { flash($('#d-msg'), msgErro(e), true); } } };
$('#d-list').onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; const d = D.despesas[b.dataset.d]; if (!d) return; editD = b.dataset.d; $('#d-data').value = d.data; $('#d-val').value = d.valor; $('#d-cat').value = d.cat; $('#d-desc').value = d.desc || ''; $('#d-title').textContent = 'Editar despesa'; $('#d-cancel').hidden = $('#d-del').hidden = false; scrollTo(0, 0); };

/* ============================ USUÁRIOS ============================ */
let editU = null; const fu = $('#fu');
function resetU() { fu.reset(); editU = null; $('#u-ativo').checked = true; $('#u-email').readOnly = false; $('#u-senha-w').hidden = false; $('#u-title').textContent = 'Cadastrar usuário'; $('#u-save').textContent = 'Cadastrar'; $('#u-cancel').hidden = $('#u-reset').hidden = true; }
function renderUsers() {
  if (!ADM) return;
  const l = Object.entries(D.usuarios).sort((x, y) => (x[1].nome || '').localeCompare(y[1].nome || ''));
  $('#u-list').innerHTML = l.map(([id, u]) => `<button class="item row" data-u="${esc(id)}"><div><div class="n">${esc(u.nome)} ${u.perfil === 'admin' ? '<span class="tag">administrador</span>' : '<span class="tag g">mecânico</span>'}${u.ativo === false ? '<span class="tag w">bloqueado</span>' : ''}</div><div class="s">${esc(u.email)}${u.pct ? ' · ' + esc(u.pct) + '% padrão' : ''}</div></div><div class="v s">Editar ›</div></button>`).join('') || '<div class="empty">Nenhum usuário.</div>';
}
$('#u-list').onclick = e => {
  const b = e.target.closest('[data-u]'); if (!b) return; const u = D.usuarios[b.dataset.u]; if (!u) return;
  editU = b.dataset.u; $('#u-nome').value = u.nome || ''; $('#u-email').value = u.email || ''; $('#u-email').readOnly = true; $('#u-senha-w').hidden = true;
  $('#u-perfil').value = u.perfil || 'mecanico'; $('#u-pct').value = u.pct ?? ''; $('#u-ativo').checked = u.ativo !== false;
  $('#u-title').textContent = 'Editar ' + (u.nome || 'usuário'); $('#u-save').textContent = 'Salvar alterações'; $('#u-cancel').hidden = $('#u-reset').hidden = false; scrollTo(0, 0);
};
$('#u-cancel').onclick = resetU;
$('#u-reset').onclick = async () => { const u = D.usuarios[editU]; if (!u) return; try { await B.resetUserSenha(u.email); flash($('#u-msg'), 'E-mail para trocar a senha enviado para ' + u.email); } catch (e) { flash($('#u-msg'), msgErro(e), true); } };
fu.onsubmit = async e => {
  e.preventDefault();
  const d = {nome: $('#u-nome').value.trim(), perfil: $('#u-perfil').value, pct: $('#u-pct').value === '' ? 0 : +$('#u-pct').value, ativo: $('#u-ativo').checked};
  if (!d.nome) return flash($('#u-msg'), 'Informe o nome.', true);
  try {
    if (editU) {
      if (editU === ME.uid && (d.perfil !== 'admin' || !d.ativo)) return flash($('#u-msg'), 'Você não pode tirar o seu próprio acesso de administrador.', true);
      await B.saveUser(editU, d); flash($('#u-msg'), 'Usuário atualizado ✓'); resetU();
    } else {
      const email = $('#u-email').value.trim(), senha = $('#u-senha').value;
      if (!/^\S+@\S+\.\S+$/.test(email)) return flash($('#u-msg'), 'E-mail inválido.', true);
      if (senha.length < 6) return flash($('#u-msg'), 'A senha inicial precisa ter pelo menos 6 caracteres.', true);
      $('#u-save').disabled = true;
      await B.createUser({...d, email, senha}); flash($('#u-msg'), `${d.nome} cadastrado ✓ Passe o e-mail e a senha para ele.`); resetU();
    }
  } catch (er) { flash($('#u-msg'), msgErro(er), true); } finally { $('#u-save').disabled = false; }
};

/* ============================ CONFIG / BACKUP ============================ */
function fillConfig() {
  const c = cfg(); $('#c-nome').value = c.nome || ''; $('#c-tel').value = c.tel || ''; $('#c-doc').value = c.doc || ''; $('#c-end').value = c.end || '';
  $('#c-tipos').value = tipos().join('\n'); $('#c-chk').value = (c.chk?.length ? c.chk : CHK_PADRAO).join('\n'); $('#c-termo').value = c.termo || '';
}
$('#fc').onsubmit = async e => {
  e.preventDefault();
  const lst = s => [...new Set($(s).value.split('\n').map(x => x.trim()).filter(Boolean))];
  try { await B.saveConfig({nome: $('#c-nome').value.trim() || "Romão's Car", tel: $('#c-tel').value.trim(), doc: $('#c-doc').value.trim(), end: $('#c-end').value.trim(), tipos: lst('#c-tipos'), chk: lst('#c-chk'), termo: $('#c-termo').value.trim()}); flash($('#c-msg'), 'Configurações salvas ✓'); }
  catch (er) { flash($('#c-msg'), msgErro(er), true); }
};
$('#b-exp').onclick = () => {
  const conteudo = JSON.stringify({app: 'romaoscar', versao: 2, gerado: new Date().toISOString(), os: D.os, despesas: D.despesas, config: D.config}, null, 1);
  if (window.AndroidApp) { try { const r = window.AndroidApp.salvarArquivo(`backup-romaoscar-${today()}.json`, conteudo); flash($('#b-msg'), r || 'Backup salvo em Downloads ✓'); } catch (e) { flash($('#b-msg'), 'Não foi possível salvar.', true); } return; }
  const blob = new Blob([JSON.stringify({app: 'romaoscar', versao: 2, gerado: new Date().toISOString(), os: D.os, despesas: D.despesas, config: D.config}, null, 1)], {type: 'application/json'});
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `backup-romaoscar-${today()}.json`; document.body.appendChild(a); a.click(); a.remove(); flash($('#b-msg'), 'Backup baixado ✓'); }
  catch (e) { flash($('#b-msg'), 'Download bloqueado nesta janela.', true); }
};
$('#b-imp').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text()); if (!d || typeof d.os !== 'object') throw {message: 'Arquivo não é um backup deste app.'};
    if (!await confirmar(`Restaurar ${Object.keys(d.os).length} OS e ${Object.keys(d.despesas || {}).length} despesas? OS com o mesmo código serão substituídas.`, 'Restaurar')) return;
    await B.importAll(d); flash($('#b-msg'), 'Backup restaurado ✓');
  } catch (er) { flash($('#b-msg'), msgErro(er), true); }
};

/* ============================ MAIS / CONTA ============================ */
function renderMais() {
  const it = [...(ADM ? [['desp', 'Despesas', 'Lançar e ver as despesas da oficina'], ['equipe', 'Usuários', 'Cadastrar mecânicos e administradores'], ['config', 'Configurações', 'Tipos de serviço, checklist, dados da oficina e backup']] : []), ['conta', 'Minha conta', 'Trocar senha, instalar o app, sair']];
  $('#mais-list').innerHTML = it.map(([v, t, s]) => `<button class="item row" data-go="${v}"><div><div class="n">${t}</div><div class="s">${s}</div></div><div class="v">›</div></button>`).join('');
}
$('#mais-list').onclick = e => { const b = e.target.closest('[data-go]'); if (b) { if (b.dataset.go === 'config') fillConfig(); go(b.dataset.go); } };
$$('#tabs [data-v="config"]').forEach(b => b.addEventListener('click', fillConfig));
$('#fp').onsubmit = async e => { e.preventDefault(); try { await B.trocarSenha($('#p-atual').value, $('#p-nova').value); e.target.reset(); flash($('#p-msg'), 'Senha trocada ✓'); } catch (er) { flash($('#p-msg'), msgErro(er), true); } };
$('#sair').onclick = async () => { if (await confirmar('Sair deste aparelho?', 'Sair')) { unsub?.(); unsub = null; await B.logout(); } };
let instEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); instEvt = e; $('#instalar').hidden = false; });
$('#instalar').onclick = async () => { if (!instEvt) return; instEvt.prompt(); await instEvt.userChoice.catch(() => {}); instEvt = null; $('#instalar').hidden = true; };

/* ============================ LOGIN ============================ */
let modoLogin = 'login';
function telaLogin(m) {
  modoLogin = m; const p = m === 'primeiro';
  $('#l-nome-w').hidden = !p; $('#l-nome').required = p;
  $('#l-sub').textContent = p ? 'Crie a conta do administrador (só na primeira vez)' : 'Entre com seu e-mail e senha';
  $('#l-btn').textContent = p ? 'Criar administrador' : 'Entrar';
  $('#l-primeiro').textContent = p ? 'Já tenho conta: entrar' : 'Primeiro acesso: criar conta do administrador';
  $('#l-senha').autocomplete = p ? 'new-password' : 'current-password'; $('#l-err').textContent = '';
}
$('#l-primeiro').onclick = () => telaLogin(modoLogin === 'login' ? 'primeiro' : 'login');
$('#fl').onsubmit = async e => {
  e.preventDefault(); $('#l-err').textContent = ''; $('#l-btn').disabled = true;
  try {
    if (modoLogin === 'primeiro') await B.criarAdmin($('#l-nome').value.trim() || 'Administrador', $('#l-email').value, $('#l-senha').value);
    else await B.login($('#l-email').value, $('#l-senha').value);
  } catch (er) { $('#l-err').textContent = msgErro(er); } finally { $('#l-btn').disabled = false; }
};
$('#l-esqueci').onclick = async () => {
  const em = $('#l-email').value.trim(); if (!em) { $('#l-err').textContent = 'Digite seu e-mail acima e toque de novo em “Esqueci minha senha”.'; return; }
  try { await B.resetSenha(em); $('#l-err').textContent = 'Se o e-mail estiver cadastrado, você vai receber um link para criar nova senha.'; } catch (er) { $('#l-err').textContent = msgErro(er); }
};

function entrar(u) {
  unsub?.(); unsub = null;
  for (const k of Object.keys(D)) D[k] = {};
  if (!u || u.erro) {
    ME = null; ADM = false; $('#app').hidden = true; $('#login').hidden = false; telaLogin('login');
    if (B.modo === 'demo') $('#l-primeiro').hidden = !B.semUsuarios();
    if (u?.erro) $('#l-err').textContent = u.erro;
    return;
  }
  ME = u; ADM = u.perfil === 'admin';
  D.usuarios = {[u.uid]: u};
  $('#login').hidden = true; $('#app').hidden = false;
  $('#h-user').textContent = u.nome || u.email; $('#h-perfil').textContent = ADM ? 'Administrador' : 'Mecânico';
  $('#ct-info').textContent = `${u.nome || ''} · ${u.email} · ${ADM ? 'Administrador' : 'Mecânico'}`;
  $$('.adm').forEach(x => x.hidden = !ADM); $$('.adm-i').forEach(x => x.hidden = !ADM); $$('.adm-b').forEach(x => x.hidden = !ADM);
  setSync(B.modo === 'demo' ? 'on' : '', B.modo === 'demo' ? 'Só neste aparelho' : 'Conectando…');
  unsub = B.subscribe(u, d => {
    if (d.erro) { setSync('bad', 'Erro: ' + d.erro); return; }
    if ('offline' in d) setSync(d.offline ? 'bad' : 'on', d.offline ? 'Sem internet (salva depois)' : 'Sincronizado');
    const {offline, ...r} = d; Object.assign(D, r);
    if (D.usuarios[ME.uid]) { ME = {...ME, ...D.usuarios[ME.uid]}; if (ME.ativo === false) { B.logout(); return; } }
    renderAll();
  });
  resetOS(); resetD(); resetU(); renderAll();
  let v = 'painel'; try { v = sessionStorage.getItem('romao-view') || 'painel'; } catch (e) {}
  if (!ADM && ['desp', 'equipe', 'config'].includes(v)) v = 'painel';
  if (v === 'config') fillConfig();
  go(v === 'nova' ? 'painel' : v);
}
function setSync(c, t) { $('#sync').className = 'sync' + (c ? ' ' + c : ''); $('#sync').textContent = t; }

/* ============================ INÍCIO ============================ */
(async () => {
  const fc = window.FIREBASE_CONFIG;
  try { B = fc && fc.apiKey ? await FirebaseBackend(fc) : DemoBackend(); }
  catch (e) { console.error(e); B = DemoBackend(); toast('Não foi possível conectar ao Firebase; abrindo a demonstração.'); }
  await B.init();
  const demo = B.modo === 'demo';
  $('#demo-bar').hidden = !demo;
  B.onAuth(entrar);
  if (demo) { $('#l-primeiro').hidden = !B.semUsuarios(); if (B.semUsuarios() && !ME) telaLogin('primeiro'); }
  if (window.AndroidApp) { $('#inst-ios').hidden = true; }
  try { if (!window.AndroidApp && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
})();
