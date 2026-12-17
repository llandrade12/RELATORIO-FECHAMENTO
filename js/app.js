(function () {
    const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const MESES_LONGOS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
    const CORTES_FIXOS = [9, 11, 12];

    const NOMES_UF = {
        AC: 'acre', AL: 'alagoas', AP: 'amapa', AM: 'amazonas', BA: 'bahia', CE: 'ceara', DF: 'distrito federal',
        ES: 'espirito santo', GO: 'goias', MA: 'maranhao', MT: 'mato grosso', MS: 'mato grosso do sul', MG: 'minas gerais',
        PA: 'para', PB: 'paraiba', PR: 'parana', PE: 'pernambuco', PI: 'piaui', RJ: 'rio de janeiro', RN: 'rio grande do norte',
        RS: 'rio grande do sul', RO: 'rondonia', RR: 'roraima', SC: 'santa catarina', SP: 'sao paulo', SE: 'sergipe', TO: 'tocantins'
    };
    const CIDADES_UF = {
        'rio branco': 'AC', maceio: 'AL', macapa: 'AP', manaus: 'AM', salvador: 'BA', fortaleza: 'CE', brasilia: 'DF', vitoria: 'ES',
        goiania: 'GO', 'sao luis': 'MA', cuiaba: 'MT', 'campo grande': 'MS', minas: 'MG', 'belo horizonte': 'MG', belem: 'PA',
        'joao pessoa': 'PB', curitiba: 'PR', recife: 'PE', teresina: 'PI', rio: 'RJ', riodejaneiro: 'RJ', natal: 'RN',
        'porto alegre': 'RS', 'porto velho': 'RO', 'boa vista': 'RR', florianopolis: 'SC', aracaju: 'SE', palmas: 'TO'
    };
    const VERSAO_LEITOR = 2;
    const REGIOES = [
        { nome: 'Norte', ufs: ['AC', 'AP', 'AM', 'PA', 'RO', 'RR', 'TO'] },
        { nome: 'Nordeste', ufs: ['AL', 'BA', 'CE', 'MA', 'PB', 'PE', 'PI', 'RN', 'SE'] },
        { nome: 'Centro-Oeste', ufs: ['DF', 'GO', 'MT', 'MS'] },
        { nome: 'Sudeste', ufs: ['ES', 'MG', 'RJ', 'SP'] },
        { nome: 'Sul', ufs: ['PR', 'RS', 'SC'] }
    ];
    const STATUS_INFO = {
        'ATIVO': { nome: 'Ativo (no prazo)', cor: 'var(--info)' },
        'VERDE': { nome: 'Verde (quitado)', cor: 'var(--success)' },
        'AMARELADO': { nome: 'Amarelado (1–89 dias)', cor: 'var(--warning)' },
        'COBRAR': { nome: 'Vermelho (90+ dias)', cor: 'var(--danger)' },
        'CLIENTE EM ACORDO': { nome: 'Em acordo', cor: 'var(--acordo)' },
        'NÃO EMPRESTAR': { nome: 'Não emprestar', cor: 'var(--neutral)' },
        'QUITADO': { nome: 'Inconsistência', cor: 'var(--neutral)' }
    };

    const PAGINAS = [
        { grupo: 'Visão geral', itens: [
            { id: 'painel', nome: 'Painel', icone: '<path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z"/>' },
            { id: 'regiao', nome: 'Por região', icone: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/>' },
            { id: 'porplanilha', nome: 'Por planilha', icone: '<path d="M4 4h16v16H4zM4 9h16M4 14.5h16M10 9v11"/>' }
        ] },
        { grupo: 'Fechamento', itens: [
            { id: 'mensal', nome: 'Por mês', icone: '<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/>' },
            { id: 'diario', nome: 'Entradas por dia', icone: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>' },
            { id: 'carteira', nome: 'Carteira e inadimplência', icone: '<path d="M3 7h18v12H3zM3 7l2-3h14l2 3M16 13h2"/>' }
        ] },
        { grupo: 'Dados', itens: [
            { id: 'planilhas', nome: 'Planilhas', icone: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7"/>' }
        ] }
    ];

    const S = {
        arquivos: [],
        pagina: localStorage.getItem('pagina') || 'painel',
        filtro: { uf: '', base: 'todas', periodo: '', corte: 12 },
        corteOutro: false,
        metricaMapa: 'emprestado',
        dataRef: new Date(),
        busca: '',
        planilha: ''
    };
    const charts = {};

    const $ = id => document.getElementById(id);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const moeda = v => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0);
    const moedaCurta = v => {
        const a = Math.abs(v);
        if (a >= 1e6) return 'R$ ' + (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi';
        if (a >= 1e3) return 'R$ ' + (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + ' mil';
        return moeda(v);
    };
    const int = v => new Intl.NumberFormat('pt-BR').format(v || 0);
    const pct = v => new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v || 0);
    const data = d => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    const per = p => { const [a, m] = p.split('-'); return `${MESES[+m - 1]}/${a}`; };
    const perLongo = p => { const [a, m] = p.split('-'); return `${MESES_LONGOS[+m - 1]} de ${a}`; };
    const sinal = v => v > 0 ? 'pos' : (v < 0 ? 'neg' : '');
    const css = nome => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
    const nomeCurto = n => n.replace(/\s*\((version )?\d+\)/gi, '').replace(/\s+/g, ' ').trim() || n;
    const planilhaAberta = () => S.pagina === 'porplanilha' && S.arquivos.find(a => a.id === S.planilha);
    const nomeUf = uf => (window.MAPA_BR.ESTADOS.find(e => e.uf === uf) || {}).nome || 'Sem estado';
    const icone = d => `<svg class="ic" viewBox="0 0 24 24">${d}</svg>`;

    function detectarUf(nomeArquivo) {
        const norm = ' ' + nomeArquivo.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ') + ' ';
        const porNome = Object.entries(NOMES_UF).sort((a, b) => b[1].length - a[1].length).find(([, n]) => norm.includes(' ' + n + ' '));
        if (porNome) return porNome[0];
        const cidade = Object.keys(CIDADES_UF).sort((a, b) => b.length - a.length).find(c => norm.includes(' ' + c + ' '));
        if (cidade) return CIDADES_UF[cidade];
        const sigla = (nomeArquivo.match(/\b[A-Z]{2}\b/g) || []).find(s => NOMES_UF[s]);
        return sigla || '';
    }

    const DB = {
        abrir() {
            return new Promise((res, rej) => {
                const q = indexedDB.open('fechamento', 1);
                q.onupgradeneeded = () => q.result.createObjectStore('arquivos', { keyPath: 'id' });
                q.onsuccess = () => res(q.result);
                q.onerror = () => rej(q.error);
            });
        },
        async op(modo, fn) {
            const db = await this.abrir();
            return new Promise((res, rej) => {
                const tx = db.transaction('arquivos', modo);
                const r = fn(tx.objectStore('arquivos'));
                tx.oncomplete = () => res(r && r.result);
                tx.onerror = () => rej(tx.error);
            });
        },
        todos() { return this.op('readonly', s => s.getAll()); },
        salvar(o) { return this.op('readwrite', s => s.put(o)); },
        apagar(id) { return this.op('readwrite', s => s.delete(id)); },
        limpar() { return this.op('readwrite', s => s.clear()); }
    };

    function progresso(texto) {
        $('loading').textContent = texto;
        $('loading').classList.add('on');
        return new Promise(ok => setTimeout(ok, 30));
    }

    async function adicionarArquivos(files) {
        const lista = Array.from(files);
        const falhas = [];
        let semGuardar = false;
        for (const [i, file] of lista.entries()) {
            await progresso(`Lendo planilha ${i + 1} de ${lista.length}…`);
            try {
                const buffer = await file.arrayBuffer();
                const nome = file.name.replace(/\.[^/.]+$/, '').replace(/\.xlsb$/i, '');
                const existente = S.arquivos.find(a => a.nome === nome);
                const reg = { id: existente ? existente.id : 'a' + Date.now() + Math.random().toString(36).slice(2, 7), nome, uf: (existente && existente.uf) || detectarUf(nome), buffer };
                carregarArquivo(reg);
                try { await DB.salvar(reg); } catch (e) { semGuardar = true; console.warn('Não foi possível guardar a planilha no navegador', e); }
            } catch (e) {
                console.error(file.name, e);
                falhas.push(`${file.name} (${e.message})`);
            }
        }
        $('loading').classList.remove('on');
        aposCarregar();
        if (falhas.length) alertaErro(`${lista.length - falhas.length} de ${lista.length} planilhas lidas. Não consegui ler: ${falhas.join('; ')}`);
        if (semGuardar) alertaErro('O navegador não guardou todas as planilhas (falta de espaço). Elas somem ao fechar a página.');
    }

    // A leitura fica guardada junto do arquivo para a página abrir rápido; muda VERSAO_LEITOR, relê tudo.
    function carregarArquivo(reg) {
        const relido = !reg.leitura || reg.leitura.versao !== VERSAO_LEITOR;
        if (relido) reg.leitura = { versao: VERSAO_LEITOR, ...Calc.lerPlanilha(reg.buffer, null) };
        const arquivo = { id: reg.id, nome: reg.nome, uf: reg.uf, alertas: reg.leitura.alertas };
        arquivo.contratos = reg.leitura.contratos.map(c => ({ ...c, arquivo }));
        S.arquivos = S.arquivos.filter(a => a.id !== reg.id).concat(arquivo);
        return relido;
    }

    function aposCarregar() {
        let max = null;
        S.arquivos.forEach(a => a.contratos.forEach(c => { if (!max || c.dataAtual > max) max = c.dataAtual; }));
        S.dataRef = max || new Date();
        if (S.filtro.uf && !S.arquivos.some(a => a.uf === S.filtro.uf)) S.filtro.uf = '';
        render();
    }

    function alertaErro(msg) {
        const el = document.createElement('div');
        el.className = 'card';
        el.style.cssText = 'border-color: var(--danger); color: var(--danger); margin-bottom: 16px;';
        el.textContent = msg;
        $('conteudo').prepend(el);
    }

    function contratos({ ignorarUf = false } = {}) {
        const f = S.filtro, aberta = planilhaAberta();
        return S.arquivos
            .filter(a => !aberta || a === aberta)
            .filter(a => ignorarUf || !f.uf || a.uf === f.uf)
            .flatMap(a => a.contratos)
            .filter(c => f.base === 'todas' || c.base === f.base);
    }

    function filtrarPeriodos(periodos, filtro) {
        if (!filtro) return periodos;
        if (filtro.startsWith('ano:')) return periodos.filter(p => p.startsWith(filtro.slice(4)));
        return periodos.filter(p => p === filtro);
    }

    function referencia(filtro, periodos) {
        const pRef = Calc.periodoDe(S.dataRef);
        if (filtro && !filtro.startsWith('ano:')) return { ano: filtro.slice(0, 4), mes: filtro };
        if (filtro) {
            const ano = filtro.slice(4);
            const doAno = periodos.filter(p => p.startsWith(ano) && p <= pRef);
            return { ano, mes: doAno.length ? doAno[doAno.length - 1] : `${ano}-12` };
        }
        return { ano: String(S.dataRef.getFullYear()), mes: pRef };
    }

    function calcular(base) {
        const grupos = Calc.agrupar(base, c => c.periodo);
        const todosPeriodos = Object.keys(grupos).sort();
        const periodos = filtrarPeriodos(todosPeriodos, S.filtro.periodo);
        const lista = periodos.flatMap(p => grupos[p]);
        const ref = referencia(S.filtro.periodo, todosPeriodos);
        const tot = Calc.resumir(lista);
        tot.atendidosAno = Calc.clientesAtendidosNoAno(base, ref.ano);
        tot.ativosMes = Calc.clientesAtivosNoMes(base, ref.mes);
        const porMes = periodos.map(p => ({
            p,
            r: Calc.resumir(grupos[p]),
            corte: Calc.ateCorte(grupos[p], S.filtro.corte),
            ativos: Calc.clientesAtivosNoMes(base, p)
        }));
        let periodosGrafico = periodos;
        if (S.filtro.periodo && !S.filtro.periodo.startsWith('ano:')) {
            periodosGrafico = todosPeriodos.filter(p => p.startsWith(ref.ano) && p <= ref.mes);
        }
        const grafico = periodosGrafico.map(p => ({ p, r: Calc.resumir(grupos[p]) }));
        return { base, grupos, todosPeriodos, periodos, lista, ref, tot, porMes, grafico, entradas: Calc.entradasPorDia(base, ref.mes, S.dataRef) };
    }

    function descricaoFiltro() {
        const f = S.filtro;
        const partes = [], aberta = planilhaAberta();
        if (aberta) partes.push(nomeCurto(aberta.nome));
        else partes.push(f.uf ? nomeUf(f.uf) : 'Todos os estados');
        partes.push({ todas: 'Atual + Histórico', atual: 'Planilha Atual', historico: 'Histórico' }[f.base]);
        partes.push(!f.periodo ? 'todos os períodos' : (f.periodo.startsWith('ano:') ? 'ano ' + f.periodo.slice(4) : perLongo(f.periodo)));
        return partes.join(' · ');
    }

    function render() {
        Object.values(charts).forEach(c => c.destroy());
        Object.keys(charts).forEach(k => delete charts[k]);

        const temDados = S.arquivos.some(a => a.contratos.length);
        if (!temDados && S.pagina !== 'planilhas') S.pagina = 'painel';
        renderNav();
        $('filtros').hidden = !temDados || S.pagina === 'planilhas';
        $('btnExcel').hidden = !temDados;
        $('btnImprimir').hidden = !temDados;
        $('badgeCorte').hidden = !temDados;
        $('refInfo').textContent = temDados ? `Dados até ${data(S.dataRef)}` : '';
        const pg = PAGINAS.flatMap(g => g.itens).find(i => i.id === S.pagina);
        $('pgTitulo').textContent = pg ? pg.nome : 'Painel';
        document.title = `${pg ? pg.nome : 'Painel'} — Fechamento`;

        if (!temDados) {
            $('conteudo').innerHTML = telaVazia();
            ligarDrop();
            return;
        }

        const aberta = S.arquivos.find(a => a.id === S.planilha);
        if (!aberta || (S.filtro.uf && aberta.uf !== S.filtro.uf)) S.planilha = '';
        renderFiltros();
        $('badgeCorte').querySelector('span').textContent = `Fechamento até dia ${S.filtro.corte}`;
        const fn = { painel: paginaPainel, regiao: paginaRegiao, porplanilha: paginaPorPlanilha, mensal: paginaMensal, diario: paginaDiario, carteira: paginaCarteira, planilhas: paginaPlanilhas }[S.pagina] || paginaPainel;
        fn($('conteudo'));
    }

    function renderNav() {
        $('nav').innerHTML = PAGINAS.map(g => `
            <div class="nav-grupo">
                <div class="nav-tit">${g.grupo}</div>
                ${g.itens.map(i => `<a data-pg="${i.id}" class="${S.pagina === i.id ? 'on' : ''}">${icone(i.icone)}<span>${i.nome}</span></a>`).join('')}
            </div>`).join('');
    }

    function renderFiltros() {
        const ufs = [...new Set(S.arquivos.map(a => a.uf))].sort();
        $('fEstado').innerHTML = `<option value="">Todos os estados</option>` + ufs.map(uf => `<option value="${uf}" ${S.filtro.uf === uf ? 'selected' : ''}>${uf ? uf + ' — ' + nomeUf(uf) : 'Sem estado definido'}</option>`).join('');
        $('fEstado').value = S.filtro.uf;

        document.querySelectorAll('#fBase button').forEach(b => b.classList.toggle('on', b.dataset.v === S.filtro.base));

        const periodos = Object.keys(Calc.agrupar(contratos(), c => c.periodo)).sort().reverse();
        const anos = [...new Set(periodos.map(p => p.slice(0, 4)))];
        $('fPeriodo').innerHTML = `<option value="">Todos os períodos</option>` + anos.map(a => `
            <optgroup label="${a}">
                <option value="ano:${a}">Ano ${a} completo</option>
                ${periodos.filter(p => p.startsWith(a)).map(p => `<option value="${p}">${perLongo(p)}</option>`).join('')}
            </optgroup>`).join('');
        if (S.filtro.periodo && !periodos.includes(S.filtro.periodo) && !(S.filtro.periodo.startsWith('ano:') && anos.includes(S.filtro.periodo.slice(4)))) S.filtro.periodo = '';
        $('fPeriodo').value = S.filtro.periodo;

        const fixo = !S.corteOutro && CORTES_FIXOS.includes(S.filtro.corte);
        document.querySelectorAll('#fCorte button').forEach(b => b.classList.toggle('on', fixo ? b.dataset.v === String(S.filtro.corte) : b.dataset.v === 'outro'));
        $('fCorteOutro').hidden = fixo;
        $('fCorteOutro').value = S.filtro.corte;
    }

    function telaVazia() {
        return `
            <div class="vazio">
                <div class="drop" id="drop">
                    ${icone('<path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v4h16v-4"/>').replace('class="ic"', 'class="ic" style="width:40px;height:40px;color:var(--accent)"')}
                    <h2>Envie as planilhas de fechamento</h2>
                    <div class="muted">Clique ou arraste os arquivos Excel aqui — pode mandar várias de uma vez, uma por estado.</div>
                    <div class="small muted" style="margin-top: 12px;">O estado é reconhecido pelo nome do arquivo (ex.: "ESPIRITO SANTO - MALU - DEZEMBRO"). As planilhas ficam guardadas só neste navegador.</div>
                </div>
            </div>`;
    }

    function ligarDrop() {
        const drop = $('drop');
        if (!drop) return;
        drop.onclick = () => $('fileInput').click();
        drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
        drop.ondragleave = () => drop.classList.remove('over');
        drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files.length) adicionarArquivos(e.dataTransfer.files); };
    }

    function kpi(k, v, d, destaque) {
        return `<div class="kpi ${destaque ? 'destaque' : ''}"><span class="k">${k}</span><span class="v" title="${esc(v)}">${v}</span>${d ? `<span class="d">${d}</span>` : ''}</div>`;
    }

    function kpisFinanceiros(t) {
        return `
            <div class="kpis">
                ${kpi('Total emprestado', moeda(t.totalEmprestado))}
                ${kpi('Total previsto', moeda(t.totalPrevisto))}
                ${kpi('Total recebido', moeda(t.totalPago))}
                ${kpi('Lucro real', `<span class="${sinal(t.totalLucro)}">${moeda(t.totalLucro)}</span>`, 'recebido − previsto')}
                ${kpi('Saldo em aberto', moeda(t.totalSaldoAberto), 'girando na rua')}
                ${kpi('Resultado financeiro', `<span class="${sinal(t.resultado)}">${moeda(t.resultado)}</span>`, 'recebido − emprestado')}
            </div>`;
    }

    function kpisFechamento(d) {
        const t = d.tot, e = d.entradas;
        const meses = d.periodos.length;
        return `
            <div class="kpis">
                ${kpi('Contratos de empréstimo', int(t.contratos), meses > 1 ? `média de ${int(Math.round(t.contratos / meses))} por mês` : perLongo(d.periodos[0] || d.ref.mes), true)}
                ${kpi('Ticket médio', moeda(t.ticketMedio), 'emprestado ÷ contratos', true)}
                ${kpi('Taxa de inadimplência', pct(t.taxaInadimplencia), `${int(t.inadimplentes)} de ${int(t.vencidos)} vencidos · ${pct(t.taxaInadimplenciaValor)} do valor`, true)}
                ${kpi('Valor perdido (vermelhos)', `<span class="${sinal(t.valorPerdido)}">${moeda(t.valorPerdido)}</span>`, `${int(t.vermelhos)} contratos · pago − emprestado`, true)}
                ${kpi(`Clientes atendidos em ${d.ref.ano}`, int(t.atendidosAno), 'clientes únicos no ano', true)}
                ${kpi(`Clientes ativos — ${MESES_LONGOS[+d.ref.mes.slice(5) - 1]}`, int(t.ativosMes), 'com contrato rodando no mês', true)}
                ${kpi(`Entrada por dia — ${MESES_LONGOS[+d.ref.mes.slice(5) - 1]}`, moeda(e.mediaDiaria), e.diasFechados ? `média de ${e.diasFechados} dias fechados` : 'nenhum dia fechado ainda', true)}
            </div>`;
    }

    function tabelaCortes(lista, titulo) {
        const dias = CORTES_FIXOS.includes(S.filtro.corte) ? CORTES_FIXOS : CORTES_FIXOS.concat(S.filtro.corte).sort((a, b) => a - b);
        const cols = dias.map(dia => Calc.ateCorte(lista, dia));
        const linha = (nome, fn, fmt, cls) => `<tr><td>${nome}</td>${cols.map(c => `<td class="num ${c.dia === S.filtro.corte ? 'sel' : ''} ${cls ? cls(fn(c)) : ''}">${fmt(fn(c))}</td>`).join('')}</tr>`;
        return `
            <div class="card">
                <div class="card-h"><h3>Fechamento por dia de corte</h3><span class="small muted">${esc(titulo)}</span></div>
                <div class="tablewrap">
                    <table class="t">
                        <thead><tr><th>Até o dia</th>${cols.map(c => `<th class="num ${c.dia === S.filtro.corte ? 'sel' : ''}">Dia ${c.dia}</th>`).join('')}</tr></thead>
                        <tbody>
                            ${linha('Contratos', c => c.contratos, int)}
                            ${linha('Emprestado', c => c.emprestado, moeda)}
                            ${linha('Previsto', c => c.previsto, moeda)}
                            ${linha('Pago', c => c.pago, moeda)}
                            ${linha('Lucro real', c => c.lucro, moeda, sinal)}
                        </tbody>
                    </table>
                </div>
                <div class="nota">Conta só os contratos que começaram até esse dia de cada mês do período — é o que eram os sistemas RELATORIO9, 11 e 12. A coluna destacada é o fechamento escolhido no filtro.</div>
            </div>`;
    }

    function paginaPainel(el) {
        const d = calcular(contratos());
        const porUf = resumoPorUf(d.ref);
        el.innerHTML = `
            <div class="sec-tit">Financeiro <span class="small muted" style="text-transform:none;letter-spacing:0;font-weight:500">— ${esc(descricaoFiltro())}</span></div>
            ${kpisFinanceiros(d.tot)}
            <div class="sec-tit">Indicadores de fechamento</div>
            ${kpisFechamento(d)}
            ${tabelaCortes(d.lista, descricaoFiltro())}
            <div class="cols-3" style="margin-top: 16px;">
                <div class="card">
                    <div class="card-h"><h3>Emprestado × recebido por mês</h3></div>
                    <div class="legend"><span><i style="background:var(--serie-1)"></i>Emprestado</span><span><i style="background:var(--serie-2)"></i>Recebido</span></div>
                    <div class="chartbox"><canvas id="chEmpRec" aria-label="Emprestado e recebido por mês"></canvas></div>
                </div>
                <div class="card">
                    <div class="card-h"><h3>Status da carteira</h3><span class="small muted">contratos</span></div>
                    ${statusHtml(d.tot)}
                </div>
            </div>
            <div class="cols-2" style="margin-top: 16px;">
                <div class="card">
                    <div class="card-h"><h3>Contratos por mês</h3></div>
                    <div class="chartbox"><canvas id="chContratos" aria-label="Quantidade de contratos por mês"></canvas></div>
                </div>
                <div class="card">
                    <div class="card-h"><h3>Taxa de inadimplência por mês</h3><span class="small muted">vencidos sem as 20 diárias</span></div>
                    <div class="chartbox"><canvas id="chInad" aria-label="Taxa de inadimplência por mês"></canvas></div>
                </div>
            </div>
            <div class="card" style="margin-top: 16px;">
                <div class="card-h"><h3>Por região</h3>${segMetricas()}<button class="btn" data-pg="regiao">Abrir relatório por região</button></div>
                ${mapaHtml(porUf)}
            </div>
`;
        ligarMapa(el, porUf);
        const labels = d.grafico.map(x => per(x.p));
        grafico('chEmpRec', 'bar', labels, [
            { label: 'Emprestado', data: d.grafico.map(x => x.r.totalEmprestado), cor: '--serie-1' },
            { label: 'Recebido', data: d.grafico.map(x => x.r.totalPago), cor: '--serie-2' }
        ], moeda, moedaCurta);
        grafico('chContratos', 'bar', labels, [{ label: 'Contratos', data: d.grafico.map(x => x.r.contratos), cor: '--serie-1' }], int, int);
        grafico('chInad', 'line', labels, [{ label: 'Taxa de inadimplência', data: d.grafico.map(x => x.r.vencidos ? x.r.taxaInadimplencia : null), cor: '--serie-1' }], pct, v => pct(v).replace(',0', ''));
    }

    function grafico(id, tipo, labels, series, fmtTip, fmtEixo, extra) {
        const canvas = $(id);
        if (!canvas || !window.Chart) return;
        const texto = css('--text-2'), grade = css('--border'), sup = css('--surface');
        const datasets = series.map(s => {
            const cor = css(s.cor);
            const base = { label: s.label, data: s.data, backgroundColor: cor, borderColor: cor };
            if ((s.tipo || tipo) === 'line') {
                return Object.assign(base, { type: 'line', borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, pointHoverBorderColor: sup, tension: .25, order: 0 });
            }
            return Object.assign(base, { type: 'bar', borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: 'bottom', borderWidth: 0, maxBarThickness: 26, categoryPercentage: .78, barPercentage: .9, order: 1 });
        });
        charts[id] = new Chart(canvas, {
            type: tipo,
            data: { labels, datasets },
            options: Object.assign({
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: css('--toast-bg'), titleColor: css('--toast-text'), bodyColor: css('--toast-text'),
                        padding: 10, cornerRadius: 4, boxPadding: 4, usePointStyle: true,
                        callbacks: { label: c => ` ${c.dataset.label}: ${fmtTip(c.parsed.y)}` }
                    }
                },
                scales: {
                    x: { grid: { display: false }, border: { color: grade }, ticks: { color: texto, font: { size: 11 }, maxRotation: 0, autoSkip: true, autoSkipPadding: 8 } },
                    y: { beginAtZero: true, grid: { color: grade, drawTicks: false }, border: { display: false }, ticks: { color: texto, font: { size: 11 }, padding: 6, maxTicksLimit: 5, callback: v => fmtEixo(v) } }
                }
            }, extra || {})
        });
    }

    function resumoPor(chave, base, ref) {
        const out = {};
        Object.entries(Calc.agrupar(base, chave)).forEach(([k, lista]) => {
            const sel = lista.filter(c => filtrarPeriodos([c.periodo], S.filtro.periodo).length);
            const r = Calc.resumir(sel);
            r.ativosMes = Calc.clientesAtivosNoMes(lista, ref.mes);
            r.atendidosAno = Calc.clientesAtendidosNoAno(lista, ref.ano);
            r.entradaDia = Calc.entradasPorDia(lista, ref.mes, S.dataRef).mediaDiaria;
            r.corte = Calc.ateCorte(sel, S.filtro.corte);
            r.ultimo = sel.reduce((m, c) => c.inicio <= S.dataRef && (!m || c.inicio > m) ? c.inicio : m, null);
            out[k] = r;
        });
        return out;
    }

    const resumoPorUf = ref => resumoPor(c => c.arquivo.uf || '', contratos({ ignorarUf: true }), ref);

    const METRICAS = [
        { id: 'emprestado', nome: 'Emprestado', v: r => r.totalEmprestado, f: moeda },
        { id: 'contratos', nome: 'Contratos', v: r => r.contratos, f: int },
        { id: 'lucro', nome: 'Lucro real', v: r => r.totalLucro, f: moeda },
        { id: 'inad', nome: 'Inadimplência', v: r => r.taxaInadimplencia, f: pct },
        { id: 'perdido', nome: 'Valor perdido', v: r => Math.max(0, -r.valorPerdido), f: moeda },
        { id: 'ativos', nome: 'Clientes ativos', v: r => r.ativosMes, f: int }
    ];

    function segMetricas() {
        return `<div class="seg" data-seg="metrica">${METRICAS.map(m => `<button type="button" data-metrica="${m.id}" class="${S.metricaMapa === m.id ? 'on' : ''}">${m.nome}</button>`).join('')}</div>`;
    }

    function mapaHtml(porUf) {
        const m = METRICAS.find(x => x.id === S.metricaMapa) || METRICAS[0];
        const { VIEWBOX, ESTADOS } = window.MAPA_BR;
        const valores = {};
        ESTADOS.forEach(e => { valores[e.uf] = porUf[e.uf] ? Math.max(0, m.v(porUf[e.uf])) : 0; });
        const max = Math.max(...Object.values(valores), 0) || 1;
        const tom = v => v ? `color-mix(in srgb, var(--mapa) ${Math.round(22 + (v / max) * 78)}%, var(--surface-3))` : 'var(--surface-3)';
        const paths = ESTADOS.map(e => {
            const tem = !!porUf[e.uf];
            return `<path d="${e.d}" class="uf ${tem ? '' : 'zero'} ${S.filtro.uf === e.uf ? 'sel' : ''}" data-uf="${e.uf}" style="fill:${tom(valores[e.uf])}" tabindex="${tem ? 0 : -1}"><title>${esc(e.nome)}: ${tem ? m.f(m.v(porUf[e.uf])) : 'sem planilha'}</title></path>`;
        }).join('');
        const ranking = Object.entries(porUf).filter(([uf]) => uf).map(([uf, r]) => [uf, m.v(r)]).sort((a, b) => b[1] - a[1]).slice(0, 8);
        const semUf = porUf[''] ? `<div class="small" style="color:var(--warning)">${int(porUf[''].contratos)} contratos sem estado — defina em Planilhas.</div>` : '';
        const total = Object.values(porUf).reduce((s, r) => s + m.v(r), 0);
        return `
            <div class="mapc">
                <div class="brmap"><svg viewBox="${VIEWBOX}" role="img" aria-label="Mapa do Brasil: ${esc(m.nome)} por estado">${paths}</svg><div class="maptip" role="status"></div></div>
                <div class="mapside">
                    <div class="small muted">${esc(m.nome)}${m.id === 'inad' ? '' : ' · total ' + m.f(total)}</div>
                    <ol class="maprank">
                        ${ranking.length ? ranking.map(([uf, v]) => `<li data-uf="${uf}"><span class="n">${esc(nomeUf(uf))}</span><span class="v">${m.f(v)}</span><span class="meter"><i style="width:${max ? Math.max(0, v) / max * 100 : 0}%"></i></span></li>`).join('') : '<li class="muted">Nenhum estado com planilha.</li>'}
                    </ol>
                    ${semUf}
                    <div class="mapleg"><span>menor</span><i class="sw">${[.05, .25, .5, .75, 1].map(f => `<b style="background:${tom(max * f)}"></b>`).join('')}</i><span>maior</span></div>
                    <div class="small muted">Clique no estado para filtrar o painel por ele.</div>
                </div>
            </div>`;
    }

    function ligarMapa(el, porUf) {
        const wrap = el.querySelector('.brmap');
        if (!wrap) return;
        const tip = wrap.querySelector('.maptip');
        const mostra = (ev, path) => {
            const uf = path.dataset.uf, r = porUf[uf];
            tip.innerHTML = r
                ? `<b>${esc(nomeUf(uf))}</b><span>Emprestado ${moeda(r.totalEmprestado)}</span><span>${int(r.contratos)} contratos · ticket ${moeda(r.ticketMedio)}</span><span>Inadimplência ${pct(r.taxaInadimplencia)}</span><span>Lucro real ${moeda(r.totalLucro)}</span>`
                : `<b>${esc(nomeUf(uf))}</b><span>Sem planilha</span>`;
            tip.classList.add('on');
            const b = wrap.getBoundingClientRect();
            const pb = path.getBoundingClientRect();
            const x = (ev.clientX ?? pb.left + pb.width / 2) - b.left, y = (ev.clientY ?? pb.top) - b.top;
            tip.style.left = `${Math.max(0, Math.min(x + 12, b.width - 190))}px`;
            tip.style.top = `${Math.max(0, y - 90)}px`;
        };
        wrap.querySelectorAll('path.uf').forEach(p => {
            p.addEventListener('mousemove', ev => mostra(ev, p));
            p.addEventListener('focus', ev => mostra(ev, p));
            p.addEventListener('mouseleave', () => tip.classList.remove('on'));
            p.addEventListener('blur', () => tip.classList.remove('on'));
            const abre = () => { if (porUf[p.dataset.uf]) { S.filtro.uf = S.filtro.uf === p.dataset.uf ? '' : p.dataset.uf; render(); } };
            p.addEventListener('click', abre);
            p.addEventListener('keydown', ev => { if (ev.key === 'Enter') abre(); });
        });
        el.querySelectorAll('.maprank li[data-uf]').forEach(li => li.addEventListener('click', () => { S.filtro.uf = li.dataset.uf; render(); }));
    }

    function statusHtml(t) {
        const max = Math.max(...Object.values(t.status), 1);
        return `<div class="status-list">${Calc.STATUS.map(s => `
            <div class="status-row">
                <span class="lbl"><i style="background:${STATUS_INFO[s].cor}"></i>${STATUS_INFO[s].nome}</span>
                <span class="bar"><b style="width:${t.status[s] / max * 100}%;background:${STATUS_INFO[s].cor}"></b></span>
                <span class="q">${int(t.status[s])}</span>
            </div>`).join('')}</div>
            <div class="nota">Mesmas cores da planilha: verde = 20 diárias pagas; amarelo = 1 a 89 dias após a data final; vermelho = 90 dias ou mais.</div>`;
    }

    function paginaRegiao(el) {
        const d = calcular(contratos());
        const porUf = resumoPorUf(d.ref);
        const ufs = Object.keys(porUf).sort((a, b) => porUf[b].totalEmprestado - porUf[a].totalEmprestado);
        const somaRegiao = REGIOES.map(rg => {
            const rs = rg.ufs.filter(u => porUf[u]).map(u => porUf[u]);
            return {
                nome: rg.nome, estados: rs.length,
                emprestado: rs.reduce((s, r) => s + r.totalEmprestado, 0),
                contratos: rs.reduce((s, r) => s + r.contratos, 0),
                inad: rs.reduce((s, r) => s + r.inadimplentes, 0) / (rs.reduce((s, r) => s + r.vencidos, 0) || 1)
            };
        });
        const tot = Calc.resumir(contratos({ ignorarUf: true }).filter(c => filtrarPeriodos([c.periodo], S.filtro.periodo).length));
        el.innerHTML = `
            <div class="regioes">
                ${somaRegiao.map(r => kpi(r.nome, r.estados ? moeda(r.emprestado) : '—', r.estados ? `${r.estados} estado${r.estados > 1 ? 's' : ''} · ${int(r.contratos)} contratos · inad. ${pct(r.inad)}` : 'sem planilha')).join('')}
            </div>
            <div class="card">
                <div class="card-h"><h3>Mapa do Brasil</h3>${segMetricas()}</div>
                ${mapaHtml(porUf)}
            </div>
            <div class="sec-tit">Comparativo por estado <span class="small muted" style="text-transform:none;letter-spacing:0;font-weight:500">— clique na linha para filtrar</span></div>
            <div class="tablewrap">
                <table class="t">
                    <thead><tr>
                        <th>Estado</th><th class="num">Contratos</th><th class="num">Ticket médio</th><th class="num">Emprestado</th><th class="num">Recebido</th>
                        <th class="num">Lucro real</th><th class="num">Saldo aberto</th><th class="num">Inadimpl.</th><th class="num">Vermelhos</th><th class="num">Valor perdido</th>
                        <th class="num">Atendidos ${d.ref.ano}</th><th class="num">Ativos ${per(d.ref.mes)}</th><th class="num">Entrada/dia</th><th class="num">Emprest. até dia ${S.filtro.corte}</th>
                    </tr></thead>
                    <tbody>
                        ${ufs.map(uf => { const r = porUf[uf]; return `
                        <tr class="click" data-uf="${uf}">
                            <td><b>${uf || '—'}</b> <span class="muted">${esc(nomeUf(uf))}</span></td>
                            <td class="num">${int(r.contratos)}</td><td class="num">${moeda(r.ticketMedio)}</td><td class="num">${moeda(r.totalEmprestado)}</td><td class="num">${moeda(r.totalPago)}</td>
                            <td class="num ${sinal(r.totalLucro)}">${moeda(r.totalLucro)}</td><td class="num">${moeda(r.totalSaldoAberto)}</td><td class="num">${pct(r.taxaInadimplencia)}</td>
                            <td class="num">${int(r.vermelhos)}</td><td class="num ${sinal(r.valorPerdido)}">${moeda(r.valorPerdido)}</td>
                            <td class="num">${int(r.atendidosAno)}</td><td class="num">${int(r.ativosMes)}</td><td class="num">${moeda(r.entradaDia)}</td><td class="num">${moeda(r.corte.emprestado)}</td>
                        </tr>`; }).join('')}
                        <tr class="tot">
                            <td>Total</td><td class="num">${int(tot.contratos)}</td><td class="num">${moeda(tot.ticketMedio)}</td><td class="num">${moeda(tot.totalEmprestado)}</td><td class="num">${moeda(tot.totalPago)}</td>
                            <td class="num">${moeda(tot.totalLucro)}</td><td class="num">${moeda(tot.totalSaldoAberto)}</td><td class="num">${pct(tot.taxaInadimplencia)}</td>
                            <td class="num">${int(tot.vermelhos)}</td><td class="num">${moeda(tot.valorPerdido)}</td>
                            <td class="num">—</td><td class="num">—</td><td class="num">—</td><td class="num">—</td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <div class="nota">O mapa e esta tabela mostram todos os estados, mesmo com um estado escolhido no filtro (ele fica contornado no mapa). Base e período do filtro valem aqui.</div>`;
        ligarMapa(el, porUf);
        el.querySelectorAll('tr[data-uf]').forEach(tr => tr.addEventListener('click', () => { S.filtro.uf = tr.dataset.uf; S.pagina = 'painel'; render(); }));
    }

    function arquivosDoFiltro() {
        return S.arquivos.filter(a => !S.filtro.uf || a.uf === S.filtro.uf);
    }

    function paginaPorPlanilha(el) {
        const aberta = planilhaAberta();
        if (aberta) return relatorioDaPlanilha(el, aberta);
        const d = calcular(contratos()), t = d.tot;
        const por = resumoPor(c => c.arquivo.id, contratos(), d.ref);
        const linhas = arquivosDoFiltro().map(a => ({ a, r: por[a.id] })).sort((x, y) => (y.r ? y.r.totalEmprestado : 0) - (x.r ? x.r.totalEmprestado : 0));
        const corte = Calc.ateCorte(d.lista, S.filtro.corte);
        el.innerHTML = `
            <div class="sec-tit">Relatório por planilha <span class="small muted" style="text-transform:none;letter-spacing:0;font-weight:500">— ${esc(descricaoFiltro())} · clique na linha para abrir o relatório completo</span></div>
            <div class="tablewrap">
                <table class="t">
                    <thead><tr>
                        <th>Planilha</th><th>UF</th><th class="num">Contratos</th><th class="num">Ticket médio</th><th class="num">Emprestado</th><th class="num">Previsto</th><th class="num">Recebido</th>
                        <th class="num">Lucro real</th><th class="num">Saldo aberto</th><th class="num">Inadimpl.</th><th class="num">Vermelhos</th><th class="num">Valor perdido</th>
                        <th class="num">Ativos ${per(d.ref.mes)}</th><th class="num">Entrada/dia</th><th class="num sel">Emprest. até dia ${S.filtro.corte}</th><th>Último contrato</th><th class="num">Conferir</th>
                    </tr></thead>
                    <tbody>
                        ${linhas.map(({ a, r }) => `
                        <tr class="click" data-planilha="${a.id}" tabindex="0" title="${esc(a.nome)}">
                            <td style="max-width: 280px; overflow: hidden; text-overflow: ellipsis;"><b>${esc(nomeCurto(a.nome))}</b></td><td>${a.uf || '—'}</td>
                            ${r ? `<td class="num">${int(r.contratos)}</td><td class="num">${moeda(r.ticketMedio)}</td><td class="num">${moeda(r.totalEmprestado)}</td><td class="num">${moeda(r.totalPrevisto)}</td><td class="num">${moeda(r.totalPago)}</td>
                            <td class="num ${sinal(r.totalLucro)}">${moeda(r.totalLucro)}</td><td class="num">${moeda(r.totalSaldoAberto)}</td><td class="num ${r.taxaInadimplencia > .1 ? 'neg' : ''}">${pct(r.taxaInadimplencia)}</td>
                            <td class="num">${int(r.vermelhos)}</td><td class="num ${sinal(r.valorPerdido)}">${moeda(r.valorPerdido)}</td>
                            <td class="num">${int(r.ativosMes)}</td><td class="num">${moeda(r.entradaDia)}</td><td class="num sel">${moeda(r.corte.emprestado)}</td><td>${r.ultimo ? data(r.ultimo) : '—'}</td>` : '<td colspan="14" class="muted">Sem contratos neste filtro</td>'}
                            <td class="num">${a.alertas.length ? `<span class="pill wa">${int(a.alertas.length)}</span>` : '—'}</td>
                        </tr>`).join('')}
                        <tr class="tot">
                            <td>Total (${int(linhas.length)} planilhas)</td><td></td><td class="num">${int(t.contratos)}</td><td class="num">${moeda(t.ticketMedio)}</td><td class="num">${moeda(t.totalEmprestado)}</td><td class="num">${moeda(t.totalPrevisto)}</td><td class="num">${moeda(t.totalPago)}</td>
                            <td class="num">${moeda(t.totalLucro)}</td><td class="num">${moeda(t.totalSaldoAberto)}</td><td class="num">${pct(t.taxaInadimplencia)}</td>
                            <td class="num">${int(t.vermelhos)}</td><td class="num">${moeda(t.valorPerdido)}</td>
                            <td class="num">${int(t.ativosMes)}</td><td class="num">${moeda(d.entradas.mediaDiaria)}</td><td class="num">${moeda(corte.emprestado)}</td><td></td>
                            <td class="num">${int(linhas.reduce((s, x) => s + x.a.alertas.length, 0))}</td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <div class="nota">Os filtros de estado, base, período e fechamento valem aqui. "Conferir" conta as células suspeitas do arquivo inteiro. O cliente que aparece em mais de uma planilha conta uma vez só no total de ativos.</div>`;
        const abrir = id => { S.planilha = id; render(); $('conteudo').scrollTop = 0; };
        el.querySelectorAll('tr[data-planilha]').forEach(tr => {
            tr.onclick = () => abrir(tr.dataset.planilha);
            tr.onkeydown = e => { if (e.key === 'Enter') abrir(tr.dataset.planilha); };
        });
    }

    function relatorioDaPlanilha(el, a) {
        const d = calcular(contratos());
        const opcoes = arquivosDoFiltro().sort((x, y) => nomeCurto(x.nome).localeCompare(nomeCurto(y.nome), 'pt-BR'));
        const pos = opcoes.indexOf(a), linhas = d.porMes.slice().reverse();
        el.innerHTML = `
            <div class="card-h" style="flex-wrap: wrap; margin-bottom: 16px;">
                <button class="btn" type="button" id="plVoltar">← Todas as planilhas</button>
                <select class="ctl" id="plEscolha" aria-label="Planilha" style="flex: 1; min-width: 220px;">${opcoes.map(x => `<option value="${x.id}" ${x === a ? 'selected' : ''}>${esc(nomeCurto(x.nome))}${x.uf ? ' — ' + x.uf : ''}</option>`).join('')}</select>
                <button class="btn" type="button" id="plAnterior" ${pos < 1 ? 'disabled' : ''}>Anterior</button>
                <button class="btn" type="button" id="plProxima" ${pos >= opcoes.length - 1 ? 'disabled' : ''}>Próxima</button>
            </div>
            ${d.lista.length ? `
            <div class="sec-tit">Financeiro <span class="small muted" style="text-transform:none;letter-spacing:0;font-weight:500">— ${esc(descricaoFiltro())}</span></div>
            ${kpisFinanceiros(d.tot)}
            <div class="sec-tit">Indicadores de fechamento</div>
            ${kpisFechamento(d)}
            ${tabelaCortes(d.lista, descricaoFiltro())}
            <div class="cols-3" style="margin-top: 16px;">
                <div class="card">
                    <div class="card-h"><h3>Emprestado × recebido por mês</h3></div>
                    <div class="legend"><span><i style="background:var(--serie-1)"></i>Emprestado</span><span><i style="background:var(--serie-2)"></i>Recebido</span></div>
                    <div class="chartbox"><canvas id="chPlanilha" aria-label="Emprestado e recebido por mês"></canvas></div>
                </div>
                <div class="card">
                    <div class="card-h"><h3>Status da carteira</h3><span class="small muted">contratos</span></div>
                    ${statusHtml(d.tot)}
                </div>
            </div>
            <div class="sec-tit">Mês a mês</div>
            <div class="tablewrap" style="max-height: 60vh;">
                <table class="t">
                    <thead><tr><th>Período</th><th class="num">Contratos</th><th class="num">Emprestado</th><th class="num">Previsto</th><th class="num">Recebido</th><th class="num">Saldo aberto</th><th class="num">Multas</th><th class="num">Lucro real</th><th class="num">Inadimpl.</th><th class="num">Vermelhos</th><th class="num sel">Emprest. até ${S.filtro.corte}</th><th class="num sel">Pago até ${S.filtro.corte}</th></tr></thead>
                    <tbody>${linhas.map(x => `<tr>
                        <td>${per(x.p)}</td><td class="num">${int(x.r.contratos)}</td><td class="num">${moeda(x.r.totalEmprestado)}</td><td class="num">${moeda(x.r.totalPrevisto)}</td><td class="num">${moeda(x.r.totalPago)}</td><td class="num">${moeda(x.r.totalSaldoAberto)}</td>
                        <td class="num">${moeda(x.r.totalMultas)}</td><td class="num ${sinal(x.r.totalLucro)}">${moeda(x.r.totalLucro)}</td><td class="num">${pct(x.r.taxaInadimplencia)}</td><td class="num">${int(x.r.vermelhos)}</td><td class="num sel">${moeda(x.corte.emprestado)}</td><td class="num sel">${moeda(x.corte.pago)}</td>
                    </tr>`).join('')}</tbody>
                </table>
            </div>` : '<div class="card muted">Esta planilha não tem contratos no filtro escolhido.</div>'}
            ${a.alertas.length ? `
            <div class="sec-tit">Conferir nesta planilha (${int(a.alertas.length)})</div>
            <div class="tablewrap" style="max-height: 360px;">
                <table class="t"><thead><tr><th>Aba</th><th>Célula</th><th>O que parece errado</th></tr></thead>
                <tbody>${a.alertas.map(x => `<tr><td>${esc(x.aba)}</td><td>${esc(x.celula)}</td><td>${esc(x.motivo)}</td></tr>`).join('')}</tbody></table>
            </div>` : ''}`;
        const ir = id => { S.planilha = id; render(); $('conteudo').scrollTop = 0; };
        $('plVoltar').onclick = () => ir('');
        $('plEscolha').onchange = e => ir(e.target.value);
        $('plAnterior').onclick = () => ir(opcoes[pos - 1].id);
        $('plProxima').onclick = () => ir(opcoes[pos + 1].id);
        grafico('chPlanilha', 'bar', d.grafico.map(x => per(x.p)), [
            { label: 'Emprestado', data: d.grafico.map(x => x.r.totalEmprestado), cor: '--serie-1' },
            { label: 'Recebido', data: d.grafico.map(x => x.r.totalPago), cor: '--serie-2' }
        ], moeda, moedaCurta);
    }

    function paginaMensal(el) {
        const d = calcular(contratos());
        const t = d.tot, c = Calc.ateCorte(d.lista, S.filtro.corte), k = S.filtro.corte;
        const linhas = d.porMes.slice().reverse();
        el.innerHTML = `
            <div class="sec-tit">Detalhamento por período <span class="small muted" style="text-transform:none;letter-spacing:0;font-weight:500">— ${esc(descricaoFiltro())}</span></div>
            <div class="tablewrap" style="max-height: 60vh;">
                <table class="t">
                    <thead><tr>
                        <th>Período</th><th class="num sel">Emprest. até ${k}</th><th class="num sel">Previsto até ${k}</th><th class="num sel">Pago até ${k}</th><th class="num sel">Lucro até ${k}</th>
                        <th class="num">Total emprestado</th><th class="num">Total previsto</th><th class="num">Total pago</th><th class="num">Saldo aberto</th><th class="num">Multas</th><th class="num">Lucro real</th>
                    </tr></thead>
                    <tbody>
                        ${linhas.map(x => `<tr>
                            <td>${per(x.p)}</td><td class="num sel">${moeda(x.corte.emprestado)}</td><td class="num sel">${moeda(x.corte.previsto)}</td><td class="num sel">${moeda(x.corte.pago)}</td><td class="num sel ${sinal(x.corte.lucro)}">${moeda(x.corte.lucro)}</td>
                            <td class="num">${moeda(x.r.totalEmprestado)}</td><td class="num">${moeda(x.r.totalPrevisto)}</td><td class="num">${moeda(x.r.totalPago)}</td><td class="num">${moeda(x.r.totalSaldoAberto)}</td>
                            <td class="num warn">${moeda(x.r.totalMultas)}</td><td class="num ${sinal(x.r.totalLucro)}">${moeda(x.r.totalLucro)}</td>
                        </tr>`).join('')}
                        <tr class="tot">
                            <td>Total filtrado</td><td class="num">${moeda(c.emprestado)}</td><td class="num">${moeda(c.previsto)}</td><td class="num">${moeda(c.pago)}</td><td class="num">${moeda(c.lucro)}</td>
                            <td class="num">${moeda(t.totalEmprestado)}</td><td class="num">${moeda(t.totalPrevisto)}</td><td class="num">${moeda(t.totalPago)}</td><td class="num">${moeda(t.totalSaldoAberto)}</td><td class="num">${moeda(t.totalMultas)}</td><td class="num">${moeda(t.totalLucro)}</td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <div class="sec-tit">Indicadores por mês</div>
            <div class="tablewrap" style="max-height: 60vh;">
                <table class="t">
                    <thead><tr>
                        <th>Período</th><th class="num">Contratos</th><th class="num">Ticket médio</th><th class="num">Vencidos</th><th class="num">Inadimplentes</th><th class="num">Taxa inadimpl.</th>
                        <th class="num">Vermelhos</th><th class="num">Valor perdido</th><th class="num">Clientes no mês</th><th class="num">Clientes ativos</th>
                    </tr></thead>
                    <tbody>
                        ${linhas.map(x => `<tr>
                            <td>${per(x.p)}</td><td class="num">${int(x.r.contratos)}</td><td class="num">${moeda(x.r.ticketMedio)}</td><td class="num">${int(x.r.vencidos)}</td><td class="num">${int(x.r.inadimplentes)}</td>
                            <td class="num ${x.r.taxaInadimplencia > .1 ? 'neg' : ''}">${pct(x.r.taxaInadimplencia)}</td><td class="num">${int(x.r.vermelhos)}</td><td class="num ${sinal(x.r.valorPerdido)}">${moeda(x.r.valorPerdido)}</td>
                            <td class="num">${int(x.r.clientesUnicos)}</td><td class="num">${int(x.ativos)}</td>
                        </tr>`).join('')}
                        <tr class="tot">
                            <td>Total filtrado</td><td class="num">${int(t.contratos)}</td><td class="num">${moeda(t.ticketMedio)}</td><td class="num">${int(t.vencidos)}</td><td class="num">${int(t.inadimplentes)}</td>
                            <td class="num">${pct(t.taxaInadimplencia)}</td><td class="num">${int(t.vermelhos)}</td><td class="num">${moeda(t.valorPerdido)}</td><td class="num">${int(t.clientesUnicos)}</td><td class="num">—</td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <div class="nota">Inadimplente = contrato vencido (passou da data final) sem as 20 diárias pagas. Vermelho = 90+ dias de atraso. Valor perdido = soma de (valor pago − emprestado) dos vermelhos. Clientes ativos = clientes únicos com contrato rodando em algum dia do mês.</div>`;
    }

    function paginaDiario(el) {
        const d = calcular(contratos());
        const e = d.entradas;
        el.innerHTML = `
            <div class="kpis">
                ${kpi('Entrada média por dia', moeda(e.mediaDiaria), e.diasFechados ? `${e.diasFechados} dias fechados` : 'nenhum dia fechado', true)}
                ${kpi('Entrada estimada no mês', moeda(e.totalEstimado), 'até ontem')}
                ${kpi('Entrada prevista no mês', moeda(e.totalPrevisto), 'soma das diárias')}
                ${kpi('Novos contratos no mês', int(e.totalNovos), moeda(e.totalEmprestado) + ' emprestados')}
            </div>
            <div class="card">
                <div class="card-h"><h3>Entradas por dia — ${perLongo(d.ref.mes)}</h3><span class="small muted">para outro mês, escolha no filtro Período</span></div>
                <div class="legend"><span><i style="background:var(--serie-2)"></i>Entrada estimada</span><span><i class="linha" style="background:var(--serie-1)"></i>Entrada prevista (diárias)</span></div>
                <div class="chartbox" style="height: 300px;"><canvas id="chDia" aria-label="Entradas por dia"></canvas></div>
            </div>
            <div class="sec-tit">Tabela do mês</div>
            <div class="tablewrap" style="max-height: 60vh;">
                <table class="t">
                    <thead><tr><th>Dia</th><th class="num">Novos contratos</th><th class="num">Valor emprestado</th><th class="num">Entrada prevista</th><th class="num">Entrada estimada</th><th class="num">% do previsto</th></tr></thead>
                    <tbody>
                        ${e.dias.map(x => { const fut = x.dia > e.diasFechados; return `<tr class="${fut ? 'futuro' : ''}">
                            <td>${String(x.dia).padStart(2, '0')}/${String(x.data.getMonth() + 1).padStart(2, '0')} <span class="muted">${SEMANA[x.data.getDay()]}</span></td>
                            <td class="num">${int(x.novosContratos)}</td><td class="num">${moeda(x.emprestado)}</td><td class="num">${moeda(x.entradaPrevista)}</td>
                            <td class="num">${fut ? '—' : moeda(x.entradaEstimada)}</td><td class="num">${fut || !x.entradaPrevista ? '—' : pct(x.entradaEstimada / x.entradaPrevista)}</td>
                        </tr>`; }).join('')}
                        <tr class="tot"><td>Total</td><td class="num">${int(e.totalNovos)}</td><td class="num">${moeda(e.totalEmprestado)}</td><td class="num">${moeda(e.totalPrevisto)}</td><td class="num">${moeda(e.totalEstimado)}</td><td class="num">—</td></tr>
                    </tbody>
                </table>
            </div>
            <div class="nota">A planilha não registra a data de cada pagamento: a entrada estimada considera que as diárias pagas (coluna Diárias) caíram em dias seguidos a partir da data inicial. Multas não entram na conta por dia. O dia de hoje fica de fora da média por ainda estar aberto.</div>`;
        grafico('chDia', 'bar', e.dias.map(x => String(x.dia).padStart(2, '0')), [
            { label: 'Entrada estimada', data: e.dias.map(x => x.dia > e.diasFechados ? null : x.entradaEstimada), cor: '--serie-2' },
            { label: 'Entrada prevista', data: e.dias.map(x => x.entradaPrevista), cor: '--serie-1', tipo: 'line' }
        ], moeda, moedaCurta);
    }

    function paginaCarteira(el) {
        const d = calcular(contratos());
        const busca = S.busca.trim().toLowerCase();
        const inad = d.lista.filter(c => c.inadimplente).sort((a, b) => b.atrasoDias - a.atrasoDias);
        const filtrados = busca ? inad.filter(c => c.cliente.toLowerCase().includes(busca) || c.cpf.includes(busca.replace(/\D/g, '') || '§')) : inad;
        const pill = c => c.status === 'COBRAR' ? '<span class="pill bad">Vermelho</span>' : (c.status === 'CLIENTE EM ACORDO' ? '<span class="pill wa">Acordo</span>' : '<span class="pill wa">Amarelado</span>');
        el.innerHTML = `
            <div class="kpis">
                ${kpi('Taxa de inadimplência', pct(d.tot.taxaInadimplencia), `${int(d.tot.inadimplentes)} de ${int(d.tot.vencidos)} vencidos`, true)}
                ${kpi('Taxa pelo valor', pct(d.tot.taxaInadimplenciaValor), moeda(d.tot.saldoInadimplente) + ' em aberto')}
                ${kpi('Vermelhos', int(d.tot.vermelhos), '90+ dias de atraso')}
                ${kpi('Valor perdido (vermelhos)', `<span class="${sinal(d.tot.valorPerdido)}">${moeda(d.tot.valorPerdido)}</span>`, 'pago − emprestado')}
            </div>
            <div class="cols-3">
                <div>
                    <div class="card-h"><h3>Contratos inadimplentes (${int(inad.length)})</h3>
                        <input class="ctl" id="busca" placeholder="Buscar cliente ou CPF" value="${esc(S.busca)}" style="width: 240px;">
                    </div>
                    <div class="tablewrap" style="max-height: 62vh;">
                        <table class="t">
                            <thead><tr><th>Cliente</th><th>Estado</th><th>Início</th><th>Vencimento</th><th class="num">Atraso</th><th class="num">Emprestado</th><th class="num">Pago</th><th class="num">Em aberto</th><th class="num">Diárias</th><th>Situação</th></tr></thead>
                            <tbody>
                                ${filtrados.slice(0, 400).map(c => `<tr>
                                    <td>${esc(c.cliente)}</td><td>${esc(c.arquivo.uf || '—')}</td><td>${data(c.inicio)}</td><td>${data(c.fim)}</td>
                                    <td class="num">${int(c.atrasoDias)} d</td><td class="num">${moeda(c.emprestado)}</td><td class="num">${moeda(c.pago)}</td>
                                    <td class="num">${moeda(Math.max(0, c.previsto - c.pago))}</td><td class="num">${c.diarias ?? '—'}</td><td>${pill(c)}</td>
                                </tr>`).join('') || '<tr><td colspan="10" class="muted">Nenhum contrato.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                    ${filtrados.length > 400 ? `<div class="nota">Mostrando 400 de ${int(filtrados.length)}. A lista completa vai no Excel.</div>` : ''}
                </div>
                <div class="card">
                    <div class="card-h"><h3>Status da carteira</h3></div>
                    ${statusHtml(d.tot)}
                </div>
            </div>`;
        const b = $('busca');
        b.oninput = () => { S.busca = b.value; const pos = b.selectionStart; paginaCarteira(el); const nb = $('busca'); nb.focus(); nb.setSelectionRange(pos, pos); };
    }

    function paginaPlanilhas(el) {
        const ufsOpcoes = sel => `<option value="">— escolher —</option>` + window.MAPA_BR.ESTADOS.slice().sort((a, b) => a.uf.localeCompare(b.uf)).map(e => `<option value="${e.uf}" ${sel === e.uf ? 'selected' : ''}>${e.uf} — ${esc(e.nome)}</option>`).join('');
        const paraConferir = S.arquivos.flatMap(a => a.alertas.map(x => ({ nome: a.nome, ...x })));
        el.innerHTML = `
            <div class="drop" id="drop" style="padding: 28px;">
                <b>Adicionar planilhas</b>
                <div class="small muted">Clique ou arraste. Uma planilha com o mesmo nome substitui a anterior.</div>
            </div>
            <div class="sec-tit">Planilhas carregadas</div>
            <div class="tablewrap">
                <table class="t">
                    <thead><tr><th>Arquivo</th><th>Estado</th><th class="num">Planilha Atual</th><th class="num">Histórico</th><th>Datas</th><th></th></tr></thead>
                    <tbody>
                        ${S.arquivos.map(a => {
                            const at = a.contratos.filter(c => c.base === 'atual').length, hi = a.contratos.length - at;
                            const ini = a.contratos.reduce((m, c) => !m || c.inicio < m ? c.inicio : m, null);
                            const fim = a.contratos.reduce((m, c) => !m || c.inicio > m ? c.inicio : m, null);
                            return `<tr>
                                <td>${esc(a.nome)}</td>
                                <td><select class="ctl" data-uf-arquivo="${a.id}">${ufsOpcoes(a.uf)}</select></td>
                                <td class="num">${int(at)}</td><td class="num">${int(hi)}</td>
                                <td>${ini ? `${data(ini)} a ${data(fim)}` : '—'}</td>
                                <td><button class="btn danger" data-remover="${a.id}">Remover</button></td>
                            </tr>`;
                        }).join('') || '<tr><td colspan="6" class="muted">Nenhuma planilha.</td></tr>'}
                    </tbody>
                </table>
            </div>
            ${paraConferir.length ? `
            <div class="sec-tit">Conferir na planilha (${int(paraConferir.length)})</div>
            <div class="nota" style="margin: 0 0 8px;">O painel não altera esses valores: corrija no Excel e envie o arquivo de novo.</div>
            <div class="tablewrap" style="max-height: 420px; overflow: auto;">
                <table class="t">
                    <thead><tr><th>Arquivo</th><th>Aba</th><th>Célula</th><th>O que parece errado</th></tr></thead>
                    <tbody>${paraConferir.map(x => `<tr><td>${esc(x.nome)}</td><td>${esc(x.aba)}</td><td>${esc(x.celula)}</td><td>${esc(x.motivo)}</td></tr>`).join('')}</tbody>
                </table>
            </div>` : ''}
            <div class="nota">As planilhas ficam guardadas só neste navegador (nada é enviado para a internet). O estado de cada arquivo define onde ele aparece no mapa.</div>
            ${S.arquivos.length ? '<button class="btn danger" id="limparTudo" style="margin-top: 16px;">Remover todas as planilhas</button>' : ''}`;
        ligarDrop();
        el.querySelectorAll('[data-uf-arquivo]').forEach(s => s.onchange = async () => {
            const a = S.arquivos.find(x => x.id === s.dataset.ufArquivo);
            a.uf = s.value;
            const salvos = await DB.todos().catch(() => []);
            const reg = salvos.find(x => x.id === a.id);
            if (reg) { reg.uf = a.uf; DB.salvar(reg).catch(() => {}); }
            render();
        });
        el.querySelectorAll('[data-remover]').forEach(b => b.onclick = async () => {
            S.arquivos = S.arquivos.filter(a => a.id !== b.dataset.remover);
            await DB.apagar(b.dataset.remover).catch(() => {});
            aposCarregar();
        });
        const lt = $('limparTudo');
        if (lt) lt.onclick = async () => { S.arquivos = []; await DB.limpar().catch(() => {}); aposCarregar(); };
    }

    const FMT_MOEDA = '"R$" #,##0.00;[Red]-"R$" #,##0.00';
    const FMT_PCT = '0.0%';
    const FMT_DATA = 'dd/mm/yyyy';

    function aba(cab, linhas, formatos, larguras) {
        const ws = XLSX.utils.aoa_to_sheet([cab, ...linhas], { cellDates: true });
        const range = XLSX.utils.decode_range(ws['!ref']);
        for (let R = 1; R <= range.e.r; R++) {
            formatos.forEach((fmt, C) => {
                const cell = fmt && ws[XLSX.utils.encode_cell({ r: R, c: C })];
                if (cell && (cell.t === 'n' || cell.t === 'd')) cell.z = fmt;
            });
        }
        ws['!cols'] = (larguras || cab.map(h => Math.max(12, String(h).length + 2))).map(w => ({ wch: w }));
        ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: range.e.r, c: range.e.c } }) };
        return ws;
    }

    function exportarExcel() {
        const k = S.filtro.corte;
        const escopos = [{ nome: 'TOTAL', uf: '', base: contratos() }];
        const aberta = planilhaAberta();
        if (!S.filtro.uf && !aberta) {
            const porUf = Calc.agrupar(contratos(), c => c.arquivo.uf || '');
            Object.keys(porUf).sort().forEach(uf => escopos.push({ nome: uf ? `${uf} - ${nomeUf(uf)}` : 'Sem estado', uf, base: porUf[uf] }));
        }
        const rel = escopos.map(e => ({ ...e, d: calcular(e.base) }));
        const ref = rel[0].d.ref;
        const wb = XLSX.utils.book_new();

        const cabR = ['Estado', 'Qtd Contratos', 'Ticket Médio', 'Total Emprestado', 'Total Previsto', 'Total Recebido', 'Saldo em Aberto', 'Multas', 'Lucro Real', 'Resultado Financeiro', `Emprest. (até dia ${k})`, `Pago (até dia ${k})`, 'Contratos Vencidos', 'Inadimplentes', 'Taxa Inadimplência', 'Taxa Inadimpl. (valor)', 'Vermelhos', 'Valor Perdido (Vermelhos)', `Clientes Atendidos ${ref.ano}`, `Clientes Ativos ${per(ref.mes)}`, `Entrada Média/Dia ${per(ref.mes)}`];
        const linR = rel.map(({ nome, d }) => { const t = d.tot, c = Calc.ateCorte(d.lista, k); return [nome, t.contratos, t.ticketMedio, t.totalEmprestado, t.totalPrevisto, t.totalPago, t.totalSaldoAberto, t.totalMultas, t.totalLucro, t.resultado, c.emprestado, c.pago, t.vencidos, t.inadimplentes, t.taxaInadimplencia, t.taxaInadimplenciaValor, t.vermelhos, t.valorPerdido, t.atendidosAno, t.ativosMes, d.entradas.mediaDiaria]; });
        const wsR = aba(cabR, linR, [null, null, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, null, null, FMT_PCT, FMT_PCT, null, FMT_MOEDA, null, null, FMT_MOEDA], cabR.map(h => Math.max(14, h.length + 2)));
        XLSX.utils.sheet_add_aoa(wsR, [[], [`Filtro: ${descricaoFiltro()}`], [`Dados até: ${data(S.dataRef)}`], [`Fechamento: até dia ${k}`]], { origin: -1 });
        XLSX.utils.book_append_sheet(wb, wsR, 'Resumo');

        const porPl = resumoPor(c => c.arquivo.id, contratos(), ref);
        const cabP = ['Planilha', 'Estado', 'Qtd Contratos', 'Ticket Médio', 'Total Emprestado', 'Total Previsto', 'Total Recebido', 'Saldo em Aberto', 'Multas', 'Lucro Real', `Emprest. (até dia ${k})`, `Pago (até dia ${k})`, 'Contratos Vencidos', 'Inadimplentes', 'Taxa Inadimplência', 'Vermelhos', 'Valor Perdido (Vermelhos)', `Clientes Ativos ${per(ref.mes)}`, `Entrada Média/Dia ${per(ref.mes)}`, 'Último Contrato', 'Células a Conferir'];
        const linP = S.arquivos.filter(a => porPl[a.id]).map(a => { const x = porPl[a.id]; return [nomeCurto(a.nome), a.uf, x.contratos, x.ticketMedio, x.totalEmprestado, x.totalPrevisto, x.totalPago, x.totalSaldoAberto, x.totalMultas, x.totalLucro, x.corte.emprestado, x.corte.pago, x.vencidos, x.inadimplentes, x.taxaInadimplencia, x.vermelhos, x.valorPerdido, x.ativosMes, x.entradaDia, x.ultimo, a.alertas.length]; }).sort((a, b) => b[4] - a[4]);
        XLSX.utils.book_append_sheet(wb, aba(cabP, linP, [null, null, null, ...Array(9).fill(FMT_MOEDA), null, null, FMT_PCT, null, FMT_MOEDA, null, FMT_MOEDA, FMT_DATA, null], [44, 8].concat(cabP.slice(2).map(h => Math.max(14, h.length + 2)))), 'Por planilha');

        const dias = [...new Set(CORTES_FIXOS.concat(k))].sort((a, b) => a - b);
        const cabC = ['Estado', 'Período'].concat(...dias.map(x => [`Contratos até ${x}`, `Emprest. até ${x}`, `Previsto até ${x}`, `Pago até ${x}`, `Lucro até ${x}`]));
        const linC = [];
        rel.forEach(({ nome, d }) => {
            d.periodos.forEach(p => linC.push([nome, per(p)].concat(...dias.map(x => { const c = Calc.ateCorte(d.grupos[p], x); return [c.contratos, c.emprestado, c.previsto, c.pago, c.lucro]; }))));
            linC.push([nome, 'TOTAL'].concat(...dias.map(x => { const c = Calc.ateCorte(d.lista, x); return [c.contratos, c.emprestado, c.previsto, c.pago, c.lucro]; })));
        });
        XLSX.utils.book_append_sheet(wb, aba(cabC, linC, [null, null].concat(...dias.map(() => [null, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA]))), 'Fechamento por dia');

        const cabM = ['Estado', 'Período', 'Qtd Contratos', 'Ticket Médio', 'Total Emprestado', 'Total Previsto', 'Total Pago', 'Saldo Aberto', 'Multas', 'Lucro Real', 'Vencidos', 'Inadimplentes', 'Taxa Inadimplência', 'Vermelhos', 'Valor Perdido', 'Clientes no Mês', 'Clientes Ativos'];
        const linM = [];
        rel.forEach(({ nome, d }) => d.porMes.forEach(x => linM.push([nome, per(x.p), x.r.contratos, x.r.ticketMedio, x.r.totalEmprestado, x.r.totalPrevisto, x.r.totalPago, x.r.totalSaldoAberto, x.r.totalMultas, x.r.totalLucro, x.r.vencidos, x.r.inadimplentes, x.r.taxaInadimplencia, x.r.vermelhos, x.r.valorPerdido, x.r.clientesUnicos, x.ativos])));
        XLSX.utils.book_append_sheet(wb, aba(cabM, linM, [null, null, null, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, null, null, FMT_PCT, null, FMT_MOEDA, null, null]), 'Por mês');

        const cabD = ['Estado', 'Data', 'Novos Contratos', 'Valor Emprestado', 'Entrada Prevista (Diárias)', 'Entrada Estimada'];
        const linD = [];
        rel.forEach(({ nome, d }) => d.entradas.dias.forEach(x => linD.push([nome, x.data, x.novosContratos, x.emprestado, x.entradaPrevista, x.dia > d.entradas.diasFechados ? null : x.entradaEstimada])));
        XLSX.utils.book_append_sheet(wb, aba(cabD, linD, [null, FMT_DATA, null, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA], [18, 12, 16, 18, 24, 18]), `Por dia ${MESES[+ref.mes.slice(5) - 1]}-${ref.mes.slice(0, 4)}`);

        const cabK = ['Estado', 'Base', 'Cliente', 'CPF', 'Data Inicial', 'Data Final', 'Empréstimo', 'Total à Pagar', 'Valor Pago', 'Pago − Emprestado', 'Saldo em Aberto', 'Diárias Pagas', 'Dias de Atraso', 'Situação', 'Observação'];
        const fmtK = [null, null, null, null, FMT_DATA, FMT_DATA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, FMT_MOEDA, null, null, null, null];
        const largK = [8, 14, 36, 16, 12, 12, 14, 14, 14, 18, 16, 13, 14, 20, 30];
        const cpf = s => s.length === 11 ? s.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : s;
        const linhaK = c => [c.arquivo.uf || '', c.base === 'atual' ? 'Planilha Atual' : 'Histórico', c.cliente, cpf(c.cpf), c.inicio, c.fim, c.emprestado, c.previsto, c.pago, c.pago - c.emprestado, Math.max(0, c.previsto - c.pago), c.diarias, c.inadimplente ? c.atrasoDias : 0, STATUS_INFO[c.status].nome, c.observacao];
        const d0 = rel[0].d;
        XLSX.utils.book_append_sheet(wb, aba(cabK, d0.lista.filter(c => c.inadimplente).sort((a, b) => b.atrasoDias - a.atrasoDias).map(linhaK), fmtK, largK), 'Inadimplentes');
        XLSX.utils.book_append_sheet(wb, aba(cabK, Calc.contratosAtivosNoMes(d0.base, ref.mes).sort((a, b) => (a.arquivo.uf || '').localeCompare(b.arquivo.uf || '') || a.cliente.localeCompare(b.cliente) || a.inicio - b.inicio).map(linhaK), fmtK, largK), `Ativos ${MESES[+ref.mes.slice(5) - 1]}-${ref.mes.slice(0, 4)}`);
        XLSX.utils.book_append_sheet(wb, aba(cabK, d0.lista.slice().sort((a, b) => a.inicio - b.inicio).map(linhaK), fmtK, largK), 'Contratos');

        const partes = ['Fechamento', data(S.dataRef).replace(/\//g, '-'), `dia${k}`];
        if (aberta) partes.push(nomeCurto(aberta.nome).replace(/[\\/:*?"<>|]/g, '-'));
        else if (S.filtro.uf) partes.push(S.filtro.uf);
        if (S.filtro.periodo) partes.push(S.filtro.periodo.replace('ano:', ''));
        XLSX.writeFile(wb, partes.join('_') + '.xlsx', { compression: true });
    }

    function ligarEventos() {
        document.addEventListener('click', e => {
            const pg = e.target.closest('[data-pg]');
            if (pg) { S.pagina = pg.dataset.pg; localStorage.setItem('pagina', S.pagina); S.busca = ''; S.planilha = ''; render(); $('conteudo').scrollTop = 0; return; }
            const m = e.target.closest('[data-metrica]');
            if (m) { S.metricaMapa = m.dataset.metrica; render(); }
        });
        $('fEstado').onchange = e => { S.filtro.uf = e.target.value; render(); };
        $('fPeriodo').onchange = e => { S.filtro.periodo = e.target.value; render(); };
        $('fBase').onclick = e => { const b = e.target.closest('button'); if (b) { S.filtro.base = b.dataset.v; render(); } };
        $('fCorte').onclick = e => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.dataset.v === 'outro') { S.corteOutro = true; render(); $('fCorteOutro').focus(); return; }
            S.corteOutro = false;
            S.filtro.corte = +b.dataset.v;
            localStorage.setItem('corte', S.filtro.corte);
            render();
        };
        $('fCorteOutro').onchange = e => {
            const v = Math.min(31, Math.max(1, parseInt(e.target.value, 10) || 1));
            S.filtro.corte = v;
            localStorage.setItem('corte', v);
            render();
        };
        $('fileInput').onchange = e => { if (e.target.files.length) adicionarArquivos(e.target.files); e.target.value = ''; };
        $('btnExcel').onclick = exportarExcel;
        $('btnTema').onclick = () => {
            const escuro = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
            document.documentElement.dataset.theme = escuro ? 'light' : 'dark';
            localStorage.setItem('tema', document.documentElement.dataset.theme);
            render();
        };
    }

    async function iniciar() {
        const corte = parseInt(localStorage.getItem('corte'), 10);
        if (corte) { S.filtro.corte = corte; S.corteOutro = !CORTES_FIXOS.includes(corte); }
        ligarEventos();
        try {
            const salvos = await DB.todos();
            for (const [i, reg] of (salvos || []).entries()) {
                try {
                    if (!reg.leitura || reg.leitura.versao !== VERSAO_LEITOR) await progresso(`Lendo planilha ${i + 1} de ${salvos.length}…`);
                    if (!reg.uf) reg.uf = detectarUf(reg.nome);
                    if (carregarArquivo(reg)) await DB.salvar(reg);
                } catch (e) { console.error('Planilha guardada ilegível', reg.nome, e); }
            }
        } catch (e) { console.warn('Sem armazenamento local', e); }
        $('loading').classList.remove('on');
        aposCarregar();
    }

    window.Fechamento = { S, exportarExcel, render };
    document.addEventListener('DOMContentLoaded', iniciar);
})();
