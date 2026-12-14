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

    function extrairContratos(rows, arquivo, base) {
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

    function lerPlanilha(arrayBuffer, arquivo) {
        const wb = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' });
        const ler = (nome, base) => {
            const aba = wb.SheetNames.find(n => n.trim().toLowerCase() === nome);
            if (!aba) return [];
            return extrairContratos(XLSX.utils.sheet_to_json(wb.Sheets[aba], { header: 1, defval: '' }), arquivo, base);
        };
        return ler(ABAS.atual, 'atual').concat(ler(ABAS.historico, 'historico'));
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
