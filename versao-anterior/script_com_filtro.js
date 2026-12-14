const SHEET_NAME_DATA = "Planilha Atual".trim().toLowerCase();
const SHEET_NAME_HISTORY = "historico".trim().toLowerCase();
const DIAS_VERMELHO = 90;
const DIARIAS_CONTRATO = 20;
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MESES_LONGOS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const DIA_MS = 1000 * 60 * 60 * 24;

const COL = {
    CLIENTE: 0,
    CPF: 1,
    DATA_INICIAL: 4,
    DATA_FINAL: 5,
    EMPRESTIMO: 6,
    DIARIA: 7,
    TOTAL_PAGAR: 9,
    VALOR_PAGO: 10,
    MULTA_20: 11,
    MULTA_DOBRA: 12,
    MULTAS_EXTRAS: 13,
    DIARIAS: 14,
    OBSERVACAO: 15,
    STATUS_CLI: 16,
    DATA_ATUAL: 17
};

let currentZoom = 85;
let currentTab = 'consolidated';
let allStatesData = [];
let dataReferencia = new Date();
let cutoffDay = null;

document.addEventListener('DOMContentLoaded', () => {
    updateDateTime();
    setupEventListeners();
    setInterval(updateDateTime, 1000);
    document.body.style.zoom = currentZoom + '%';
    const zoomEl = document.getElementById('zoomLevel');
    if (zoomEl) zoomEl.textContent = currentZoom + '%';
});

function setupEventListeners() {
    const area = document.getElementById('uploadArea');
    const input = document.getElementById('fileInput');

    if (area && input) {
        area.onclick = () => input.click();
        area.ondragover = (e) => { e.preventDefault(); area.classList.add('dragover'); };
        area.ondragleave = () => area.classList.remove('dragover');
        area.ondrop = (e) => {
            e.preventDefault();
            area.classList.remove('dragover');
            if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
        };
        input.onchange = (e) => { if (e.target.files.length) handleFiles(e.target.files); };
    }

    const cutoffInput = document.getElementById('cutoffDay');
    if (cutoffInput) {
        cutoffInput.onchange = () => {
            const v = parseInt(cutoffInput.value, 10);
            cutoffDay = Math.min(31, Math.max(1, isNaN(v) ? 1 : v));
            cutoffInput.value = cutoffDay;
            renderAll();
        };
    }
}

async function handleFiles(files) {
    showLoading();
    allStatesData = [];

    for (const file of Array.from(files)) {
        try {
            const stateData = await processFile(file);
            if (stateData && (stateData.monthly.length || stateData.history.length)) {
                allStatesData.push(stateData);
            }
        } catch (err) {
            console.error(`Erro ao processar ${file.name}:`, err);
        }
    }

    if (allStatesData.length > 0) {
        dataReferencia = calcularDataReferencia();
        cutoffDay = dataReferencia.getDate();
        const cutoffInput = document.getElementById('cutoffDay');
        if (cutoffInput) cutoffInput.value = cutoffDay;

        renderAll();
        document.getElementById('uploadArea').style.display = 'none';
        document.getElementById('tabsContainer').style.display = 'flex';
        document.getElementById('bottomToolbar').style.display = 'flex';
        document.getElementById('topToolbar').style.display = 'flex';
        switchTab('consolidated');
    } else {
        showError('Nenhum dado válido encontrado nos arquivos.');
    }

    hideLoading();
}

function calcularDataReferencia() {
    let max = null;
    todosContratos().forEach(c => {
        if (c.dataAtual && (!max || c.dataAtual > max)) max = c.dataAtual;
    });
    return max || new Date();
}

function todosContratos() {
    return allStatesData.flatMap(s => s.monthly.concat(s.history));
}

function processFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        const stateName = file.name.replace(/\.[^/.]+$/, "").replace(/\.xlsb$/i, '');

        reader.onload = (e) => {
            try {
                const workbook = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
                const stateResult = {
                    name: stateName,
                    monthly: [],
                    history: [],
                    filters: { monthly: '', history: '' }
                };

                const lerAba = (nome, origem) => {
                    const encontrada = workbook.SheetNames.find(n => n.trim().toLowerCase() === nome);
                    if (!encontrada) return [];
                    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[encontrada], { header: 1, defval: '' });
                    return extrairContratos(rows, stateName, origem);
                };

                stateResult.monthly = lerAba(SHEET_NAME_DATA, 'Planilha Atual');
                stateResult.history = lerAba(SHEET_NAME_HISTORY, 'Histórico');
                resolve(stateResult);
            } catch (err) {
                reject(err);
            }
        };
        reader.onerror = reject;
        reader.readAsArrayBuffer(file);
    });
}

function extrairContratos(rows, estado, origem) {
    const hoje = new Date();
    const contratos = [];

    for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length < 5) continue;

        const inicio = parseExcelDate(row[COL.DATA_INICIAL]);
        if (!inicio) continue;

        const emprestado = getNum(row[COL.EMPRESTIMO]);
        const previsto = getNum(row[COL.TOTAL_PAGAR]);
        const pago = getNum(row[COL.VALOR_PAGO]);
        const diaria = getNum(row[COL.DIARIA]);
        const diariasRaw = row[COL.DIARIAS];
        const diarias = diariasRaw === '' ? null : getNum(diariasRaw);
        const fim = parseExcelDate(row[COL.DATA_FINAL]) || new Date(inicio.getTime() + (DIARIAS_CONTRATO - 1) * DIA_MS);
        const dataAtual = parseExcelDate(row[COL.DATA_ATUAL]) || hoje;
        const atrasoDias = Math.ceil((dataAtual - fim) / DIA_MS);
        const cliente = String(row[COL.CLIENTE] || '').trim();
        const cpf = String(row[COL.CPF] || '').replace(/\D/g, '');

        const multas = (getNum(row[COL.MULTA_DOBRA]) * diaria) + (getNum(row[COL.MULTA_20]) * 20) + getNum(row[COL.MULTAS_EXTRAS]);
        const quitouDiarias = diarias === DIARIAS_CONTRATO;
        const status = determinarStatusFinal(row, atrasoDias, previsto, pago);

        contratos.push({
            estado,
            origem,
            cliente,
            cpf,
            chaveCliente: cpf.length >= 11 ? 'cpf:' + cpf : 'nome:' + cliente.toUpperCase().replace(/\s+/g, ' '),
            inicio,
            fim,
            dataAtual,
            periodo: extractPeriodo(inicio),
            emprestado,
            diaria,
            previsto,
            pago,
            multas,
            diarias,
            observacao: String(row[COL.OBSERVACAO] || '').trim(),
            atrasoDias,
            status,
            vencido: atrasoDias >= 1,
            inadimplente: atrasoDias >= 1 && !quitouDiarias,
            vermelho: status === 'COBRAR'
        });
    }
    return contratos;
}

function determinarStatusFinal(linha, atrasoDias, valorPrevisto, valorPago) {
    const diarias = getNum(linha[COL.DIARIAS]);
    const obs = String(linha[COL.OBSERVACAO] || '').toLowerCase().trim();

    if (diarias === DIARIAS_CONTRATO) return 'VERDE';
    if (obs.includes('acordo')) return 'CLIENTE EM ACORDO';
    if (atrasoDias >= DIAS_VERMELHO) return 'COBRAR';
    if (atrasoDias >= 1) return 'AMARELADO';

    const statusTxt = String(linha[COL.STATUS_CLI] || '').toUpperCase();
    if (statusTxt.includes('NÃO') || statusTxt.includes('NAO')) return 'NÃO EMPRESTAR';
    if (valorPago >= valorPrevisto && valorPrevisto > 0) return 'QUITADO';

    return 'ATIVO';
}

function createEmptySummary() {
    return {
        contratos: 0,
        totalEmprestado: 0,
        totalPrevisto: 0,
        totalPago: 0,
        totalLucro: 0,
        totalMultas: 0,
        totalSaldoAberto: 0,
        emprestadoAteCorte: 0,
        previstoAteCorte: 0,
        pagoAteCorte: 0,
        lucroRealAteCorte: 0,
        vencidos: 0,
        inadimplentes: 0,
        saldoInadimplente: 0,
        previstoVencidos: 0,
        vermelhos: 0,
        valorPerdido: 0,
        clientesUnicos: 0,
        ticketMedio: 0,
        taxaInadimplencia: 0,
        taxaInadimplenciaValor: 0,
        status: {
            'ATIVO': 0,
            'NÃO EMPRESTAR': 0,
            'QUITADO': 0,
            'AMARELADO': 0,
            'COBRAR': 0,
            'CLIENTE EM ACORDO': 0,
            'VERDE': 0
        }
    };
}

function resumir(contratos) {
    const s = createEmptySummary();
    const clientes = new Set();

    contratos.forEach(c => {
        const saldo = c.previsto > c.pago ? c.previsto - c.pago : 0;
        s.contratos++;
        s.totalEmprestado += c.emprestado;
        s.totalPrevisto += c.previsto;
        s.totalPago += c.pago;
        s.totalLucro += c.pago - c.previsto;
        s.totalMultas += c.multas;
        s.totalSaldoAberto += saldo;

        if (c.inicio.getDate() <= cutoffDay) {
            s.emprestadoAteCorte += c.emprestado;
            s.previstoAteCorte += c.previsto;
            s.pagoAteCorte += c.pago;
            s.lucroRealAteCorte += c.pago - c.previsto;
        }

        if (c.vencido) {
            s.vencidos++;
            s.previstoVencidos += c.previsto;
        }
        if (c.inadimplente) {
            s.inadimplentes++;
            s.saldoInadimplente += saldo;
        }
        if (c.vermelho) {
            s.vermelhos++;
            s.valorPerdido += c.pago - c.emprestado;
        }

        if (s.status[c.status] !== undefined) s.status[c.status]++;
        else s.status['ATIVO']++;

        clientes.add(c.chaveCliente);
    });

    s.clientesUnicos = clientes.size;
    s.ticketMedio = s.contratos ? s.totalEmprestado / s.contratos : 0;
    s.taxaInadimplencia = s.vencidos ? s.inadimplentes / s.vencidos : 0;
    s.taxaInadimplenciaValor = s.previstoVencidos ? s.saldoInadimplente / s.previstoVencidos : 0;
    return s;
}

function agruparPorPeriodo(contratos) {
    const grupos = {};
    contratos.forEach(c => {
        (grupos[c.periodo] = grupos[c.periodo] || []).push(c);
    });
    return grupos;
}

function limitesDoMes(periodo) {
    const [ano, mes] = periodo.split('-').map(Number);
    return { inicio: new Date(ano, mes - 1, 1), fim: new Date(ano, mes, 0), ano, mes, ultimoDia: new Date(ano, mes, 0).getDate() };
}

function contratosAtivosNoMes(contratos, periodo) {
    const { inicio, fim } = limitesDoMes(periodo);
    return contratos.filter(c => c.inicio <= fim && c.fim >= inicio);
}

function clientesAtivosNoMes(contratos, periodo) {
    return new Set(contratosAtivosNoMes(contratos, periodo).map(c => c.chaveCliente)).size;
}

function clientesAtendidosNoAno(contratos, ano) {
    return new Set(contratos.filter(c => c.inicio.getFullYear() === Number(ano)).map(c => c.chaveCliente)).size;
}

function entradasPorDia(contratos, periodo) {
    const { inicio: inicioMes, fim: fimMes, ultimoDia } = limitesDoMes(periodo);
    const dias = [];
    for (let d = 1; d <= ultimoDia; d++) {
        dias.push({ dia: d, data: new Date(inicioMes.getFullYear(), inicioMes.getMonth(), d), novosContratos: 0, emprestado: 0, entradaPrevista: 0, entradaEstimada: 0 });
    }

    contratos.forEach(c => {
        if (c.inicio >= inicioMes && c.inicio <= fimMes) {
            const dia = dias[c.inicio.getDate() - 1];
            dia.novosContratos++;
            dia.emprestado += c.emprestado;
        }
        if (c.inicio > fimMes || c.fim < inicioMes) return;

        const pagas = c.diarias === null ? 0 : Math.min(DIARIAS_CONTRATO, Math.max(0, c.diarias));
        for (let k = 0; k < DIARIAS_CONTRATO; k++) {
            const data = new Date(c.inicio.getFullYear(), c.inicio.getMonth(), c.inicio.getDate() + k);
            if (data < inicioMes || data > fimMes) continue;
            const dia = dias[data.getDate() - 1];
            dia.entradaPrevista += c.diaria;
            if (k < pagas) dia.entradaEstimada += c.diaria;
        }
    });

    const mesmoMesDaReferencia = extractPeriodo(dataReferencia) === periodo;
    const diasDecorridos = mesmoMesDaReferencia ? Math.min(ultimoDia, dataReferencia.getDate() - 1) : (fimMes < dataReferencia ? ultimoDia : 0);
    const totalEstimado = dias.slice(0, diasDecorridos).reduce((s, d) => s + d.entradaEstimada, 0);

    return {
        dias,
        diasDecorridos,
        totalEstimado,
        mediaDiaria: diasDecorridos ? totalEstimado / diasDecorridos : 0,
        totalPrevisto: dias.reduce((s, d) => s + d.entradaPrevista, 0),
        totalEmprestado: dias.reduce((s, d) => s + d.emprestado, 0),
        totalNovos: dias.reduce((s, d) => s + d.novosContratos, 0)
    };
}

function periodosFiltrados(periodos, filtro) {
    if (!filtro) return periodos;
    if (filtro.startsWith('ano:')) {
        const ano = filtro.split(':')[1];
        return periodos.filter(p => p.startsWith(ano));
    }
    return periodos.filter(p => p === filtro);
}

function referenciaDoFiltro(filtro, periodosDisponiveis) {
    const periodoRef = extractPeriodo(dataReferencia);
    if (filtro && !filtro.startsWith('ano:')) return { ano: filtro.split('-')[0], mes: filtro };
    if (filtro && filtro.startsWith('ano:')) {
        const ano = filtro.split(':')[1];
        const doAno = periodosDisponiveis.filter(p => p.startsWith(ano) && p <= periodoRef).sort();
        return { ano, mes: doAno.length ? doAno[doAno.length - 1] : `${ano}-12` };
    }
    return { ano: String(dataReferencia.getFullYear()), mes: periodoRef };
}

function montarRelatorio(contratos, filtro) {
    const grupos = agruparPorPeriodo(contratos);
    const todosPeriodos = Object.keys(grupos).sort().reverse();
    const periodos = periodosFiltrados(todosPeriodos, filtro);
    const contratosFiltrados = periodos.flatMap(p => grupos[p]);
    const resumoPeriodos = {};
    periodos.forEach(p => {
        resumoPeriodos[p] = resumir(grupos[p]);
        resumoPeriodos[p].clientesAtivos = clientesAtivosNoMes(contratos, p);
    });
    const ref = referenciaDoFiltro(filtro, todosPeriodos);
    const totais = resumir(contratosFiltrados);
    totais.clientesAtendidosAno = clientesAtendidosNoAno(contratos, ref.ano);
    totais.clientesAtivosMes = clientesAtivosNoMes(contratos, ref.mes);
    const entradas = entradasPorDia(contratos, ref.mes);

    return { todosPeriodos, periodos, resumoPeriodos, totais, ref, entradas, contratosFiltrados };
}

function renderAll() {
    const consolidatedView = document.getElementById('consolidatedView');
    const monthlyView = document.getElementById('monthlyView');
    const historyView = document.getElementById('historyView');

    consolidatedView.innerHTML = '';
    monthlyView.innerHTML = '';
    historyView.innerHTML = '';

    document.querySelectorAll('.cutoff-label').forEach(el => el.textContent = cutoffDay);

    const stateNames = allStatesData.map(s => s.name).join(', ');
    renderReport(consolidatedView, {
        icone: '🌍',
        titulo: `CONSOLIDADO GERAL - ${stateNames}`,
        nota: `<strong>Planilhas Selecionadas:</strong> ${escapeHtml(stateNames)} — Planilha Atual + Histórico`,
        contratos: todosContratos(),
        filtro: localStorage.getItem('consolidatedFilter') || '',
        onFilter: `applyConsolidatedFilter`,
        sufixo: ' (Consolidado)'
    });

    allStatesData.forEach((state, idx) => {
        if (state.monthly.length) {
            renderReport(monthlyView, {
                icone: '📍',
                titulo: `${state.name.toUpperCase()} - RELATÓRIO ATUAL`,
                contratos: state.monthly,
                filtro: state.filters.monthly,
                onFilter: `applyStateFilter.bind(null, ${idx}, 'monthly')`,
                sufixo: ''
            });
        }
        if (state.history.length) {
            renderReport(historyView, {
                icone: '📍',
                titulo: `${state.name.toUpperCase()} - HISTÓRICO GERAL`,
                contratos: state.history,
                filtro: state.filters.history,
                onFilter: `applyStateFilter.bind(null, ${idx}, 'history')`,
                sufixo: ''
            });
        }
    });
}

function classeSinal(v) {
    return v > 0 ? 'text-success' : (v < 0 ? 'text-danger' : '');
}

function card(titulo, valor, cor, sub) {
    return `<div class="card" style="border-left-color: ${cor};"><div class="card-title">${titulo}</div><div class="card-value">${valor}</div>${sub ? `<div class="card-sub">${sub}</div>` : ''}</div>`;
}

function renderReport(container, opt) {
    const r = montarRelatorio(opt.contratos, opt.filtro);
    const t = r.totais;
    const periodosPorAno = {};
    r.todosPeriodos.forEach(p => {
        const ano = p.split('-')[0];
        (periodosPorAno[ano] = periodosPorAno[ano] || []).push(p);
    });

    const nomeMes = formatPeriodoLongo(r.ref.mes);
    const e = r.entradas;
    const filtroDesc = !opt.filtro ? 'todos os períodos' : (opt.filtro.startsWith('ano:') ? 'ano ' + opt.filtro.split(':')[1] : formatPeriodo(opt.filtro));

    const reportDiv = document.createElement('div');
    reportDiv.className = 'state-report';
    reportDiv.innerHTML = `
        <div class="state-title"><span>${opt.icone}</span> ${escapeHtml(opt.titulo)}</div>
        ${opt.nota ? `<div class="report-note">${opt.nota}</div>` : ''}

        <div class="filter-container">
            <span class="filter-label">Filtrar Período:</span>
            <select class="filter-select" onchange="(${opt.onFilter})(this.value)">
                <option value="">📅 Todos os Períodos</option>
                ${Object.keys(periodosPorAno).sort().reverse().map(ano => `
                    <optgroup label="Ano ${ano}">
                        <option value="ano:${ano}" ${opt.filtro === 'ano:' + ano ? 'selected' : ''}>📅 Ano ${ano} (Completo)</option>
                        ${periodosPorAno[ano].map(p => `<option value="${p}" ${opt.filtro === p ? 'selected' : ''}>${formatPeriodo(p)}</option>`).join('')}
                    </optgroup>
                `).join('')}
            </select>
            <button class="filter-btn clear" onclick="(${opt.onFilter})('')">Limpar</button>
        </div>

        <div class="card-grid">
            ${card('Total Emprestado', formatCurrency(t.totalEmprestado), '#7030A0')}
            ${card('Total Previsto', formatCurrency(t.totalPrevisto), '#2E75B6')}
            ${card('Total Recebido', formatCurrency(t.totalPago), '#00B0F0')}
            ${card('Saldo em Aberto (Girando)', formatCurrency(t.totalSaldoAberto), '#ED7D31')}
            ${card('Lucro Real', formatCurrency(t.totalLucro), '#70AD47')}
            ${card('Resultado Financeiro', formatCurrency(t.totalPago - t.totalEmprestado), '#FFC000')}
        </div>

        <div class="section-title">Indicadores de Fechamento${opt.sufixo} <span class="section-hint">— ${filtroDesc}</span></div>
        <div class="card-grid">
            ${card('Contratos de Empréstimo', formatInt(t.contratos), '#0ea5a4', r.periodos.length > 1 ? `média ${formatInt(Math.round(t.contratos / r.periodos.length))}/mês` : '')}
            ${card('Ticket Médio', formatCurrency(t.ticketMedio), '#2E75B6')}
            ${card('Taxa de Inadimplência', formatPct(t.taxaInadimplencia), '#ef4444', `${formatInt(t.inadimplentes)} de ${formatInt(t.vencidos)} vencidos · ${formatPct(t.taxaInadimplenciaValor)} do valor`)}
            ${card('Valor Perdido (Vermelhos)', formatCurrency(t.valorPerdido), 'var(--status-vermelho)', `${formatInt(t.vermelhos)} contratos · pago − emprestado`)}
            ${card(`Clientes Atendidos ${r.ref.ano}`, formatInt(t.clientesAtendidosAno), '#7030A0', 'clientes únicos no ano')}
            ${card(`Clientes Ativos ${formatPeriodo(r.ref.mes)}`, formatInt(t.clientesAtivosMes), 'var(--status-active)', 'com contrato rodando no mês')}
            ${card(`Entrada Média/Dia ${formatPeriodo(r.ref.mes)}`, formatCurrency(e.mediaDiaria), '#FFC000', e.diasDecorridos ? `${formatCurrency(e.totalEstimado)} em ${e.diasDecorridos} dias fechados` : 'nenhum dia fechado ainda')}
        </div>

        <div class="section-title">Detalhamento por Período${opt.sufixo}</div>
        <div class="table-container">
            <table>
                <thead>
                    <tr>
                        <th>Período</th>
                        <th class="text-right">Emprest. (Até ${cutoffDay})</th>
                        <th class="text-right">Previsto (Até ${cutoffDay})</th>
                        <th class="text-right">Pago (Até ${cutoffDay})</th>
                        <th class="text-right">Lucro Real (Até ${cutoffDay})</th>
                        <th class="text-right">Total Emprestado</th>
                        <th class="text-right">Total Previsto</th>
                        <th class="text-right">Total Pago</th>
                        <th class="text-right">Saldo Aberto</th>
                        <th class="text-right">Multas</th>
                        <th class="text-right">Lucro Real</th>
                    </tr>
                </thead>
                <tbody>
                    ${r.periodos.map(p => {
                        const d = r.resumoPeriodos[p];
                        return `
                            <tr>
                                <td>${formatPeriodo(p)}</td>
                                <td class="text-right">${formatCurrency(d.emprestadoAteCorte)}</td>
                                <td class="text-right">${formatCurrency(d.previstoAteCorte)}</td>
                                <td class="text-right">${formatCurrency(d.pagoAteCorte)}</td>
                                <td class="text-right ${classeSinal(d.lucroRealAteCorte)}">${formatCurrency(d.lucroRealAteCorte)}</td>
                                <td class="text-right">${formatCurrency(d.totalEmprestado)}</td>
                                <td class="text-right">${formatCurrency(d.totalPrevisto)}</td>
                                <td class="text-right">${formatCurrency(d.totalPago)}</td>
                                <td class="text-right">${formatCurrency(d.totalSaldoAberto)}</td>
                                <td class="text-right ${d.totalMultas > 0 ? 'text-warning' : ''}">${formatCurrency(d.totalMultas)}</td>
                                <td class="text-right ${classeSinal(d.totalLucro)}">${formatCurrency(d.totalLucro)}</td>
                            </tr>`;
                    }).join('')}
                    <tr class="totals-row">
                        <td>TOTAL FILTRADO</td>
                        <td class="text-right">${formatCurrency(t.emprestadoAteCorte)}</td>
                        <td class="text-right">${formatCurrency(t.previstoAteCorte)}</td>
                        <td class="text-right">${formatCurrency(t.pagoAteCorte)}</td>
                        <td class="text-right">${formatCurrency(t.lucroRealAteCorte)}</td>
                        <td class="text-right">${formatCurrency(t.totalEmprestado)}</td>
                        <td class="text-right">${formatCurrency(t.totalPrevisto)}</td>
                        <td class="text-right">${formatCurrency(t.totalPago)}</td>
                        <td class="text-right">${formatCurrency(t.totalSaldoAberto)}</td>
                        <td class="text-right">${formatCurrency(t.totalMultas)}</td>
                        <td class="text-right">${formatCurrency(t.totalLucro)}</td>
                    </tr>
                </tbody>
            </table>
        </div>

        <div class="section-title">Indicadores por Mês${opt.sufixo}</div>
        <div class="table-container">
            <table>
                <thead>
                    <tr>
                        <th>Período</th>
                        <th class="text-right">Qtd Contratos</th>
                        <th class="text-right">Ticket Médio</th>
                        <th class="text-right">Vencidos</th>
                        <th class="text-right">Inadimplentes</th>
                        <th class="text-right">Taxa Inadimpl.</th>
                        <th class="text-right">Vermelhos</th>
                        <th class="text-right">Valor Perdido</th>
                        <th class="text-right">Clientes no Mês</th>
                        <th class="text-right">Clientes Ativos</th>
                    </tr>
                </thead>
                <tbody>
                    ${r.periodos.map(p => {
                        const d = r.resumoPeriodos[p];
                        return `
                            <tr>
                                <td>${formatPeriodo(p)}</td>
                                <td class="text-right">${formatInt(d.contratos)}</td>
                                <td class="text-right">${formatCurrency(d.ticketMedio)}</td>
                                <td class="text-right">${formatInt(d.vencidos)}</td>
                                <td class="text-right">${formatInt(d.inadimplentes)}</td>
                                <td class="text-right ${d.taxaInadimplencia > 0.1 ? 'text-danger' : ''}">${formatPct(d.taxaInadimplencia)}</td>
                                <td class="text-right">${formatInt(d.vermelhos)}</td>
                                <td class="text-right ${classeSinal(d.valorPerdido)}">${formatCurrency(d.valorPerdido)}</td>
                                <td class="text-right">${formatInt(d.clientesUnicos)}</td>
                                <td class="text-right">${formatInt(d.clientesAtivos)}</td>
                            </tr>`;
                    }).join('')}
                    <tr class="totals-row">
                        <td>TOTAL FILTRADO</td>
                        <td class="text-right">${formatInt(t.contratos)}</td>
                        <td class="text-right">${formatCurrency(t.ticketMedio)}</td>
                        <td class="text-right">${formatInt(t.vencidos)}</td>
                        <td class="text-right">${formatInt(t.inadimplentes)}</td>
                        <td class="text-right">${formatPct(t.taxaInadimplencia)}</td>
                        <td class="text-right">${formatInt(t.vermelhos)}</td>
                        <td class="text-right">${formatCurrency(t.valorPerdido)}</td>
                        <td class="text-right">${formatInt(t.clientesUnicos)}</td>
                        <td class="text-right">—</td>
                    </tr>
                </tbody>
            </table>
        </div>
        <div class="table-note">Inadimplente = contrato vencido (passou da data final) sem as 20 diárias pagas. Vermelho = 90+ dias de atraso, mesma regra da cor na planilha. Valor perdido = soma de (valor pago − emprestado) dos vermelhos. Clientes ativos = clientes únicos com contrato rodando em algum dia do mês.</div>

        <div class="section-title">Entradas por Dia — ${nomeMes}${opt.sufixo}</div>
        <div class="table-container daily-table">
            <table>
                <thead>
                    <tr>
                        <th>Dia</th>
                        <th class="text-right">Novos Contratos</th>
                        <th class="text-right">Valor Emprestado</th>
                        <th class="text-right">Entrada Prevista (Diárias)</th>
                        <th class="text-right">Entrada Estimada</th>
                    </tr>
                </thead>
                <tbody>
                    ${e.dias.map(d => `
                        <tr class="${d.dia > e.diasDecorridos ? 'future-row' : ''}">
                            <td>${String(d.dia).padStart(2, '0')}/${String(d.data.getMonth() + 1).padStart(2, '0')} <span class="weekday">${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][d.data.getDay()]}</span></td>
                            <td class="text-right">${formatInt(d.novosContratos)}</td>
                            <td class="text-right">${formatCurrency(d.emprestado)}</td>
                            <td class="text-right">${formatCurrency(d.entradaPrevista)}</td>
                            <td class="text-right">${d.dia > e.diasDecorridos ? '—' : formatCurrency(d.entradaEstimada)}</td>
                        </tr>`).join('')}
                    <tr class="totals-row">
                        <td>TOTAL DO MÊS</td>
                        <td class="text-right">${formatInt(e.totalNovos)}</td>
                        <td class="text-right">${formatCurrency(e.totalEmprestado)}</td>
                        <td class="text-right">${formatCurrency(e.totalPrevisto)}</td>
                        <td class="text-right">${formatCurrency(e.totalEstimado)}</td>
                    </tr>
                </tbody>
            </table>
        </div>
        <div class="table-note">A planilha não registra a data de cada pagamento: a entrada estimada considera que as diárias pagas (coluna Diárias) foram pagas em dias seguidos a partir da data inicial. Multas não entram na conta por dia. O dia de hoje fica de fora da média por ainda estar aberto. Para ver outro mês, escolha o mês no filtro.</div>

        <div class="section-title">Status da Carteira${opt.sufixo}</div>
        <div class="card-grid">
            ${card('Ativos', t.status['ATIVO'], 'var(--status-active)')}
            ${card('Verde', t.status['VERDE'], 'var(--status-verde)')}
            ${card('Amarelado', t.status['AMARELADO'], 'var(--status-amarelo)')}
            ${card('Cobrar', t.status['COBRAR'], 'var(--status-vermelho)')}
            ${card('Em Acordo', t.status['CLIENTE EM ACORDO'], 'var(--status-acordo)')}
            ${card('Inconsistência', t.status['QUITADO'], '#8b949e')}
        </div>
    `;
    container.appendChild(reportDiv);
}

function applyStateFilter(idx, type, value) {
    const state = allStatesData[idx];
    if (state) {
        state.filters[type] = value;
        renderAll();
    }
}

function applyConsolidatedFilter(value) {
    localStorage.setItem('consolidatedFilter', value);
    renderAll();
}

function switchTab(tab) {
    currentTab = tab;
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    const ids = { consolidated: 'tabConsolidated', monthly: 'tabMonthly', history: 'tabHistory' };
    const btn = document.getElementById(ids[tab]);
    if (btn) btn.classList.add('active');

    document.getElementById('consolidatedView').style.display = tab === 'consolidated' ? 'block' : 'none';
    document.getElementById('monthlyView').style.display = tab === 'monthly' ? 'block' : 'none';
    document.getElementById('historyView').style.display = tab === 'history' ? 'block' : 'none';
}

const FMT_MOEDA = '"R$" #,##0.00;[Red]-"R$" #,##0.00';
const FMT_PCT = '0.0%';
const FMT_DATA = 'dd/mm/yyyy';

function planilha(cabecalho, linhas, formatos, larguras) {
    const ws = XLSX.utils.aoa_to_sheet([cabecalho, ...linhas], { cellDates: true });
    const range = XLSX.utils.decode_range(ws['!ref']);
    for (let R = 1; R <= range.e.r; R++) {
        formatos.forEach((fmt, C) => {
            if (!fmt) return;
            const cell = ws[XLSX.utils.encode_cell({ r: R, c: C })];
            if (cell && (cell.t === 'n' || cell.t === 'd')) cell.z = fmt;
        });
    }
    ws['!cols'] = (larguras || cabecalho.map(h => Math.max(12, String(h).length + 2))).map(w => ({ wch: w }));
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: range.e.r, c: range.e.c } }) };
    return ws;
}

function exportToExcel() {
    const filtro = localStorage.getItem('consolidatedFilter') || '';
    const escopos = [{ nome: 'CONSOLIDADO', contratos: todosContratos() }]
        .concat(allStatesData.map(s => ({ nome: s.name, contratos: s.monthly.concat(s.history) })));
    const relatorios = escopos.map(e => ({ ...e, r: montarRelatorio(e.contratos, filtro) }));
    const ref = relatorios[0].r.ref;
    const filtroDesc = !filtro ? 'Todos os períodos' : (filtro.startsWith('ano:') ? 'Ano ' + filtro.split(':')[1] : formatPeriodoLongo(filtro));

    const wb = XLSX.utils.book_new();

    const resumoCab = ['Estado', 'Qtd Contratos', 'Ticket Médio', 'Total Emprestado', 'Total Previsto', 'Total Recebido', 'Saldo em Aberto', 'Multas', 'Lucro Real', 'Resultado Financeiro', `Emprest. (até dia ${cutoffDay})`, `Pago (até dia ${cutoffDay})`, 'Contratos Vencidos', 'Inadimplentes', 'Taxa Inadimplência', 'Taxa Inadimpl. (valor)', 'Vermelhos', 'Valor Perdido (Vermelhos)', `Clientes Atendidos ${ref.ano}`, `Clientes Ativos ${formatPeriodo(ref.mes)}`, `Entrada Média/Dia ${formatPeriodo(ref.mes)}`];
    const resumoLinhas = relatorios.map(({ nome, r }) => {
        const t = r.totais;
        return [nome, t.contratos, t.ticketMedio, t.totalEmprestado, t.totalPrevisto, t.totalPago, t.totalSaldoAberto, t.totalMultas, t.totalLucro, t.totalPago - t.totalEmprestado, t.emprestadoAteCorte, t.pagoAteCorte, t.vencidos, t.inadimplentes, t.taxaInadimplencia, t.taxaInadimplenciaValor, t.vermelhos, t.valorPerdido, t.clientesAtendidosAno, t.clientesAtivosMes, r.entradas.mediaDiaria];
    });
    const fmtResumo = [null, null, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, null, null, FMT_PCT, FMT_PCT, null, FMT_MOEDA, null, null, FMT_MOEDA];
    const wsResumo = planilha(resumoCab, resumoLinhas, fmtResumo, resumoCab.map(h => Math.max(14, h.length + 2)));
    XLSX.utils.sheet_add_aoa(wsResumo, [[], [`Filtro: ${filtroDesc}`], [`Data de referência: ${formatDate(dataReferencia)}`], [`Dia de corte: ${cutoffDay}`]], { origin: -1 });
    XLSX.utils.book_append_sheet(wb, wsResumo, 'Resumo');

    const mesCab = ['Estado', 'Período', 'Qtd Contratos', 'Ticket Médio', 'Total Emprestado', 'Total Previsto', 'Total Pago', 'Saldo Aberto', 'Multas', 'Lucro Real', `Emprest. (até ${cutoffDay})`, `Previsto (até ${cutoffDay})`, `Pago (até ${cutoffDay})`, `Lucro Real (até ${cutoffDay})`, 'Vencidos', 'Inadimplentes', 'Taxa Inadimplência', 'Vermelhos', 'Valor Perdido', 'Clientes no Mês', 'Clientes Ativos'];
    const mesLinhas = [];
    relatorios.forEach(({ nome, r }) => {
        r.periodos.slice().sort().forEach(p => {
            const d = r.resumoPeriodos[p];
            mesLinhas.push([nome, formatPeriodo(p), d.contratos, d.ticketMedio, d.totalEmprestado, d.totalPrevisto, d.totalPago, d.totalSaldoAberto, d.totalMultas, d.totalLucro, d.emprestadoAteCorte, d.previstoAteCorte, d.pagoAteCorte, d.lucroRealAteCorte, d.vencidos, d.inadimplentes, d.taxaInadimplencia, d.vermelhos, d.valorPerdido, d.clientesUnicos, d.clientesAtivos]);
        });
    });
    const fmtMes = [null, null, null, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, null, null, FMT_PCT, null, FMT_MOEDA, null, null];
    XLSX.utils.book_append_sheet(wb, planilha(mesCab, mesLinhas, fmtMes), 'Por Mês');

    const diaCab = ['Estado', 'Data', 'Novos Contratos', 'Valor Emprestado', 'Entrada Prevista (Diárias)', 'Entrada Estimada'];
    const diaLinhas = [];
    relatorios.forEach(({ nome, r }) => {
        r.entradas.dias.forEach(d => {
            diaLinhas.push([nome, d.data, d.novosContratos, d.emprestado, d.entradaPrevista, d.dia > r.entradas.diasDecorridos ? null : d.entradaEstimada]);
        });
    });
    XLSX.utils.book_append_sheet(wb, planilha(diaCab, diaLinhas, [null, FMT_DATA, null, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA], [16, 12, 16, 18, 24, 18]), `Por Dia ${MESES[Number(ref.mes.split('-')[1]) - 1]}-${ref.mes.split('-')[0]}`);

    const contratoCab = ['Estado', 'Aba', 'Cliente', 'CPF', 'Data Inicial', 'Data Final', 'Empréstimo', 'Total à Pagar', 'Valor Pago', 'Pago − Emprestado', 'Saldo em Aberto', 'Diárias Pagas', 'Dias de Atraso', 'Status', 'Observação'];
    const fmtContrato = [null, null, null, null, FMT_DATA, FMT_DATA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, null, null, null, null];
    const largContrato = [16, 14, 36, 16, 12, 12, 14, 14, 14, 18, 16, 13, 14, 18, 30];
    const linhaContrato = c => [c.estado, c.origem, c.cliente, formatCpf(c.cpf), c.inicio, c.fim, c.emprestado, c.previsto, c.pago, c.pago - c.emprestado, Math.max(0, c.previsto - c.pago), c.diarias, c.inadimplente ? c.atrasoDias : 0, statusLabel(c.status), c.observacao];

    const inadimplentes = relatorios[0].r.contratosFiltrados.filter(c => c.inadimplente).sort((a, b) => b.atrasoDias - a.atrasoDias);
    XLSX.utils.book_append_sheet(wb, planilha(contratoCab, inadimplentes.map(linhaContrato), fmtContrato, largContrato), 'Inadimplentes');

    const ativos = contratosAtivosNoMes(todosContratos(), ref.mes).sort((a, b) => a.estado.localeCompare(b.estado) || a.cliente.localeCompare(b.cliente) || a.inicio - b.inicio);
    XLSX.utils.book_append_sheet(wb, planilha(contratoCab, ativos.map(linhaContrato), fmtContrato, largContrato), `Ativos ${MESES[Number(ref.mes.split('-')[1]) - 1]}-${ref.mes.split('-')[0]}`);

    const contratosFiltro = relatorios[0].r.contratosFiltrados.slice().sort((a, b) => a.inicio - b.inicio);
    XLSX.utils.book_append_sheet(wb, planilha(contratoCab, contratosFiltro.map(linhaContrato), fmtContrato, largContrato), 'Contratos');

    const sufixo = filtro ? '_' + filtro.replace('ano:', 'ano_') : '';
    XLSX.writeFile(wb, `Fechamento_${formatDate(dataReferencia).replace(/\//g, '-')}${sufixo}.xlsx`, { compression: true });
}

function statusLabel(s) {
    return { 'ATIVO': 'Ativo', 'NÃO EMPRESTAR': 'Não emprestar', 'QUITADO': 'Inconsistência', 'AMARELADO': 'Amarelado', 'COBRAR': 'Vermelho (cobrar)', 'CLIENTE EM ACORDO': 'Em acordo', 'VERDE': 'Verde' }[s] || s;
}

function parseExcelDate(val) {
    if (!val) return null;
    try {
        if (val instanceof Date) return val;
        if (typeof val === 'number') {
            const d = XLSX.SSF.parse_date_code(val);
            if (d) return new Date(d.y, d.m - 1, d.d);
        }
        if (typeof val === 'string') {
            if (val.includes('/')) {
                const p = val.split('/');
                if (p.length === 3) return new Date(p[2], p[1] - 1, p[0]);
            }
            const d = new Date(val);
            if (!isNaN(d.getTime())) return d;
        }
    } catch (e) {}
    return null;
}

function extractPeriodo(date) {
    if (!date) return 'Sem Data';
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function formatPeriodo(p) {
    const parts = String(p).split('-');
    if (parts.length < 2) return p;
    return `${MESES[parseInt(parts[1], 10) - 1]}/${parts[0]}`;
}

function formatPeriodoLongo(p) {
    const parts = String(p).split('-');
    if (parts.length < 2) return p;
    return `${MESES_LONGOS[parseInt(parts[1], 10) - 1]} ${parts[0]}`;
}

function getNum(v) {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return v;
    const cleaned = String(v).replace(/[R$\s]/g, '').replace(/\./g, '').replace(',', '.');
    const n = parseFloat(cleaned);
    return isNaN(n) ? 0 : n;
}

function formatCurrency(v) {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

function formatInt(v) {
    return new Intl.NumberFormat('pt-BR').format(v);
}

function formatPct(v) {
    return new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v);
}

function formatDate(d) {
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function formatCpf(cpf) {
    return cpf.length === 11 ? cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : cpf;
}

function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function updateDateTime() {
    const agora = new Date();
    const opcoes = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' };
    const el = document.getElementById('currentDateTime');
    if (el) el.textContent = 'Gerado em ' + agora.toLocaleDateString('pt-BR', opcoes);
}

function changeZoom(delta) {
    currentZoom = Math.min(150, Math.max(50, currentZoom + delta));
    document.body.style.zoom = currentZoom + '%';
    const el = document.getElementById('zoomLevel');
    if (el) el.textContent = currentZoom + '%';
}

function showLoading() {
    const el = document.getElementById('loadingOverlay');
    if (el) el.style.display = 'flex';
}

function hideLoading() {
    const el = document.getElementById('loadingOverlay');
    if (el) el.style.display = 'none';
}

function showError(msg) {
    const err = document.getElementById('errorMessage');
    if (err) {
        err.textContent = msg;
        err.style.display = 'block';
    }
}

function exportToPDF() {
    window.print();
}
