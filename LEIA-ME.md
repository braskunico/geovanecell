# Geovane Cell com painel da loja

O site público fica em `/` e o painel do comprador em `/admin/`. O painel permite atualizar nome, frase de apresentação, WhatsApp, telefone, Instagram, endereço e horário. No catálogo, é possível cadastrar, editar e excluir produtos, anexar fotos com prévia e controlar preço, quantidade em estoque e publicação. A vitrine indica se há unidades disponíveis. Os valores são exibidos em reais.

## Configurar o Supabase

1. Crie um projeto Supabase para esta loja. No **SQL Editor**, execute todo o arquivo `supabase.sql` uma vez. Ele cria as tabelas, o armazenamento de fotos e as regras de acesso.
2. Em **Authentication → Users**, crie a conta do comprador com e-mail e senha e confirme a conta. O painel usa login por e-mail e senha. Use um canal privado para combinar o acesso.
3. Copie o **User UID** dessa conta e autorize o comprador no SQL Editor. Substitua apenas o valor entre aspas pelo UID real.

   ```sql
   insert into public.gc_admins (user_id)
   values ('COLE-O-UID-DA-CONTA')
   on conflict (user_id) do nothing;
   ```

4. No diálogo **Connect** do projeto, copie a URL do Supabase e a **Publishable key** (`sb_publishable_…`). Cole os valores em `site/config.js`. A chave publicável é a do navegador. Mantenha chaves secretas no Supabase.
5. Se a loja não precisar de cadastro de clientes, você pode desativar novos cadastros públicos nas configurações do Auth. Somente as contas autorizadas em `gc_admins` podem editar os dados e o catálogo, mesmo que outras contas existam.

## Publicar ou atualizar no Netlify

1. Extraia o ZIP e configure o `site/config.js` conforme os passos acima.
2. Para um site novo, arraste **a pasta `site`** para [Netlify Drop](https://app.netlify.com/drop). Para aproveitar um endereço que já existe, faça o novo upload na seção de deploys do projeto existente. O conteúdo publicado começa em `site/index.html`.
3. Abra o endereço publicado, com `/admin/` no final. Entre com a conta do comprador, cadastre um primeiro produto, marque **Mostrar na vitrine** e salve. Abra a página inicial em uma janela anônima para confirmar que o produto aparece. Desmarque e salve para verificar se ele some da vitrine.
4. Informe o número comercial no painel incluindo DDI e DDD, por exemplo `+55 (11) 99999-0000`. Salve para ativar o atendimento por WhatsApp. Use o endereço completo para ativar a busca da loja no Maps. Atualizações de produtos e contatos são carregadas da base quando a página é aberta ou recarregada.

O catálogo fica oculto enquanto não há produtos publicados. As imagens usam URLs públicas do armazenamento, então envie somente fotos destinadas à divulgação. Trocar, remover ou excluir uma foto no catálogo desvincula a imagem sem apagar seu arquivo do Storage. Se precisar liberar espaço, revise os arquivos antigos no Supabase antes de removê-los. O painel administra o catálogo. O atendimento por mensagens acontece pelo canal indicado no produto, como WhatsApp ou Instagram.

Fontes oficiais: [Netlify](https://docs.netlify.com/manage/projects/add-new-project/), [Supabase Auth](https://supabase.com/docs/guides/auth), [Chaves de API](https://supabase.com/docs/guides/getting-started/api-keys) e [Acesso às fotos](https://supabase.com/docs/guides/storage/security/access-control).
