// ===== Dados (salvos no localStorage) =====
const KEY = 'mf_dados';
const CAT = {
    receita: ['Freelance', 'Vendas', 'Outros recebimentos'],
    despesa: ['Alimentação', 'Transporte', 'Lazer', 'Compras', 'Saúde', 'Estudos', 'Outros gastos'],
    fixa: ['Moradia', 'Contas', 'Assinaturas', 'Financiamento', 'Saúde', 'Educação', 'Outros']
};
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

let d; // todos os dados do usuário (carregados mais abaixo)

// ===== Funções auxiliares =====
const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
const brl = n => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const r2 = n => Math.round(n * 100) / 100;
const salvar = () => localStorage.setItem(KEY, JSON.stringify(d));
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dataBR = s => s.split('-').reverse().join('/');
const doisDig = n => String(n).padStart(2, '0');

function hoje() {
    const t = new Date();
    return t.getFullYear() + '-' + doisDig(t.getMonth() + 1) + '-' + doisDig(t.getDate());
}

let mes = hoje().slice(0, 7); // mês exibido, ex.: "2026-12"

// ===== Meses =====
const MESES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesAtual = () => hoje().slice(0, 7);

function nomeMes(m) { // "2026-12" vira "Dezembro de 2026"
    const [a, n] = m.split('-');
    const nome = MESES_LONGO[n - 1];
    return nome.charAt(0).toUpperCase() + nome.slice(1) + ' de ' + a;
}

function mesSeguinte(m) {
    const [a, n] = m.split('-').map(Number);
    const t = new Date(a, n, 1);
    return t.getFullYear() + '-' + doisDig(t.getMonth() + 1);
}

function mesAnterior(m) {
    const [a, n] = m.split('-').map(Number);
    const t = new Date(a, n - 2, 1);
    return t.getFullYear() + '-' + doisDig(t.getMonth() + 1);
}

// ===== Carregar e validar os dados =====
// Aceita o formato antigo (salário único) e converte para o novo (salário por mês).
function normalizar(x) {
    x = x && typeof x === 'object' ? x : {};
    const ehMes = k => typeof k === 'string' && /^\d{4}-\d{2}$/.test(k);
    const n = { nome: typeof x.nome === 'string' ? x.nome : '', recebimentos: {}, config: [], receb: [], fixas: [], movs: [] };

    n.movs = (Array.isArray(x.movs) ? x.movs : [])
        .filter(m => m && typeof m.desc === 'string' && Number.isFinite(m.valor) && /^\d{4}-\d{2}-\d{2}$/.test(m.data) &&
            (m.tipo === 'receita' || m.tipo === 'despesa'))
        .map(m => ({ id: String(m.id || novoId()), desc: m.desc, valor: m.valor, tipo: m.tipo, categoria: String(m.categoria || 'Outros'), data: m.data }));

    n.fixas = (Array.isArray(x.fixas) ? x.fixas : []).map(f => {
        if (!f || typeof f !== 'object') return null;
        // cada despesa fixa guarda "versões": o valor que vale a partir de cada mês
        let v = Array.isArray(f.versoes) ? f.versoes : [{ de: f.desde, nome: f.nome, valor: f.valor, dia: f.dia, categoria: f.categoria }];
        v = v.filter(o => o && ehMes(o.de) && Number.isFinite(o.valor) && typeof o.nome === 'string')
            .map(o => ({ de: o.de, nome: o.nome, valor: o.valor, dia: Number(o.dia) || 1, categoria: String(o.categoria || 'Outros') }))
            .sort((a, b) => a.de.localeCompare(b.de));
        if (!v.length) return null;
        return { id: String(f.id || novoId()), desde: v[0].de, ate: ehMes(f.ate) ? f.ate : null, versoes: v,
            pagos: Array.isArray(f.pagos) ? f.pagos.filter(ehMes) : [] };
    }).filter(Boolean);

    // Recebimentos: configuração (frequência, valor e dia) que vale a partir de cada mês
    if (x.recebimentos && typeof x.recebimentos === 'object') {
        for (const k in x.recebimentos) {
            const c = x.recebimentos[k];
            if (!ehMes(k) || !c || !Number.isFinite(c.valor) || c.valor < 0) continue;
            const semanal = c.freq === 'semanal';
            const dia = Math.trunc(Number(c.dia));
            if (semanal ? !(dia >= 0 && dia <= 6) : !(dia >= 1 && dia <= 31)) continue;
            n.recebimentos[k] = { freq: semanal ? 'semanal' : 'mensal', valor: c.valor, dia };
        }
    } else if (x.salarios && typeof x.salarios === 'object') { // formato anterior: salário mensal por mês
        for (const k in x.salarios) if (ehMes(k) && Number.isFinite(x.salarios[k])) n.recebimentos[k] = { freq: 'mensal', valor: x.salarios[k], dia: 1 };
    } else if (Number.isFinite(x.salario) && x.salario > 0) { // formato mais antigo: um único salário
        const ks = [mesAtual(), ...n.movs.map(m => m.data.slice(0, 7)), ...n.fixas.map(f => f.desde)].sort();
        n.recebimentos[ks[0]] = { freq: 'mensal', valor: x.salario, dia: 1 };
    }
    if (Array.isArray(x.config)) { // formato atual
        const ehData = t => typeof t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t);
        n.config = x.config.map(c => {
            if (!c || !ehData(c.de) || !Number.isFinite(c.valor) || c.valor < 0) return null;
            const semanal = c.freq === 'semanal';
            const dia = Math.trunc(Number(c.dia));
            if (semanal ? !(dia >= 0 && dia <= 6) : !(dia >= 1 && dia <= 31)) return null;
            const e = c.especial;
            const esp = semanal && e && e.ativo && Number.isFinite(e.valor) && e.valor > 0 ? {
                ativo: true, valor: e.valor,
                domingo: e.domingo === 'ultimo' ? 'ultimo' : Math.min(4, Math.max(1, Math.trunc(Number(e.domingo)) || 1)),
                segunda: e.segunda === 'antes' ? 'antes' : 'depois' } : null;
            return { de: c.de, freq: semanal ? 'semanal' : 'mensal', valor: c.valor, dia, especial: esp };
        }).filter(Boolean).sort((a, b) => a.de.localeCompare(b.de));
        const vistos = new Set();
        n.receb = (Array.isArray(x.receb) ? x.receb : [])
            .filter(r => r && ehData(r.prevista) && ehData(r.data) && Number.isFinite(r.valor) && r.valor > 0 &&
                ['pendente', 'recebido', 'cancelado'].includes(r.status))
            .map(r => ({ id: String(r.id || novoId()), prevista: r.prevista, data: r.data, valor: r.valor, status: r.status,
                ...(r.status === 'recebido' && ehData(r.confirmadoEm) ? { confirmadoEm: r.confirmadoEm } : {}) }))
            .filter(r => !vistos.has(r.prevista) && vistos.add(r.prevista)); // um registro por data prevista
    } else {
        migrarRecebimentos(n);
    }
    delete n.recebimentos;
    return n;
}

// Formato anterior (salário por mês): vira configuração + registros.
// O que já era contado como recebido (datas até hoje) continua como "recebido", então o saldo não muda.
// O que ainda é futuro fica pendente.
function migrarRecebimentos(n) {
    const meses = Object.keys(n.recebimentos).sort();
    n.config = meses.map(k => ({ de: k + '-01', freq: n.recebimentos[k].freq, valor: n.recebimentos[k].valor, dia: n.recebimentos[k].dia, especial: null }));
    if (!n.config.length) return;
    const limite = hoje();
    for (let data = n.config[0].de, i = 0; data <= limite && i < 4000; data = diaSeguinte(data), i++) {
        const v = previstoEm(data, n.config);
        if (v !== null) n.receb.push({ id: novoId(), prevista: data, data, valor: v, status: 'recebido', confirmadoEm: data });
    }
}

function diaSeguinte(data) {
    const [a, n, dia] = data.split('-').map(Number);
    const t = new Date(a, n - 1, dia + 1);
    return t.getFullYear() + '-' + doisDig(t.getMonth() + 1) + '-' + doisDig(t.getDate());
}

const diasNoMes = m => { const [a, n] = m.split('-').map(Number); return new Date(a, n, 0).getDate(); };
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const plural = (n, s) => n + ' ' + s + (n === 1 ? '' : 's');

try { d = normalizar(JSON.parse(localStorage.getItem(KEY))); } catch (e) { d = normalizar(null); }

// ===== Recebimentos =====
// d.config: lista de versões da configuração. Cada versão vale a partir da sua data de início.
// d.receb: registros individuais (confirmados, editados ou cancelados). Uma previsão só vira registro quando você age sobre ela.
function configEm(data, lista = d.config) {
    let c = null;
    for (const v of lista) if (v.de <= data && (!c || v.de >= c.de)) c = v;
    return c;
}

// O domingo é o 1º, 2º, 3º, 4º ou o último do mês?
function ehDomingoRef(dom, ref) {
    const dia = dom.getDate();
    if (ref === 'ultimo') return dia + 7 > new Date(dom.getFullYear(), dom.getMonth() + 1, 0).getDate();
    return Math.ceil(dia / 7) === ref;
}

// A semana (segunda a domingo) desta data é a semana especial?
function ehSemanaEspecial(data, esp) {
    const [a, n, dia] = data.split('-').map(Number);
    const seg = new Date(a, n - 1, dia);
    seg.setDate(seg.getDate() - ((seg.getDay() + 6) % 7)); // segunda-feira que abre a semana
    const dom = new Date(seg);
    dom.setDate(seg.getDate() + (esp.segunda === 'antes' ? 6 : -1)); // domingo ao lado dessa segunda
    return ehDomingoRef(dom, esp.domingo);
}

// Valor previsto para a data (null se não há recebimento nela).
// Na semana especial vale SÓ o valor especial: ele substitui o habitual, nunca soma.
function previstoEm(data, lista = d.config) {
    const c = configEm(data, lista);
    if (!c || !(c.valor > 0)) return null;
    const [a, n, dia] = data.split('-').map(Number);
    if (c.freq === 'mensal') return dia === Math.min(c.dia, diasNoMes(data.slice(0, 7))) ? c.valor : null;
    if (new Date(a, n - 1, dia).getDay() !== c.dia) return null;
    const e = c.especial;
    return e && e.ativo && e.valor > 0 && ehSemanaEspecial(data, e) ? e.valor : c.valor;
}

// Recebimentos do mês: os registros guardados + as previsões ainda sem registro.
function recebimentosDoMes(m) {
    const lista = [], vistos = new Set();
    d.receb.forEach(r => {
        vistos.add(r.prevista);
        // pendente/cancelado cuja data deixou de existir na configuração some; recebido nunca some
        if (r.status === 'recebido' || previstoEm(r.prevista) !== null) lista.push(r);
    });
    for (let dia = 1; dia <= diasNoMes(m); dia++) {
        const data = m + '-' + doisDig(dia);
        const v = previstoEm(data);
        if (v !== null && !vistos.has(data)) lista.push({ id: 'p-' + data, prevista: data, data, valor: v, status: 'pendente' });
    }
    return lista.filter(x => x.data.startsWith(m)).sort((a, b) => a.data.localeCompare(b.data));
}

// Devolve o registro; se for só uma previsão ("p-AAAA-MM-DD"), cria o registro (uma única vez por data).
function acharRec(id) {
    if (!id.startsWith('p-')) return d.receb.find(x => x.id === id);
    const data = id.slice(2);
    let r = d.receb.find(x => x.prevista === data);
    if (!r) {
        const v = previstoEm(data);
        if (v === null) return null;
        r = { id: novoId(), prevista: data, data, valor: v, status: 'pendente' };
        d.receb.push(r);
    }
    return r;
}

function acaoRecebimento(act, id) {
    const r = acharRec(id);
    if (!r) return;
    if (act === 'rec-confirmar') { r.status = 'recebido'; r.confirmadoEm = hoje(); }
    else if (act === 'rec-desfazer') { r.status = 'pendente'; delete r.confirmadoEm; }
    else if (act === 'rec-cancelar') {
        if (!confirm('Cancelar este recebimento? Ele deixa de ser previsto.')) return;
        r.status = 'cancelado';
    } else if (act === 'rec-restaurar') r.status = 'pendente';
    salvar();
    render();
}

// Dados de uma despesa fixa naquele mês (null se ela não existia ou já foi encerrada).
function fixaEm(f, m) {
    if (f.desde > m || (f.ate && m > f.ate)) return null;
    const v = f.versoes.filter(o => o.de <= m);
    return { id: f.id, ...v[v.length - 1], pagos: f.pagos };
}

const fixasDoMes = m => d.fixas.map(f => fixaEm(f, m)).filter(Boolean);

// Lista de meses (do mais antigo com dados até o atual), do mais novo para o mais antigo.
function mesesComDados() {
    const ks = [mesAtual(), mes];
    d.movs.forEach(m => ks.push(m.data.slice(0, 7)));
    d.config.forEach(c => ks.push(c.de.slice(0, 7)));
    d.receb.forEach(r => ks.push(r.data.slice(0, 7)));
    d.fixas.forEach(f => ks.push(f.desde));
    ks.sort();
    const lista = [];
    for (let k = ks[0]; k <= ks[ks.length - 1] && lista.length < 600; k = mesSeguinte(k)) lista.push(k);
    return lista.reverse();
}

// ===== Cálculos =====
// Cada mês é calculado separado: recebimentos CONFIRMADOS + receitas do mês − despesas fixas − gastos.
// Recebimentos pendentes ficam em "previsto" e não entram no saldo.
// As despesas fixas entram uma única vez por mês.
function resumo(m) {
    const ms = d.movs.filter(x => x.data.startsWith(m));
    const soma = tipo => ms.filter(x => x.tipo === tipo).reduce((s, x) => s + x.valor, 0);
    const fixas = fixasDoMes(m);
    const totalFixas = r2(fixas.reduce((s, f) => s + f.valor, 0));
    const recebs = recebimentosDoMes(m);
    const doStatus = st => recebs.filter(x => x.status === st);
    const somar = lista => r2(lista.reduce((t, x) => t + x.valor, 0));
    const salario = somar(doStatus('recebido')); // só o que você confirmou vira dinheiro recebido
    const previsto = somar(doStatus('pendente')); // a receber: não entra no saldo
    const confirmados = doStatus('recebido').length, pendentes = doStatus('pendente').length;
    const previstoTotal = r2(salario + previsto);
    const extras = r2(soma('receita'));
    const varia = r2(soma('despesa'));
    const receitas = r2(salario + extras);
    return { ms, fixas, recebimentos: recebs, salario, previsto, previstoTotal, pendentes, confirmados, extras, totalFixas, varia, receitas, despesas: r2(totalFixas + varia), saldo: r2(receitas - totalFixas - varia) };
}

// ===== Montagem das listas =====
const vazio = (t, p) => `<li class="empty"><p class="empty-title">${t}</p><p class="empty-text">${p}</p></li>`;

function itemMov(m, acoes) {
    const rec = m.tipo === 'receita';
    return `<li class="tx">
        <span class="tx-ico ${m.tipo}">${rec ? '↑' : '↓'}</span>
        <div class="tx-info"><strong>${esc(m.desc)}</strong><small>${esc(m.categoria)} – ${dataBR(m.data)}</small></div>
        <span class="tx-val ${m.tipo}">${rec ? '+' : '−'} ${brl(m.valor)}</span>
        ${acoes ? `<div class="tx-act">
            <button class="link-btn" data-act="edit-mov" data-id="${m.id}">Editar</button>
            <button class="link-btn danger" data-act="del-mov" data-id="${m.id}">Excluir</button></div>` : ''}
    </li>`;
}

function itemFixa(f) {
    const pago = (f.pagos || []).includes(mes);
    return `<li class="tx">
        <span class="tx-ico despesa">${f.dia}</span>
        <div class="tx-info"><strong>${esc(f.nome)}</strong><small>${esc(f.categoria)} – vence dia ${f.dia}</small></div>
        <span class="tx-val despesa">${brl(f.valor)}</span>
        <button class="pill ${pago ? 'ok' : ''}" data-act="pago" data-id="${f.id}">${pago ? 'Paga' : 'Pendente'}</button>
        <div class="tx-act">
            <button class="link-btn" data-act="edit-fixa" data-id="${f.id}">Editar</button>
            <button class="link-btn danger" data-act="del-fixa" data-id="${f.id}">Excluir</button></div>
    </li>`;
}

function barrasCategoria(r) {
    const t = {};
    r.ms.filter(x => x.tipo === 'despesa').forEach(x => t[x.categoria] = (t[x.categoria] || 0) + x.valor);
    r.fixas.forEach(f => t[f.categoria] = (t[f.categoria] || 0) + f.valor);
    const lista = Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 7);
    if (!lista.length) return '<p class="sub" style="margin-top:12px">Sem despesas neste mês.</p>';
    const max = lista[0][1];
    return lista.map(([c, v]) => `<div class="bar-row"><span>${esc(c)}</span>
        <div class="track"><i style="width:${v / max * 100}%"></i></div><b>${brl(v)}</b></div>`).join('');
}

function evolucao() {
    const [a, m] = mes.split('-').map(Number);
    const lista = [];
    for (let i = 5; i >= 0; i--) {
        const dt = new Date(a, m - 1 - i, 1);
        lista.push([MESES[dt.getMonth()], resumo(dt.getFullYear() + '-' + doisDig(dt.getMonth() + 1))]);
    }
    const max = Math.max(1, ...lista.map(x => Math.max(x[1].receitas, x[1].despesas)));
    return '<div class="evo">' + lista.map(([n, r]) => `<div class="col"><div class="pair">
        <i class="g" style="height:${r.receitas / max * 100}%" title="Receitas: ${brl(r.receitas)}"></i>
        <i class="r" style="height:${r.despesas / max * 100}%" title="Despesas: ${brl(r.despesas)}"></i></div>
        <span class="sub">${n}</span></div>`).join('') +
        '</div><p class="sub">Verde = receitas, vermelho = despesas (últimos 6 meses).</p>';
}

// Recebimento (salário): fica previsto até você confirmar. Só os "recebidos" entram no saldo.
function itemRecebimento(x, acoes) {
    const st = x.status, id = x.id;
    const [a, n, dia] = x.data.split('-').map(Number);
    const sit = st === 'recebido' ? 'recebido' + (x.confirmadoEm ? ' em ' + dataBR(x.confirmadoEm) : '') : st;
    const ed = `<button class="link-btn" data-act="rec-editar" data-id="${id}">Editar</button>`;
    const botoes = !acoes ? '' : st === 'pendente'
        ? `<button class="btn small" data-act="rec-confirmar" data-id="${id}">Confirmar recebimento</button>${ed}
           <button class="link-btn danger" data-act="rec-cancelar" data-id="${id}">Cancelar</button>`
        : st === 'recebido'
            ? `${ed}<button class="link-btn danger" data-act="rec-desfazer" data-id="${id}">Desfazer</button>`
            : `<button class="link-btn" data-act="rec-restaurar" data-id="${id}">Restaurar</button>`;
    return `<li class="tx${st === 'recebido' ? '' : ' previsto'}">
        <span class="tx-ico receita">↑</span>
        <div class="tx-info"><strong>Salário</strong><small>${DIAS[new Date(a, n - 1, dia).getDay()]}, ${dataBR(x.data)} – ${sit}</small></div>
        <span class="tx-val receita">+ ${brl(x.valor)}</span>
        ${st === 'recebido' ? '<span class="pill ok">Recebido</span>' : st === 'cancelado' ? '<span class="pill">Cancelado</span>' : ''}
        <div class="tx-act">${botoes}</div>
    </li>`;
}

// Junta movimentações e recebimentos, do mais novo para o mais antigo.
function listaMovs(r, acoes, tipo, comPrevistos) {
    const itens = r.ms.filter(x => !tipo || x.tipo === tipo).map(m => ({ data: m.data, html: itemMov(m, acoes) }));
    if (!tipo || tipo === 'receita') {
        r.recebimentos.filter(x => x.status === 'recebido' || comPrevistos).forEach(x => itens.push({ data: x.data, html: itemRecebimento(x, acoes) }));
    }
    return itens.sort((a, b) => b.data.localeCompare(a.data)).map(x => x.html);
}

// Formulário de recebimento (Configurações): mostra o dia da semana ou o dia do mês, conforme a frequência.
function ajustarFreq() {
    const f = $('#f-config');
    const semanal = f.freq.value === 'semanal';
    $('#campo-diasem').hidden = !semanal;
    $('#campo-diames').hidden = semanal;
    $('#campo-esp').hidden = !semanal; // a exceção mensal vale para recebimento semanal
    $('#bloco-esp').hidden = !(semanal && f.esp.checked);
    $('#lbl-valor').textContent = 'Valor recebido por ' + (semanal ? 'semana' : 'mês') + ' (R$)';
}

// Mostra as próximas segundas que terão o valor diferente (conforme a configuração salva).
function proximasEspeciais(c) {
    if (!c || !c.especial) return '';
    const datas = [];
    for (let i = 0, data = hoje(); i < 400 && datas.length < 3; i++, data = diaSeguinte(data)) {
        const [a, n, dia] = data.split('-').map(Number);
        if (new Date(a, n - 1, dia).getDay() === 1 && ehSemanaEspecial(data, c.especial)) datas.push(dataBR(data));
    }
    return datas.length ? 'Próximas segundas com valor diferente: ' + datas.join(', ') : '';
}

function preencherRecebimento() {
    const f = $('#f-config'), c = configEm(hoje()) || d.config[0] || null;
    const e = c && c.especial;
    f.freq.value = c ? c.freq : 'mensal';
    f.valor.value = c && c.valor ? c.valor : '';
    f.diasem.value = c && c.freq === 'semanal' ? c.dia : 1;
    f.diames.value = c && c.freq === 'mensal' ? c.dia : '';
    f.inicio.value = hoje(); // a mudança vale a partir daqui
    f.esp.checked = !!e;
    f.espvalor.value = e ? e.valor : '';
    f.espdom.value = e ? e.domingo : 'ultimo';
    f.espseg.value = e ? e.segunda : 'depois';
    ajustarFreq();
    $('#cfg-prev').textContent = proximasEspeciais(c);
}

// ===== Atualiza a tela inteira =====
function render() {
    const r = resumo(mes);
    const card = (t, v, sub) => `<article class="card"><h3>${t}</h3><p class="amount">${brl(v)}</p>${sub ? '<span class="sub">' + sub + '</span>' : ''}</article>`;
    const pagas = r.fixas.filter(f => (f.pagos || []).includes(mes)).length;

    $('#titulo').textContent = 'Olá, ' + d.nome + '!';

    // Dashboard
    $('#saldo').textContent = brl(r.saldo);
    $('#hint-saldo').textContent = r.saldo < 0 ? 'Atenção: você gastou mais do que recebeu' : 'Valores recebidos menos despesas';
    $('#receitas').textContent = brl(r.receitas);
    $('#despesas').textContent = brl(r.despesas);
    $('#d-salario').textContent = brl(r.salario);
    $('#d-salario-info').textContent = d.config.length
        ? plural(r.confirmados, 'confirmado') + ', ' + plural(r.pendentes, 'pendente') + (r.previsto > 0 ? ' – a receber: ' + brl(r.previsto) : '')
        : 'Defina em Configurações';
    $('#d-fixas').textContent = brl(r.totalFixas);
    $('#d-fixas-info').textContent = r.fixas.length ? `${pagas} de ${r.fixas.length} pagas` : 'Nenhuma cadastrada';
    $('#d-var').textContent = brl(r.varia);
    $('#d-var-info').textContent = r.ms.filter(x => x.tipo === 'despesa').length + ' lançamentos';
    const pend = r.recebimentos.filter(x => x.status === 'pendente');
    $('#lista-pend').innerHTML = pend.length ? pend.map(x => itemRecebimento(x, true)).join('')
        : vazio('Nenhum recebimento pendente', 'Os recebimentos previstos do mês aparecem aqui até você confirmar.');
    const dash = listaMovs(r, false, '', false); // só o que já foi recebido
    $('#lista-dash').innerHTML = dash.length ? dash.slice(0, 5).join('')
        : vazio('Nenhuma movimentação neste mês', 'Use os botões Receita e Despesa no topo para registrar.');

    // Movimentações
    const todas = listaMovs(r, true, $('#f-tipo').value, true);
    $('#lista-movs').innerHTML = todas.length ? todas.join('')
        : vazio('Nenhuma movimentação cadastrada', 'Registre sua primeira receita ou despesa para ver o histórico aqui.');

    // Despesas fixas
    const fixas = r.fixas.slice().sort((a, b) => a.dia - b.dia);
    $('#fixas-info').textContent = `${pagas} de ${fixas.length} pagas, total de ${brl(r.totalFixas)}`;
    $('#lista-fixas').innerHTML = fixas.length ? fixas.map(itemFixa).join('')
        : vazio('Nenhuma despesa fixa cadastrada', 'Cadastre aluguel, internet, assinaturas e outras contas mensais.');

    // Relatórios
    $('#r-cards').innerHTML = card('Salário recebido', r.salario, plural(r.confirmados, 'confirmado')) + card('Receitas adicionais', r.extras) +
        card('Despesas fixas', r.totalFixas) + card('Despesas variáveis', r.varia) +
        card('Total de receitas', r.receitas) + card('Total de despesas', r.despesas) + card('Saldo final do mês', r.saldo) + card('Total previsto no mês', r.previstoTotal) + card('A receber (pendentes)', r.previsto, plural(r.pendentes, 'pendente'));
    $('#r-cat').innerHTML = barrasCategoria(r);
    $('#r-evo').innerHTML = evolucao();
    $('#exp-info').textContent = 'Mês selecionado: ' + nomeMes(mes);
    $('#r-hist').innerHTML = mesesComDados().map(k => {
        const x = resumo(k);
        return `<li class="tx"><div class="tx-info"><strong>${nomeMes(k)}</strong>
            <small>Receitas ${brl(x.receitas)} – Despesas ${brl(x.despesas)}</small></div>
            <span class="tx-val ${x.saldo < 0 ? 'despesa' : 'receita'}">${brl(x.saldo)}</span>
            <button class="link-btn" data-act="ver-mes" data-id="${k}">Ver</button></li>`;
    }).join('');

    // Configurações: o salário é do mês selecionado
    $('#lbl-salario').textContent = 'Vale a partir da data de início. Recebimentos já confirmados e meses anteriores não mudam. Só entra no saldo o que você confirmar.';
    if (!$('#v-config').hidden) preencherRecebimento();
}

// ===== Navegação =====
function mostrar(v) {
    $$('.view').forEach(s => s.hidden = s.id !== 'v-' + v);
    $$('.sidebar a').forEach(a => a.classList.toggle('active', a.dataset.view === v));
    if (v === 'config') {
        const f = $('#f-config');
        f.nome.value = d.nome;
        preencherRecebimento();
    }
    window.scrollTo(0, 0);
}

// ===== Janelas (formulários) =====
function opcoes(sel, lista) {
    sel.innerHTML = lista.map(c => `<option>${c}</option>`).join('');
}

function abrirMov(tipo, m) {
    const f = $('#f-mov');
    f.reset();
    f.tipo.value = m ? m.tipo : tipo;
    opcoes(f.cat, CAT[f.tipo.value]);
    f.dataset.id = m ? m.id : '';
    if (m) { f.desc.value = m.desc; f.valor.value = m.valor; f.cat.value = m.categoria; f.data.value = m.data; }
    else f.data.value = hoje();
    $('#t-mov').textContent = m ? 'Editar movimentação' : (tipo === 'receita' ? 'Nova receita' : 'Nova despesa');
    $('#dlg-mov').showModal();
}

function abrirFixa(fx) {
    const f = $('#f-fixa');
    f.reset();
    opcoes(f.cat, CAT.fixa);
    f.dataset.id = fx ? fx.id : '';
    if (fx) { f.nome.value = fx.nome; f.valor.value = fx.valor; f.dia.value = fx.dia; f.cat.value = fx.categoria; }
    $('#t-fixa').textContent = fx ? 'Editar a partir de ' + nomeMes(mes) : 'Nova despesa fixa';
    $('#dlg-fixa').showModal();
}

// ===== Cliques (botões com data-act) =====
document.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) { e.target.closest('dialog').close(); return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    e.preventDefault();
    const { act, id, view } = b.dataset;

    if (act === 'ir') mostrar(view);
    else if (act === 'nova-receita') abrirMov('receita');
    else if (act === 'nova-despesa') abrirMov('despesa');
    else if (act === 'nova-fixa') abrirFixa();
    else if (act === 'edit-mov') abrirMov(null, d.movs.find(x => x.id === id));
    else if (act === 'edit-fixa') abrirFixa(fixaEm(d.fixas.find(x => x.id === id), mes));
    else if (act === 'del-mov') {
        if (confirm('Excluir esta movimentação?')) { d.movs = d.movs.filter(x => x.id !== id); salvar(); render(); }
    } else if (act === 'del-fixa') {
        if (confirm('Excluir esta despesa fixa a partir de ' + nomeMes(mes) + '? Os meses anteriores não mudam.')) {
            const f = d.fixas.find(x => x.id === id);
            const ant = mesAnterior(mes);
            if (ant < f.desde) d.fixas = d.fixas.filter(x => x.id !== id); else f.ate = ant;
            salvar(); render();
        }
    } else if (act === 'pago') {
        const f = d.fixas.find(x => x.id === id);
        f.pagos = f.pagos || [];
        const i = f.pagos.indexOf(mes);
        if (i >= 0) f.pagos.splice(i, 1); else f.pagos.push(mes);
        salvar(); render();
    } else if (act === 'rec-editar') abrirRec(id);
    else if (act.startsWith('rec-')) acaoRecebimento(act, id);
    else if (act === 'ver-mes') {
        mes = id; $('#mes').value = mes; render(); mostrar('dashboard');
    } else if (act === 'reset') {
        if (confirm('Apagar TODOS os dados deste navegador? Isso não pode ser desfeito.')) {
            localStorage.removeItem(KEY);
            location.reload();
        }
    }
});

// ===== Formulários =====
$('#f-mov').tipo.addEventListener('change', e => opcoes($('#f-mov').cat, CAT[e.target.value]));

$('#f-mov').addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    const m = {
        id: f.dataset.id || novoId(),
        desc: f.desc.value.trim(),
        valor: parseFloat(f.valor.value),
        tipo: f.tipo.value,
        categoria: f.cat.value,
        data: f.data.value
    };
    if (!m.desc || !(m.valor > 0) || !m.data) return;
    const i = d.movs.findIndex(x => x.id === m.id);
    if (i >= 0) d.movs[i] = m; else d.movs.push(m);
    salvar();
    mes = m.data.slice(0, 7); // mostra o mês da movimentação salva
    $('#mes').value = mes;
    $('#dlg-mov').close();
    render();
});

$('#f-fixa').addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    const dados = { nome: f.nome.value.trim(), valor: parseFloat(f.valor.value), dia: parseInt(f.dia.value), categoria: f.cat.value };
    if (!dados.nome || !(dados.valor > 0) || !(dados.dia >= 1 && dados.dia <= 31)) return;
    const existente = d.fixas.find(x => x.id === f.dataset.id);
    if (existente) { // o novo valor vale a partir do mês exibido; meses anteriores não mudam
        existente.versoes = existente.versoes.filter(v => v.de !== mes);
        existente.versoes.push({ de: mes, ...dados });
        existente.versoes.sort((a, b) => a.de.localeCompare(b.de));
        existente.desde = existente.versoes[0].de;
    } else d.fixas.push({ id: novoId(), desde: mes, ate: null, versoes: [{ de: mes, ...dados }], pagos: [] });
    salvar();
    $('#dlg-fixa').close();
    render();
});

$('#f-nome').addEventListener('submit', e => {
    e.preventDefault();
    d.nome = e.target.nome.value.trim();
    salvar();
    $('#dlg-nome').close();
    render();
});

$('#f-config').addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    const semanal = f.freq.value === 'semanal';
    const valor = Math.max(0, parseFloat(f.valor.value) || 0);
    const dia = semanal ? parseInt(f.diasem.value) : parseInt(f.diames.value);
    const aviso = t => { $('#cfg-ok').textContent = t; };
    if (valor > 0 && !semanal && !(dia >= 1 && dia <= 31)) return aviso('Informe o dia do recebimento (1 a 31).');
    if (!f.inicio.value) return aviso('Informe a data de início.');
    const valorEsp = parseFloat(f.espvalor.value) || 0;
    if (semanal && f.esp.checked && !(valorEsp > 0)) return aviso('Informe o valor especial.');
    d.nome = f.nome.value.trim() || d.nome;
    const nova = { de: f.inicio.value, freq: f.freq.value, valor, dia: semanal || dia >= 1 ? dia : 1,
        especial: semanal && f.esp.checked ? { ativo: true, valor: valorEsp, domingo: f.espdom.value === 'ultimo' ? 'ultimo' : Number(f.espdom.value), segunda: f.espseg.value } : null };
    // vale a partir da data de início; recebimentos já confirmados e versões anteriores não mudam
    d.config = d.config.filter(c => c.de !== nova.de).concat(nova).sort((a, b) => a.de.localeCompare(b.de));
    salvar();
    render();
    $('#cfg-ok').textContent = 'Salvo!';
    setTimeout(() => $('#cfg-ok').textContent = '', 2000);
});

// Editar um recebimento individual (não muda a configuração habitual)
function abrirRec(id) {
    const r = id.startsWith('p-') ? { valor: previstoEm(id.slice(2)), data: id.slice(2) } : d.receb.find(x => x.id === id);
    if (!r || r.valor === null) return;
    const f = $('#f-rec');
    f.dataset.id = id;
    f.valor.value = r.valor;
    f.data.value = r.data;
    $('#dlg-rec').showModal();
}

$('#f-rec').addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    const valor = parseFloat(f.valor.value);
    if (!(valor > 0) || !f.data.value) return;
    const r = acharRec(f.dataset.id);
    if (!r) return;
    r.valor = valor;
    r.data = f.data.value;
    salvar();
    mes = r.data.slice(0, 7);
    $('#mes').value = mes;
    $('#dlg-rec').close();
    render();
});

$('#mes').addEventListener('change', e => { mes = e.target.value || mes; render(); });
$('#f-tipo').addEventListener('change', render);
$('#f-config').freq.addEventListener('change', ajustarFreq);
$('#f-config').esp.addEventListener('change', ajustarFreq);
$('#dlg-nome').addEventListener('cancel', e => e.preventDefault()); // não deixa fechar sem nome

// ===== Início =====
$('#mes').value = mes;
if (!d.nome) $('#dlg-nome').showModal();
render();
