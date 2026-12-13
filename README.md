# Spenciere Estética Automotiva

Site institucional e portal privado de acompanhamento dos serviços da Spenciere.

## Publicação
- Site: https://rafaelspenciere.github.io/spenciere-extetica-automitiva/
- Painel da equipe: https://rafaelspenciere.github.io/spenciere-extetica-automitiva/admin.html
- Recuperação de senha: https://rafaelspenciere.github.io/spenciere-extetica-automitiva/reset-password.html
- O GitHub Pages publica automaticamente as alterações da branch `main`.

## Backend novo: Supabase
Projeto Supabase criado na conta **fael**, organização **rafael spenciere**:
- Project ref: `besqwxyinrhfoyhoxutv`
- Região: São Paulo (`sa-east-1`)
- Banco: PostgreSQL 17
- Auth: Supabase Auth
- Fotos: bucket privado `vehicle_photos`
- O navegador usa somente uma chave publishable; nenhuma chave secreta ou service_role é incluída no site.

### Banco e segurança
Tabelas criadas: `profiles`, `staff_roles`, `vehicles`, `service_orders`, `service_history`, `queue_settings` e `customer_messages`.
RLS está habilitado em todas as tabelas. Clientes leem somente o próprio perfil, veículos, ordens, histórico e conversa. A equipe recebe acesso por cargos registrados em `staff_roles`. Apenas owner/admin/manager podem cadastrar veículos e atualizar a fila. A fila agregada tem leitura pública. O bucket de fotos é privado, limitado a JPG/PNG/WebP e 10 MB; upload é restrito à equipe.

As funções auxiliares de autorização foram movidas para o schema privado, fora do Data API. O perfil é criado automaticamente pelo trigger de Auth. Não use metadados editáveis pelo usuário para conceder privilégios.

### Ativação do administrador inicial
O banco está vazio e ainda não existe administrador cadastrado.
1. Após a publicação, crie uma conta pelo portal em **Criar conta**.
2. Confirme o e-mail, se o Supabase solicitar, e entre no portal.
3. Avise quando a conta estiver criada. O UID será associado manualmente ao cargo `owner` no banco, sem pedir sua senha.
4. Depois, teste o painel em `admin.html`.

Não envie senhas nem chaves secretas pelo chat. O acesso de administrador não é autoatribuído pelo formulário público.

## Migração em andamento
O frontend está sendo adaptado para usar o Supabase. O Appwrite antigo e os dados antigos foram preservados como contingência; não foram apagados. Os usuários e senhas antigos não são copiados automaticamente para o Supabase. O histórico operacional precisa de exportação/importação controlada antes de desligar o backend anterior.

## Validação obrigatória antes de considerar concluído
- Cadastro, confirmação de e-mail, login e recuperação de senha.
- Isolamento de dados entre dois clientes.
- Acesso administrativo por cargo.
- Cadastro de veículo e ordem de serviço.
- Atualização de status e histórico.
- Chat cliente/equipe.
- Upload e leitura de fotos privadas.
- Fila pública.
- Testes de segurança e advisors do Supabase.

O projeto só deve ser considerado migrado quando esses fluxos forem testados com contas reais distintas. O Firebase legado também permanece intacto enquanto a migração não for encerrada.
