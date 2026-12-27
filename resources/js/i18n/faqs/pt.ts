import type { FaqStackItem } from '../../components/FaqStackingCards';

export const CONTACT_FAQS_PT: readonly FaqStackItem[] = [
    {
        q: 'Posso testar o Nusawache sem enviar os dados da minha loja?',
        a: 'Sim. Clique em Abrir Sandbox para explorar 450 pedidos de exemplo da Shopee, TikTok Shop e Tokopedia com as 3 portas de aprovação sem criar conta.',
    },
    {
        q: 'Qual é a diferença entre uma conta pessoal e o modo Sandbox?',
        a: 'A conta pessoal (por e-mail ou Google) começa vazia para exibir apenas dados reais da sua loja. O Sandbox fica separado com 450 pedidos de prática.',
    },
    {
        q: 'Posso entrar usando minha conta Google?',
        a: 'Sim. Tanto no login quanto no cadastro você pode usar o Google ou e-mail com senha.',
    },
    {
        q: 'Quais formatos de marketplace o Nusawache suporta?',
        a: 'Relatórios CSV da Shopee, TikTok Shop e Tokopedia, além dos resumos mensais e-Bupot PPh 22 e custos de produtos (HPP).',
    },
    {
        q: 'E se a ordem ou os nomes das colunas do meu CSV forem diferentes?',
        a: 'Você não precisa editar no Excel célula por célula. A página de Importação permite mapear manualmente cada coluna.',
    },
    {
        q: 'Existem arquivos CSV de exemplo como guia?',
        a: 'Sim. Na página de Importação há modelos CSV para download antes de enviar relatórios reais.',
    },
    {
        q: 'O que acontece se eu enviar o mesmo relatório duas vezes?',
        a: 'O sistema reconhece códigos de pedido já salvos e ignora duplicatas para evitar contagem dupla.',
    },
    {
        q: 'O que aparece no painel antes de enviar dados em uma conta nova?',
        a: 'Um estado vazio claro direcionando à página de Importação, sem números falsos nem lojas fictícias.',
    },
    {
        q: 'Preciso cadastrar o custo (HPP) de cada produto?',
        a: 'Sim, é altamente recomendado para calcular o lucro líquido exato por SKU. Você pode atualizar quando quiser na aba de produtos.',
    },
    {
        q: 'Como funciona o Cofre de Evidências para a equipe de estoque?',
        a: 'A equipe escolhe o pedido e envia foto da balança ou etiqueta. O arquivo recebe hash de integridade automático para anexar em disputas.',
    },
    {
        q: 'Quais taxas e divergências de repasse são analisadas?',
        a: 'Taxas administrativas acima do contrato, promoções duplicadas, diferenças de peso volumétrico, frete de devolução COD em dobro e pacotes perdidos sem reembolso.',
    },
    {
        q: 'Qual é o valor mínimo para sinalizar um pedido?',
        a: 'Pedidos com divergência acima de IDR 500 entram automaticamente na lista de atenção.',
    },
    {
        q: 'Como o sistema define quais disputas priorizar?',
        a: 'Os pedidos são ordenados pelo prazo restante e pelo valor da divergência, mantendo os mais urgentes no topo.',
    },
    {
        q: 'Como o frete de devolução COD cobrado em dobro é detectado?',
        a: 'O sistema compara o histórico de devoluções com os descontos do relatório e marca o pedido para revisão na Porta A.',
    },
    {
        q: 'Para que serve o mapa de devoluções COD por província?',
        a: 'Mostra entregas recusadas e perdas de embalagem por região, permitindo restringir COD apenas onde há alto risco.',
    },
    {
        q: 'O que significam Prejuízo, Apertado e Saudável nos produtos?',
        a: 'Prejuízo é margem abaixo de 0%. Apertado fica entre 0% e 8% e requer atenção em promoções. Saudável é acima de 8%.',
    },
    {
        q: 'Como usar o simulador de preço antes de alterar na plataforma?',
        a: 'No Laboratório de Margem e COD há 5 controles: cupom da loja, taxa administrativa, afiliados, devolução COD estimada e subsídio de frete. O ponto de equilíbrio atualiza na hora.',
    },
    {
        q: 'O simulador avisa se o desconto estiver alto demais?',
        a: 'Sim. Se a margem líquida cair abaixo de 5%, o alerta aparece imediatamente antes da campanha.',
    },
    {
        q: 'É possível detectar aumentos mensais nas taxas da plataforma?',
        a: 'Sim. Com envios mensais, o monitor compara a média de descontos entre o mês anterior e o atual.',
    },
    {
        q: 'O que vai no PDF de disputa gerado após aprovar a Porta A?',
        a: 'Lista de pedidos divergentes, cálculo esperado, total da reivindicação e referências às fotos da balança e etiquetas.',
    },
    {
        q: 'Para várias lojas com nomes diferentes, como o teto de IDR 500 milhões é calculado?',
        a: 'O Nusawache soma o faturamento de todas as lojas do mesmo titular (mesmo NIK ou NPWP de 16 dígitos) no ano fiscal.',
    },
    {
        q: 'Qual a diferença entre cupom da loja e subsídio da plataforma no imposto?',
        a: 'Cupons pagos pelo vendedor reduzem a base de cálculo (DPP), enquanto subsídios do marketplace não reduzem. A separação é automática.',
    },
    {
        q: 'Quando os alertas do limite PMK 37/2025 disparam?',
        a: 'Aviso inicial em 85% do teto de IDR 500 milhões e alerta urgente acima de 95%.',
    },
    {
        q: 'Como o PPh 22 de pedidos devolvidos é conferido?',
        a: 'Cruzando devoluções com o resumo mensal e-Bupot para identificar retenções ainda não revertidas.',
    },
    {
        q: 'O que contém o CSV Coretax baixado do Nusawache?',
        a: 'Faturamento bruto consolidado, ajustes de cupons da loja, correções de devolução e resumo de 0,5% de PPh 22 travado pelo proprietário na Porta C.',
    },
    {
        q: 'Qual a função das 3 portas de aprovação (A, B e C)?',
        a: 'A Porta A retém o PDF de disputa. A Porta B retém ajustes de preço e regras COD. A Porta C trava a planilha fiscal PMK 37/2025.',
    },
    {
        q: 'Posso editar valores ou rejeitar o plano antes de aprovar?',
        a: 'Sim. Você pode excluir pedidos na Porta A, editar preços na Porta B ou rejeitar com observação para recalcular.',
    },
    {
        q: 'Como os acessos são divididos entre os 4 papéis?',
        a: 'Proprietário tem acesso total incluindo a Porta C. Financeiro envia CSV e opera Portas A e B (alta máx. 10%). Estoque envia fotos sem ver faturamento. Contador Externo apenas lê e baixa arquivos travados.',
    },
    {
        q: 'Como receber alertas de prazo fora do sistema?',
        a: 'Em Auditoria e Arquivo, Proprietário ou Financeiro podem disparar alertas (<24h) por Telegram, e-mail ou Webhook.',
    },
    {
        q: 'O Nusawache substitui um contador ou consultor fiscal?',
        a: 'Não. Ele organiza registros, audita PPh 22 e gera rascunhos CSV Coretax. A entrega oficial deve ser revisada por profissional habilitado.',
    },
];
