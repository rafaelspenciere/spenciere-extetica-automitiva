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

Não altere DNS, o domínio principal, os remetentes existentes ou serviços do Restaurante do Rildo. Essa configuração usa o subdomínio já verificado. Confira o plano/limites atuais do Resend antes de ativar envios; não contrate complementos pagos.

## 3. Modelos

Em **Authentication → Email Templates**, use:

- **Confirm signup**: `emails/confirm-signup.html`
- **Reset password**: `emails/reset-password.html`

Os modelos usam `{{ .ConfirmationURL }}`, variável nativa do Supabase. O link leva à URL de destino passada pelo site e cadastrada no passo 1.

## 4. Verificação real

Cadastre uma conta de teste com um endereço que você controla, confirme que o link chega com remetente Spenciere e que retorna ao portal. Depois teste recuperação de senha. Não teste usando um endereço de cliente.
