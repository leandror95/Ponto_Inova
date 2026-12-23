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

Uso real. No primeiro início, o terminal mostra a senha provisória do administrador, que entra tanto no primeiro cliente quanto na plataforma:

```bash
ADMIN_EMAIL=admin@suaempresa.com.br EMPRESA="Sua Empresa" npm start
```

| Variável | Padrão | Para quê |
| --- | --- | --- |
| `PORT` | `3000` | Porta HTTP |
| `DADOS` | `data/` | Pasta dos bancos: `plataforma.db` e um arquivo por cliente em `clientes/`. Faça backup da pasta inteira |
| `BANCO` | `data/ponto.db` | Só para instalações antigas: esse arquivo vira o primeiro cliente, sem sair do lugar |
| `ADMIN_EMAIL`, `ADMIN_SENHA`, `EMPRESA`, `FUSO` | | Usadas só no primeiro início |
| `COOKIE_SECURE` | | Use `1` em produção, atrás de um proxy com HTTPS |

Testes: `npm test`. Demonstração estática em `dist/demo`: `npm run build:demo`.

Para mexer na interface, deixe o servidor na porta 3000 e rode `npm run dev` em outro terminal. As telas ficam em `web/src/telas`, e os componentes do shadcn em `web/src/components/ui`.

## Clientes, empresas e estrutura

- **Plataforma:** cria clientes, suspende e cadastra os administradores de cada um. Não vê os dados deles.
- **Cliente:** tem banco de dados, usuários e senhas próprios. Quem tem acesso a mais de um, com a mesma senha, troca pelo topo do menu sem entrar de novo.
- **Empresa:** cada CNPJ do cliente. Cada colaborador fica em uma, e a folha é calculada e fechada por empresa, com a tributação dela (Simples, RAT, terceiros). O ponto fecha uma vez por mês para todas.
- **Áreas, centros de custo e organograma:** o centro vem da área ou de um rateio por pessoa, e a folha fechada guarda a divisão. No organograma, arrastar uma caixa muda o gestor ou a área.

Os bancos ficam abertos em memória em um único processo: dimensionado para dezenas de clientes, não para milhares.

## Acessos

Três níveis: o **administrador da plataforma** cadastra os administradores dos clientes; o **administrador do cliente** cadastra os operadores; o **operador** vê só o que foi liberado.

Em **Administração > Acessos**, quem tem permissão cadastra usuários e define o que cada um vê no menu e quais botões usa.

- **Perfis prontos:** Colaborador (só os próprios dados), Gestor (a equipe) RH (operação inteira, sem mexer em acessos) e Administrador (tudo). Só o Administrador não pode ser editado.
- **Perfis próprios:** crie quantos precisar, por exemplo um contador que só consulta a folha.
- **Personalizado:** uma pessoa pode ter telas e botões diferentes do perfil dela.
- **Usuário sem vínculo:** contador, sócio ou auditor. Tem login, mas não registra ponto nem entra na folha.
- **Alcance:** os próprios dados, a equipe que gerencia ou todos os colaboradores. Não há restrição por empresa dentro do mesmo cliente.

O catálogo de telas, botões e a permissão exigida por cada ação da API ficam em `core/acessos.js`. O menu e os botões leem o mesmo arquivo, e o servidor confere a permissão a cada ação: esconder o botão não é a proteção. "Baixar planilha" é a exceção, porque os dados já estão na tela de quem pode consultá-la.

Ninguém muda o próprio acesso, concede mais do que tem ou deixa a empresa sem um administrador. Ninguém aprova o próprio pedido. Motivo e anexo de atestado só aparecem para quem decide atestados. As mudanças ficam na auditoria, e as entradas no sistema ficam guardadas por 180 dias.

## Apps

- **Ponto:** registro, espelho, banco de horas, escalas, aprovações, alertas da CLT, cerca virtual, jornadas, regras e fechamento.
- **Folha:** folha mensal, adiantamento, 13º em duas parcelas, férias, rescisão com simulação, contratos e histórico de salário, reajuste coletivo, lançamentos parcelados, verbas próprias, tabelas por vigência, guias para conferência e CSV.
- **Pessoas:** indicadores, colaboradores, dependentes (IRRF, salário-família e benefícios, com pedido pelo próprio colaborador), controle de férias, comunicados e documentos com ciência.
- **Administração:** acessos, perfis e auditoria.

## Jornadas e escalas por planilha

Em **Jornadas** e **Escalas**, o botão **Importar** aceita `.xlsx`, `.csv` ou células coladas do Excel. Baixe o modelo na própria janela. Nada é gravado antes da conferência, e uma linha com erro impede a gravação inteira.

- **Jornadas:** uma linha por dia ou faixa (`seg a sex`, `sab`, `12x36`), com entrada, intervalo e saída, ou `DSR`/`Folga` na coluna Tipo.
- **Escalas:** matrícula ou e-mail, data e horários; ou só o nome da jornada, que passa a valer a partir da data. A escala da semana pode ser baixada, editada e reenviada: linhas iguais não mudam nada.
- **Cadastrar escala:** o mesmo turno para várias pessoas e um período, por dia da semana ou ciclo (5x2, 4x2, 5x1).

## Verbas e fórmulas

Em **Folha > Verbas**, cada verba tem um código próprio, inclusive as do sistema. Uma fórmula calcula o valor a partir de outras: com o salário no código 5, a pensão de 30% é `V5 * 30%`.

- **Escrita:** `V5` ou `verba 5`, `+ - * / ( )`, porcentagem, `min`, `max`, `arredondar`, `se(V5 > 3000; 100; 50)` e bases como `PROVENTOS`, `INSS` e `BASE_IRRF`. Exemplo sobre o líquido: `30% de (PROVENTOS - INSS - IRRF)`.
- **Ambiguidade:** `V5 - 30%` é recusado, porque pode ser 30% do valor ou o valor menos 30%. A tela oferece as duas contas.
- **Quem recebe:** só quem tem lançamento da verba (com fórmula própria, se precisar) ou todos.
- **Onde vale:** folha mensal e rescisão, em que o saldo de salário conta como a verba do salário. Adiantamento, férias e 13º não usam fórmulas.
- Uma fórmula com erro impede fechar a folha. Mudar um código não quebra as fórmulas, e folhas fechadas não mudam.

O analisador fica em `core/formula.js` e não executa código.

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
