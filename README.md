# Ponto Inova

Controle de ponto com autoatendimento para o colaborador e painel para gestores e RH. As regras da CLT são parâmetros com data de vigência, editáveis pelo RH.

Precisa só do Node.js 22.13 ou mais novo. Não há dependências para instalar.

## Rodar

Demonstração com dados fictícios em http://localhost:3000 (os acessos aparecem no terminal):

```bash
npm run demo
```

Uso real. No primeiro início, o terminal mostra a senha provisória do RH:

```bash
ADMIN_EMAIL=rh@suaempresa.com.br EMPRESA="Sua Empresa" npm start
```

| Variável | Padrão | Para quê |
| --- | --- | --- |
| `PORT` | `3000` | Porta HTTP |
| `BANCO` | `data/ponto.db` | Arquivo SQLite. Faça backup dele |
| `ADMIN_EMAIL`, `ADMIN_SENHA`, `EMPRESA`, `FUSO` | | Usadas só na criação do banco |
| `COOKIE_SECURE` | | Use `1` em produção, atrás de um proxy com HTTPS |

Testes: `npm test`. Demonstração estática em `dist/`: `npm run build:demo`.

## O que cada perfil faz

- **Colaborador:** registra o ponto e recebe comprovante; vê espelho, banco de horas e escala; pede ajuste, folga, férias, atestado e licença; confirma o espelho do mês.
- **Gestor:** acompanha a equipe ao vivo, aprova ajustes e folgas do banco, monta escalas e recebe alertas. Não vê o motivo nem o anexo de atestados.
- **RH:** tudo isso para toda a empresa, mais cadastro, jornadas, regras, feriados, lançamentos no banco, fechamento, CSV para a folha e auditoria.

Ninguém aprova o próprio pedido.

## Como o cálculo funciona

- Regras em `core/regras.js`, cálculo em `core/clt.js` (funções puras), permissões e fluxos em `core/servico.js`.
- Cada versão de regras vale de uma data em diante. A EC 141/2026 (42h e dois repousos desde 16/12/2026; 40h desde 16/12/2027) e a Lei 15.371/2026 já vêm programadas.
- Tolerância de 5 min por marcação e 10 no dia; passou disso, conta tudo.
- No banco de horas entram até 2h extras por dia; o excedente é pago. Créditos vencidos saem do saldo e vão para pagamento.
- Trabalho em repouso ou feriado vai a 100%. Na 12x36, o feriado já é compensado.
- Hora noturna reduzida, intervalo suprimido e descanso entre jornadas são apurados separadamente.
- O registro nunca é bloqueado. Marcações não podem ser alteradas nem apagadas; ajustes ficam ao lado do original.
- Turnos que viram a noite pertencem ao dia em que começaram.

## Antes de usar em produção

- **Portaria MTP 671/2021:** o sistema não está homologado como REP-P. Faltam o registro no INPI, os arquivos AFD e AEJ no leiaute oficial, o CPF no cadastro e o comprovante em PDF com assinatura eletrônica.
- **Validação jurídica:** confira os parâmetros com o jurídico e a sua convenção coletiva. A EC 141/2026 foi parametrizada a partir de fontes secundárias, e há ações sobre ela no STF.
- **Fora do escopo atual:** cálculo em reais, regras de menores de 18 anos, regras diferentes por sindicato na mesma empresa, estabilidades e verbas rescisórias. O repouso perdido por falta é só sinalizado no CSV.
- O servidor foi pensado para um único processo por banco de dados.
