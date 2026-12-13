# Spenciere Estética Automotiva

Site estático responsivo com visual grafite e dourado, portal do cliente, painel administrativo e Supabase. O GitHub Pages publica a branch `main` no domínio preservado.

## Páginas

- `index.html`: apresentação, serviços, galeria e fila pública.
- `cliente.html`: cadastro com confirmação por e-mail, login, recuperação de senha, avaliação do veículo, acompanhamento e mensagens privadas com aviso por e-mail.
- `admin.html`: fila de avaliações, retorno ao cliente, início e atualização de serviços, clientes, fila pública e mensagens.
- `reset-password.html`: criação de nova senha por link de recuperação.

## Banco e segurança

As migrações criam perfis, papéis de equipe, avaliações, veículos, ordens de serviço, histórico, mensagens e a fila pública. O acesso fica protegido por RLS. Clientes veem seus próprios dados e só podem enviar/editar avaliações abertas. O painel exige um papel em `staff_roles`; ninguém recebe acesso administrativo pelo cadastro público. A função `notify-customer-message` envia e-mails transacionais com a identidade visual da Spenciere após novas mensagens.

A chave em `supabase-config.js` é uma chave publicável, limitada por RLS. Nunca coloque uma chave `service_role` no repositório.

## Ativar o primeiro administrador

1. Crie uma conta pela página `/cliente.html` e confirme o e-mail.
2. No SQL Editor do Supabase, associe o e-mail real da conta ao papel de proprietário:

```sql
insert into public.staff_roles (user_id, role)
select id, 'owner' from auth.users where lower(email) = lower('SEU_EMAIL')
on conflict do nothing;
```

3. Entre com a mesma conta em `/admin.html`.

Não envie senha, chave do Resend ou chave administrativa pelo chat. A tabela de papéis não pode ser alterada por usuários do site.

## Configuração necessária para e-mails

O site usa Supabase Auth para confirmação e recuperação de senha. O SMTP personalizado do Resend, a lista de redirecionamento do Auth e os segredos da função de notificações precisam ser configurados no painel Supabase. O procedimento está em [EMAILS-SETUP.md](EMAILS-SETUP.md). Os modelos prontos ficam em `emails/`.

## Testes locais

Sirva a pasta por HTTP (por exemplo, `npx serve .`) para testar login, porque a autenticação não funciona em `file://`. Para testar os redirecionamentos locais, libere `http://localhost:4173/**` e `http://127.0.0.1:4173/**` na configuração do Supabase Auth.
