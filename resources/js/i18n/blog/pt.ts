import type { BlogContent } from '../blogContent';

export const BLOG_CONTENT_PT: BlogContent = {
    closeArticleAria: 'Fechar artigo',
    relatedModuleLink: 'Ver o módulo relacionado na página Recursos',
    trySandboxCta: 'Testar ao vivo no Sandbox',
    featuredArticle: {
        slug: 'panduan-pmk-37-2025-umkm-multi-toko',
        date: '18 de dezembro de 2026',
        category: 'Regulação Fiscal',
        readTime: '6 min de leitura',
        title: 'Como vendedores multiloja monitoram o teto de Rp 500 milhões na PMK 37/2025',
        excerpt:
            'A retenção de 0,5% de imposto PPh 22 pelos marketplaces exige somar a receita entre lojas, separar cupons da loja dos subsídios da plataforma e conciliar os comprovantes no Coretax DJP.',
        image: '/images/credix/team-reconcile.jpg',
        imageAlt: 'Dois lojistas conciliando relatórios de repasse e registros fiscais em uma mesa',
        paragraphs: [
            'Muitos pequenos vendedores imaginam que o limite anual isento de PPh 22 de Rp 500 milhões é calculado separadamente para cada conta na Shopee, TikTok Shop e Tokopedia. Na prática, o teto vale de forma acumulada para um único NIK ou NPWP de 16 dígitos por ano fiscal.',
            'Outro erro comum é abater os cupons subsidiados pela plataforma da base de cálculo (DPP). Pela regra, apenas descontos bancados pelo vendedor reduzem a DPP, enquanto subsídios promocionais do marketplace permanecem na receita bruta.',
            'No Nusawache, o módulo fiscal soma o faturamento entre lojas no servidor Rust, separa cupons da loja de subsídios da plataforma, alerta ao ultrapassar 85% do teto e prepara o CSV do Coretax para o proprietário travar na Porta C.',
        ],
        takeaways: [
            'O limite anual de Rp 500 milhões é somado entre todas as lojas do mesmo NIK ou NPWP de 16 dígitos.',
            'Cupons da loja reduzem a base de cálculo; subsídios do marketplace não reduzem a DPP.',
            'Concilie os resumos mensais e-Bupot com os repasses dos pedidos antes de declarar no Coretax DJP.',
        ],
    },
    articles: [
        {
            slug: 'anatomi-selisih-pencairan-shopee-tiktok',
            date: '14 de dezembro de 2026',
            category: 'Auditoria de Repasses',
            readTime: '5 min de leitura',
            title: 'Cinco descontos de marketplace que costumam escapar da conferência manual',
            excerpt:
                'De taxas promocionais sobrepostas a frete de devolução COD cobrado duas vezes, conheça os padrões que corroem o caixa da loja.',
            image: '/images/credix/umkm-packing.jpg',
            imageAlt: 'Equipe de loja online conferindo listas de envio e etiquetas nas caixas',
            paragraphs: [
                'Quando dezenas ou centenas de pedidos liquidam juntos, o resumo de saldo do painel do vendedor raramente explica por que o valor líquido recebido veio menor que o previsto.',
                'A verificação por número de pedido costuma revelar cinco padrões: reajuste de comissão por categoria, cobrança dupla em programas de frete grátis, divergência de peso volumétrico, devolução COD cobrada duas vezes e pacotes extraviados fora do prazo de contestação.',
                'O Nusawache ordena os pedidos com divergência pelas horas restantes de contestação e pelo valor do desvio para priorizar os casos mais urgentes.',
            ],
            takeaways: [
                'Confira o repasse líquido por número de pedido, não apenas o saldo semanal total.',
                'Priorize disputas com menos de 48 horas restantes para não perder o reembolso.',
                'Reúna fotos da balança e etiquetas em um único PDF antes de abrir contestação.',
            ],
        },
        {
            slug: 'membongkar-bleeding-sku-perang-voucher',
            date: '10 de dezembro de 2026',
            category: 'Margem de Produto',
            readTime: '5 min de leitura',
            title: 'Por que os campeões de venda podem dar prejuízo quando promoções e afiliados se acumulam',
            excerpt:
                'Volume alto de pedidos não garante caixa saudável. Calcule a margem líquida real após CMV, comissões de afiliados, anúncios e devoluções COD.',
            image: '/images/credix/calc-desk.jpg',
            imageAlt: 'Mãos usando calculadora na mesa para apurar a margem líquida por produto',
            paragraphs: [
                'Vender em marketplaces hoje inclui várias camadas além da taxa administrativa básica: programas de frete grátis, cupons de campanha, comissões de criadores afiliados, anúncios e perdas de embalagem em recusas de COD.',
                'Se um produto já tem margem estreita e recebe desconto da loja somado a 10% de afiliado, cada venda adicional na prática reduz o saldo de caixa.',
                'O módulo de economia unitária e o simulador de preços do Nusawache calculam o lucro líquido real por SKU com dados reais de repasse, permitindo testar preços ou limites COD antes de aprovar na Porta B.',
            ],
            takeaways: [
                'Inclua anúncios, afiliados e provisão de devoluções COD na margem líquida por SKU.',
                'Simule alterações de preço e promoção antes de publicar os novos valores.',
                'Use o limite da Porta B para que altas acima de 10% sempre tenham ciência do proprietário.',
            ],
        },
        {
            slug: 'strategi-zona-merah-cod',
            date: '6 de dezembro de 2026',
            category: 'Operação COD',
            readTime: '4 min de leitura',
            title: 'Como reduzir perdas de devolução COD sem travar vendas em regiões seguras',
            excerpt:
                'A taxa de recusa COD varia bastante entre regiões. Mapear devoluções por província ajuda a restringir áreas arriscadas sem desligar o COD inteiro.',
            image: '/images/credix/courier-van-cod.jpg',
            imageAlt: 'Entregador carregando pacotes na van enquanto confere a lista no tablet',
            paragraphs: [
                'Desligar o pagamento na entrega (COD) em todo o país costuma derrubar pedidos em moda e itens essenciais. Por outro lado, deixá-lo aberto sem travas em regiões de alto retorno faz o frete reverso e embalagens danificadas dispararem.',
                'Uma abordagem equilibrada é agrupar a taxa de retorno por província usando seu histórico e restringir o COD ou exigir confirmação por mensagem apenas nas áreas críticas.',
                'O mapa COD do Nusawache resume pacotes devolvidos e o custo total de retorno mais embalagem por província como base para decisão na Porta B.',
            ],
            takeaways: [
                'Separe regiões saudáveis de zonas de alto retorno com os próprios dados da loja.',
                'Aplique confirmação de pedido ou teto de valor COD em províncias de maior risco.',
                'Salve fotos do pacote antes da coleta como prova caso o produto volte avariado.',
            ],
        },
        {
            slug: 'arsitektur-tiga-gerbang-hitl',
            date: '2 de dezembro de 2026',
            category: 'Governança de IA',
            readTime: '6 min de leitura',
            title: 'Por que um agente de IA nunca deve alterar preços ou documentos fiscais sem permissão',
            excerpt:
                'O papel do agente de IA é acelerar a conferência e organizar evidências, enquanto decisões financeiras e fiscais permanecem com o dono da loja.',
            image: '/images/credix/umkm-ledger.jpg',
            imageAlt: 'Mãos revisando e assinando um documento oficial de aprovação com caneta',
            paragraphs: [
                'Na rotina de PMEs, aumentar um preço por engano ou travar uma conciliação fiscal incorreta afeta diretamente vendas e declarações anuais. Por isso ações permanentes exigem revisão humana.',
                'No Nusawache, o agente lê e calcula de forma autônoma divergências, minutas de contestação e simulações de margem, e para obrigatoriamente nas Portas A, B e C.',
                'Cada porta é protegida no servidor por verificação de perfil (HTTP 403 se não autorizado), token assinado e trava contra execução duplicada (HTTP 409).',
            ],
            takeaways: [
                'Separe o cálculo automático da execução de documentos por portas de aprovação.',
                'Garanta que as restrições de perfil da equipe sejam aplicadas no servidor backend.',
                'Ofereça campo de nota na recusa para que o sistema recalcule uma nova proposta.',
            ],
        },
        {
            slug: 'mode-ganda-gemini-dan-fallback-deterministik',
            date: '28 de novembro de 2026',
            category: 'Engenharia de Sistemas',
            readTime: '5 min de leitura',
            title: 'Combinar Google Gemini e motor em Rust para manter o app ativo mesmo sem API Key',
            excerpt:
                'Como o Nusawache une planejamento em linguagem natural do Google Gemini com um fallback determinístico no backend Laravel Rust.',
            image: '/images/credix/warehouse-aisle.jpg',
            imageAlt: 'Corredor de armazém de e-commerce repleto de prateleiras com encomendas',
            paragraphs: [
                'Depender de um modelo de linguagem externo para tudo traz dois riscos: queda de rede ou fim da cota de API, e erros aritméticos caso somas financeiras sejam deixadas para predição de texto.',
                'No Nusawache, o Google Gemini divide os comandos do usuário e resume os achados, enquanto todas as somas monetárias e alíquotas fiscais rodam em funções Rust sobre MySQL.',
                'Quando GEMINI_API_KEY está ausente ou limitada, o sistema entra automaticamente no modo de simulação determinística usando as mesmas funções Rust e gerando as três portas completas.',
            ],
            takeaways: [
                'Mantenha cálculos monetários e fiscais em código determinístico, nunca em texto livre.',
                'Tenha um fluxo reserva com o mesmo contrato de funções para quedas externas.',
                'Exiba com clareza o modo ativo do motor na interface da área de trabalho.',
            ],
        },
        {
            slug: 'evidence-vault-sha256-banding-marketplace',
            date: '24 de novembro de 2026',
            category: 'Evidência de Estoque',
            readTime: '4 min de leitura',
            title: 'Montando dossiês PDF de disputa com fotos de balança protegidas por hash SHA-256',
            excerpt:
                'Pedidos de reembolso por diferença de peso ou extravio são validados muito mais rápido quando fotos de etiqueta, horário e tabela de desvios estão organizados.',
            image: '/images/credix/seller-tablet-shelf.jpg',
            imageAlt: 'Equipe de estoque registrando e conferindo pacotes nas prateleiras com tablet',
            paragraphs: [
                'Muitas contestações falham porque fotos de balança, códigos de rastreio e cálculos ficam espalhados nos celulares do estoque até vencer o prazo.',
                'O Cofre de Evidências do Nusawache dá ao Administrador de Estoque um espaço dedicado para salvar fotos por ID do pedido sem ver receitas, com hash de integridade SHA-256 automático.',
                'Assim que o proprietário aprova a Porta A, o servidor Rust gera o PDF de contestação com a tabela de divergências e a lista de hashes SHA-256 vinculados.',
            ],
            takeaways: [
                'Salve fotos da balança vinculadas ao ID do pedido antes da entrega à transportadora.',
                'Use o hash SHA-256 para comprovar que a evidência não foi alterada desde o envio.',
                'Reúna a linha do tempo dos desvios e referências de prova em um único PDF claro.',
            ],
        },
    ],
};
