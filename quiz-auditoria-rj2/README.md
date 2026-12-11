# Quiz · Auditoria de Processos (SOC-RJ02)

Página estática (um único `index.html`) com 15 situações práticas do treinamento de Auditoria de Processos.

- **Colaborador:** informa nome e turno (T1, T2, T3), responde as 15 situações e vê o resultado (meta: 80%, 12 acertos). Abaixo da meta aparece "Precisa melhorar".
- **Modo ADM** (link no rodapé ou `/#adm`): login e senha conferidos no Supabase. Mostra respostas por turno, quem vai para reciclagem (última tentativa abaixo de 80%), as situações com mais erros e todas as respostas, com opção de copiar para planilha e apagar registros de teste.

## Hospedagem

- Vercel: projeto `quiz-auditoria-rj2`, com *Root Directory* `quiz-auditoria-rj2` e sem build (site estático).
- Banco: Supabase, tabela `quiz_auditoria_respostas`. O esquema está em [`supabase.sql`](./supabase.sql).
  A chave usada no `index.html` é a *publishable* (pública por natureza): ela só permite enviar respostas.
  Ler ou apagar respostas exige o login e a senha do ADM, conferidos no servidor.
