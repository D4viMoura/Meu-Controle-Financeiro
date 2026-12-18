// ===== Exportação, backup e instalação como aplicativo =====
// Este arquivo usa as variáveis e funções do script.js (d, mes, resumo, brl...).

function baixar(nome, conteudo, tipo) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    a.download = nome;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Todas as linhas do mês: salário, movimentações e despesas fixas, em ordem de data.
function linhasDoMes() {
    const r = resumo(mes), L = [];
    r.recebimentos.filter(q => q.status === 'recebido').forEach(q => L.push([q.data, 'Salário', 'Receita', 'Salário', q.valor, 'Recebido']));
    r.ms.forEach(m => L.push([m.data, m.desc, m.tipo === 'receita' ? 'Receita' : 'Despesa', m.categoria, m.valor, '']));
    r.fixas.forEach(f => L.push([mes + '-' + doisDig(Math.min(f.dia, diasNoMes(mes))), f.nome, 'Despesa fixa', f.categoria, f.valor, f.pagos.includes(mes) ? 'Paga' : 'Pendente']));
    return L.sort((a, b) => a[0].localeCompare(b[0]));
}

// ----- CSV (abre no Excel e no Google Planilhas) -----
function exportarCSV() {
    const txt = s => { // aspas e proteção contra fórmulas
        s = String(s);
        if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
        return '"' + s.replace(/"/g, '""') + '"';
    };
    const linhas = [['Data', 'Descrição', 'Tipo', 'Categoria', 'Valor (R$)', 'Situação'].map(txt).join(';')];
    linhasDoMes().forEach(l => linhas.push([dataBR(l[0]), txt(l[1]), txt(l[2]), txt(l[3]), l[4].toFixed(2).replace('.', ','), txt(l[5])].join(';')));
    baixar('financeiro-' + mes + '.csv', '\uFEFF' + linhas.join('\r\n'), 'text/csv;charset=utf-8');
}

// ----- PDF: abre a janela de impressão; escolha "Salvar como PDF" -----
function gerarPDF() {
    const r = resumo(mes);
    const tot = [['Salário recebido', r.salario], ['Receitas adicionais', r.extras], ['Despesas fixas', r.totalFixas], ['Despesas variáveis', r.varia],
        ['Total de receitas', r.receitas], ['Total de despesas', r.despesas], ['Saldo final do mês', r.saldo]].concat(r.previsto > 0 ? [['A receber (previsto, fora dos totais)', r.previsto]] : []);
    const linhas = linhasDoMes();
    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório ${esc(nomeMes(mes))}</title><style>
        body{font-family:Arial,sans-serif;color:#111;margin:28px}h1{font-size:22px;margin:0}h2{font-size:15px;margin:24px 0 8px}
        p{color:#555;margin:4px 0 0;font-size:13px}table{width:100%;border-collapse:collapse}
        th,td{padding:6px 8px;border-bottom:1px solid #ddd;font-size:13px;text-align:left}.v{text-align:right}
        tr.t td{font-weight:700;border-top:2px solid #111}</style></head><body>
        <h1>Meu Controle Financeiro</h1><p>${esc(d.nome)} – ${esc(nomeMes(mes))}</p>
        <h2>Resumo</h2><table>${tot.map((t, i) => `<tr class="${i === 6 ? 't' : ''}"><td>${t[0]}</td><td class="v">${brl(t[1])}</td></tr>`).join('')}</table>
        <h2>Movimentações e despesas fixas</h2>
        ${linhas.length ? `<table><tr><th>Data</th><th>Descrição</th><th>Tipo</th><th>Categoria</th><th class="v">Valor</th></tr>
        ${linhas.map(l => `<tr><td>${dataBR(l[0])}</td><td>${esc(l[1])}</td><td>${l[2]}${l[5] ? ' (' + l[5] + ')' : ''}</td><td>${esc(l[3])}</td><td class="v">${brl(l[4])}</td></tr>`).join('')}</table>` : '<p>Nenhum registro neste mês.</p>'}
        </body></html>`;
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0';
    f.onload = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); };
    document.body.appendChild(f);
    f.srcdoc = html;
}

// ----- Backup completo (JSON) e restauração -----
function backupJSON() {
    const copia = { app: 'meu-financeiro', versao: 4, exportadoEm: new Date().toISOString(), dados: d };
    baixar('meu-financeiro-backup-' + hoje() + '.json', JSON.stringify(copia, null, 2), 'application/json');
}

function restaurar(arquivo) {
    const leitor = new FileReader();
    leitor.onload = () => {
        let novo;
        try {
            const j = JSON.parse(leitor.result);
            if (!j || j.app !== 'meu-financeiro' || !j.dados) throw new Error('formato');
            novo = normalizar(j.dados);
        } catch (e) {
            alert('Arquivo inválido. Escolha um backup .json baixado pelo Meu Financeiro.');
            return;
        }
        if (!confirm(`Restaurar este backup? Os dados atuais deste navegador serão substituídos (${novo.movs.length} movimentações e ${novo.fixas.length} despesas fixas).`)) return;
        d = novo;
        salvar();
        render();
        if (!d.nome) $('#dlg-nome').showModal();
        alert('Backup restaurado!');
    };
    leitor.readAsText(arquivo);
}

$('#arq-backup').addEventListener('change', e => {
    if (e.target.files[0]) restaurar(e.target.files[0]);
    e.target.value = '';
});

// ----- Instalar como aplicativo (PWA) -----
let promptInstalar = null;
window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    promptInstalar = e;
    $('#btn-instalar').hidden = false;
});
window.addEventListener('appinstalled', () => { $('#btn-instalar').hidden = true; });

document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act;
    if (a === 'csv') exportarCSV();
    else if (a === 'pdf') gerarPDF();
    else if (a === 'backup') backupJSON();
    else if (a === 'restaurar') $('#arq-backup').click();
    else if (a === 'instalar' && promptInstalar) { promptInstalar.prompt(); promptInstalar = null; $('#btn-instalar').hidden = true; }
});

// Service Worker: só funciona em https:// ou localhost (não em arquivo aberto direto)
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js'));
}
