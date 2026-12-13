# Ativar confirmação e recuperação por e-mail

O cadastro e o envio dos links são controlados pelo Supabase Auth. A senha do SMTP é a nova API key do Resend e deve ficar somente nas configurações do Supabase, nunca neste repositório.

## 1. Redirecionamentos permitidos

No projeto Supabase `Spenciere Estetica Automotiva 2.0`, abra **Authentication → URL Configuration**:

- Site URL: `https://estetica.restaurantedorildo.com.br/`
- Redirect URLs: `https://estetica.restaurantedorildo.com.br/**`
- Para testes locais: `http://localhost:4173/**` e `http://127.0.0.1:4173/**`

O cadastro e a recuperação usam `/cliente.html` e `/reset-password.html` como destinos. O Supabase só permite confirmar links para endereços cadastrados nessa lista.

## 2. SMTP do Resend

O domínio `auth.restaurantedorildo.com.br` aparece verificado e com envio habilitado na conta Resend. Use uma chave nova com permissão de envio, restrita a esse domínio, e configure no Supabase em **Project Settings → Authentication → SMTP Settings**:

- Sender name: `Spenciere Estética Automotiva`
- Sender email: `contato@auth.restaurantedorildo.com.br`
- Host: `smtp.resend.com`
- Port: `465` (SSL)
- Username: `resend`
- Password: a API key nova do Resend

Use a mesma chave de envio como segredo `RESEND_API_KEY` das Edge Functions. Configure também `BUSINESS_NOTIFICATION_TO` com o endereço que realmente recebe as mensagens da empresa. `LEAD_NOTIFICATION_TO` pode ser usado no lugar desse nome se as notificações de pedidos públicos já estiverem configuradas. Não use o endereço remetente como destinatário sem confirmar que ele recebe e-mails.

No Supabase, abra **Edge Functions → Secrets** e adicione esses valores sem publicá-los no GitHub ou no chat. A função `notify-customer-message` avisa a empresa quando um cliente escreve e avisa o cliente quando a equipe responde. O conteúdo é enviado no corpo do e-mail para que a pessoa consiga identificar a conversa; use uma caixa de entrada empresarial com acesso controlado.

As notificações usam o remetente `Spenciere Estética Automotiva <contato@auth.restaurantedorildo.com.br>` por padrão. Se preferir outro remetente já verificado, adicione o segredo opcional `EMAIL_FROM` no formato `Nome da empresa <email@dominio-verificado>`.

Não altere DNS, o domínio principal, os remetentes existentes ou serviços do Restaurante do Rildo. Essa configuração usa o subdomínio já verificado. Confira o plano/limites atuais do Resend antes de ativar envios; não contrate complementos pagos.

## 3. Modelos de autenticação e notificação

Em **Authentication → Emails → Templates**, use:

- **Confirm signup**: `emails/confirm-signup.html`
- **Reset password**: `emails/reset-password.html`
- **Invite user**: `emails/invite-user.html`
- **Magic link or OTP**: `emails/magic-link.html`
- **Change email address**: `emails/change-email.html`
- **Reauthentication**: `emails/reauthentication.html`
- **Password changed** security notification: `emails/password-changed.html`
- **Email address changed** security notification: `emails/email-address-changed.html`
- As mensagens do portal usam o modelo escuro/dourado implementado em `supabase/functions/notify-customer-message/index.ts`, com o monograma Spenciere no corpo do e-mail.

Os modelos usam as variáveis nativas do Supabase: `{{ .ConfirmationURL }}`, `{{ .Token }}` e `{{ .NewEmail }}`. O link leva à URL de destino passada pelo site e cadastrada no passo 1. Os modelos de notificação de segurança não ativam os alertas; mantenha os controles de envio conforme a preferência da empresa.

## 4. Foto do remetente na caixa de entrada

O monograma dourado aparece no corpo dos e-mails do portal. A imagem ao lado do nome do remetente na lista de mensagens é controlada pelo provedor de e-mail. O Resend não consegue forçar essa foto apenas com HTML. No Gmail, use a foto do perfil da conta Google vinculada ao endereço, se houver; logos de marca em vários provedores exigem BIMI e configuração de DNS/política DMARC. Este projeto não altera DNS para preservar os outros serviços do domínio.

## 5. Verificação real

Cadastre uma conta de teste com um endereço que você controla, confirme que o link chega com remetente Spenciere e que retorna ao portal. Depois teste recuperação de senha. Não teste usando um endereço de cliente.

