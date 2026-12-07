# Nelcota Skills

Skills para agentes de código, mantidas pela Nelcota.

## Skills

| Skill | O que faz |
|---|---|
| [`nelcota-modern-typescript`](nelcota-modern-typescript/SKILL.md) | Modelagem, implementação e tooling em TypeScript moderno, com TS 7.x, Node.js e ESM. |
| [`nelcota-ui-review`](nelcota-ui-review/SKILL.md) | Revisão de acabamento de interfaces web por dimensão, com verificação no navegador. |
| [`nelcota-gridlines`](nelcota-gridlines/SKILL.md) | Medição de alinhamento visual e vãos entre cards, com guias, capturas e relatórios em JSON. |
| [`nelcota-design-system-audit`](nelcota-design-system-audit/SKILL.md) | Auditoria de tokens de espaçamento e variantes de componentes em uma tela, com evidências no código. |
| [`nelcota-cursor-audit`](nelcota-cursor-audit/SKILL.md) | Verificação do cursor do mouse em controles, áreas clicáveis, gestos de arrasto e alças de redimensionamento. |

## Instalação

Com a CLI [`skills`](https://skills.sh):

```bash
# todas as skills, global
npx skills add Nelcota/NelcotaSkills -g

# só uma skill
npx skills add Nelcota/NelcotaSkills --skill nelcota-modern-typescript -g
```

Sem `-g`, instala apenas no projeto atual. A CLI pergunta para quais agentes instalar; use `-a <agente>` para escolher direto.

Os identificadores do catálogo usam o prefixo `nelcota-`. Ao atualizar uma instalação anterior, use o novo nome nos comandos de instalação e nas invocações.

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

- Uma pasta por skill, com prefixo `nelcota-` e nome igual ao campo `name` do `SKILL.md`.
- A `description` do frontmatter é o que decide quando a skill é acionada: seja específico.
- Verifique os exemplos de código com a versão indicada na documentação.

## Licença

[MIT](LICENSE) © Nelcota

A skill Nelcota Gridlines deriva de [pritamux/gridlines](https://github.com/pritamux/gridlines), de Pritam Paul, e inclui a checagem de espaçamento proposta por [emanuelsc3s no PR #3](https://github.com/pritamux/gridlines/pull/3). O aviso MIT original acompanha a skill em [`nelcota-gridlines/LICENSE`](nelcota-gridlines/LICENSE).
