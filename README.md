# Nelcota Skills

Skills para agentes de código, mantidas pela Nelcota.

## Skills

| Skill | O que faz |
|---|---|
| [`modern-typescript`](modern-typescript/SKILL.md) | Boas práticas e patterns de TypeScript moderno: TS 7.x, ES2026, Node 26, ESM puro. Evita padrões legados (enum, namespace, `ts-node`, `moment`, `baseUrl`…). |
| [`gridlines`](gridlines/SKILL.md) | Auditoria de alinhamento visual e espaçamento entre cards, com guias no navegador, capturas e medições em JSON. |

## Instalação

Com a CLI [`skills`](https://skills.sh):

```bash
# todas as skills, global
npx skills add Nelcota/NelcotaSkills -g

# só uma skill
npx skills add Nelcota/NelcotaSkills --skill modern-typescript -g
```

Sem `-g`, instala apenas no projeto atual. A CLI pergunta para quais agentes instalar; use `-a <agente>` para escolher direto.

### Manual

Clone o repositório e copie (ou crie um symlink de) a pasta da skill para a pasta de skills do seu agente:

```bash
git clone https://github.com/Nelcota/NelcotaSkills.git
```

## Estrutura

```
<nome-da-skill>/
├── SKILL.md          # frontmatter (name, description) + instruções
└── references/       # material carregado sob demanda
```

## Contribuindo

- Uma pasta por skill, com `SKILL.md` na raiz dela.
- A `description` do frontmatter é o que decide quando a skill é acionada: seja específico.
- Exemplos de código devem compilar. A `modern-typescript` é validada com `tsc` 7.1.

## Licença

[MIT](LICENSE) © Nelcota

A skill Gridlines deriva de [pritamux/gridlines](https://github.com/pritamux/gridlines), de Pritam Paul, e inclui a checagem de espaçamento proposta por [emanuelsc3s no PR #3](https://github.com/pritamux/gridlines/pull/3). O aviso MIT original acompanha a skill em [`gridlines/LICENSE`](gridlines/LICENSE).
