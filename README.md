# Spenciere Estética Automotiva

Site institucional e portal privado de acompanhamento dos serviços da Spenciere.

## Publicação
- Site: https://rafaelspenciere.github.io/spenciere-extetica-automitiva/
- Painel da equipe: https://rafaelspenciere.github.io/spenciere-extetica-automitiva/admin.html
- Recuperação de senha: https://rafaelspenciere.github.io/spenciere-extetica-automitiva/reset-password.html
- O GitHub Pages publica automaticamente as alterações da branch `main`.

## Backend escolhido: Appwrite
O backend definitivo do site será o **Appwrite**, substituindo o Firebase no funcionamento do portal.

Projeto Appwrite:
- Project ID: `6b1e0138000b9ce113fd`
- Database ID: `spenciere_main`
- Equipe de acesso: `spenciere_staff`
- Bucket privado de fotos: `vehicle_photos`
- Região do projeto: NYC
- Plano atual: gratuito.

### Estrutura do banco
- `customer_profiles`: dados básicos dos clientes vinculados ao Appwrite Auth.
- `vehicles`: veículos cadastrados.
- `service_orders`: serviços, status, fila e previsão.
- `service_history`: histórico de etapas, observações e fotos.
- `staff_profiles`: cadastro informativo da equipe.
- `queue_settings`: quantidade agregada da fila e mensagem pública.

Todas as tabelas estão com Row Security ativado. As permissões de tabela foram configuradas para limitar criação e atualização à equipe autorizada; o perfil do cliente é criado pelo próprio usuário autenticado e fica acessível a ele e à equipe. O bucket de fotos é privado, aceita JPG/JPEG/PNG/WebP até 10 MB, com criptografia, antivírus e remoção de metadados.

### Autenticação e permissões
- O cadastro e o login do portal usam Appwrite Auth.
- Cada cliente recebe permissões de leitura e atualização apenas no próprio perfil.
- Veículos, ordens e histórico recebem permissões por cliente e equipe.
- O painel administrativo verifica a participação na equipe Appwrite `spenciere_staff`; não usa um campo de cargo que o próprio usuário possa editar.
- Cargos previstos: `admin`, `manager` e `employee`. Administradores e gerentes cadastram veículos e atualizam a fila; funcionários podem atualizar etapas de serviço.
- Nenhuma chave administrativa ou API key é enviada ao navegador.

### Ativação do primeiro administrador
O projeto Appwrite já tem as tabelas, o bucket e a equipe configurados. A equipe ainda precisa receber o primeiro usuário autenticado do portal:
1. Abra o site publicado.
2. Entre em **Área do cliente > Criar conta** e crie uma conta no novo Appwrite. Use o e-mail que deverá administrar o site e defina uma senha nova; a senha antiga do Firebase não é migrada automaticamente.
3. Depois do cadastro, informe que a conta Appwrite foi criada. O usuário será adicionado à equipe com o cargo administrativo e o painel poderá ser testado.
4. Saia e entre novamente antes de abrir o painel administrativo.

Não envie sua senha por mensagem. O cadastro Appwrite é separado do cadastro Firebase antigo.

### Recuperação de senha
O site usa o fluxo de recuperação do Appwrite e a página `reset-password.html`. O envio do e-mail depende das configurações de entrega de e-mail do projeto Appwrite. Antes de divulgar o portal, faça um teste real de recuperação e configure um provedor SMTP/domínio caso o Appwrite não esteja enviando mensagens.

## Firebase antigo — preservado como contingência
O Firebase `spenciere-estetica-automotiva` foi mantido intacto como backend anterior/contingência. As regras de segurança do Firestore foram publicadas. O site novo não deve mais usar Firebase para cadastro, login ou dados operacionais. Não exclua o projeto Firebase nem os usuários antigos até que a migração seja verificada e o proprietário confirme que não precisa mais dos dados.

Usuários e senhas do Firebase não são copiados automaticamente para o Appwrite. Cada cliente precisará criar uma conta no Appwrite ou passar por um processo de migração autenticada antes de usar o novo portal.

## Desenvolvimento local
1. Abra o repositório no VS Code.
2. Instale a extensão Live Server.
3. Clique com o botão direito em `index.html` e escolha **Open with Live Server**.
4. A plataforma `localhost` já está cadastrada no Appwrite.

## Testes e pendências de validação
- O GitHub Actions valida sintaxe e mantém os testes automatizados das regras antigas do Firestore.
- É necessário testar cadastro, login, recuperação de senha, isolamento entre dois clientes, upload de fotos, painel da equipe e atualizações de status com contas reais do Appwrite.
- O primeiro membro administrativo ainda precisa ser vinculado à equipe.
- O fluxo de e-mail precisa de teste real.
- O projeto está hospedado no GitHub Pages; não coloque chaves secretas no repositório.
- A região NYC pode adicionar latência para usuários no Brasil. Avalie isso com testes de uso antes de crescer a operação.

## Segurança operacional
Nenhum sistema é "sem risco". A configuração atual aplica permissões de tabela e de linha, separa clientes da equipe e mantém o Firebase anterior preservado. Só considere a migração concluída depois dos testes com contas diferentes e da confirmação do primeiro administrador.
