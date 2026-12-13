# Configuração dos e-mails da Spenciere

Este guia configura os e-mails transacionais do Supabase Auth usando o domínio já verificado no Resend. Não altere DNS, domínio principal, remetentes ou configurações do Restaurante do Rildo.

## Remetente aprovado
- Nome: Spenciere Estética Automotiva
- E-mail: contato@auth.restaurantedorildo.com.br
- Domínio Resend existente: auth.restaurantedorildo.com.br (já verificado e com envio habilitado)

## 1. Criar uma chave exclusiva no Resend
No painel Resend, crie uma nova API key com permissão **Sending access**, restrita ao domínio `auth.restaurantedorildo.com.br`. Nome sugerido: `Spenciere Supabase SMTP`. Não reutilize nem altere chaves existentes. Guarde o token em local seguro; ele será a senha SMTP.

## 2. Configurar SMTP no Supabase
No projeto Supabase da Spenciere, abra **Authentication → Emails → SMTP Settings** e habilite o SMTP personalizado:
- Sender email: `contato@auth.restaurantedorildo.com.br`
- Sender name: `Spenciere Estética Automotiva`
- Host: `smtp.resend.com`
- Port: `465` (SSL) ou `587` (STARTTLS)
- Username: `resend`
- Password: a nova API key exclusiva criada no passo 1

Salve. Não coloque a chave em arquivos do GitHub, no navegador ou em mensagens públicas.

## 3. Aplicar os modelos
Em **Authentication → Emails → Email Templates**:
- Abra **Confirm signup** e cole o conteúdo de `emails/confirm-signup.html`.
- Abra **Reset password** e cole o conteúdo de `emails/reset-password.html`.
- Salve cada modelo.

Os dois modelos usam a variável nativa `{{ .ConfirmationURL }}`, preservando o fluxo atual do Supabase JS no site.

## 4. Testar
1. Cadastre uma conta de teste com um e-mail que você controla.
2. Confirme se a mensagem chega com remetente Spenciere e layout grafite/dourado.
3. Clique no botão e confira se retorna ao site.
4. Solicite recuperação de senha e teste o segundo modelo.

## Importante
O repositório estático não pode enviar e-mail diretamente com uma chave Resend sem expô-la. O envio de confirmação e recuperação deve passar pelo SMTP do Supabase. O domínio e as configurações existentes do Resend foram apenas consultados; este guia não modifica DNS, tracking, remetentes antigos, templates, automações ou audiências.
