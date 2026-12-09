# NutriWay Desktop — PoC P0/P1
Usa o build React compartilhado, Electron 43.9.2 e SQLite embutido no Node. Não é um instalador nem prontuário clínico: apenas dados fictícios, com arquivo local independente da base clínica e backup interno. Nenhuma chamada remota é permitida nesta PoC.
Para executar a partir da raiz (Node 24, instalação explícita do runtime):
```sh
npm ci
npm run build
npm install --prefix .desktop-tools --no-save --package-lock=false electron@43.9.2
./.desktop-tools/node_modules/.bin/electron apps/desktop/main.mjs
```
No Windows use `.desktop-tools\node_modules\.bin\electron.cmd apps\desktop\main.mjs`.
A interface usa protocolo local, CSP, sandbox, contextIsolation e preload com quatro operações específicas. Backup via VACUUM INTO, validação quick_check e restauração transacional do rascunho. Backup clínico integral, exportação criptografada, empacotamento e atualização pertencem ao P11/P12. Não inserir dados reais.
