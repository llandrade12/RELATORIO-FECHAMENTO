# Relatório de Fechamento

Painel de fechamento de empréstimos. Junta os antigos RELATORIO9, RELATORIO11 e RELATORIO12 em um só sistema: o dia de corte (9, 11, 12 ou outro) é escolhido no filtro **Fechamento**.

## Como usar

Abra o site e envie as planilhas Excel (uma por estado, com as abas **Planilha Atual** e **Historico**). O estado é reconhecido pelo nome do arquivo e pode ser corrigido na tela **Planilhas**. As planilhas ficam guardadas só no navegador; nada é enviado para servidor.

## Telas

- **Painel**: financeiro, indicadores de fechamento (contratos, ticket médio, inadimplência, valor perdido, clientes atendidos no ano, clientes ativos no mês, entrada por dia), comparativo dos dias de corte, gráficos e mapa.
- **Por região**: mapa do Brasil por estado e totais por região.
- **Por planilha**: comparativo de todos os arquivos; clicando em um, abre o relatório completo só dele (e o Excel sai só com ele).
- **Por mês**, **Entradas por dia**, **Carteira e inadimplência**, **Planilhas**.
- **Extrair em Excel**: resumo, fechamento por dia de corte, por mês, por dia, inadimplentes, clientes ativos e contratos.

## Regras

- Inadimplente: contrato vencido (passou da data final) sem as 20 diárias pagas.
- Vermelho: 90 dias ou mais após a data final sem as 20 diárias (mesma regra da cor na planilha).
- Valor perdido: soma de (valor pago − emprestado) dos vermelhos.
- Entrada por dia: estimada, pois a planilha não registra a data de cada pagamento.

## Rodar localmente

```
python3 -m http.server 3210
```

e abra http://127.0.0.1:3210/

Mapa do Brasil: [@svg-maps/brazil](https://github.com/VictorCazanave/svg-maps), de Victor Cazanave, licença CC BY 4.0. A versão anterior (tela única) está em `versao-anterior/`.
