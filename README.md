# Spenciere Estética Automotiva

Site institucional premium e portal privado de acompanhamento de serviços automotivos.

## Arquivos
- `index.html`, `styles.css`, `portal.css`: interface pública e responsiva.
- `app.js`: autenticação e consulta privada dos veículos do cliente.
- `firebase-config.js`: configuração pública do app Firebase.
- `firestore.rules` e `storage.rules`: regras iniciais de privacidade.
- `favicon.svg`: símbolo da marca.

## Rodar localmente
1. Abra o repositório no VS Code.
2. Instale a extensão **Live Server**.
3. Clique com o botão direito em `index.html` e escolha **Open with Live Server**.

## Firebase configurado
- Autenticação por e-mail e senha.
- Firestore em `southamerica-east1`.
- Cadastros públicos recebem somente o papel `customer`.
- O painel exige a custom claim `admin: true`; um usuário não pode promover a si mesmo pelo navegador.

## Modelo de dados
- `users/{uid}`: nome, e-mail e perfil básico.
- `vehicles/{vehicleId}`: `ownerUid`, marca, modelo, placa, serviço, status, etapa e atualização.
- `public_queue/current`: somente quantidade agregada de veículos aguardando e mensagem pública; nunca armazene placa, nome, CPF ou telefone nesse documento.

As regras do Firestore impedem que clientes consultem veículos de outras pessoas. A fila pública deve usar apenas dados agregados e não identificáveis.

## Conceder acesso administrativo com segurança
A conta do proprietário já foi criada pelo site. Para liberar o painel, é necessário executar o script abaixo em um computador confiável, usando uma conta Google que tenha permissão administrativa no projeto Firebase. O método recomendado usa credenciais temporárias do Google Cloud CLI, sem criar nem compartilhar uma chave JSON de conta de serviço.

1. Instale o **Google Cloud CLI** e o **Node.js** no computador.
2. Abra o PowerShell na pasta do projeto.
3. Execute `gcloud auth login` e entre com a conta Google que é proprietária ou administradora do projeto Firebase.
4. Execute `gcloud config set project spenciere-estetica-automotiva`.
5. Execute `gcloud auth application-default login` e conclua a autorização no navegador.
6. Execute `npm install firebase-admin` na pasta do projeto.
7. No PowerShell, defina o e-mail da conta já cadastrada: `$env:ADMIN_EMAIL="SEU_EMAIL_DE_LOGIN"`.
8. Execute `node scripts/set-admin-claim.mjs`.
9. Se o Google informar falta de permissão, a conta precisa receber a função IAM **Firebase Authentication Admin** no projeto. Não conceda permissões amplas desnecessárias.
10. Saia da conta no site e entre novamente; depois acesse `admin.html`.

O script usa o Firebase Admin SDK e define apenas a claim `admin: true` para o e-mail informado. Nunca coloque credenciais administrativas no código do site, no GitHub ou em mensagens.

## Limitações conhecidas do plano atual
- O projeto está no plano Firebase Spark.
- O Cloud Storage for Firebase exige o plano Blaze para provisionar e acessar buckets. Como não foi autorizada a ativação de cobrança, o envio de fotos pelo painel permanece indisponível. O cadastro do veículo deve continuar funcionando sem foto.
- O Firestore tem cotas gratuitas diárias; ao excedê-las, o serviço pode ser limitado até a renovação da cota.
- O formulário de contato comercial e o rastreamento público por código ainda não estão implementados; o acompanhamento disponível é pela área autenticada do cliente.

## Appwrite (backend novo em homologação)
- Projeto Appwrite: `6b1e0138000b9ce113fd`, região NYC, plano gratuito.
- Banco `spenciere_main`: clientes, equipe, veículos, ordens de serviço, histórico e fila.
- Bucket privado `vehicle_photos`: JPG/JPEG/PNG/WebP, até 10 MB, criptografia e remoção de metadados.
- Plataformas web autorizadas: `rafaelspenciere.github.io` e `localhost`.
- `appwrite-config.js` contém somente identificadores públicos; `appwrite-client.js` contém a camada inicial de Auth, perfil do cliente, consultas próprias e upload privado.
- O site publicado continua usando Firebase enquanto a integração Appwrite é validada. Não apagar o Firebase nem migrar usuários antes de testar cadastro, login, permissões e recuperação de conta.
- Nenhuma chave de API é usada no navegador. Operações administrativas e permissões da equipe precisam de validação confiável no servidor.
- Antes de habilitar o Appwrite no site, configurar e testar as permissões de leitura/escrita por usuário nas tabelas e testar o bucket com contas distintas.

## Publicar no GitHub Pages
1. Abra o repositório no GitHub.
2. Entre em **Settings > Pages**.
3. Em **Build and deployment**, selecione **GitHub Actions** como Source.
4. O workflow `.github/workflows/pages.yml` publica o site a cada atualização da branch `main`.
5. Acompanhe o resultado na aba **Actions**.

A página institucional pode ser visualizada sem login. Cadastro, acompanhamento privado e painel administrativo dependem da configuração correta do Firebase e das regras de segurança.
