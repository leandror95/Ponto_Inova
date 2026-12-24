# Ponto integrado à folha: projeto de reestruturação

Este documento traz os quatro entregáveis pedidos: navegação por perfil, modelo de dados, fluxo de fechamento e as duas telas de configuração. Ele parte do sistema que já existe no repositório e marca o que está pronto, o que muda e o que é novo.

As referências legais vieram de conhecimento geral e de fontes secundárias. O jurídico ou o contador deve conferi-las antes da implantação.

## 1. Decisões principais

1. **Apurar uma vez, em itens.** Cada dia gera uma lista de eventos (`HE_50_NOTURNA`, 120 min). Espelho, banco de horas, folha e arquivos legais leem essa mesma lista. Hoje existem só totais (`he50`, `he100`, `noturno`), e por isso não há como auditar a composição.
2. **Três módulos com contrato entre eles.** O coletor só grava batidas. O motor só calcula. O adaptador só traduz eventos em rubricas. Nenhum acessa os dados internos do outro.
3. **Regra é dado com vigência.** Toda política tem data de início e nunca altera período fechado.
4. **Fechar é congelar.** O fechamento guarda os eventos e a versão das regras usadas. Reabrir cria uma nova versão, sem apagar a anterior.

### Pontos da especificação que precisam de ajuste

| Pedido | Ajuste proposto | Motivo |
| --- | --- | --- |
| Sobreaviso e prontidão junto das verbas indenizatórias | Tratar como verba **salarial**: 1/3 da hora no sobreaviso, 2/3 na prontidão | CLT art. 244, aplicado por analogia, e Súmula 428 do TST. Só o intervalo suprimido é indenizatório (CLT art. 71 §4º) |
| Gatilho de aprovação prévia da hora extra | A falta de aprovação gera alerta e fila para o gestor. **Nunca impede a batida nem apaga a hora** | A Portaria 671 veda restringir a marcação, e hora trabalhada é devida |
| Arredondamento de batidas | Não arredondar. Aplicar só a tolerância legal | Arredondar altera a marcação e tende a gerar passivo |
| Batida duplicada em menos de 2 min | Manter a original e criar um tratamento "desconsiderada", com motivo automático e reversível | Imutabilidade do registro |
| Descontar DSR por atraso | Vir desligado. Por falta injustificada, ligado | Lei 605/49 art. 6º fala em jornada semanal não cumprida; o desconto por atraso é controverso |
| Administrador com acesso total | Separar **parametrizar** de **ver salários e fechar folha** | Quem define a regra não deve ser quem processa o pagamento |

### Falha encontrada e corrigida na Fase 1

A hora extra feita à noite era paga como `hora × 1,50` mais 20% da hora simples, ou 1,70. Pela OJ 97 da SDI-1 do TST, o adicional noturno integra a base da extra: `hora × 1,20 × 1,50`, ou **1,80**. O sistema pagava a menos nesse caso. Desde a Fase 1, a extra diurna e a noturna são separadas e a base inclui o adicional. Meses já fechados não foram recalculados.

## 2. Módulos e navegação

```mermaid
flowchart LR
  W[Web e celular] --> C
  R[Relógios e APIs] --> C
  P[Importação] --> C
  C[Coletor de batidas] -->|batidas imutáveis| M[Motor de apuração]
  T[Tratamentos aprovados] --> M
  K[Regras com vigência] --> M
  M -->|eventos por dia| E[Espelho e banco]
  M -->|eventos do período| F[Fechamento]
  F -->|versão congelada| A[Adaptador de folha]
  D[De-para de rubricas] --> A
  A --> I[Folha interna]
  A --> X[Sistema externo]
  C -.-> L[AFD]
  M -.-> J[AEJ]
```

| Módulo | Responsabilidade | Não pode |
| --- | --- | --- |
| Coletor | Validar origem, numerar (NSR), encadear o hash, emitir comprovante e AFD | Calcular ou alterar batida |
| Motor | Função pura: batidas, tratamentos, escala e regras viram eventos | Ler salário ou rubrica |
| Banco de horas | Livro de créditos e débitos, vencimento e teto | Recalcular o dia |
| Fechamento | Estados, validações, versões e diferenças retroativas | Mudar evento |
| Adaptador | De-para, prévia, envio e confirmação | Mudar quantidade de horas |

### Menu e rotas por perfil

| Colaborador `/eu` | Gestor `/equipe` | RH `/rh` | Administrador `/admin` |
| --- | --- | --- | --- |
| Hoje (registrar) | Painel da equipe | Visão geral | Saúde do sistema |
| Espelho desmembrado | Aprovações | Inconsistências | Regras de ponto |
| Banco de horas | Alertas de jornada | Pendências por gestor | Eventos e faixas de extra |
| Solicitações | Espelhos da equipe | Escalas, férias e feriados | Banco de horas |
| Minha escala | Banco da equipe | Fechamento | De-para de rubricas |
| Holerites | Escala da equipe | Prévia e envio à folha | Empresas, filiais e sindicatos |
| | | Arquivos legais | Integrações e chaves |
| | | | Acessos, auditoria e retenção |

Gestor e RH que têm vínculo também veem o menu do colaborador. As rotas de cada perfil são carregadas em separado, mas a barreira real é a conferência no servidor, feita a cada ação.

### Permissões críticas

| Ação | Colaborador | Gestor | RH | Administrador |
| --- | :-: | :-: | :-: | :-: |
| Registrar o próprio ponto | Sim | Sim | Sim | Se tiver vínculo |
| Alterar batida original | Não | Não | Não | Não |
| Pedir ajuste | Próprio | Próprio | Próprio | Próprio |
| Aprovar ajuste | Não | Equipe direta | Exceções finais | Não |
| Aprovar o próprio pedido | Não | Não | Não | Não |
| Ver o motivo de atestado | Próprio | Não | Sim | Não |
| Fechar e reabrir a competência | Não | Não | Sim | Só reabrir |
| Enviar à folha | Não | Não | Sim | Não |
| Mudar regras, faixas e de-para | Não | Não | **Só consulta** | Sim |
| Ver salários | Próprio | Não | Sim | Não por padrão |
| Gerir chaves e integrações | Não | Não | Não | Sim |

**Mudança em relação a hoje:** o RH edita regras e o Administrador vê tudo. No novo desenho, o RH passa a consultar as regras e o Administrador perde salários e fechamento da folha por padrão. Empresa pequena, em que a mesma pessoa faz os dois papéis, acumula os dois perfis, e isso fica registrado na auditoria.

## 3. Motor de apuração

### Ordem do cálculo

1. Montar o dia: escala, feriado, afastamento e batidas tratadas.
2. Medir o relógio e separar diurno e noturno.
3. Aplicar a hora ficta: minutos noturnos × 60 ÷ 52,5. Guardar a diferença.
4. Comparar com o previsto e aplicar a tolerância (5 min por batida, 10 no dia).
5. Distribuir as extras nas faixas do tipo de dia, na ordem em que aconteceram.
6. Destinar cada faixa ao banco (com fator) ou à folha.
7. Apurar atrasos, faltas, DSR, intervalos e descanso entre jornadas.
8. Conferir as somas. Se não baterem, o dia vira inconsistência e não fecha.

### Catálogo de eventos

`{p}` é o percentual da faixa e `{t}` é o turno (`DIURNA` ou `NOTURNA`). O tipo de dia (útil, sábado, domingo, feriado) é um campo do evento.

| Grupo | Evento | Unidade | Vai para a folha |
| --- | --- | --- | --- |
| Normais | `NORMAL_DIURNA`, `NORMAL_NOTURNA` | Horas | Informativo |
| Extras | `HE_{p}_{t}` | Horas | Provento |
| Noturno | `ADC_NOTURNO` (só sobre horas normais noturnas) | Horas | Provento |
| Noturno | `NOTURNA_RELOGIO`, `HORA_REDUZIDA` | Horas | Informativo, para auditoria |
| Banco | `BANCO_CREDITO`, `BANCO_DEBITO` | Horas | Não |
| Banco | `BANCO_HORAS_VENCIDO`, `BANCO_EXCEDENTE_TETO` | Horas | Provento |
| Ausências | `ATRASO_TOLERADO` | Horas | Informativo |
| Ausências | `ATRASO`, `SAIDA_ANTECIPADA` | Horas | Desconto |
| Ausências | `FALTA_INJUST`, `DSR_PERDIDO` | Dias | Desconto |
| Ausências | `FALTA_JUST`, `ABONO` | Horas ou dias | Informativo |
| Indenizatórias | `INTRAJORNADA_SUPRIMIDA`, `INTERJORNADA_SUPRIMIDA` | Horas | Provento |
| À disposição | `SOBREAVISO`, `PRONTIDAO` | Horas | Provento |

O reflexo das extras no DSR é valor, e não hora. Quem calcula é a folha.

### Exemplo de um dia

Escala das 13:00 às 22:00, com uma hora de intervalo. Trabalho das 13:00 às 17:00 e das 18:00 às 00:30. Faixas: primeiras 2h com 50%, excedente com 75%. Pessoa sem banco de horas.

| Medida | Minutos | Conta |
| --- | ---: | --- |
| Relógio total | 630 | 240 + 390 |
| Normal diurna | 480 | 13:00 às 17:00 e 18:00 às 22:00 |
| Noturna no relógio | 150 | 22:00 às 00:30 |
| Hora reduzida (diferença) | 21 | 150 × 60 ÷ 52,5 = 171; 171 − 150 |
| `HE_50_NOTURNA` | 120 | Primeira faixa |
| `HE_75_NOTURNA` | 51 | 171 − 120 |
| `ADC_NOTURNO` | 0 | Toda a noite é extra; o adicional já está na base dela |

Com hora de R$ 20,00: `2,00 × 20 × 1,20 × 1,50 = R$ 72,00` e `0,85 × 20 × 1,20 × 1,75 = R$ 35,70`. Total: **R$ 107,70**. O dia também gera dois alertas: mais de 2h extras e mais de 10h de trabalho.

Este caso está nos testes automáticos (`test/desmembramento.test.js`), do dia apurado até o valor no holerite.

### Somas que precisam bater

- Trabalhado = relógio + hora reduzida.
- Trabalhado = normais + extras + excesso tolerado.
- Extras = origem do crédito no banco + extras pagas.
- Previsto = normais + atrasos + faltas + horas abonadas + débitos no banco + atraso tolerado.
- `HORA_REDUZIDA` já está dentro das horas noturnas. Se a folha externa exigir rubrica própria, as noturnas saem no valor de relógio, para não pagar em dobro.

## 4. Modelo de dados

Tabelas novas ou alteradas. Todas têm `id`; as de cadastro também têm `criado_em` e `criado_por`. Cada cliente mantém o próprio banco. Duração é sempre em minutos inteiros e dinheiro, em centavos.

```mermaid
erDiagram
  SINDICATO ||--o{ POLITICA : define
  POLITICA ||--o{ POLITICA_FAIXA : tem
  ESCALA ||--o{ VINCULO_ESCALA : usada_em
  COLABORADOR ||--o{ VINCULO_ESCALA : cumpre
  COLABORADOR ||--o{ BATIDA : registra
  BATIDA ||--o{ TRATAMENTO : recebe
  COLABORADOR ||--o{ APURACAO_DIA : tem
  APURACAO_DIA ||--|{ APURACAO_ITEM : desmembra
  EVENTO ||--o{ APURACAO_ITEM : classifica
  EVENTO ||--o{ DE_PARA : mapeia
  RUBRICA ||--o{ DE_PARA : recebe
  COMPETENCIA ||--o{ COMPETENCIA_VERSAO : congela
  COMPETENCIA_VERSAO ||--|{ APURACAO_DIA : contem
  COMPETENCIA_VERSAO ||--o{ LOTE_FOLHA : gera
```

### Escalas e regras

| Tabela | Campos principais |
| --- | --- |
| `escala` | código, nome, empresa, tipo (`semanal`, `12x36`, `ciclo`, `flexivel`, `turno_ininterrupto`), horários |
| `vinculo_escala` | colaborador, escala, de, âncora do ciclo |
| `sindicato` | nome, CNPJ, instrumento coletivo, vigência |
| `politica` | nome, alvo (`empresa`, `sindicato`, `area`, `colaborador`), alvo_id, de, motivo, valores |
| `politica_faixa` | política, tipo de dia, turno, ordem, até (min), destino (`banco`, `pagar`), percentual, fator |

Vale a política mais específica: colaborador, área, sindicato, empresa e, por fim, o padrão legal.

### Batidas e tratamentos

```sql
CREATE TABLE batida (                 -- só inclusão, garantida por gatilho
  id TEXT PRIMARY KEY, nsr INTEGER UNIQUE NOT NULL, colaborador_id TEXT NOT NULL,
  instante_utc TEXT NOT NULL, fuso TEXT NOT NULL,
  origem TEXT NOT NULL CHECK (origem IN ('web','celular','relogio','api')),
  dispositivo_id TEXT, latitude REAL, longitude REAL,
  hash_anterior TEXT NOT NULL, hash TEXT NOT NULL
);
CREATE TABLE tratamento (             -- só inclusão; desfazer é outro tratamento
  id TEXT PRIMARY KEY, colaborador_id TEXT NOT NULL, dia TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('incluir','desconsiderar','pre_assinalar','anular')),
  batida_id TEXT REFERENCES batida, anula_id TEXT REFERENCES tratamento,
  instante_utc TEXT, motivo TEXT NOT NULL, anexo_id TEXT,
  solicitacao_id TEXT, autor_id TEXT NOT NULL, criado_em TEXT NOT NULL
);
```

### Apuração desmembrada

```sql
CREATE TABLE apuracao_dia (
  id TEXT PRIMARY KEY, colaborador_id TEXT NOT NULL, dia TEXT NOT NULL,
  versao_id TEXT REFERENCES competencia_versao,   -- nulo enquanto aberto
  escala_id TEXT, politica_id TEXT, tipo_dia TEXT NOT NULL,
  relogio_min INTEGER NOT NULL, noturno_relogio_min INTEGER NOT NULL,
  reducao_min INTEGER NOT NULL, previsto_min INTEGER NOT NULL,
  situacao TEXT NOT NULL, hash_entrada TEXT NOT NULL,
  UNIQUE (colaborador_id, dia, versao_id)
);
CREATE TABLE apuracao_item (
  id TEXT PRIMARY KEY, apuracao_dia_id TEXT NOT NULL REFERENCES apuracao_dia,
  evento TEXT NOT NULL REFERENCES evento, quantidade INTEGER NOT NULL,
  percentual INTEGER, turno TEXT, faixa INTEGER, fator INTEGER,
  destino TEXT NOT NULL CHECK (destino IN ('folha','banco','informativo')),
  origem_dia TEXT                                  -- dia de origem do crédito vencido
);
```

### Banco, folha e auditoria

| Tabela | Campos principais |
| --- | --- |
| `banco_lancamento` | colaborador, dia, tipo (`credito`, `debito`, `vencido`, `teto`, `manual`), minutos de origem, fator, minutos, vence em, lançamento de origem |
| `evento` | código, grupo, unidade, natureza (`salarial`, `indenizatoria`, `informativa`) |
| `rubrica` | código, nome, tipo (`provento`, `desconto`), incidência de INSS, IRRF e FGTS |
| `de_para` | empresa, evento, percentual, turno, rubrica, fórmula, código externo, de |
| `competencia` | empresa, mês da folha, período de, período até, estado |
| `competencia_versao` | competência, número, fechada em, por, justificativa, hash |
| `diferenca` | colaborador, competência de origem, competência de pagamento, evento, quantidade, motivo |
| `lote_folha` | versão, destino, estado, totais, arquivo, protocolo, hash |
| `auditoria` | instante, autor, perfil, IP, ação, entidade, valor anterior, valor novo, motivo, hash anterior, hash |

**Migração:** a coleção atual de marcações já tem NSR e hash e é copiada sem recalcular. Meses já fechados viram a versão 1, com os totais antigos e a marca "sem desmembramento".

## 5. Do ponto à folha

```mermaid
stateDiagram-v2
  [*] --> Aberto
  Aberto --> EmRevisao: chega a data de corte
  EmRevisao --> Aberto: RH devolve
  EmRevisao --> Fechado: validações passam
  Fechado --> EmRevisao: reabrir com justificativa
  Fechado --> Exportado: envio confirmado
  Exportado --> EmRevisao: estornar o lote e justificar
  Exportado --> [*]
  EmRevisao: Em Revisão
  Exportado: Exportado para Folha
```

| Estado | Quem age | O que pode mudar | Para avançar |
| --- | --- | --- | --- |
| **Aberto** | Colaborador e gestor | Batidas, ajustes, afastamentos | Chegar a data de corte |
| **Em Revisão** | Gestor decide; RH trata exceções | Ajustes pendentes e tratamentos do RH | Validações abaixo |
| **Fechado** | RH | Nada | Prévia conferida |
| **Exportado para Folha** | RH | Nada | Reabrir só com estorno |

### Passo a passo

1. **Corte.** No dia configurado, o período passa a Em Revisão, e gestores recebem as pendências.
2. **Validação.** Algumas falhas impedem o fechamento; outras exigem justificativa.
3. **Confirmação.** O colaborador confere o espelho. A falta de confirmação avisa, mas não trava.
4. **Fechamento.** O sistema grava a versão congelada e o hash.
5. **Prévia.** Mostra eventos, rubricas e variação contra o mês anterior, sem gravar nada na folha.
6. **Envio.** O lote tem chave única por versão; repetir o envio não duplica valores.
7. **Retorno.** A folha confirma, e o estado vira Exportado. Se houver erro, continua Fechado, com o motivo.

| Impede fechar | Exige justificativa |
| --- | --- |
| Batida ímpar sem tratamento | Colaborador sem confirmar o espelho |
| Pedido de ajuste sem decisão | Extra sem aprovação do gestor (paga mesmo assim) |
| Soma do dia que não bate | Variação acima do limite configurado |
| Evento com horas e sem rubrica no de-para | Descanso entre jornadas não cumprido |
| Colaborador sem escala no período | |

**Diferença do que existe hoje:** batida ímpar fecha com justificativa. No novo fluxo ela impede, e o RH precisa tratar o dia.

### Data de corte e retroativos

Com corte no dia 20, a competência de março cobre de 21/02 a 20/03. Um ajuste aprovado depois do envio não reabre o período: gera uma **diferença**, calculada com as regras e o salário do mês de origem, e entra na folha seguinte com a competência de origem visível.

O salário vence no quinto dia útil (CLT art. 459 §1º). O corte antes do fim do mês adia o pagamento das extras feitas depois dele, então confirme a prática com o contador e o sindicato.

## 6. Telas críticas

### Configuração de ponto e eventos `/admin/regras-ponto`

```text
┌ Regras de ponto ─────────────────────────────────────────────────────────────┐
│ Vale para [Sindicato: Comerciários v]   Em vigor desde 01/01/2027  Histórico │
├──────────────────────────────────────────────────────────────────────────────┤
│ Jornada | Noturno | [HORAS EXTRAS] | Banco | Atrasos e faltas | Batidas      │
├───────────────────────────────────────────────┬──────────────────────────────┤
│ Tipo de dia                                   │ SIMULADOR                    │
│ [Dia útil] Sábado  Folga  Domingo  Feriado    │ Dia       [Dia útil v]       │
│                                               │ Batidas   [13:00 17:00       │
│ Até        Destino    Adicional   1h vale     │            18:00 00:30]      │
│ [02:00]    [Pagar v]  [ 50 %]     --          │ Escala    [13:00-22:00 v]    │
│ [Resto ]   [Pagar v]  [ 75 %]     --     [x]  │ Hora      [R$ 20,00]         │
│ [+ Adicionar faixa]   [Copiar de outro dia]   │ ---------------------------- │
│                                               │ Normal diurna          08:00 │
│ [x] Avisar o gestor quando não houver         │ Noturna no relógio     02:30 │
│     aprovação prévia (a hora conta sempre)    │ Hora reduzida         +00:21 │
│ [x] Noturno integra a base da extra           │ HE 50% noturna         02:00 │
│                                               │ HE 75% noturna         00:51 │
│ ! Adicional abaixo de 50% não é permitido     │ A pagar            R$ 107,70 │
│   em dia útil (CF art. 7º XVI)                │ ! Passou de 2h extras no dia │
├───────────────────────────────────────────────┴──────────────────────────────┤
│ Começa em [21/01/2027]  Motivo [Convenção coletiva 2027      ]               │
│ Impacto: 48 pessoas. No último mês, +R$ 1.240,00.   [Ver impacto] [Salvar]   │
└──────────────────────────────────────────────────────────────────────────────┘
```

Os valores de impacto são ilustrativos.

| Aba | Campos | Padrão |
| --- | --- | --- |
| Jornada | Tipo de escala, limites diário e semanal, intervalo mínimo e pré-assinalado, descanso entre jornadas | 1h acima de 6h; 11h |
| Noturno | Início, fim, percentual, hora ficta, prorrogação | 22h às 5h; 20%; 52min30s |
| Horas extras | Faixas por tipo de dia, base noturna, alerta de aprovação | 50% e 100% |
| Banco | Ligado ou não, validade, fator, teto, saldo negativo, quitação ao vencer | 6 meses; fator 1; paga ao vencer |
| Atrasos e faltas | Tolerância, destino do atraso, perda de DSR, abonos automáticos | 5 e 10 min; DSR só por falta |
| Batidas | Janela de duplicidade, prazo para tratar batida ímpar | 2 min; até o fechamento |

Banco com validade acima de 6 meses pede o instrumento coletivo (CLT art. 59 §§2º e 5º). Salvar com data dentro de período fechado é recusado.

### Configuração da folha `/admin/de-para`

```text
┌ De-para de rubricas ─────────────────────────────────────────────────────────┐
│ Empresa [1 Mercado Aurora v]   Destino [Folha interna v]   Desde 01/01/2027  │
│ [Todos 18]  [Sem rubrica 2 !]  [Proventos]  [Descontos]  [Informativos]      │
├────────────────────────┬─────────┬───────────────────────┬──────────┬────────┤
│ Evento do ponto        │ Unidade │ Rubrica               │ Tipo     │ Externo│
├────────────────────────┼─────────┼───────────────────────┼──────────┼────────┤
│ HE 50% diurna          │ Horas   │ [0101 Extra 50%     v]│ Provento │ [0101] │
│ HE 50% noturna         │ Horas   │ [0102 Extra 50% not.v]│ Provento │ [0102] │
│ HE 75% diurna          │ Horas   │ [! Escolher rubrica v]│ --       │ [    ] │
│ HE 100% diurna         │ Horas   │ [0110 Extra 100%    v]│ Provento │ [0110] │
│ Adicional noturno      │ Horas   │ [0205 Adic. noturno v]│ Provento │ [0205] │
│ Hora reduzida          │ Horas   │ [Não enviar         v]│ Informa  │ --     │
│ Banco vencido          │ Horas   │ [0120 Banco vencido v]│ Provento │ [0120] │
│ Atraso                 │ Horas   │ [0301 Atrasos       v]│ Desconto │ [0301] │
│ Falta injustificada    │ Dias    │ [0302 Faltas        v]│ Desconto │ [0302] │
│ DSR perdido            │ Dias    │ [0303 DSR perdido   v]│ Desconto │ [0303] │
├────────────────────────┴─────────┴───────────────────────┴──────────┴────────┤
│ ! 2 eventos sem rubrica impedem o envio à folha                              │
│ Começa em [01/02/2027]  Motivo [                    ]              [Salvar]  │
└──────────────────────────────────────────────────────────────────────────────┘

┌ Competência e corte ────────────────┐ ┌ Retroativos ─────────────────────────┐
│ Fecha no dia [20]                   │ │ (o) Diferença na folha seguinte      │
│ Paga no [5º dia útil v]             │ │ ( ) Exigir reabertura                │
│ Março/2027: 21/02 a 20/03           │ │ Destacar variação acima de [30 %]    │
└─────────────────────────────────────┘ └──────────────────────────────────────┘
```

A prévia do envio é uma tela do RH, em `/rh/previa`:

```text
┌ Prévia: março/2027, Mercado Aurora ──────────────────── [SIMULAÇÃO] ─────────┐
│ Por colaborador | [POR RUBRICA]                    2 variações para conferir │
├──────────────────────────┬───────────┬───────────┬───────────┬───────────────┤
│ Rubrica                  │ Fevereiro │ Março     │ Variação  │ Pessoas       │
│ 0101 Extra 50%           │  42:10    │  44:00    │   +4%     │ 11            │
│ 0110 Extra 100%          │  06:00    │  19:30    │ +225%  !  │  3   [Abrir]  │
│ 0301 Atrasos             │  03:20    │  03:05    │   -8%     │  5            │
├──────────────────────────┴───────────┴───────────┴───────────┴───────────────┤
│ [Voltar à revisão]              [Baixar conferência]   [Enviar para a folha] │
└──────────────────────────────────────────────────────────────────────────────┘
```

## 7. Segurança e conformidade

- **Batida:** alteração e exclusão já são bloqueadas no banco de dados. O encadeamento por hash revela quebra na sequência.
- **Auditoria:** passa a guardar valor anterior e novo, em registros encadeados. Hoje guarda só o texto da ação.
- **LGPD:** localização e atestados têm prazo de retenção próprio. Batidas e auditoria seguem o prazo trabalhista, que o jurídico define.
- **Integrações:** cada relógio ou API tem chave própria, revogável, guardada só como hash. O envio repetido da mesma batida não duplica.
- **Arquivos legais:** AFD sai do coletor e AEJ sai do motor. O sistema alternativo (REP-A) depende de acordo ou convenção coletiva, e o REP-P, de registro no INPI. AFD, AEJ e assinatura digital precisam de validação com o leiaute oficial, que não pôde ser consultado neste ambiente.

## 8. O que já existe e o plano

| Requisito | Situação |
| --- | --- |
| Quatro perfis, telas e botões configuráveis | Pronto; ajustar RH e Administrador |
| Batida imutável, com hash e comprovante | Pronto |
| Ajuste por solicitação, sem apagar a original | Pronto; falta anexo no ajuste |
| Regras com vigência, escalas semanal, 12x36 e ciclo | Pronto |
| Painel e alertas do gestor | Pronto; falta aviso antes de o limite estourar |
| Faixas por tipo de dia, fator, teto e saldo negativo do banco | Pronto na Fase 1 |
| Extras diurnas e noturnas separadas, base noturna | Pronto na Fase 1 |
| Apuração em eventos e espelho desmembrado | Pronto na Fase 1; os eventos são gravados no fechamento, ainda sem as tabelas da seção 4 |
| De-para, código externo e prévia com variação | Pronto na Fase 2, em Folha > De-para do ponto e Prévia e envio; a fórmula por evento ficou de fora, porque a verba já aceita fórmula |
| Estados do fechamento, versões, corte e retroativos | Novo; hoje só aberto e fechado, por mês civil |
| Política por sindicato, área e pessoa | Novo; hoje é uma por cliente |
| Sobreaviso, prontidão, jornada flexível, turno ininterrupto | Novo |
| Auditoria com valor anterior | Novo |
| AFD, AEJ, relógios e API | Novo |

| Fase | Entrega | Pronta quando |
| --- | --- | --- |
| **1. Desmembramento (concluída)** | Eventos por dia, extra noturna corrigida, espelho e PDF desmembrados, tela de faixas com simulador | As somas batem em todos os dias do exemplo e o caso da seção 3 paga R$ 107,70 |
| **2. Folha (concluída)** | De-para, prévia com variação, exportação por código externo | Evento sem rubrica impede o envio |
| **3. Fechamento** | Quatro estados, versões, data de corte e diferenças | Reabrir preserva a versão anterior |
| **4. Governança** | Perfis revisados, auditoria com antes e depois, política por sindicato e área | Mudar uma regra mostra autor, valor antigo e novo |
| **5. Integrações** | Sobreaviso, relógios, API, AFD e AEJ | Arquivos validados com o leiaute oficial |

A Fase 1 veio primeiro porque corrigia um pagamento a menor e porque todas as outras leem os eventos que ela criou.

## 9. Decisões em aberto

1. **Folha de destino:** o plano usa a folha interna e exporta para um sistema externo. Se já houver um, informe qual: o arquivo atual é um CSV configurável, e o leiaute próprio dele entra na Fase 5.
2. **Corte:** o plano mantém o mês civil como padrão, com o dia 20 disponível.
3. **Corrigir extras noturnas já pagas:** o plano corrige só daqui em diante. Rever meses fechados é decisão do contador.
