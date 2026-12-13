# Spenciere Estética Automotiva 2.0

Site estático responsivo publicado a partir da raiz do repositório, com formulário conectado ao Supabase. Não requer build nem bibliotecas instaladas.

## Recursos

- Navegação móvel, animações acessíveis e layout adaptado a celulares.
- Serviços, processo, galeria ilustrativa, FAQ e formulário de avaliação.
- Validação nativa, máscara de telefone e proteção honeypot contra envios automáticos simples.
- O formulário registra o pedido no Supabase por uma Edge Function. Depois, oferece uma mensagem pronta para o WhatsApp.
- Notificação por e-mail via Resend é opcional e só funciona depois de configurar os segredos descritos abaixo.

## Supabase

O esquema está em `supabase/migrations/20261213000100_create_lead_requests.sql`. A tabela `lead_requests` não permite acesso público direto; somente a Edge Function usa a chave de serviço no servidor.

Função: `supabase/functions/lead-request/index.ts` (`verify_jwt` habilitado). O formulário usa a chave anon/publicável no navegador, que não é uma chave administrativa.

Para ativar avisos por e-mail, configure estes segredos no projeto Supabase:

- `RESEND_API_KEY`: chave de API nova do Resend.
- `LEAD_NOTIFICATION_TO`: endereço que recebe os pedidos.
- `LEAD_NOTIFICATION_FROM`: endereço remetente de um domínio verificado no Resend.

Sem esses segredos, pedidos continuam sendo salvos no banco e o formulário deixa claro que a equipe deve ser contatada pelo WhatsApp. Defina o telefone empresarial em `src/app.js` quando disponível, para substituir o seletor genérico de conversa.

## Dados comerciais que ainda precisam ser confirmados

- O repositório antigo continha somente `CNAME`: `estetica.restaurantedorildo.com.br`. Esse valor foi preservado.
- As imagens da galeria são ilustrativas; substitua por fotos autorizadas da empresa.
- Endereço, horário, telefone comercial e e-mail de destino não estavam no repositório recuperado.

## Verificação

`node --check src/app.js` confirma a sintaxe do script. O carregamento local, console do navegador e expansão do FAQ foram verificados. O armazenamento e o envio real de e-mail dependem da configuração dos segredos acima.
