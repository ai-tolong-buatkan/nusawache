import type { BlogContent } from '../blogContent';

export const BLOG_CONTENT_ZH: BlogContent = {
    closeArticleAria: '关闭文章',
    relatedModuleLink: '在功能页面查看相关模块',
    trySandboxCta: '在沙盒中直接体验',
    featuredArticle: {
        slug: 'panduan-pmk-37-2025-umkm-multi-toko',
        date: '2026年12月18日',
        category: '税务法规',
        readTime: '约 6 分钟',
        title: '多店铺卖家如何依据 PMK 37/2025 监控 5 亿印尼盾营收免税额度',
        excerpt:
            '平台代扣 0.5% 的 PPh 22 所得税后，卖家必须合并计算跨店营业额、区分商家优惠券与平台补贴，并核对税务局 Coretax 扣缴凭证。',
        image: '/images/credix/team-reconcile.jpg',
        imageAlt: '两位商家在办公桌前核对结算报告与税务记录',
        paragraphs: [
            '许多中小卖家误以为每年 5 亿印尼盾的 PPh 22 免税营业额上限是按 Shopee、TikTok Shop 和 Tokopedia 每个店铺单独计算的。事实上，该额度按同一个 16 位 NIK 或 NPWP 税号在一个纳税年度内合并累计。',
            '另一个常见误区是将平台补贴优惠券从计税基础（DPP）中扣除。按规定，只有商家自行承担的折扣可以扣减 DPP，平台提供的促销补贴仍计入总营业额。',
            '在 Nusawache 中，税务核查模块在 Rust 服务器上合并计算跨店营收，自动分离商家优惠券与平台补贴，在额度超过 85% 时发出预警，并生成 Coretax CSV 交由店主在关卡 C 锁定确认。',
        ],
        takeaways: [
            '每年 5 亿印尼盾免税额度按同一 16 位 NIK 或 NPWP 下的全部店铺合并计算。',
            '商家承担的优惠券可减少计税基础，平台补贴优惠券则不能扣减 DPP。',
            '在 Coretax DJP 申报前，请将月度 e-Bupot 汇总与订单结算流水逐笔核对。',
        ],
    },
    articles: [
        {
            slug: 'anatomi-selisih-pencairan-shopee-tiktok',
            date: '2026年12月14日',
            category: '结算审计',
            readTime: '约 5 分钟',
            title: '人工核对最容易遗漏的五类平台扣费',
            excerpt:
                '从叠加的活动服务费到重复扣除的 COD 退货运费，认识那些悄悄吞噬店铺现金流的结算差异模式。',
            image: '/images/credix/umkm-packing.jpg',
            imageAlt: '网店人员正在核对纸箱包裹上的发货清单和面单',
            paragraphs: [
                '当几十上百笔订单同时结算时，卖家中心首页的余额汇总往往不会说明为什么实际到账的净额低于最初预期。',
                '逐笔按订单号核查通常会发现五类问题：类目佣金上调、免邮活动服务费重复扣取、快递体积重量差异、COD 退货运费被扣两次，以及超过申诉时限的丢件。',
                'Nusawache 会按剩余申诉小时数和差异金额对异常订单排序，方便店主优先处理最紧急的索赔。',
            ],
            takeaways: [
                '按单个订单号核对净结算金额，不要只看每周汇总余额。',
                '优先处理剩余申诉时间不足 48 小时的案件，避免丧失赔付权利。',
                '提交申诉前，将称重照片与面单整合进同一份 PDF 附件中。',
            ],
        },
        {
            slug: 'membongkar-bleeding-sku-perang-voucher',
            date: '2026年12月10日',
            category: '商品毛利',
            readTime: '约 5 分钟',
            title: '为何爆款商品在促销与达人佣金叠加后反而亏损',
            excerpt:
                '订单量火爆不代表现金流健康。务必在扣除商品成本、达人佣金、广告费与 COD 退货损耗后计算真实净利润。',
            image: '/images/credix/calc-desk.jpg',
            imageAlt: '在办公桌上使用计算器核算单品净利润率',
            paragraphs: [
                '如今平台开店的成本早已不止基础佣金：免邮计划、大促活动券、达人带货佣金、广告投放费，以及买家拒收 COD 包裹后的包装损耗都会层层叠加。',
                '如果某款商品本身加价空间就薄，再加上店铺折扣和 10% 的达人佣金，每多卖出一单反而是在减少账户现金。',
                'Nusawache 的单品经济模块与定价模拟器会基于真实结算数据计算每个 SKU 的净利润，帮助您在关卡 B 审批前先测试调价或 COD 限制方案。',
            ],
            takeaways: [
                '计算单品净利时必须纳入广告费、达人佣金和 COD 退货预留金。',
                '调整售价前先进行价格与促销方案模拟。',
                '利用关卡 B 权限上限，确保超过 10% 的涨价必须由店主知晓并批准。',
            ],
        },
        {
            slug: 'strategi-zona-merah-cod',
            date: '2026年12月6日',
            category: 'COD 运营',
            readTime: '约 4 分钟',
            title: '如何在不影响安全地区销量的前提下降低 COD 退货损失',
            excerpt:
                '不同地区的 COD 拒收率差异悬殊。按区域绘制退货地图可帮助店铺精准限制高风险省份，无需全站关闭 COD。',
            image: '/images/credix/courier-van-cod.jpg',
            imageAlt: '快递员一边查看平板清单一边将包裹装上配送货车',
            paragraphs: [
                '一刀切关闭货到付款（COD）往往会让服饰和日用品类目订单量骤降。但若在拒收率极高的地区继续无限制开放 COD，退货运费和破损包装成本又会迅速失控。',
                '更稳妥的做法是根据历史发货数据按省份统计退货率，仅针对高失败率地区限制 COD 或增加短信确认步骤。',
                'Nusawache 的 COD 退货地图会按省份汇总退件数量及退货运费加包装总损失，作为关卡 B 决策的客观依据。',
            ],
            takeaways: [
                '基于店铺自身历史数据区分健康派送区域与高退货区域。',
                '在高风险省份启用下单确认或 COD 金额上限。',
                '交付快递前留存包裹照片，以便货物受损退回时作为索赔凭证。',
            ],
        },
        {
            slug: 'arsitektur-tiga-gerbang-hitl',
            date: '2026年12月2日',
            category: '代理治理',
            readTime: '约 6 分钟',
            title: '为什么 AI 代理绝不能未经允许修改价格或税务文件',
            excerpt:
                'AI 代理的职责是加快数据核查与证据整理，而涉及资金与税务的最终决定必须始终掌握在店主手中。',
            image: '/images/credix/umkm-ledger.jpg',
            imageAlt: '工作人员用钢笔审阅并签署正式审批文件',
            paragraphs: [
                '在中小企业日常运营中，误涨售价或提前锁定错误的税务对账单会直接影响销量与年度报税。因此，具有永久影响的操作始终需要人工复核。',
                '在 Nusawache 中，代理会自主读取和计算数据，汇总结算差异、申诉草稿与利润模拟结果，然后严格停在关卡 A、关卡 B 与关卡 C 等待审批。',
                '每个关卡都在服务端执行权限校验（越权返回 HTTP 403）、签名审批令牌以及防重复执行锁（HTTP 409）。',
            ],
            takeaways: [
                '通过审批关卡将自动计算阶段与正式文件执行阶段严格分离。',
                '确保团队角色限制直接在后端服务器强制执行。',
                '提供驳回备注栏，让系统能根据约束条件自动重算替代方案。',
            ],
        },
        {
            slug: 'mode-ganda-gemini-dan-fallback-deterministik',
            date: '2026年11月28日',
            category: '系统工程',
            readTime: '约 5 分钟',
            title: '结合 Google Gemini 与 Rust 计算引擎：无 API Key 也能稳定运行',
            excerpt:
                '解析 Nusawache 如何将 Google Gemini 自然语言规划与 Laravel Rust 后端的确定性回退流程无缝结合。',
            image: '/images/credix/warehouse-aisle.jpg',
            imageAlt: '摆放着大量电商包裹货架的大型仓储通道',
            paragraphs: [
                '完全依赖外部语言模型存在两大风险：网络中断或 API 配额耗尽，以及将金额加总交给文本预测带来的算术误差。',
                '在 Nusawache 中，Google Gemini 负责拆解用户指令并整理发现摘要，而全部金额加总与税率计算均由 Rust 函数在 MySQL 上精确执行。',
                '当 GEMINI_API_KEY 未配置或触发限流时，系统会自动切换至确定性模拟模式，调用同一套 Rust 函数并完整生成三道审批关卡。',
            ],
            takeaways: [
                '将资金和税务计算留在确定性代码中，绝不交给自由文本生成。',
                '在外部接口异常时提供遵循相同函数契约的回退流程。',
                '在工作台界面上清晰展示当前运行的引擎模式。',
            ],
        },
        {
            slug: 'evidence-vault-sha256-banding-marketplace',
            date: '2026年11月24日',
            category: '仓储证据',
            readTime: '约 4 分钟',
            title: '使用带 SHA-256 哈希的称重照片生成 PDF 申诉包',
            excerpt:
                '当面单照片、上传时间与差异明细整齐归档时，平台审核团队能更快核实重量不符和丢件索赔。',
            image: '/images/credix/seller-tablet-shelf.jpg',
            imageAlt: '仓库工作人员使用平板电脑在发货货架旁核对并记录包裹',
            paragraphs: [
                '许多卖家申诉之所以中途失败，是因为称重照片、运单号与差异计算散落在仓库员工的手机相册里，最终错过了申诉期限。',
                'Nusawache 的证据保险库为仓库管理员提供专属空间，可在不查看店铺营收数据的情况下按订单号上传称重照片，并自动生成 SHA-256 完整性哈希。',
                '店主一旦批准关卡 A，Rust 服务器便会立即生成包含差异明细表及对应 SHA-256 证据清单的 PDF 申诉文档。',
            ],
            takeaways: [
                '在包裹交付快递前立即按订单号归档称重照片。',
                '使用 SHA-256 哈希证明证据文件自上传以来未被篡改。',
                '将差异时间线与证据索引汇总进同一份易于审核的 PDF。',
            ],
        },
    ],
};
