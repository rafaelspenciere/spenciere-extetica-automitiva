# Spenciere Estética Automotiva 2.0

Site estático, responsivo e sem dependências de build. Abra `index.html` para uma visualização simples ou publique os arquivos na raiz de um serviço de hospedagem estática.

## Recursos

- Layout responsivo com navegação móvel e animações que respeitam `prefers-reduced-motion`.
- Serviços, método de atendimento, galeria ilustrativa e FAQ.
- Formulário de avaliação com validação do navegador, máscara de telefone e composição da mensagem para o WhatsApp.
- SEO básico e domínio preservado em `CNAME`.

## Antes de publicar

- Confirme que `estetica.restaurantedorildo.com.br` é o domínio que deve continuar neste site. Esse é o único domínio encontrado no repositório antigo.
- Troque as imagens ilustrativas por fotos autorizadas da empresa.
- Ajuste endereço, telefone, horários e perfis sociais quando essas informações forem definidas; elas não estavam disponíveis no projeto recuperado.
- O formulário prepara a mensagem no WhatsApp, mas a pessoa precisa escolher a conversa da empresa e tocar em enviar. Não há endpoint de banco, confirmação automática nem envio de e-mail configurado.

## Testes locais

Não há compilação. Verifique a sintaxe JavaScript com `node --check src/app.js` e abra `index.html` em um navegador moderno. Imagens e fontes atuais vêm de serviços externos.
