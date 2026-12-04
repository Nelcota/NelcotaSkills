# Nelcota Skills

Skills para agentes de código (Claude Code, Cursor, Codex e outros), mantidas pela Nelcota.

## Skills

| Skill | O que faz |
|---|---|
| [`modern-typescript`](modern-typescript/SKILL.md) | Boas práticas e patterns de TypeScript moderno: TS 7.x, ES2026, Node 26, ESM puro. Evita padrões legados (enum, namespace, `ts-node`, `moment`, `baseUrl`…). |

## Instalação

Com a CLI [`skills`](https://skills.sh):

```bash
# todas as skills, global, para o Claude Code
npx skills add Nelcota/NelcotaSkills -g -a claude-code

# só uma skill
npx skills add Nelcota/NelcotaSkills --skill modern-typescript -g -a claude-code
```

Sem `-g`, instala apenas no projeto atual. Troque `-a claude-code` pelo seu agente, ou omita para escolher interativamente.

### Manual

Copie (ou crie um symlink de) a pasta da skill para `~/.claude/skills/`:

```bash
git clone https://github.com/Nelcota/NelcotaSkills.git
ln -s "$PWD/NelcotaSkills/modern-typescript" ~/.claude/skills/modern-typescript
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
