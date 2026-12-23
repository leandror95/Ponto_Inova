# Inova RH

Suíte de RH com três apps no mesmo login e cadastro: **Ponto**, **Folha** e **Pessoas**. As regras da CLT e as tabelas da folha são parâmetros com data de vigência, editáveis pelo RH.

Interface em React com shadcn/ui, Tailwind e Vite. O servidor precisa só do Node.js 22.13 ou mais novo.

## Rodar

Instale as dependências da interface e compile (uma vez, e de novo quando a interface mudar):

```bash
npm install
```

```bash
npm run build
```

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

Testes: `npm test`. Demonstração estática em `dist/demo`: `npm run build:demo`.

Para mexer na interface, deixe o servidor na porta 3000 e rode `npm run dev` em outro terminal. As telas ficam em `web/src/telas`, e os componentes do shadcn em `web/src/components/ui`.

## O que cada perfil faz

- **Colaborador:** registra o ponto e recebe comprovante; vê espelho, banco de horas e escala; pede ajuste, folga, férias, atestado e licença; confirma o espelho do mês.
- **Gestor:** acompanha a equipe ao vivo, aprova ajustes e folgas do banco, monta escalas e recebe alertas. Não vê o motivo nem o anexo de atestados.
- **RH:** tudo isso para toda a empresa, mais cadastro, jornadas, regras, feriados, lançamentos no banco, fechamento, CSV para a folha e auditoria.

Ninguém aprova o próprio pedido. Só o RH vê salários; cada pessoa vê os próprios holerites.

## Apps

- **Ponto:** registro, espelho, banco de horas, escalas, aprovações, alertas da CLT, cerca virtual, jornadas, regras e fechamento.
- **Folha:** folha mensal, adiantamento, 13º em duas parcelas, férias, rescisão com simulação, contratos e histórico de salário, reajuste coletivo, lançamentos parcelados, verbas próprias, tabelas por vigência, guias para conferência e CSV.
- **Pessoas:** indicadores, colaboradores, controle de férias, comunicados e documentos com ciência, auditoria.

## Folha

- Cálculo em `core/folha.js` (funções puras, em centavos); fluxos em `core/suite.js`; telas em `web/src/telas/folha.jsx`.
- A folha mensal só fecha com o ponto do mês fechado. Com a folha fechada, o ponto não reabre.
- Tabelas de 2026 já cadastradas. **Cadastre as de 2027 em Tabelas e encargos** quando forem publicadas; o sistema avisa enquanto faltarem.
- As guias são para conferência. O recolhimento oficial depende do eSocial, da DCTFWeb e do FGTS Digital, que não estão integrados.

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
- **Fora do escopo atual:** eSocial, arquivo bancário CNAB, PLR, pensão calculada por percentual, férias coletivas, regras de menores de 18 anos, regras diferentes por sindicato na mesma empresa e estabilidades.
- **Folha:** valide verbas, incidências e tabelas com um contador antes do primeiro pagamento. As tabelas vieram de fontes secundárias.
- O servidor foi pensado para um único processo por banco de dados.
