# Spenciere Estética Automotiva

Site institucional premium e portal privado de acompanhamento de serviços automotivos.

## Arquivos
- `index.html`, `styles.css`, `portal.css`: interface pública e responsiva.
- `app.js`: autenticação e consulta privada dos veículos do cliente.
- `firebase-config.js`: configuração pública do app Firebase (preencher antes de ativar login).
- `firestore.rules` e `storage.rules`: regras iniciais de privacidade.
- `favicon.svg`: símbolo da marca.

## Rodar localmente
1. Abra o repositório no VS Code.
2. Instale a extensão **Live Server**.
3. Clique com o botão direito em `index.html` e escolha **Open with Live Server**.

## Ativar Firebase
1. No Firebase Console, crie/abra o projeto e registre um aplicativo Web.
2. Copie as configurações do aplicativo para `firebase-config.js`. Os valores do Firebase Web SDK identificam o projeto e não são uma chave de servidor.
3. Em **Authentication > Sign-in method**, habilite **E-mail/senha**.
4. Crie o banco em **Firestore Database**.
5. Publique o conteúdo de `firestore.rules` nas regras do Firestore.
6. Se for usar fotos, habilite o Storage e publique `storage.rules`.
7. Cadastros feitos pelo site recebem somente o papel `customer`.

## Segurança administrativa
A interface nunca concede privilégios administrativos a partir de um campo editável pelo usuário. O painel administrativo deverá validar a custom claim `admin: true` no token Firebase. Essa claim precisa ser atribuída por um ambiente confiável com Firebase Admin SDK (por exemplo, Cloud Functions ou script administrativo protegido); nunca coloque uma chave de conta de serviço no navegador.

## Modelo de dados esperado
- `users/{uid}`: nome, e-mail e perfil básico.
- `vehicles/{vehicleId}`: `ownerUid`, marca, modelo, placa, serviço, status, etapa e atualização.
- `public_queue/current`: somente quantidade agregada de veículos aguardando e mensagem pública; nunca armazene placa, nome, CPF ou telefone nesse documento.

As regras impedem que clientes consultem veículos de outras pessoas. A fila pública deve usar apenas dados agregados e não identificáveis.

## Situação desta primeira versão
A página institucional, navegação mobile, modal de conta, estrutura de login/cadastro/recuperação e leitura privada dos veículos estão no código. O Firebase ainda precisa ser configurado no arquivo local e no Console para que a autenticação e os dados funcionem. O painel administrativo completo, cadastro de veículos pela equipe, upload de fotos, fila pública e estatísticas serão implementados nas próximas etapas. Não há dados de clientes de demonstração.
