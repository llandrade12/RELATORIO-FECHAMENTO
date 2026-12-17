(function () {
    const DIAS_VERMELHO = 90;
    const DIARIAS_CONTRATO = 20;
    const DIA_MS = 1000 * 60 * 60 * 24;
    const ABAS = { atual: 'planilha atual', historico: 'historico' };

    const COL = {
        CLIENTE: 0, CPF: 1, DATA_INICIAL: 4, DATA_FINAL: 5, EMPRESTIMO: 6, DIARIA: 7,
        TOTAL_PAGAR: 9, VALOR_PAGO: 10, MULTA_20: 11, MULTA_DOBRA: 12, MULTAS_EXTRAS: 13,
        DIARIAS: 14, OBSERVACAO: 15, STATUS_CLI: 16, DATA_ATUAL: 17
    };

    const STATUS = ['ATIVO', 'VERDE', 'AMARELADO', 'COBRAR', 'CLIENTE EM ACORDO', 'NÃO EMPRESTAR', 'QUITADO'];

    // Aceita tropeços de digitação sem ambiguidade: 19/04//2026, 05/042026, 1411/2026, 11/03/2026+
    function dataDigitada(txt) {
        const partes = txt.split('/').map(p => p.replace(/\D/g, '')).filter(Boolean);
        const n = partes.join('');
        const [d, m, a] = partes.length === 3 ? partes : (n.length === 8 ? [n.slice(0, 2), n.slice(2, 4), n.slice(4)] : []);
        if (!a || a.length !== 4) return null;
        const dt = new Date(+a, m - 1, +d);
        return dt.getMonth() === m - 1 && dt.getDate() === +d ? dt : null;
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
                if (val.includes('/')) return dataDigitada(val);
                const d = new Date(val);
                if (!isNaN(d.getTime())) return d;
            }
        } catch (e) {}
        return null;
    }

    function getNum(v) {
        if (v === null || v === undefined || v === '') return 0;
        if (typeof v === 'number') return v;
        const n = parseFloat(String(v).replace(/[R$\s]/g, '').replace(/\./g, '').replace(',', '.'));
        return isNaN(n) ? 0 : n;
    }

    function periodoDe(date) {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    }

    function determinarStatus(linha, atrasoDias) {
        const diarias = getNum(linha[COL.DIARIAS]);
        const obs = String(linha[COL.OBSERVACAO] || '').toLowerCase();
        if (diarias === DIARIAS_CONTRATO) return 'VERDE';
        if (obs.includes('acordo')) return 'CLIENTE EM ACORDO';
        if (atrasoDias >= DIAS_VERMELHO) return 'COBRAR';
        if (atrasoDias >= 1) return 'AMARELADO';
        const statusTxt = String(linha[COL.STATUS_CLI] || '').toUpperCase();
        if (statusTxt.includes('NÃO') || statusTxt.includes('NAO')) return 'NÃO EMPRESTAR';
        const previsto = getNum(linha[COL.TOTAL_PAGAR]);
        if (getNum(linha[COL.VALOR_PAGO]) >= previsto && previsto > 0) return 'QUITADO';
        return 'ATIVO';
    }

    const ehSerialData = v => typeof v === 'number' && v > 36526 && v < 55000;

    // Linhas coladas sem a coluna "Telefone/referência": da Data inicial em diante tudo fica uma coluna à esquerda.
    function realinhar(row) {
        if (!ehSerialData(row[3]) || !ehSerialData(row[4]) || typeof row[5] !== 'number' || row[5] >= 36526) return row;
        return [row[0], row[1], row[2], '', row[3], row[4], row[5], row[6], row[7], row[8], row[9], '', '', row[10], ...row.slice(14)];
    }

    function conferirLinha(row, linha, aba, inicio, alertas) {
        const anotar = (coluna, motivo) => alertas.push({ aba, celula: coluna + linha, motivo });
        const temCliente = String(row[COL.CLIENTE] || '').trim() || String(row[COL.CPF] || '').trim();
        const emprestado = getNum(row[COL.EMPRESTIMO]);
        if (!inicio) {
            if (temCliente && emprestado) anotar('E', `data inicial ilegível (“${row[COL.DATA_INICIAL]}”): contrato fora das contas`);
            return;
        }
        const limite = new Date();
        limite.setDate(limite.getDate() + 7);
        if (inicio.getFullYear() < 2015 || inicio > limite) anotar('E', `data inicial improvável (${inicio.toLocaleDateString('pt-BR')})`);
        if (!temCliente && emprestado) anotar('A', 'empréstimo sem cliente e sem CPF');
        const teto = Math.max(emprestado * 10, 10000);
        if (getNum(row[COL.TOTAL_PAGAR]) > teto) anotar('J', 'total a pagar muito acima do empréstimo');
        if (getNum(row[COL.VALOR_PAGO]) > teto) anotar('K', 'valor pago muito acima do empréstimo');
    }

    function extrairContratos(rows, arquivo, base, alertas = []) {
        const hoje = new Date();
        const contratos = [];
        for (let i = 1; i < rows.length; i++) {
            if (!rows[i] || rows[i].length < 5) continue;
            const row = realinhar(rows[i]);
            const inicio = parseExcelDate(row[COL.DATA_INICIAL]);
            conferirLinha(row, i + 1, base === 'atual' ? 'Planilha Atual' : 'Historico', inicio, alertas);
            if (!inicio) continue;

            const emprestado = getNum(row[COL.EMPRESTIMO]);
            const previsto = getNum(row[COL.TOTAL_PAGAR]);
            const pago = getNum(row[COL.VALOR_PAGO]);
            const diaria = getNum(row[COL.DIARIA]);
            const diarias = row[COL.DIARIAS] === '' ? null : getNum(row[COL.DIARIAS]);
            const fim = parseExcelDate(row[COL.DATA_FINAL]) || new Date(inicio.getTime() + (DIARIAS_CONTRATO - 1) * DIA_MS);
            const dataAtual = parseExcelDate(row[COL.DATA_ATUAL]) || hoje;
            const atrasoDias = Math.ceil((dataAtual - fim) / DIA_MS);
            const cliente = String(row[COL.CLIENTE] || '').trim();
            const cpf = String(row[COL.CPF] || '').replace(/\D/g, '');
            const status = determinarStatus(row, atrasoDias);

            contratos.push({
                arquivo,
                base,
                cliente,
                cpf,
                chaveCliente: cpf.length >= 11 ? 'cpf:' + cpf : 'nome:' + cliente.toUpperCase().replace(/\s+/g, ' '),
                inicio,
                fim,
                dataAtual,
                periodo: periodoDe(inicio),
                emprestado,
                diaria,
                previsto,
                pago,
                multas: (getNum(row[COL.MULTA_DOBRA]) * diaria) + (getNum(row[COL.MULTA_20]) * 20) + getNum(row[COL.MULTAS_EXTRAS]),
                diarias,
                observacao: String(row[COL.OBSERVACAO] || '').trim(),
                atrasoDias,
                status,
                vencido: atrasoDias >= 1,
                inadimplente: atrasoDias >= 1 && diarias !== DIARIAS_CONTRATO,
                vermelho: status === 'COBRAR'
            });
        }
        return contratos;
    }

    // A área usada de algumas abas vai até a coluna XFD ou a linha 1.048.576 só por causa de formatação;
    // ler tudo isso estoura a memória do navegador. Lê só A:R, até a última linha com data.
    function linhasDaAba(ws) {
        if (!ws || !ws['!ref']) return [];
        const valor = (col, r) => ws[col + r] && ws[col + r].v !== undefined && ws[col + r].v !== '';
        let ultima = XLSX.utils.decode_range(ws['!ref']).e.r + 1;
        while (ultima > 1 && !valor('D', ultima) && !valor('E', ultima)) ultima--;
        return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', range: `A1:R${ultima}` });
    }

    function lerPlanilha(arrayBuffer, arquivo) {
        const bytes = new Uint8Array(arrayBuffer);
        const nomes = XLSX.read(bytes, { type: 'array', bookSheets: true }).SheetNames;
        const achar = nome => nomes.find(n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase() === nome);
        const abas = { atual: achar(ABAS.atual), historico: achar(ABAS.historico) };
        const usadas = Object.values(abas).filter(Boolean);
        if (!usadas.length) throw new Error('não tem as abas "Planilha Atual" nem "Historico"');
        const wb = XLSX.read(bytes, { type: 'array', sheets: usadas, cellFormula: false, cellHTML: false, cellText: false });
        const alertas = [];
        const ler = base => abas[base] ? extrairContratos(linhasDaAba(wb.Sheets[abas[base]]), arquivo, base, alertas) : [];
        return { contratos: ler('atual').concat(ler('historico')), alertas };
    }

    function vazio() {
        const status = {};
        STATUS.forEach(s => status[s] = 0);
        return {
            contratos: 0, totalEmprestado: 0, totalPrevisto: 0, totalPago: 0, totalLucro: 0, totalMultas: 0, totalSaldoAberto: 0,
            vencidos: 0, inadimplentes: 0, saldoInadimplente: 0, previstoVencidos: 0, vermelhos: 0, valorPerdido: 0,
            clientesUnicos: 0, ticketMedio: 0, taxaInadimplencia: 0, taxaInadimplenciaValor: 0, status
        };
    }

    function resumir(lista) {
        const s = vazio();
        const clientes = new Set();
        lista.forEach(c => {
            const saldo = c.previsto > c.pago ? c.previsto - c.pago : 0;
            s.contratos++;
            s.totalEmprestado += c.emprestado;
            s.totalPrevisto += c.previsto;
            s.totalPago += c.pago;
            s.totalLucro += c.pago - c.previsto;
            s.totalMultas += c.multas;
            s.totalSaldoAberto += saldo;
            if (c.vencido) { s.vencidos++; s.previstoVencidos += c.previsto; }
            if (c.inadimplente) { s.inadimplentes++; s.saldoInadimplente += saldo; }
            if (c.vermelho) { s.vermelhos++; s.valorPerdido += c.pago - c.emprestado; }
            s.status[c.status] = (s.status[c.status] || 0) + 1;
            clientes.add(c.chaveCliente);
        });
        s.clientesUnicos = clientes.size;
        s.ticketMedio = s.contratos ? s.totalEmprestado / s.contratos : 0;
        s.taxaInadimplencia = s.vencidos ? s.inadimplentes / s.vencidos : 0;
        s.taxaInadimplenciaValor = s.previstoVencidos ? s.saldoInadimplente / s.previstoVencidos : 0;
        s.resultado = s.totalPago - s.totalEmprestado;
        return s;
    }

    function ateCorte(lista, dia) {
        const r = { dia, contratos: 0, emprestado: 0, previsto: 0, pago: 0, lucro: 0 };
        lista.forEach(c => {
            if (c.inicio.getDate() > dia) return;
            r.contratos++;
            r.emprestado += c.emprestado;
            r.previsto += c.previsto;
            r.pago += c.pago;
            r.lucro += c.pago - c.previsto;
        });
        return r;
    }

    function agrupar(lista, chave) {
        const g = {};
        lista.forEach(c => { const k = chave(c); (g[k] = g[k] || []).push(c); });
        return g;
    }

    function limitesDoMes(periodo) {
        const [ano, mes] = periodo.split('-').map(Number);
        return { inicio: new Date(ano, mes - 1, 1), fim: new Date(ano, mes, 0), ultimoDia: new Date(ano, mes, 0).getDate() };
    }

    function contratosAtivosNoMes(lista, periodo) {
        const { inicio, fim } = limitesDoMes(periodo);
        return lista.filter(c => c.inicio <= fim && c.fim >= inicio);
    }

    function clientesAtivosNoMes(lista, periodo) {
        return new Set(contratosAtivosNoMes(lista, periodo).map(c => c.chaveCliente)).size;
    }

    function clientesAtendidosNoAno(lista, ano) {
        return new Set(lista.filter(c => c.inicio.getFullYear() === Number(ano)).map(c => c.chaveCliente)).size;
    }

    function entradasPorDia(lista, periodo, dataReferencia) {
        const { inicio: inicioMes, fim: fimMes, ultimoDia } = limitesDoMes(periodo);
        const dias = [];
        for (let d = 1; d <= ultimoDia; d++) {
            dias.push({ dia: d, data: new Date(inicioMes.getFullYear(), inicioMes.getMonth(), d), novosContratos: 0, emprestado: 0, entradaPrevista: 0, entradaEstimada: 0 });
        }
        lista.forEach(c => {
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
        const mesmoMes = periodoDe(dataReferencia) === periodo;
        const diasFechados = mesmoMes ? Math.min(ultimoDia, dataReferencia.getDate() - 1) : (fimMes < dataReferencia ? ultimoDia : 0);
        const totalEstimado = dias.slice(0, diasFechados).reduce((s, d) => s + d.entradaEstimada, 0);
        return {
            dias,
            diasFechados,
            totalEstimado,
            mediaDiaria: diasFechados ? totalEstimado / diasFechados : 0,
            totalPrevisto: dias.reduce((s, d) => s + d.entradaPrevista, 0),
            totalEmprestado: dias.reduce((s, d) => s + d.emprestado, 0),
            totalNovos: dias.reduce((s, d) => s + d.novosContratos, 0)
        };
    }

    window.Calc = {
        STATUS, DIAS_VERMELHO, DIARIAS_CONTRATO,
        lerPlanilha, resumir, ateCorte, agrupar, periodoDe, limitesDoMes,
        contratosAtivosNoMes, clientesAtivosNoMes, clientesAtendidosNoAno, entradasPorDia
    };
})();
